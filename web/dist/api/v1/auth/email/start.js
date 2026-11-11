import crypto from "crypto";

function getSecret() {
  return process.env.AUTH_SECRET || process.env.GOOGLE_CLIENT_SECRET || "koda-dev-ephemeral-secret";
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 320;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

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
            <p style="color:#777;font-size:12px;margin-top:18px;">This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.</p>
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
