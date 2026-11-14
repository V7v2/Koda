# PRODUCTION DEPLOYMENT RUNBOOK
## Step-by-Step Production Launch Guide

---

## Part 1: Vercel Frontend Deployment

### Prerequisites
- Vercel CLI installed (`npx vercel`).
- Vercel project linked (`koda`).

### Deployment Steps
```bash
# 1. Verify vercel.json contains outputDirectory: "web/dist"
cat vercel.json

# 2. Deploy to production
npx vercel --prod --yes
```

### Verification
1. Open `https://koda-genesis.vercel.app/`.
2. Confirm the landing page renders with hero title: *"Your AI forgets. Koda keeps the notes."*
3. Click **Try Koda &rarr;** and confirm it routes to `/app.html` without returning 404.
4. Verify browser console has zero network asset errors for CSS and JS bundles.

---

## Part 2: Railway Go Backend Deployment

### Prerequisites
- Railway CLI installed (`npm i -g @railway/cli`) or Railway Web Dashboard.
- GitHub repository access.

### Deployment Steps via Railway CLI
```bash
# 1. Login to Railway
railway login

# 2. Initialize project or link existing project
railway link

# 3. Add PostgreSQL Database Service
railway add -d postgres

# 4. Set Production Environment Variables
railway variables --set "ENV=production"
railway variables --set "KODA_HOST=0.0.0.0"
railway variables --set "ALLOWED_HOSTS=koda-genesis.vercel.app,kodadev.in"
railway variables --set "KODA_OPERATOR_TOKEN=$(openssl rand -hex 24)"
railway variables --set "OPENAI_API_KEY=sk-..."
railway variables --set "ANTHROPIC_API_KEY=sk-ant-..."
railway variables --set "GEMINI_API_KEY=AIza..."

# 5. Deploy container using Dockerfile & railway.json
railway up
```

---

## Part 3: Database Migration Execution
`railway.json` configures Railway's pre-deploy hook (`"preDeployCommand": ["/app/koda -migrate"]`) so embedded migrations `001`–`009` run under a PostgreSQL advisory lock before new containers boot:

```bash
# Manual pre-deploy migration verification (against isolated target database)
DATABASE_URL="$STAGING_DATABASE_URL" /app/koda -migrate
```

---

## Part 4: Post-Deployment Smoke Verification
```bash
# Test Liveness Probe
curl -fsS https://<your-railway-domain>/healthz
# Expected: HTTP 200 OK {"status":"ok", ...}

# Test Readiness Probe (verifies DB ping + shutdown state)
curl -fsS https://<your-railway-domain>/readyz
# Expected: HTTP 200 OK {"status":"ready","database":true,"storage":"postgresql"}

# Test System Bootstrap (unauthenticated hosted calls must redact secrets & sessionToken)
curl -fsS https://<your-railway-domain>/api/v1/bootstrap
# Expected: HTTP 200 OK with "sessionToken": "", "profile": null, "wallet": null
```
