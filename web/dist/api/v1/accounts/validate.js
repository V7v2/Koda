// Vercel Serverless Endpoint: /api/v1/accounts/validate
// Performs genuine upstream verification of provider credentials

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Koda-Session-Token");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const body = req.body || {};
  const provId = (body.providerId || body.provider || "").toLowerCase();
  let secret = (body.secret || "").trim();

  // If secret not provided in body, check existing accounts cookie for this account ID
  if (!secret) {
    const cookie = req.headers.cookie || "";
    const match = cookie.match(/koda_byoa_accounts=([^;]+)/);
    if (match) {
      try {
        const accounts = JSON.parse(Buffer.from(match[1], "base64url").toString("utf-8"));
        const target = accounts.find(a => a.id === body.id || a.providerId === provId);
        if (target && target.secret) secret = target.secret;
      } catch (_) {}
    }
  }

  if (provId === "koda-sandbox") {
    return res.status(200).json({
      valid: true,
      error: null,
      statusNote: "Built-in Sovereign Diagnostic Sandbox active (Zero cloud dependencies)"
    });
  }

  if (!secret || secret.startsWith("byoa_")) {
    return res.status(200).json({
      valid: false,
      error: "No developer API key configured. Live cloud inference requires an authentic upstream API key.",
      statusNote: "API Key Required for Live Inference"
    });
  }

  try {
    if (provId === "gemini") {
      const upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(secret)}`
      );
      if (upstream.ok) {
        return res.status(200).json({
          valid: true,
          error: null,
          statusNote: "Google Gemini API key verified with upstream"
        });
      }
      return res.status(200).json({
        valid: false,
        error: `Google API rejected key (HTTP ${upstream.status})`,
        statusNote: "Invalid Google Gemini API key"
      });
    }

    if (provId === "chatgpt" || provId === "openai") {
      const upstream = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${secret}` }
      });
      if (upstream.ok) {
        return res.status(200).json({
          valid: true,
          error: null,
          statusNote: "OpenAI API key verified with upstream"
        });
      }
      return res.status(200).json({
        valid: false,
        error: `OpenAI API rejected key (HTTP ${upstream.status})`,
        statusNote: "Invalid OpenAI API key"
      });
    }

    if (provId === "claude") {
      const upstream = await fetch("https://api.anthropic.com/v1/models", {
        headers: {
          "x-api-key": secret,
          "anthropic-version": "2023-06-01"
        }
      });
      if (upstream.ok) {
        return res.status(200).json({
          valid: true,
          error: null,
          statusNote: "Anthropic Claude API key verified with upstream"
        });
      }
      return res.status(200).json({
        valid: false,
        error: `Anthropic API rejected key (HTTP ${upstream.status})`,
        statusNote: "Invalid Anthropic Claude API key"
      });
    }

    if (provId === "deepseek") {
      const upstream = await fetch("https://api.deepseek.com/models", {
        headers: { Authorization: `Bearer ${secret}` }
      });
      if (upstream.ok) {
        return res.status(200).json({
          valid: true,
          error: null,
          statusNote: "DeepSeek API key verified with upstream"
        });
      }
      return res.status(200).json({
        valid: false,
        error: `DeepSeek API rejected key (HTTP ${upstream.status})`,
        statusNote: "Invalid DeepSeek API key"
      });
    }

    // Default fallback for other providers
    return res.status(200).json({
      valid: secret.length > 10,
      error: secret.length > 10 ? null : "Key too short",
      statusNote: "Key format checked"
    });
  } catch (err) {
    return res.status(200).json({
      valid: false,
      error: `Validation network error: ${err.message}`,
      statusNote: "Validation request timed out or network error"
    });
  }
}
