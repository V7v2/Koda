// Vercel Serverless Function: POST /api/chat
// Performs backend task-based model selection and streams completions via AiRouter / OpenAI-compatible gateways.
import { parseCookies, verifySignedCookie } from "./auth.js";

const MODELS = [
  { providerId: "claude", modelId: "claude-3-7-sonnet-latest", displayName: "Claude 3.7 Sonnet", coding: 98, research: 88, reasoning: 95, design: 96, inputCost: 3000, reliability: 0.99, context: 200000 },
  { providerId: "claude", modelId: "claude-3-5-sonnet-20241022", displayName: "Claude 3.5 Sonnet", coding: 95, research: 85, reasoning: 92, design: 94, inputCost: 3000, reliability: 0.99, context: 200000 },
  { providerId: "gemini", modelId: "gemini-2.0-flash", displayName: "Gemini 2.0 Flash", coding: 86, research: 90, reasoning: 87, design: 84, inputCost: 100, reliability: 0.99, context: 1048576 },
  { providerId: "gemini", modelId: "gemini-2.5-pro", displayName: "Gemini 2.5 Pro", coding: 94, research: 94, reasoning: 96, design: 90, inputCost: 1250, reliability: 0.98, context: 2097152 },
  { providerId: "chatgpt", modelId: "gpt-4o", displayName: "GPT-4o", coding: 92, research: 88, reasoning: 91, design: 88, inputCost: 2500, reliability: 0.98, context: 128000 },
  { providerId: "chatgpt", modelId: "gpt-4o-mini", displayName: "GPT-4o mini", coding: 82, research: 80, reasoning: 82, design: 78, inputCost: 150, reliability: 0.99, context: 128000 },
  { providerId: "chatgpt", modelId: "o3-mini", displayName: "o3-mini", coding: 91, research: 82, reasoning: 97, design: 75, inputCost: 1100, reliability: 0.98, context: 200000 },
  { providerId: "deepseek", modelId: "deepseek-chat", displayName: "DeepSeek V3", coding: 91, research: 85, reasoning: 89, design: 80, inputCost: 270, reliability: 0.97, context: 64000 },
  { providerId: "deepseek", modelId: "deepseek-reasoner", displayName: "DeepSeek R1", coding: 93, research: 86, reasoning: 96, design: 78, inputCost: 550, reliability: 0.96, context: 64000 },
  { providerId: "meta", modelId: "llama-3.1-8b-instant", displayName: "Meta Llama 3.1 8B", coding: 72, research: 70, reasoning: 72, design: 68, inputCost: 50, reliability: 0.99, context: 131072 },
];

function analyzeIntent(goal, contextCount = 0) {
  const lower = String(goal || "").trim().toLowerCase();
  if ((lower.includes("build") && (lower.includes("website") || lower.includes("app") || lower.includes("system"))) ||
      lower.includes("research and build") || lower.includes("audit and fix") || lower.includes("full stack") || lower.includes("end-to-end")) {
    return { intent: "complex_project", complexity: "high" };
  }
  if (lower.includes("code") || lower.includes("refactor") || lower.includes("debug") || lower.includes("function") ||
      lower.includes("golang") || lower.includes("python") || lower.includes("typescript") || lower.includes("javascript") ||
      lower.includes("sql") || lower.includes("api") || lower.includes("endpoint") || lower.includes("git") ||
      lower.includes("architecture") || lower.includes("react") || lower.includes("html") || lower.includes("css")) {
    const comp = (lower.includes("architecture") || lower.includes("distributed") || lower.includes("concurrency")) ? "high" : "medium";
    return { intent: "coding", complexity: comp };
  }
  if (lower.includes("search") || lower.includes("latest") || lower.includes("who is") || lower.includes("news") ||
      lower.includes("find information") || lower.includes("research") || lower.includes("today")) {
    return { intent: "research", complexity: "medium" };
  }
  if ((lower.includes("design") && (lower.includes("ui") || lower.includes("ux") || lower.includes("frontend") || lower.includes("layout"))) ||
      lower.includes("wireframe") || lower.includes("color scheme") || lower.includes("figma")) {
    return { intent: "design", complexity: "medium" };
  }
  if (lower.includes("calculate") || lower.includes("proof") || lower.includes("math") || lower.includes("formula") || lower.includes("equation")) {
    return { intent: "math_logic", complexity: "high" };
  }
  if (lower.includes("compare") || lower.includes("analyze") || lower.includes("evaluate") || lower.includes("pros and cons") || contextCount > 5) {
    return { intent: "analysis", complexity: "medium" };
  }
  return { intent: "general", complexity: lower.split(/\s+/).filter(Boolean).length < 15 ? "low" : "medium" };
}

function selectModel(intent, complexity, mode, manualProvider, manualModel, isAllowed) {
  if (mode === "manual" && manualProvider && manualModel) {
    return {
      selectedProvider: manualProvider,
      selectedModel: manualModel,
      reason: "User explicit manual selection honored.",
      taskIntent: intent,
      complexity,
    };
  }
  let best = null;
  let bestScore = -Infinity;
  for (const m of MODELS) {
    if (isAllowed && !isAllowed(m)) continue;
    let fit = 0;
    switch (intent) {
      case "coding": fit = m.coding * 3 + m.reasoning * 2; break;
      case "research": fit = m.research * 3 + m.reasoning; break;
      case "design": fit = m.design * 3 + m.coding * 2; break;
      case "math_logic": fit = m.reasoning * 3 + m.coding; break;
      case "analysis": fit = m.reasoning * 2 + m.research * 2; break;
      case "complex_project": fit = m.coding * 2 + m.reasoning * 2 + m.design; break;
      default:
        if (complexity === "low") {
          fit = 100 - Math.floor(m.inputCost / 100) + Math.floor(m.reliability * 20);
        } else {
          fit = m.reasoning * 2 + m.coding;
        }
    }
    if (complexity === "high" && m.context >= 200000) fit += 25;
    if (fit > bestScore) {
      bestScore = fit;
      best = m;
    }
  }
  if (!best) best = MODELS[0];
  return {
    selectedProvider: best.providerId,
    selectedModel: best.modelId,
    reason: `Autonomous Engine matched ${best.displayName} based on ${intent.toUpperCase()} intent (score ${bestScore}/100).`,
    taskIntent: intent,
    complexity,
  };
}

function normalizeBaseUrl(raw) {
  let u = String(raw || "").trim().replace(/\/+$/, "");
  u = u.replace(/\/chat\/completions$/, "").replace(/\/+$/, "");
  return u || "https://airouter.one/v1";
}

function resolveUpstreamModel(modelId, baseUrl) {
  const lowerBase = String(baseUrl || "").toLowerCase();
  if (lowerBase.includes("airouter.in")) {
    if (modelId.includes("/")) return modelId;
    const map = {
      "claude-3-7-sonnet-latest": "anthropic/claude-sonnet-4.6",
      "claude-3-5-sonnet-20241022": "anthropic/claude-sonnet-4.6",
      "gemini-2.5-pro": "google/gemini-3-flash",
      "gemini-2.0-flash": "google/gemini-3-flash",
      "gpt-4o": "openai/gpt-5",
      "gpt-4o-mini": "openai/gpt-5-mini",
      "o3-mini": "openai/o4-mini",
      "deepseek-chat": "deepseek/deepseek-v4-flash",
      "deepseek-reasoner": "openai/gpt-5.1-thinking",
      "llama-3.1-8b-instant": "openai/gpt-5-nano",
    };
    return map[modelId] || "openai/gpt-5-mini";
  }
  if (lowerBase.includes("openrouter.ai") && !modelId.includes("/")) {
    const low = modelId.toLowerCase();
    if (low.startsWith("gpt-") || low.startsWith("o1") || low.startsWith("o3") || low.startsWith("o4")) return "openai/" + modelId;
    if (low.startsWith("claude-")) return "anthropic/" + modelId;
    if (low.startsWith("gemini-")) return "google/" + modelId;
    if (low.startsWith("deepseek-")) return "deepseek/" + modelId;
    if (low.startsWith("grok-")) return "x-ai/" + modelId;
    if (low.startsWith("mistral-")) return "mistralai/" + modelId;
    if (low.startsWith("llama-")) return "meta-llama/" + modelId;
  }
  return modelId;
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ code: "METHOD_NOT_ALLOWED", error: "POST required" });
    return;
  }

  // Enforce Google OAuth session when Google OAuth is configured on Vercel
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    const cookies = parseCookies(req);
    const session = verifySignedCookie(cookies.koda_google_session);
    if (!session || !session.email) {
      res.status(401).json({ code: "UNAUTHORIZED", error: "Sign in with Google to use Koda." });
      return;
    }
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const prompt = String(body.prompt || "").trim();
  if (!prompt) {
    res.status(400).json({ code: "EMPTY_PROMPT", error: "Prompt cannot be empty" });
    return;
  }

  const apiKeys = body.apiKeys || {};
  const aiRouterRec = apiKeys.airouter || {};
  const routerKey = String(aiRouterRec.apiKey || process.env.AIROUTER_API_KEY || "").trim();
  const routerBaseUrl = routerKey.startsWith("sk-air-")
    ? "https://api.airouter.in/v1"
    : normalizeBaseUrl(aiRouterRec.baseUrl || process.env.AIROUTER_BASE_URL || "");

  const canon = (p) => (p === "chatgpt" ? "openai" : p === "claude" ? "anthropic" : p);
  const history = Array.isArray(body.messages) ? body.messages : [];
  const { intent, complexity } = analyzeIntent(prompt, history.length);
  const mode = String(body.mode || "auto").toLowerCase() === "manual" ? "manual" : "auto";
  const decision = selectModel(intent, complexity, mode, body.provider, body.model, (m) => {
    if (routerKey) return true;
    return !!apiKeys[canon(m.providerId)]?.apiKey;
  });

  // Determine which key/endpoint to use
  const canonProv = canon(decision.selectedProvider);

  let activeKey = "";
  let activeBaseUrl = "";
  if (apiKeys[canonProv]?.apiKey) {
    activeKey = String(apiKeys[canonProv].apiKey).trim();
    if (canonProv === "openai") activeBaseUrl = "https://api.openai.com/v1";
    else if (canonProv === "gemini") activeBaseUrl = "https://generativelanguage.googleapis.com/v1beta/openai";
    else if (canonProv === "deepseek") activeBaseUrl = "https://api.deepseek.com/v1";
    else if (canonProv === "grok") activeBaseUrl = "https://api.x.ai/v1";
    else if (canonProv === "mistral") activeBaseUrl = "https://api.mistral.ai/v1";
    else if (canonProv === "perplexity") activeBaseUrl = "https://api.perplexity.ai";
    else if (canonProv === "meta") activeBaseUrl = "https://api.groq.com/openai/v1";
  }
  if (!activeKey && routerKey) {
    activeKey = routerKey;
    activeBaseUrl = routerBaseUrl;
  }

  if (!activeKey) {
    res.status(503).json({
      code: "API_KEY_REQUIRED",
      error: "No API key is connected yet. Click API Keys in the sidebar to enter your AiRouter API key.",
    });
    return;
  }

  const msgs = [
    { role: "system", content: `You are Koda, an advanced autonomous multi-model AI assistant. Current Intent: ${intent}. Model Selected: ${decision.selectedModel}.` },
    ...history.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "") })),
    { role: "user", content: prompt },
  ];

  async function callUpstream(baseUrl) {
    const model = resolveUpstreamModel(decision.selectedModel, baseUrl);
    return fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${activeKey}`,
        "Content-Type": "application/json",
        "Accept": "text/event-stream",
      },
      body: JSON.stringify({ model, messages: msgs, stream: true }),
    });
  }

  let upstreamResp;
  try {
    upstreamResp = await callUpstream(activeBaseUrl);
    if (upstreamResp.status === 401 && activeBaseUrl === "https://airouter.one/v1") {
      for (const alt of ["https://api.airouter.io/v1", "https://openrouter.ai/api/v1"]) {
        const retryResp = await callUpstream(alt);
        if (retryResp.ok) {
          upstreamResp = retryResp;
          break;
        }
      }
    }
  } catch (err) {
    res.status(502).json({ code: "PROVIDER_EXECUTION_FAILED", error: `AiRouter connection error: ${err.message}` });
    return;
  }

  if (!upstreamResp.ok) {
    const errText = await upstreamResp.text().catch(() => "");
    res.status(502).json({
      code: "PROVIDER_EXECUTION_FAILED",
      error: `Upstream HTTP ${upstreamResp.status}: ${errText.slice(0, 400)}`,
    });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const reader = upstreamResp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullContent = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const parsed = JSON.parse(data);
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (delta) {
            fullContent += delta;
            res.write(`data: ${JSON.stringify({ delta })}\n\n`);
          }
        } catch (_) {}
      }
    }
  } catch (err) {
    res.write(`event: error\ndata: ${JSON.stringify({ error: err.message, code: "STREAM_ERROR" })}\n\n`);
    res.end();
    return;
  }

  res.write(`event: done\ndata: ${JSON.stringify({
    decision,
    model: decision.selectedModel,
    provider: decision.selectedProvider,
    routingMode: mode,
    usage: { InputTokens: 0, OutputTokens: 0, TotalTokens: 0, Reconciled: true },
  })}\n\n`);
  res.end();
}
