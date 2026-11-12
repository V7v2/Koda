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
    const session = verifySignedCookie(cookies[SESSION_COOKIE]);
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
    const stateToken = signPayload({ nonce, returnTo, exp: Date.now() + 10 * 60 * 1000 });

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

    const cookies = parseCookies(req);
    const cookieState = cookies[STATE_COOKIE] || "";
    const parsedState = verifySignedCookie(stateParam);
    if (!code || !stateParam || stateParam !== cookieState || !parsedState) {
      res.writeHead(302, { Location: "/login?error=invalid_oauth_state" });
      res.end();
      return;
    }

    const origin = getOrigin(req);
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenResp.ok) {
      res.writeHead(302, { Location: "/login?error=google_token_exchange_failed" });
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

    res.setHeader("Set-Cookie", [
      makeCookie(SESSION_COOKIE, sessionToken, SESSION_TTL_SECONDS),
      makeCookie(STATE_COOKIE, "", 0),
    ]);
    res.writeHead(302, { Location: safeReturnTo(parsedState.returnTo) });
    res.end();
    return;
  }

  res.status(404).json({ error: "Unknown auth action" });
}
