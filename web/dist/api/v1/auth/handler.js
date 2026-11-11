import crypto from "crypto";

function getSecret() {
  return process.env.AUTH_SECRET || process.env.GOOGLE_CLIENT_SECRET || "koda-dev-ephemeral-secret";
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".", 2);
  const expected = crypto.createHmac("sha256", getSecret()).update(body).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 320;
}

async function handleEmailStart(req, res) {
  const rawEmail = String(req.body?.email || "").trim();
  const email = rawEmail.toLowerCase();
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = crypto.createHash("sha256").update(`${email}:${code}`).digest("hex");
  const challengeToken = signToken({
    purpose: "email_otp",
    email,
    codeHash,
    exp: Date.now() + 10 * 60 * 1000,
  });

  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (resendKey) {
    try {
      const fromAddr = (process.env.AUTH_EMAIL_FROM || "Koda <onboarding@resend.dev>").trim();
      const emailResp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [rawEmail],
          subject: `${code} is your Koda verification code`,
          html: `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:460px;margin:0 auto;padding:24px;color:#111;">
            <h2 style="margin:0 0 8px;">Check your inbox</h2>
            <p style="color:#555;margin:0 0 20px;">Enter this verification code to continue to Koda:</p>
            <div style="font-size:28px;font-weight:700;letter-spacing:6px;padding:14px 18px;background:#f4f4f5;border-radius:10px;text-align:center;font-family:monospace;">${code}</div>
            <p style="color:#777;font-size:12px;margin-top:18px;">This code expires in 10 minutes.</p>
          </div>`,
        }),
      });
      if (!emailResp.ok) {
        const errBody = await emailResp.text().catch(() => "");
        return res.status(502).json({ error: `Email delivery failed: ${errBody || emailResp.status}` });
      }
      return res.status(200).json({
        ok: true,
        email: rawEmail,
        emailSent: true,
        deliveryMode: "resend",
        challengeToken,
        expiresInSeconds: 600,
      });
    } catch (err) {
      return res.status(502).json({ error: `Email delivery error: ${err.message}` });
    }
  }

  return res.status(200).json({
    ok: true,
    email: rawEmail,
    emailSent: false,
    deliveryMode: "preview_unconfigured",
    devCode: code,
    challengeToken,
    expiresInSeconds: 600,
  });
}

function handleEmailVerify(req, res) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim();
  const challengeToken = String(req.body?.challengeToken || "").trim();

  if (!email || !code || !challengeToken) {
    return res.status(400).json({ error: "Email and 6-digit verification code are required." });
  }

  const challenge = verifyToken(challengeToken);
  if (!challenge || challenge.purpose !== "email_otp" || challenge.email !== email) {
    return res.status(400).json({ error: "Verification code expired or invalid. Please request a new one." });
  }

  const candidateHash = crypto.createHash("sha256").update(`${email}:${code}`).digest("hex");
  const a = Buffer.from(candidateHash);
  const b = Buffer.from(String(challenge.codeHash || ""));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Incorrect verification code. Please check and try again." });
  }

  const verificationProof = signToken({
    purpose: "email_verified_profile",
    email,
    exp: Date.now() + 15 * 60 * 1000,
  });

  return res.status(200).json({
    ok: true,
    verified: true,
    needsProfile: true,
    verificationProof,
  });
}

function handleEmailComplete(req, res) {
  const rawEmail = String(req.body?.email || "").trim();
  const email = rawEmail.toLowerCase();
  const verificationProof = String(req.body?.verificationProof || "").trim();
  const fullName = String(req.body?.fullName || "").trim();
  const ageNum = Number(req.body?.age);

  const proof = verifyToken(verificationProof);
  if (!proof || proof.purpose !== "email_verified_profile" || proof.email !== email) {
    return res.status(401).json({ error: "Email verification expired. Please verify your email again." });
  }
  if (!fullName || fullName.length < 2) {
    return res.status(400).json({ error: "Please enter your full name." });
  }
  if (!Number.isInteger(ageNum) || ageNum < 13 || ageNum > 120) {
    return res.status(400).json({ error: "Please enter a valid age (13–120)." });
  }

  const user = {
    id: "usr_" + crypto.createHash("sha256").update(email).digest("hex").slice(0, 16),
    email: rawEmail,
    emailVerified: true,
    displayName: fullName,
    age: ageNum,
    status: "active",
    createdAt: new Date().toISOString(),
  };

  const sessionToken = signToken({
    purpose: "koda_native_session",
    user,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
  });

  res.setHeader("Set-Cookie", [
    `koda_native_session=${sessionToken}; Path=/; Max-Age=2592000; SameSite=Lax; Secure; HttpOnly`,
    "koda_google_user=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure; HttpOnly",
  ]);

  return res.status(200).json({
    ok: true,
    authenticated: true,
    authMethod: "koda_native",
    user,
    sessionToken,
  });
}

async function handleGoogleOneTap(req, res) {
  const credential = req.body?.credential;
  if (!credential || typeof credential !== "string") {
    return res.status(400).json({ error: "Missing Google ID token credential" });
  }
  const expectedClientId = process.env.GOOGLE_CLIENT_ID || "996217055398-nb71jjvd4pjmscb2spjtv1dtfckocpob.apps.googleusercontent.com";

  try {
    const verifyResp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    const tokenInfo = await verifyResp.json();
    if (!verifyResp.ok || !tokenInfo.email) {
      return res.status(401).json({ error: tokenInfo.error_description || "Invalid Google credential" });
    }
    if (tokenInfo.aud && tokenInfo.aud !== expectedClientId) {
      return res.status(401).json({ error: "Google credential audience mismatch" });
    }
    if (tokenInfo.email_verified !== "true" && tokenInfo.email_verified !== true) {
      return res.status(401).json({ error: "Google email address is not verified" });
    }

    const identity = {
      sub: tokenInfo.sub || "",
      email: tokenInfo.email || "",
      email_verified: true,
      name: tokenInfo.name || (tokenInfo.email ? tokenInfo.email.split("@")[0] : "Google User"),
      given_name: tokenInfo.given_name || "",
      family_name: tokenInfo.family_name || "",
      picture: tokenInfo.picture || "",
      authenticated_at: new Date().toISOString()
    };

    const sessionPayload = Buffer.from(JSON.stringify(identity)).toString("base64url");
    res.setHeader("Set-Cookie", [
      `koda_google_user=${sessionPayload}; Path=/; Max-Age=2592000; SameSite=Lax; Secure; HttpOnly`
    ]);
    return res.status(200).json({ ok: true, user: identity });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Google One-Tap verification failed" });
  }
}

function handleLogout(req, res) {
  res.setHeader("Set-Cookie", [
    "koda_google_user=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure; HttpOnly",
    "koda_native_session=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure; HttpOnly",
    "koda_session=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure"
  ]);
  return res.status(200).json({ ok: true, authenticated: false });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const action = String(req.query?.action || "");
  switch (action) {
    case "email-start":
      return handleEmailStart(req, res);
    case "email-verify":
      return handleEmailVerify(req, res);
    case "email-complete":
      return handleEmailComplete(req, res);
    case "google-onetap":
      return handleGoogleOneTap(req, res);
    case "logout":
      return handleLogout(req, res);
    default:
      return res.status(404).json({ error: "Unknown auth action" });
  }
}
