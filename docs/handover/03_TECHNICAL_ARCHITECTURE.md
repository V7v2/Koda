# 03 — TECHNICAL ARCHITECTURE

## 1. System Overview
Koda is architected as a high-performance Go backend service with an embedded vanilla ES2024 frontend. There are no node_modules required at runtime; the Go binary embeds the static web assets via `embed.FS` and serves both the REST/SSE APIs and web clients.

```
+-------------------------------------------------------------+
|                      Client Layer                           |
|  - Workspace UI (app.html, koda-render.js, koda-store.js)   |
|  - Settings UI (settings.html, settings-main.js)            |
|  - Landing Page (index.html, Lenis smooth scrolling)        |
+------------------------------+------------------------------+
                               | HTTPS / SSE (EventSource)
+------------------------------v------------------------------+
|                     Go API / Server Layer                   |
|                   (internal/server/server.go)               |
|  - Route Dispatcher (/api/chat, /api/v1/*)                  |
|  - Auth Session Middleware (Bearer Tokens)                  |
|  - Static Asset FileServer (web/dist via embed.FS)          |
+-------+----------------------+----------------------+-------+
        |                      |                      |
        v                      v                      v
+---------------+      +---------------+      +---------------+
| Engine Router |      | Wallet Ledger |      | Security &    |
| (internal/    |      | (internal/    |      | Tool Gates    |
|  engine)      |      |  billing)     |      | (internal/    |
| - Auto Model  |      | - Reservations|      |  security)    |
|   Selection   |      | - Settlements |      | - Approval Log|
| - Heuristics  |      | - Idempotency |      | - Hash Audit  |
+-------+-------+      +-------+-------+      +-------+-------+
        |                      |                      |
        +----------------------+----------------------+
                               |
                               v
+-------------------------------------------------------------+
|                     Storage Abstraction                     |
|                   (internal/store/store.go)                 |
|  - Local Store: SQLite (c.koda/data/koda.db, modernc.org)   |
|  - Cloud Store: PostgreSQL (lib/pq, production schemas)     |
+------------------------------+------------------------------+
                               |
                               v
+-------------------------------------------------------------+
|                  External Providers & Gateways              |
|  - OpenAI Adapter (GPT-4o, o3-mini)                         |
|  - Anthropic Adapter (Claude 3.5 Sonnet)                    |
|  - Google Gemini Adapter (Gemini 2.0 Flash)                 |
|  - Diagnostic Sandbox (Zero-dependency local fallback)      |
|  - Payment Gateways: Razorpay, Stripe, Simulated            |
+-------------------------------------------------------------+
```

---

## 2. Package Architecture (`kodadev.in/koda`)

- `cmd/koda/main.go`: Application entrypoint. Parses flags (`--port`, `--data-dir`, `--enable-simulated-payments`, `--operator-token`), initializes configurations, and boots the HTTP server.
- `internal/server`: HTTP routing, SSE streaming handlers, REST controllers, and static file serving.
- `internal/engine`: Model routing engine, prompt context assembler, and multi-provider adapter dispatcher.
- `internal/provider`: Concrete implementations of provider interfaces:
  - `openai.go`: Direct OpenAI REST API client.
  - `anthropic.go`: Anthropic Claude messages API client.
  - `gemini.go`: Google Gemini API client.
  - `sandbox.go`: Deterministic local offline diagnostic responder.
- `internal/billing`: Prepaid wallet service, ledger persistence, credit pricing calculations, reservation tracking, and idempotency store.
- `internal/payment`: External payment gateway adapters (Razorpay, Stripe) and mock/simulated order processing.
- `internal/store`: Dual-driver persistence interface (`SQLite` and `PostgreSQL`) managing users, conversations, messages, projects, and memory notes.
- `internal/auth`: Session token generation, validation, and Google OAuth federation.
- `internal/security`: Consequential tool approval interceptors, execution rate limits, and audit logs.

---

## 3. Database & Ledger Schema
Data is managed via transactional repositories. In SQLite:
- `users`: ID, email, role, created_at.
- `wallets`: ID, user_id, balance, reserved_balance, currency, updated_at.
- `wallet_transactions`: ID, wallet_id, user_id, tx_type (`TOPUP`, `RESERVATION_HOLD`, `RESERVATION_DEBIT`, `RESERVATION_RELEASE`), amount, balance_after, reference_id, metadata, created_at.
- `conversations`: ID, user_id, project_id, title, active_provider, active_model, created_at, updated_at.
- `messages`: ID, conversation_id, role, content, token_usage, cost_credits, created_at.
- `tool_approvals`: ID, turn_id, tool_name, arguments, risk_level, status (`PENDING`, `APPROVED`, `REJECTED`), approved_by, created_at.

---

## 4. Execution Flow: Chat Dispatch & Settlement
1. Client POSTs to `/api/chat` with `{ conversationId, prompt, providerId, modelId }`.
2. Auth middleware validates `Authorization: Bearer <token>` and attaches `userID`.
3. Server loads user wallet via `walletService.GetWallet(userID)`.
4. Engine estimates upper-bound token burn and calculates required reservation (e.g. 30 credits).
5. If `wallet.AvailableBalance() < reservationAmount`, server aborts with HTTP `402`.
6. Server calls `walletService.ReserveCredits(userID, reservationID, 30, ...)`.
7. Engine router resolves target provider (auto-selected or user-specified).
8. Stream connection opens (`text/event-stream`). Provider streams chunks to client while server counts completion tokens.
9. Stream finishes with `[DONE]`.
10. Server calculates actual credit burn:
    `burn = pricing.CalculateCredits(model, inputTokens, outputTokens)`.
11. Server invokes `walletService.SettleReservation(reservationID, burn)`.
    - Debit transaction recorded for `burn`.
    - If `burn < 30`, the difference is unlocked back to `availableBalance`.
12. Thread title generation triggers asynchronously if `turnCount == 1`.

---

## 5. Security & Infrastructure Dependencies
- **Binary Footprint:** Single compiled Go executable (~25MB).
- **Embedded Frontend:** No build step or Node runtime required for execution; raw ES2024 assets are served with native HTTP caching headers.
- **Port:** Defaults to `8420`.
- **Database File:** Stored at `.koda/data/koda.db` (auto-created on boot).
