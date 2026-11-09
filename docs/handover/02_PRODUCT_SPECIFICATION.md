# 02 — PRODUCT SPECIFICATION

## 1. Product Vision
Koda delivers a unified, autonomous, and governed AI workspace. Users interact with a clean, cinematic interface while Koda's Go backend handles model selection, context injection, token accounting, and tool safety behind the scenes.

---

## 2. Main User Journeys

### Journey 1: Onboarding & Workspace Initialization
1. User accesses `http://127.0.0.1:8420/` (Landing) or navigates directly to `app.html` (Workspace).
2. The web frontend bootstraps via `GET /api/v1/bootstrap`, retrieving the authenticated session token, user profile, active project, and conversation fleet.
3. If no wallet exists, the system automatically provisions an account wallet with an initial balance.

### Journey 2: Managed Conversation & Autonomous Routing (Auto Mode)
1. User types a prompt (e.g., *"Analyze this code snippet for race conditions"*).
2. By default, routing is set to **Auto** (`Auto: Koda chooses`). The model selector is hidden to reduce cognitive friction.
3. The backend router classifies user intent (e.g., Code Reasoning), checks available balance, calculates required credit reservation (e.g. 30 credits), and places a temporary hold on the user's wallet.
4. The router selects the optimal provider/model combination (e.g., Anthropic Claude 3.5 Sonnet or OpenAI GPT-4o).
5. The model response streams in real time via Server-Sent Events (`/api/chat`).
6. Upon turn completion, the backend calculates actual token consumption, settles the reservation, debits consumed credits, releases any excess reserved hold, and updates the usage ledger.
7. If this is the conversation's first prompt, the thread title is updated automatically from generic defaults (e.g., *"New Workspace Thread"*) to a relevant summary.

### Journey 3: Manual Model Selection (Manual Mode)
1. User clicks the routing toggle in the composer or topbar, switching from **Auto** to **Manual**.
2. A dropdown appears displaying only **currently enabled and available** models (e.g., `ChatGPT 4o`, `Claude 3.5 Sonnet`, `Gemini 2.0 Flash`).
3. User selects a preferred model; this selection is attached to the conversation record and respected by the backend dispatcher.
4. If the selected provider is unavailable, the user receives an honest, actionable error notification without silent reassignment.

### Journey 4: Wallet Management & Credit Top-Up
1. User views current available credits in the topbar pill or the `/settings.html` Usage & Billing section.
2. If credits run out, the composer gates execution with an explicit `402 INSUFFICIENT_BALANCE` banner and disables prompt dispatch.
3. User opens the top-up dialog and selects a credit package (Starter: 1,000 credits, Builder: 5,000 credits, Pro: 20,000 credits).
4. The backend generates a payment order via `POST /api/v1/payments/orders`.
5. In development/testing environments, user clicks "Simulate Payment" to invoke `POST /api/v1/payments/simulate/complete`. In production, the order redirects to the checkout gateway.
6. The wallet balance updates immediately and unblocks the composer.

---

## 3. Core Feature Specifications

### 3.1 Model Routing Engine
- **Auto Mode Routing Heuristics:**
  - Evaluates prompt complexity, token count, code presence, and analytical depth.
  - Scores registered providers on capability fit, latency, and credit cost.
  - Ensures required reservation does not exceed `wallet.availableBalance`.
- **Manual Mode Constraints:**
  - Excludes disabled providers (controlled in Settings).
  - Explicitly honors `providerId` and `modelId` submitted in request payloads.

### 3.2 Wallet & Ledger Accounting
- **Three-Tier Balance Model:**
  - `balance`: Total ledger credits owned by the user.
  - `reservedBalance`: Credits held in escrow during active streaming turns.
  - `availableBalance`: `balance - reservedBalance`.
- **Atomic Operations:**
  - `ReserveCredits(userID, reservationID, amount, ref)`
  - `SettleReservation(reservationID, actualDebitAmount)`
  - `ReleaseReservation(reservationID)`
  - `TopUpWallet(userID, amount, referenceID, description)`
- **Idempotency:** All ledger transactions and payment completions enforce unique reference IDs (`tx_top_...`, `tx_res_...`, `tx_deb_...`).

### 3.3 Safety & Human Approval Gates
- **Tool Governance:**
  - `tool_write_file`, `tool_execute_command`, `tool_modify_db` are marked **consequential**.
  - Requests generating consequential tool calls do not execute automatically.
  - The turn halts and emits a `tool_approval_required` event with tool name, arguments, and risk score.
  - Operator must click **Approve** or **Reject** in the UI (`POST /api/v1/tools/approve`). Approvals are logged in the immutable audit ledger.

### 3.4 Conversation Management
- Thread persistence in SQLite / PostgreSQL.
- Title generation logic extracts the first 40 characters or semantic phrase of prompt 1.
- Manual user renaming persists permanently and is never overwritten by subsequent prompts.
- Soft or hard deletion via `DELETE /api/v1/conversations/{id}`.
