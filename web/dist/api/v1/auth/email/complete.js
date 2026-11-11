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

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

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
