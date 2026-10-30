export default async function handler(req, res) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "dist-two-wine-73.vercel.app";
  const proto = req.headers["x-forwarded-proto"] || "https";
  const redirectUri = `${proto}://${host}/auth/google/callback`;

  const { code, state, error, error_description } = req.query;

  let returnTo = "/app.html";
  if (state) {
    try {
      const decoded = JSON.parse(Buffer.from(state, "base64url").toString("utf-8"));
      if (decoded.returnTo) returnTo = decoded.returnTo;
    } catch (_) {
      if (typeof state === "string" && (state.startsWith("/") || state.startsWith("http"))) {
        returnTo = state;
      }
    }
  }

  if (error) {
    const errDesc = error_description || error;
    const sep = returnTo.includes("?") ? "&" : "?";
    res.writeHead(302, { Location: `${returnTo}${sep}auth_error=${encodeURIComponent(errDesc)}` });
    return res.end();
  }

  if (!code) {
    const sep = returnTo.includes("?") ? "&" : "?";
    res.writeHead(302, { Location: `${returnTo}${sep}auth_error=missing_code` });
    return res.end();
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    console.error("Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET in environment");
    const sep = returnTo.includes("?") ? "&" : "?";
    res.writeHead(302, { Location: `${returnTo}${sep}auth_error=oauth_configuration_missing` });
    return res.end();
  }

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
      console.error("Token exchange failed:", tokenData);
      const sep = returnTo.includes("?") ? "&" : "?";
      res.writeHead(302, { Location: `${returnTo}${sep}auth_error=${encodeURIComponent(tokenData.error_description || tokenData.error || "token_exchange_failed")}` });
      return res.end();
    }

    const userResp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const userInfo = await userResp.json();
    if (!userResp.ok || !userInfo.email) {
      console.error("Userinfo fetch failed:", userInfo);
      const sep = returnTo.includes("?") ? "&" : "?";
      res.writeHead(302, { Location: `${returnTo}${sep}auth_error=userinfo_fetch_failed` });
      return res.end();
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

    const sessionPayload = Buffer.from(JSON.stringify(identity)).toString("base64url");

    res.setHeader("Set-Cookie", [
      `koda_google_user=${sessionPayload}; Path=/; Max-Age=2592000; SameSite=Lax; Secure; HttpOnly`
    ]);

    const sep = returnTo.includes("?") ? "&" : "?";
    res.writeHead(302, { Location: `${returnTo}${sep}auth=success&google_auth=${sessionPayload}` });
    res.end();
  } catch (err) {
    console.error("OAuth callback exception:", err);
    const sep = returnTo.includes("?") ? "&" : "?";
    res.writeHead(302, { Location: `${returnTo}${sep}auth_error=${encodeURIComponent(err.message)}` });
    res.end();
  }
}
