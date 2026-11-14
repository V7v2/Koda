# PRODUCTION BILLING & FINANCIAL INTEGRITY CHECKLIST

## 1. Commercial Accounting Principles
Koda's financial architecture enforces a strict separation between external customer fiat payments, internal prepaid credits, and external AI provider token consumption:

$$\text{Fiat Collection (Pluggable Payment Adapter)} \longrightarrow \text{Koda Internal Wallet (INR Micro-Paise)} \longrightarrow \text{Per-Turn Wholesale Pass-Through}$$

---

## 2. Integer Minor Unit Precision
- [x] **No Floating Point Money:** All fiat transactions are represented strictly in integer minor units (e.g. INR paise: ₹99.00 = `9900`).
- [x] **Credit Separation:** One credit is an internal platform utility unit, not a direct 1:1 fiat equivalent.
- [x] **Check Constraints:** PostgreSQL database schema enforces `chk_wallet_balance_non_negative`, `chk_wallet_reserved_non_negative`, and `chk_wallet_reserved_within_balance`.

---

## 3. Two-Phase Reservation & Settlement Lifecycle
- [x] **Pre-Dispatch Reservation:** Before dispatching an AI turn, Koda calculates the maximum expected token burn (e.g. 30 credits) and moves credits from `availableBalance` to `reservedBalance`.
- [x] **Insufficient Balance Block:** If `availableBalance < requiredReservation`, the request is immediately halted with HTTP `402 INSUFFICIENT_BALANCE`.
- [x] **Actual Settlement:** Upon stream completion, exact input and output tokens are tallied, actual credit cost is debited, and excess reservation is released.
- [x] **Crash-Safe Reconciliation:** If a stream drops unexpectedly, the background reconciler (`reconciler.RunPeriodic`) releases expired reservations after 15 minutes.

---

## 4. Production Payment Safeguards
- [x] **Hard-Disabled Simulation in Production:** `internal/config/config.go` guarantees `AllowSimulatedPayments()` returns `false` whenever `ENV=production`.
- [x] **Explicit Error on Simulation:** In production, any invocation of `/api/v1/payments/simulate/complete` is rejected with HTTP `403 SIMULATION_DISABLED`.
- [x] **Idempotent Webhook Processing:** Real gateway webhooks enforce unique transaction references on `payments` and `wallet_transactions` tables. Duplicate webhooks cannot double-credit accounts.
- [x] **HMAC Signature Verification:** Provider webhook endpoints (`POST /api/v1/payments/webhooks/{provider}`) enforce server-side adapter signature verification (`WebhookVerifier`) before crediting wallets.
