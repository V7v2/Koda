export default function handler(req, res) {
  res.setHeader("Set-Cookie", [
    "koda_google_user=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure; HttpOnly",
    "koda_native_session=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure; HttpOnly",
    "koda_session=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax; Secure"
  ]);
  return res.status(200).json({ ok: true, authenticated: false });
}
