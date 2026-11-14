// Vercel Serverless Function: Google OAuth 2.0 (Login, Callback, Status, Logout)
import crypto from "node:crypto";

const SESSION_COOKIE = "koda_google_session";
const STATE_COOKIE = "koda_oauth_state";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

function getSecret() {
  return process.env.AUTH_SECRET || process.env.KODA_SESSION_SECRET || "koda-vercel-fallback-secret";
}

function b64url(buf) {
  return Buffer.from(buf).toString("base64url");
}

function signPayload(obj) {
  const data = b64url(JSON.stringify(obj));
  const sig = crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
  return `${data}.${sig}`;
}

export function verifySignedCookie(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [data, sig] = token.split(".", 2);
  const expected = crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function getOrigin(req) {
  const proto = (req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
  const host = (req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  return `${proto}://${host}`;
}

function makeCookie(name, value, maxAgeSeconds) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Secure",
  ];
  if (typeof maxAgeSeconds === "number") {
    parts.push(`Max-Age=${maxAgeSeconds}`);
  }
  return parts.join("; ");
}

function makeClientCookie(name, value, maxAgeSeconds) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "SameSite=Lax",
    "Secure",
  ];
  if (typeof maxAgeSeconds === "number") {
    parts.push(`Max-Age=${maxAgeSeconds}`);
  }
  return parts.join("; ");
}

function safeReturnTo(raw) {
  const s = String(raw || "/app").trim();
  if (!s.startsWith("/") || s.startsWith("//") || s.startsWith("/\\")) return "/app";
  return s;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const url = new URL(req.url, getOrigin(req));
  const action = (req.query?.action || url.searchParams.get("action") || "").toLowerCase();

  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  const configured = !!(clientId && clientSecret);

  if (action === "status") {
    const cookies = parseCookies(req);
    const session = verifySignedCookie(cookies[SESSION_COOKIE]) || verifySignedCookie(req.headers["x-koda-session-token"]);
    if (!session || !session.email) {
      res.status(200).json({ configured, authenticated: false, user: null });
      return;
    }
    res.status(200).json({
      configured,
      authenticated: true,
      user: {
        id: session.sub || session.email,
        email: session.email,
        name: session.name || session.email,
        picture: session.picture || "",
      },
    });
    return;
  }

  if (action === "logout") {
    res.setHeader("Set-Cookie", [
      makeCookie(SESSION_COOKIE, "", 0),
      makeClientCookie("koda_google_user", "", 0),
      makeCookie(STATE_COOKIE, "", 0),
    ]);
    if (req.method === "POST") {
      res.status(200).json({ ok: true });
      return;
    }
    res.writeHead(302, { Location: "/login" });
    res.end();
    return;
  }

  if (action === "login") {
    if (!configured) {
      res.status(503).json({ code: "GOOGLE_OAUTH_UNCONFIGURED", error: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured" });
      return;
    }
    const origin = getOrigin(req);
    const returnTo = safeReturnTo(req.query?.return_to || url.searchParams.get("return_to") || "/app");
    const nonce = crypto.randomBytes(16).toString("hex");
    const stateToken = signPayload({ nonce, returnTo, origin, exp: Date.now() + 10 * 60 * 1000 });

    res.setHeader("Set-Cookie", makeCookie(STATE_COOKIE, stateToken, 600));
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", `${origin}/auth/google/callback`);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("state", stateToken);
    authUrl.searchParams.set("prompt", "select_account");

    res.writeHead(302, { Location: authUrl.toString() });
    res.end();
    return;
  }

  if (action === "callback") {
    if (!configured) {
      res.status(503).send("Google OAuth is not configured.");
      return;
    }
    const code = url.searchParams.get("code") || "";
    const stateParam = url.searchParams.get("state") || "";
    const errParam = url.searchParams.get("error") || "";
    if (errParam) {
      res.writeHead(302, { Location: `/login?error=${encodeURIComponent(errParam)}` });
      res.end();
      return;
    }

    const parsedState = verifySignedCookie(stateParam);
    if (!code || !stateParam || !parsedState) {
      res.writeHead(302, { Location: "/login?error=invalid_oauth_state" });
      res.end();
      return;
    }

    const origin = getOrigin(req);
    const redirectOrigin = parsedState.origin || origin;
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${redirectOrigin}/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenResp.ok) {
      const errBody = await tokenResp.text().catch(() => "");
      res.writeHead(302, { Location: `/login?error=google_token_exchange_failed&details=${encodeURIComponent(errBody.slice(0, 100))}` });
      res.end();
      return;
    }

    const tokenData = await tokenResp.json();
    const userInfoResp = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userInfoResp.ok) {
      res.writeHead(302, { Location: "/login?error=google_userinfo_failed" });
      res.end();
      return;
    }

    const userInfo = await userInfoResp.json();
    if (!userInfo.email) {
      res.writeHead(302, { Location: "/login?error=google_email_missing" });
      res.end();
      return;
    }

    const sessionToken = signPayload({
      sub: userInfo.sub || userInfo.email,
      email: userInfo.email,
      name: userInfo.name || userInfo.email,
      picture: userInfo.picture || "",
      exp: Date.now() + SESSION_TTL_SECONDS * 1000,
    });

    const clientUser = JSON.stringify({
      id: userInfo.sub || userInfo.email,
      email: userInfo.email,
      name: userInfo.name || userInfo.email,
      picture: userInfo.picture || "",
    });

    res.setHeader("Set-Cookie", [
      makeCookie(SESSION_COOKIE, sessionToken, SESSION_TTL_SECONDS),
      makeClientCookie("koda_google_user", clientUser, SESSION_TTL_SECONDS),
      makeCookie(STATE_COOKIE, "", 0),
    ]);
    const returnTarget = safeReturnTo(parsedState.returnTo);
    res.writeHead(302, { Location: returnTarget });
    res.end();
    return;
  }

  if (action === "detect-key") {
    if (req.method !== "POST") {
      res.status(405).json({ ok: false, error: "POST required" });
      return;
    }
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const apiKey = String(body.apiKey || "").trim();
    const customBase = String(body.baseUrl || "").trim().replace(/\/+$/, "").replace(/\/chat\/completions$/, "").replace(/\/+$/, "");
    if (!apiKey) {
      res.status(400).json({ ok: false, error: "API key cannot be empty." });
      return;
    }

    async function probeOpenAI(baseUrl, providerId, label) {
      try {
        const r = await fetch(`${baseUrl}/models`, {
          method: "GET",
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(4000),
        });
        if (r.ok) return { ok: true, providerId, baseUrl, label };
        return { ok: false, status: r.status };
      } catch {
        return { ok: false, status: 0 };
      }
    }

    if (customBase) {
      const result = await probeOpenAI(customBase, "airouter", `Custom (${new URL(customBase).host})`);
      if (result.ok) {
        res.status(200).json(result);
        return;
      }
      res.status(400).json({ ok: false, error: `Key was rejected by ${customBase} (HTTP ${result.status || "unreachable"}).` });
      return;
    }

    if (apiKey.startsWith("sk-air-")) {
      res.status(200).json({ ok: true, providerId: "airouter", baseUrl: "https://api.airouter.in/v1", label: "AiRouter (airouter.in)" });
      return;
    }
    if (apiKey.startsWith("sk-or-")) {
      const r = await probeOpenAI("https://openrouter.ai/api/v1", "airouter", "OpenRouter");
      if (r.ok) { res.status(200).json(r); return; }
      res.status(400).json({ ok: false, error: "OpenRouter rejected this API key." });
      return;
    }
    if (apiKey.startsWith("sk-ant-")) {
      try {
        const r = await fetch("https://api.anthropic.com/v1/models", {
          headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
          signal: AbortSignal.timeout(4000),
        });
        if (r.ok) { res.status(200).json({ ok: true, providerId: "anthropic", baseUrl: "https://api.anthropic.com/v1", label: "Anthropic Claude" }); return; }
      } catch {}
      res.status(400).json({ ok: false, error: "Anthropic rejected this API key." });
      return;
    }
    if (apiKey.startsWith("AIza")) {
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, {
          signal: AbortSignal.timeout(4000),
        });
        if (r.ok) { res.status(200).json({ ok: true, providerId: "gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta", label: "Google Gemini" }); return; }
      } catch {}
      res.status(400).json({ ok: false, error: "Google Gemini rejected this API key." });
      return;
    }
    if (apiKey.startsWith("gsk_")) {
      const r = await probeOpenAI("https://api.groq.com/openai/v1", "meta", "Groq (Llama)");
      if (r.ok) { res.status(200).json(r); return; }
      res.status(400).json({ ok: false, error: "Groq rejected this API key." });
      return;
    }
    if (apiKey.startsWith("xai-")) {
      const r = await probeOpenAI("https://api.x.ai/v1", "grok", "xAI Grok");
      if (r.ok) { res.status(200).json(r); return; }
      res.status(400).json({ ok: false, error: "xAI Grok rejected this API key." });
      return;
    }
    if (apiKey.startsWith("pplx-")) {
      res.status(200).json({ ok: true, providerId: "perplexity", baseUrl: "https://api.perplexity.ai", label: "Perplexity" });
      return;
    }

    // Generic sk-... key: probe AiRouter, OpenRouter, OpenAI, and DeepSeek in parallel
    const candidates = [
      ["https://airouter.one/v1", "airouter", "AiRouter (airouter.one)"],
      ["https://api.airouter.io/v1", "airouter", "AiRouter (api.airouter.io)"],
      ["https://openrouter.ai/api/v1", "airouter", "OpenRouter"],
      ["https://api.openai.com/v1", "openai", "OpenAI"],
      ["https://api.deepseek.com/v1", "deepseek", "DeepSeek"],
    ];
    const results = await Promise.all(candidates.map(([u, p, l]) => probeOpenAI(u, p, l)));
    const hit = results.find(r => r.ok);
    if (hit) {
      res.status(200).json(hit);
      return;
    }
    res.status(400).json({
      ok: false,
      error: "Invalid API key: rejected by AiRouter, OpenRouter, OpenAI, and DeepSeek. Check your key or expand Advanced Base URL.",
    });
    return;
  }

  res.status(404).json({ error: "Unknown auth action" });
}
