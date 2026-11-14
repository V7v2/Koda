# ARCHITECTURE DECISION RECORD (ADR 001)
## Production Platform Deployment Architecture: Vercel + Railway + Managed PostgreSQL

**Status:** APPROVED  
**Date:** 2026-11-09  
**Decision Makers:** Founder / Operating Team  

---

## 1. Context & Problem Statement
Koda requires a production deployment architecture that fulfills two core requirements:
1. Fast, highly available global static asset distribution with responsive modern UI and cinematic scrollytelling.
2. A high-performance, long-lived server-side execution environment capable of persistent Server-Sent Events (SSE) streaming, stateful context injection, atomic wallet ledger reservations, and PostgreSQL ACID storage.

The initial deployment had Vercel hosting static frontend files without setting `outputDirectory: "web/dist"`, leading to root 404s and a missing backend. Running the persistent Go runtime with long-lived streaming connections and persistent database connections on serverless platforms alone is constrained by execution timeouts and cold starts.

---

## 2. Considered Architecture Options

### Option A: Monolithic Serverless (Vercel Functions Only)
- *Pros:* Single hosting platform.
- *Cons:* Go binary would need translation to fragmented Node/Go serverless handlers; Serverless functions cannot maintain long-lived memory locks or background reservation reconcilers (`reconciler.RunPeriodic`); execution timeouts disrupt long multi-turn model streams.
- *Verdict:* REJECTED.

### Option B: Decoupled Edge Frontend + Containerized Go Backend (Recommended)
- **Frontend Layer:** Vercel serving `web/dist` via global edge CDN (`outputDirectory: "web/dist"`).
- **Backend Layer:** Railway hosting the compiled Go container (`cmd/koda`) via multi-stage Docker build.
- **Database Layer:** Managed PostgreSQL provisioned on Railway (`DATABASE_URL`).
- **Communication:** Edge HTTPS and SSE streaming via reverse proxy rewrite or direct CORS-authorized API calls.
- *Pros:*
  - Leverages Vercel's global CDN for sub-50ms static delivery.
  - Leverages Railway's persistent container runtime: zero cold starts, unrestricted streaming durations, native background reconciliation loops, and native PostgreSQL linking.
  - Cost-effective for early-stage production (<$10/month initial tier).
  - Clean separation of concerns with least-privilege security boundaries.
- *Verdict:* APPROVED.

---

## 3. Decision & Technical Specification

```
                    PUBLIC INTERNET
                           |
                           v
                 Vercel: Koda Frontend
               (koda-genesis.vercel.app)
                           |
                       HTTPS API
                           |
                           v
                 Railway: Go Backend
               (koda-api.up.railway.app)
                           |
               +-----------+-----------+
               |                       |
               v                       v
          PostgreSQL             AI Providers
          Persistent DB          (OpenAI / Claude / Gemini)
         (Railway DB)                  |
               |                       v
               v               Managed Server-Side
       Koda Wallet / Accounts   Zero Client Keys
```

### Verification Matrix for Railway:
1. **Container Port Binding:** The Go server respects `$PORT` and binds to `0.0.0.0` automatically.
2. **SSE Streaming:** Railway's HTTP reverse proxy supports chunked transfer encoding and HTTP/2 streaming without buffered timeouts.
3. **Database Connectivity:** Native internal private networking (`roundhouse.proxy.rlwy.net` or internal Docker DNS) ensures low latency (<2ms) to PostgreSQL.
4. **Health Checks:** Native platform polling of `/healthz` and `/readyz` every 30 seconds.
