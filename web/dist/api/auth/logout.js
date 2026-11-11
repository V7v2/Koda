export default function handler(req, res) {
  const returnTo = req.query.return_to || "/app";

  res.setHeader("Set-Cookie", [
    "koda_google_user=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure; HttpOnly",
    "koda_native_session=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure; HttpOnly",
    "koda_session=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure"
  ]);

  if (req.method === "POST") {
    return res.status(200).json({ ok: true, authenticated: false });
  }

  const sep = returnTo.includes("?") ? "&" : "?";
  res.writeHead(302, { Location: `${returnTo}${sep}auth=logged_out` });
  res.end();
}
