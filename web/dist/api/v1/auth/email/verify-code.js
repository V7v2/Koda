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
