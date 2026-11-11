export default function handler(req, res) {
  let user = null;
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/koda_google_user=([^;]+)/);
  if (match) {
    try {
      user = JSON.parse(Buffer.from(match[1], "base64url").toString("utf-8"));
    } catch (_) {}
  }

  const clientId = process.env.GOOGLE_CLIENT_ID || "996217055398-nb71jjvd4pjmscb2spjtv1dtfckocpob.apps.googleusercontent.com";

  res.status(200).json({
    configured: true,
    clientId,
    authenticated: !!user,
    user
  });
}
