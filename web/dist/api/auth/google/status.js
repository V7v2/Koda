export default function handler(req, res) {
  let user = null;
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/koda_google_user=([^;]+)/);
  if (match) {
    try {
      user = JSON.parse(Buffer.from(match[1], "base64url").toString("utf-8"));
    } catch (_) {}
  }

  res.status(200).json({
    configured: true,
    clientId: "1083594424497-o42vrvhns79kugi0o2ro15mchp7cdo38.apps.googleusercontent.com",
    authenticated: !!user,
    user
  });
}
