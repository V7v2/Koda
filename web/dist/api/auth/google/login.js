export default function handler(req, res) {
  const clientId = process.env.GOOGLE_CLIENT_ID || "1083594424497-o42vrvhns79kugi0o2ro15mchp7cdo38.apps.googleusercontent.com";
  const host = req.headers["x-forwarded-host"] || req.headers.host || "dist-two-wine-73.vercel.app";
  const proto = req.headers["x-forwarded-proto"] || "https";
  const redirectUri = `${proto}://${host}/auth/google/callback`;
  
  const returnTo = req.query.return_to || "/app.html";
  const statePayload = Buffer.from(JSON.stringify({ returnTo, ts: Date.now() })).toString("base64url");
  
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", statePayload);
  
  res.writeHead(302, { Location: authUrl.toString() });
  res.end();
}
