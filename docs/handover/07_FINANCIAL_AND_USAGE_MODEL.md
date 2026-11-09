# 07 — FINANCIAL AND USAGE MODEL

## 1. The Core Commercial Concept
Koda operates a **prepaid customer wallet** model:

$$\text{Customer Fiat Top-Up} \longrightarrow \text{Koda Internal Credits} \longrightarrow \text{Per-Turn AI Usage Deductions}$$

This decouples variable external AI infrastructure expenses from customer billing:
- **Predictable Customer Spend:** Users pre-purchase credit packs. They cannot incur unbounded debt or surprise end-of-month cloud bills.
- **Provider Cost Protection:** Koda reservations prevent runaway loops from burning cloud tokens without funded reserves.

---

## 2. Distinction Between Three Core Accounting Domains
1. **External Fiat Payment:**
   - Real money collected via payment processors (Razorpay, Stripe) denominated in integer minor units (e.g., INR paise, USD cents).
2. **Koda Internal Credit Ledger:**
   - Platform credits allocated to the user's account wallet. (e.g. ₹99.00 = 1,000 credits).
   - Credits represent platform computational purchasing power, NOT 1:1 fiat equivalence.
3. **External Provider Cost:**
   - Raw USD token costs billed to Koda by OpenAI, Anthropic, or Google.
   - Koda's credit pricing covers provider costs plus platform margin, persistent storage, and infrastructure overhead.

---

## 3. Credit Packages & Pricing Catalog

The billing engine (`internal/billing/models.go`) recognizes three standard credit tiers:

| Package Identifier | Public Name | Fiat Price (Minor Units) | Standard Currency | Credits Granted | Effective Rate (Per 100 Credits) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `starter_1000` / `pkg_starter` | Starter Pack | 9,900 (₹99.00) | `INR` | 1,000 | ₹9.90 |
| `pro_5000` / `pkg_builder` | Builder Pack | 45,000 (₹450.00) | `INR` | 5,000 | ₹9.00 |
| `team_20000` / `pkg_pro` | Pro / Team Pack | 160,000 (₹1,600.00)| `INR` | 20,000 | ₹8.00 |

---

## 4. Model Consumption Rates (Pricing Matrix)
Credit burn is computed based on model tier and input/output token volume (`internal/billing/pricing.go`):

| Model Tier / Adapter | Base Cost per Turn | Cost per 1K Input Tokens | Cost per 1K Output Tokens | Minimum Reservation |
| :--- | :---: | :---: | :---: | :---: |
| **OpenAI GPT-4o** | 2 credits | 3 credits | 12 credits | 30 credits |
| **Anthropic Claude 3.5 Sonnet** | 2 credits | 3 credits | 15 credits | 30 credits |
| **Google Gemini 2.0 Flash** | 1 credit | 1 credit | 4 credits | 15 credits |
| **Koda Diagnostic Sandbox** | 0 credits | 0 credits | 0 credits | 0 credits |

*Formula:*
$$\text{Burn} = \text{BaseCost} + \lceil(\text{InputTokens} \times \text{InputRate}) / 1000\rceil + \lceil(\text{OutputTokens} \times \text{OutputRate}) / 1000\rceil$$

---

## 5. Wallet Lifecycle: Reservation, Settlement & Reconciliation

```
[User Dispatches Prompt]
          |
          v
[Pre-Flight Check] -----> Is availableBalance >= reservation?
          |               NO  -> Return HTTP 402 Insufficient Balance
          v YES
[ReserveCredits()]
- reservedBalance += 30
- availableBalance -= 30
- Status: RESERVED
          |
          v
[Stream Model Turn] ----> SSE chunks delivered in real time
          |
          +-------------> Turn completed: Token count calculated (e.g. 18 credits)
          |
          v
[SettleReservation()]
- balance -= 18
- reservedBalance -= 30
- availableBalance += (30 - 18) = +12
- Status: SETTLED (Ledger debit logged with tx_deb_...)
```

### Edge Cases & Failure Handling:
- **Network Drop / Aborted Turn:** If the connection drops during streaming, the server triggers `ReleaseReservation()`, returning all 30 held credits to `availableBalance`.
- **Stream Error / Provider Timeout:** If an unrecoverable provider fault occurs, the reservation is released in full.
- **Uncertain Outcome:** If the turn partially completed before crashing, the server reconciles by debiting only the observed generated tokens and unlocking the surplus.

---

## 6. Simulated vs. Real Payment Implementation Status

- **Simulated Payment Gateway (`SIMULATED`):**
  - Fully implemented and verified locally via `/api/v1/payments/simulate/complete`.
  - Intended exclusively for development, staging, and demo environments.
- **Production Payment Gateways (`IMPLEMENTED NOT VERIFIED`):**
  - Adapters for Razorpay and Stripe exist in `internal/payment/`.
  - Include signature validation, order generation, and currency handling.
  - Require live merchant keys, webhook signing secrets, and public SSL endpoints before accepting production payments.
