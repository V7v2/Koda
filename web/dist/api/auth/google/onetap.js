export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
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
