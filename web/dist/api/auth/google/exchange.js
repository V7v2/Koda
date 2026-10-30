export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const code = req.method === "POST" ? (req.body?.code || req.query.code) : req.query.code;
  const host = req.headers["x-forwarded-host"] || req.headers.host || "dist-two-wine-73.vercel.app";
  const proto = req.headers["x-forwarded-proto"] || "https";
  const redirectUri = req.body?.redirect_uri || req.query.redirect_uri || `${proto}://${host}/auth/google/callback`;

  if (!code) {
    return res.status(400).json({ error: "missing_code" });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID || "1083594424497-o42vrvhns79kugi0o2ro15mchp7cdo38.apps.googleusercontent.com";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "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";

  try {
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code"
      })
    });
    const tokenData = await tokenResp.json();
    if (!tokenResp.ok || !tokenData.access_token) {
      return res.status(400).json({ error: tokenData.error_description || tokenData.error || "token_error" });
    }

    const userResp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const userInfo = await userResp.json();
    if (!userResp.ok || !userInfo.email) {
      return res.status(400).json({ error: "userinfo_failed" });
    }

    const identity = {
      sub: userInfo.sub || "",
      email: userInfo.email || "",
      email_verified: !!userInfo.email_verified,
      name: userInfo.name || (userInfo.email ? userInfo.email.split("@")[0] : "Google User"),
      given_name: userInfo.given_name || "",
      family_name: userInfo.family_name || "",
      picture: userInfo.picture || "",
      authenticated_at: new Date().toISOString()
    };

    return res.status(200).json({ ok: true, user: identity });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
