# 10 — KNOWN ISSUES AND PRODUCT ROADMAP

## 1. Confirmed Known Issues & Technical Gaps

### Defect 1: External Cloud Provider API Keys Not Bound in Local Development
- **Status:** `BLOCKED` (By design in local sandbox).
- **Detail:** In local development without `.env` keys, calls to OpenAI, Anthropic, or Gemini cleanly fallback to the local Diagnostic Sandbox.
- **Remediation Plan:** Set up a team vault or development key pool for staging testing.

### Defect 2: Real Payment Gateways Require Public Webhook Callbacks
- **Status:** `IMPLEMENTED NOT VERIFIED`.
- **Detail:** Razorpay and Stripe adapters in `internal/payment/` are fully structured and compiled, but cannot receive real bank webhooks on `http://127.0.0.1:8420`.
- **Remediation Plan:** Configure ngrok or a staging domain with HTTPS to run real end-to-end sandbox purchase tests with Razorpay test cards.

### Defect 3: Local SQLite Single-Node Concurrency
- **Status:** `VERIFIED` for local/single-server; `NOT IMPLEMENTED` for distributed clusters.
- **Detail:** SQLite WAL mode handles single-process concurrency reliably. High-scale horizontally scaled deployments will need migration to PostgreSQL (already implemented in `internal/store/postgres.go`).

---

## 2. Product Roadmap & Phasing

```
[Phase 1: Product Acceptance & Handover] (COMPLETED - Mission 005/006)
  +-- Managed AI Backend (No local bridges)
  +-- Auto/Manual Model Routing
  +-- Prepaid Wallet & Insufficient Balance Gating
  +-- Automatic First-Prompt Conversation Titling
  +-- Six-Person Team Operating Documentation

[Phase 2: Staging Launch & Payment Gateway Go-Live] (Next 30 Days)
  +-- Deploy Koda to managed staging environment (Linux VPS / Fly.io / GCP Cloud Run)
  +-- Bind Razorpay / Stripe sandbox webhook listeners
  +-- Verify live card purchases, credit grants, and receipt emails
  +-- Bind staging OpenAI / Anthropic / Gemini API keys

[Phase 3: Multi-User Collaboration & Enterprise Governance] (60-90 Days)
  +-- Organization accounts with shared project memory notes
  +-- Team credit pooling and per-member monthly limits
  +-- Migration of production persistence to PostgreSQL
  +-- Redis-backed distributed reservation locks
```
