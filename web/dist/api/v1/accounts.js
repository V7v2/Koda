// Vercel Serverless Endpoint: /api/v1/accounts
// Manages AI Provider accounts, credentials, and verification state

const ALLOWED_PROVIDERS = [
  "gemini",
  "claude",
  "chatgpt",
  "deepseek",
  "perplexity",
  "grok",
  "meta",
  "mistral",
  "koda-sandbox"
];

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Koda-Session-Token");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  // Read existing accounts from cookie if available
  let accounts = [];
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/koda_byoa_accounts=([^;]+)/);
  if (match) {
    try {
      accounts = JSON.parse(Buffer.from(match[1], "base64url").toString("utf-8"));
    } catch (_) {}
  }

  // Read authenticated google user
  let googleUser = null;
  const gMatch = cookie.match(/koda_google_user=([^;]+)/);
  if (gMatch) {
    try {
      googleUser = JSON.parse(Buffer.from(gMatch[1], "base64url").toString("utf-8"));
    } catch (_) {}
  }

  const defaultEmail = googleUser?.email || "operator@koda.local";

  if (req.method === "GET") {
    // If Google user is present and no Gemini account exists yet, provide an initial configured entry
    if (googleUser && !accounts.some(a => a.providerId === "gemini")) {
      accounts.unshift({
        id: "acct_gemini_" + (googleUser.sub || "primary"),
        provider: "gemini",
        providerId: "gemini",
        label: "Google Gemini",
        email: googleUser.email,
        accountTier: "Google Workspace Operator",
        authType: "oauth_bearer",
        status: "active",
        providerStatus: "unconfigured",
        connectionState: "configured",
        maskedSecret: "unconfigured",
        secret: "",
        statusNote: "Operator authenticated; API key required for live cloud inference",
        isPrimary: true,
        createdAt: new Date().toISOString()
      });
    }
    return res.status(200).json(accounts);
  }

  if (req.method === "POST") {
    const body = req.body || {};
    const provId = (body.providerId || body.provider || "gemini").toLowerCase();

    // Server-side provider validation
    if (!ALLOWED_PROVIDERS.includes(provId)) {
      return res.status(400).json({
        ok: false,
        error: `Unsupported provider '${provId}'. Allowed: ${ALLOWED_PROVIDERS.join(", ")}`
      });
    }

    const label = body.label || `${provId.toUpperCase()} Account`;
    const email = googleUser?.email || body.email || defaultEmail;
    const tier = body.accountTier || "Standard Workspace Tier";
    const secret = (body.secret || "").trim();

    const hasRealSecret = secret.length > 0 && !secret.startsWith("byoa_");

    const newAcct = {
      id: "acct_" + provId + "_" + Date.now().toString(36),
      provider: provId,
      providerId: provId,
      label,
      email,
      accountTier: tier,
      authType: hasRealSecret ? "api_key" : "oauth_bearer",
      status: "active",
      providerStatus: hasRealSecret ? "ready" : (provId === "koda-sandbox" ? "ready" : "unconfigured"),
      connectionState: hasRealSecret ? "connected" : (provId === "koda-sandbox" ? "connected" : "configured"),
      maskedSecret: hasRealSecret
        ? (secret.length > 8 ? secret.slice(0, 4) + "..." + secret.slice(-4) : "••••••••")
        : "unconfigured",
      secret: hasRealSecret ? secret : "",
      isDefault: true,
      statusNote: hasRealSecret
        ? "API Key Configured in Vault"
        : (provId === "koda-sandbox"
            ? "Built-in Sovereign Diagnostic Sandbox"
            : "Configured (API Key required for live cloud inference)"),
      assignedCategory: body.assignedCategory || "general",
      priority: body.priority || 5,
      createdAt: new Date().toISOString()
    };

    // Replace previous entry for this provider and prepend new
    accounts = [newAcct, ...accounts.filter(a => a.providerId !== provId)];

    const payload = Buffer.from(JSON.stringify(accounts)).toString("base64url");
    res.setHeader("Set-Cookie", [
      `koda_byoa_accounts=${payload}; Path=/; Max-Age=2592000; SameSite=Lax; Secure; HttpOnly`
    ]);

    return res.status(200).json({ ok: true, account: newAcct });
  }

  if (req.method === "DELETE") {
    const id = req.query.id || req.body?.id;
    if (id) {
      accounts = accounts.filter(a => a.id !== id);
      const payload = Buffer.from(JSON.stringify(accounts)).toString("base64url");
      res.setHeader("Set-Cookie", [
        `koda_byoa_accounts=${payload}; Path=/; Max-Age=2592000; SameSite=Lax; Secure; HttpOnly`
      ]);
    }
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
