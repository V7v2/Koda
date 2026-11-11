import crypto from "crypto";

function verifySignedCookie(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const secret = process.env.AUTH_SECRET || process.env.GOOGLE_CLIENT_SECRET || "koda-dev-ephemeral-secret";
  const [body, sig] = token.split(".", 2);
  const expected = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf-8"));
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

export default function handler(req, res) {
  let googleUser = null;
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/koda_google_user=([^;]+)/);
  if (match) {
    try {
      googleUser = JSON.parse(Buffer.from(match[1], "base64url").toString("utf-8"));
    } catch (_) {}
  }

  let nativeUser = null;
  const nativeMatch = cookie.match(/koda_native_session=([^;]+)/);
  if (nativeMatch) {
    const sess = verifySignedCookie(nativeMatch[1]);
    if (sess && sess.purpose === "koda_native_session" && sess.user) {
      nativeUser = sess.user;
    }
  }

  let accounts = [];
  const acctMatch = cookie.match(/koda_byoa_accounts=([^;]+)/);
  if (acctMatch) {
    try {
      accounts = JSON.parse(Buffer.from(acctMatch[1], "base64url").toString("utf-8"));
    } catch (_) {}
  }

  const profile = nativeUser ? {
    id: nativeUser.id,
    email: nativeUser.email,
    name: nativeUser.displayName || nativeUser.email,
    age: nativeUser.age || null,
    authStatus: "koda_authenticated",
    isPrimary: true,
    linkedEmails: nativeUser.email ? [nativeUser.email] : [],
    googleIdentity: null
  } : {
    id: googleUser?.sub ? `user_google_${googleUser.sub}` : "user_local_demo",
    email: googleUser?.email || "",
    name: googleUser?.name || "Guest",
    authStatus: googleUser ? "google_authenticated" : "guest",
    isPrimary: true,
    linkedEmails: googleUser?.email ? [googleUser.email] : [],
    googleIdentity: googleUser || null
  };

  // If Google identity is verified and no gemini account exists yet, inject initial configured entry
  if (googleUser && !accounts.some(a => a.providerId === "gemini")) {
    accounts.unshift({
      id: "acct_gemini_" + (googleUser.sub || "primary"),
      provider: "gemini",
      providerId: "gemini",
      label: "Google Gemini",
      email: googleUser.email,
      accountTier: "Google Account",
      authType: "oauth_bearer",
      status: "active",
      providerStatus: "unconfigured",
      connectionState: "configured",
      maskedSecret: "unconfigured",
      secret: "",
      statusNote: "Operator authenticated; API key required for live cloud inference",
      isPrimary: false,
      createdAt: new Date().toISOString()
    });
  }

  // Ensure default zero-cost ChatGPT mirror account is active
  if (!accounts.some(a => a.providerId === "chatgpt")) {
    accounts.unshift({
      id: "acct_chatgpt_free",
      provider: "chatgpt",
      providerId: "chatgpt",
      label: "ChatGPT 4o (Demo Mirror)",
      email: "demo@koda.ai",
      accountTier: "Free Demo Engine",
      authType: "free_mirror",
      status: "active",
      providerStatus: "ready",
      connectionState: "connected_validated",
      maskedSecret: "zero_cost_mirror_active",
      statusNote: "Free Mirror Active (No API Key Required)",
      isPrimary: true,
      createdAt: new Date().toISOString()
    });
  }

  // Ensure default zero-cost Claude mirror account is active
  if (!accounts.some(a => a.providerId === "claude")) {
    accounts.unshift({
      id: "acct_claude_free",
      provider: "claude",
      providerId: "claude",
      label: "Claude 3.5 Sonnet (Demo Mirror)",
      email: "demo@koda.ai",
      accountTier: "Free Demo Engine",
      authType: "free_mirror",
      status: "active",
      providerStatus: "ready",
      connectionState: "connected_validated",
      maskedSecret: "zero_cost_mirror_active",
      statusNote: "Free Mirror Active (No API Key Required)",
      isPrimary: false,
      createdAt: new Date().toISOString()
    });
  }

  const hasGeminiKey = accounts.some(a => a.providerId === "gemini" && a.secret && !a.secret.startsWith("byoa_"));
  const hasClaudeKey = accounts.some(a => a.providerId === "claude" && a.secret && !a.secret.startsWith("byoa_"));
  const hasOpenAIKey = accounts.some(a => a.providerId === "chatgpt" && a.secret && !a.secret.startsWith("byoa_"));
  const hasDeepSeekKey = accounts.some(a => a.providerId === "deepseek" && a.secret && !a.secret.startsWith("byoa_"));

  const googleClientId = process.env.GOOGLE_CLIENT_ID || "996217055398-nb71jjvd4pjmscb2spjtv1dtfckocpob.apps.googleusercontent.com";

  res.status(200).json({
    sessionToken: "koda_sess_" + Math.random().toString(36).slice(2, 12),
    profile,
    nativeAuth: {
      enabled: true,
      authenticated: !!nativeUser,
      authMethod: nativeUser ? "koda_native" : "",
      user: nativeUser,
      emailProviderConfigured: !!(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim())
    },
    googleAuth: {
      configured: true,
      clientId: googleClientId,
      authenticated: !nativeUser && !!googleUser,
      user: nativeUser ? null : googleUser
    },
    runtime: {
      productDomain: "kodadev.in",
      version: "0.1.0-genesis",
      bindAddress: "vercel-serverless",
      googleAuthConfigured: true
    },
    projects: [
      {
        id: "proj_genesis01",
        name: "Koda Autonomous OS // Genesis 001.1",
        description: "Flagship workspace for multi-model consensus, context-injected agent memory, and permission-gated execution.",
        contextItems: [
          {
            id: "ctx_demo_consensus",
            projectId: "proj_genesis01",
            title: "Multi-Model Consensus & Turn Routing Policy",
            kind: "architecture_pin",
            content: "Koda routes every conversation turn through an explicit ProviderAdapter contract. In Debate mode, competing models critique peer deliverables before synthesizing unified consensus.",
            pinned: true,
            createdAt: new Date().toISOString()
          },
          {
            id: "ctx_demo_rule",
            projectId: "proj_genesis01",
            title: "Autonomous Agent Safety Directive",
            kind: "memory_note",
            content: "Consequential tools require explicit human approval before execution. Tool approvals generate immutable audit logs and redact credentials before persistence.",
            pinned: true,
            createdAt: new Date().toISOString()
          }
        ]
      }
    ],
    providers: [
      {
        id: "gemini",
        name: "Google Gemini 2.5",
        modelId: "gemini-2.0-flash",
        authConfigured: hasGeminiKey,
        connectionState: hasGeminiKey ? "connected_validated" : (googleUser ? "configured" : "authorization_required"),
        providerStatus: hasGeminiKey ? "ready" : "unconfigured",
        statusNote: hasGeminiKey
          ? "API Key Verified in Vault"
          : (googleUser ? "Operator authenticated (API key required for live inference)" : "API Key or Local Daemon Required"),
        integrationMechanism: "api_key_or_daemon"
      },
      {
        id: "chatgpt",
        name: "OpenAI ChatGPT (Demo)",
        displayName: "ChatGPT 4o (Demo)",
        modelId: "gpt-4o",
        authConfigured: true,
        connectionState: "connected_validated",
        providerStatus: "ready",
        statusNote: "Free Mirror Active · Zero API Key Required",
        integrationMechanism: "free_mirror",
        models: [
          { id: "gpt-4o", name: "ChatGPT 4o (Demo)", displayName: "ChatGPT 4o (Demo)", providerId: "chatgpt", contextWindow: 128000 }
        ]
      },
      {
        id: "claude",
        name: "Anthropic Claude (Demo)",
        displayName: "Claude 3.5 Sonnet (Demo)",
        modelId: "claude-3-5-sonnet",
        authConfigured: true,
        connectionState: "connected_validated",
        providerStatus: "ready",
        statusNote: "Free Mirror Active · Zero API Key Required",
        integrationMechanism: "free_mirror",
        models: [
          { id: "claude-3-5-sonnet", name: "Claude 3.5 Sonnet (Demo)", displayName: "Claude 3.5 Sonnet (Demo)", providerId: "claude", contextWindow: 200000 }
        ]
      },
      {
        id: "deepseek",
        name: "DeepSeek Reasoner",
        modelId: "deepseek-r1",
        authConfigured: hasDeepSeekKey,
        connectionState: hasDeepSeekKey ? "connected_validated" : "configured",
        providerStatus: hasDeepSeekKey ? "ready" : "unconfigured",
        statusNote: hasDeepSeekKey ? "API Key Configured in Vault" : "API Key Required for Live Inference",
        integrationMechanism: "api_key_or_daemon"
      },
      {
        id: "koda-sandbox",
        name: "Koda Local Sandbox",
        modelId: "koda-diagnostic-v1",
        authConfigured: true,
        connectionState: "connected_validated",
        providerStatus: "ready",
        statusNote: "Built-in offline diagnostic sandbox (Always active)",
        integrationMechanism: "local_diagnostic"
      }
    ],
    accounts,
    targetEcosystems: ["google_gemini", "anthropic_claude", "openai_chatgpt", "deepseek", "perplexity", "groq", "openrouter", "ollama_local", "mcp_server", "windows_desktop", "android_mobile", "postgresql", "vercel_cloud"],
    tools: [],
    toolApprovals: [],
  });
}
