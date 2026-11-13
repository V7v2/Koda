// Vercel Serverless Function: POST /api/chat
// Performs backend task-based model selection and streams completions via AiRouter / OpenAI-compatible gateways.
import { parseCookies, verifySignedCookie } from "./auth.js";
import {
  logEvent,
  checkRateLimit,
  checkSpendingCap,
  checkIdempotency,
  fetchWithTimeout,
  generateSmartTitle,
} from "./enterprise.js";

const MODELS = [
  { providerId: "gemini", modelId: "gemini-3.5-flash", displayName: "Gemini 3.5 Flash", coding: 88, research: 88, reasoning: 89, design: 86, inputCost: 100, reliability: 0.99, context: 1048576 },
  { providerId: "claude", modelId: "claude-haiku-5.5", displayName: "Claude Haiku 5.5", coding: 97, research: 86, reasoning: 92, design: 96, inputCost: 800, reliability: 0.99, context: 200000 },
  { providerId: "chatgpt", modelId: "gpt-4.1", displayName: "GPT-4.1", coding: 94, research: 90, reasoning: 95, design: 90, inputCost: 2000, reliability: 0.99, context: 1047576 },
  { providerId: "deepseek", modelId: "deepseek-v4.1-flash-1017", displayName: "DeepSeek V4.1 Flash", coding: 92, research: 85, reasoning: 98, design: 80, inputCost: 200, reliability: 0.98, context: 128000 },
  { providerId: "perplexity", modelId: "sonar-pro", displayName: "Sonar Pro", coding: 78, research: 99, reasoning: 86, design: 75, inputCost: 1000, reliability: 0.98, context: 128000 },
];

function analyzeIntent(goal, contextCount = 0) {
  const lower = String(goal || "").trim().toLowerCase();

  // 1. Image and Video Generation / Visual Media -> Gemini
  if (
    lower.includes("image") || lower.includes("picture") || lower.includes("photo") ||
    lower.includes("video") || lower.includes("animation") || lower.includes("render") ||
    lower.includes("illustration") || lower.includes("drawing") || lower.includes("clip") ||
    lower.includes("footage") || lower.includes("storyboard") || lower.includes("visual") ||
    lower.includes("generate an image") || lower.includes("generate a video") ||
    lower.includes("midjourney") || lower.includes("dall-e") || lower.includes("dalle")
  ) {
    return { intent: "media_gen", complexity: "medium" };
  }

  // 2. Design / UI / UX / Layout / Aesthetics -> Claude
  if (
    lower.includes("design") || lower.includes("ui") || lower.includes("ux") ||
    lower.includes("wireframe") || lower.includes("mockup") || lower.includes("color scheme") ||
    lower.includes("palette") || lower.includes("typography") || lower.includes("layout") ||
    lower.includes("aesthetic") || lower.includes("landing page design") || lower.includes("figma") ||
    lower.includes("styling") || lower.includes("frontend design") || lower.includes("theme") ||
    lower.includes("css styling") || lower.includes("branding")
  ) {
    return { intent: "design", complexity: "medium" };
  }

  // 3. Coding / Programming / Development / Debugging -> ChatGPT
  if (
    lower.includes("code") || lower.includes("function") || lower.includes("script") ||
    lower.includes("debug") || lower.includes("bug") || lower.includes("refactor") ||
    lower.includes("python") || lower.includes("javascript") || lower.includes("typescript") ||
    lower.includes("golang") || lower.includes("sql") || lower.includes("api") ||
    lower.includes("endpoint") || lower.includes("git") || lower.includes("algorithm") ||
    lower.includes("class") || lower.includes("async") || lower.includes("program") ||
    lower.includes("regex") || lower.includes("backend") || lower.includes("html") ||
    lower.includes("react") || lower.includes("vue") || lower.includes("build an app") ||
    lower.includes("write a function") || lower.includes("implement")
  ) {
    return { intent: "coding", complexity: "medium" };
  }

  // 4. Research / Look up / Information / Current facts -> Perplexity
  if (
    lower.includes("look up") || lower.includes("lookup") || lower.includes("search") ||
    lower.includes("who is") || lower.includes("who was") || lower.includes("what is") ||
    lower.includes("what are") || lower.includes("where is") || lower.includes("when did") ||
    lower.includes("how did") || lower.includes("find info") || lower.includes("information about") ||
    lower.includes("news") || lower.includes("latest") || lower.includes("today") ||
    lower.includes("research") || lower.includes("source") || lower.includes("history of") ||
    lower.includes("browse") || lower.includes("tell me about") || lower.includes("explain what") ||
    lower.includes("background on") || lower.includes("citations")
  ) {
    return { intent: "research", complexity: "medium" };
  }

  // 5. Math / Rigorous Logic / Calculus / Proofs -> DeepSeek
  if (
    lower.includes("calculate") || lower.includes("proof") || lower.includes("math") ||
    lower.includes("formula") || lower.includes("equation") || lower.includes("solve") ||
    lower.includes("calculus") || lower.includes("algebra") || lower.includes("probability") ||
    lower.includes("logic puzzle") || lower.includes("theorem") || lower.includes("statistics")
  ) {
    return { intent: "math_logic", complexity: "high" };
  }

  // 6. General / Conversational dialogue -> Gemini 3.5 Flash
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

  // Exact task-to-model routing requested by user:
  // - Research / Lookup / Info -> Perplexity (sonar-pro)
  // - Design -> Claude (claude-haiku-5.5)
  // - Image / Video generation -> Gemini (gemini-3.5-flash)
  // - Coding -> ChatGPT (gpt-4.1)
  // - Math / Logic -> DeepSeek (deepseek-v4.1-flash-1017)
  // - General conversation -> Gemini (gemini-3.5-flash)
  let targetModelId = "gemini-3.5-flash";
  let targetProviderId = "gemini";
  let reason = "";

  if (intent === "research") {
    targetProviderId = "perplexity";
    targetModelId = "sonar-pro";
    reason = "Koda selected Perplexity Sonar Pro for web-grounded research, live facts & deep lookup.";
  } else if (intent === "design") {
    targetProviderId = "claude";
    targetModelId = "claude-haiku-5.5";
    reason = "Koda selected Claude Haiku 5.5 for UI/UX design, aesthetic direction & creative styling.";
  } else if (intent === "media_gen") {
    targetProviderId = "gemini";
    targetModelId = "gemini-3.5-flash";
    reason = "Koda selected Gemini 3.5 Flash for multimodal visual synthesis & image/video generation.";
  } else if (intent === "coding") {
    targetProviderId = "chatgpt";
    targetModelId = "gpt-4.1";
    reason = "Koda selected OpenAI GPT-4.1 for precision coding, software engineering & debugging.";
  } else if (intent === "math_logic") {
    targetProviderId = "deepseek";
    targetModelId = "deepseek-v4.1-flash-1017";
    reason = "Koda selected DeepSeek V4.1 Flash for mathematical proofs, logic & rigorous reasoning.";
  } else {
    targetProviderId = "gemini";
    targetModelId = "gemini-3.5-flash";
    reason = "Koda selected Gemini 3.5 Flash for fast conversational dialogue.";
  }

  const candidate = MODELS.find(m => m.modelId === targetModelId && m.providerId === targetProviderId) || MODELS[0];
  if (isAllowed && !isAllowed(candidate)) {
    const fallback = MODELS.find(m => isAllowed(m)) || candidate;
    return {
      selectedProvider: fallback.providerId,
      selectedModel: fallback.modelId,
      reason: `Routed to ${fallback.displayName} (fallback for ${intent}).`,
      taskIntent: intent,
      complexity,
    };
  }

  return {
    selectedProvider: targetProviderId,
    selectedModel: targetModelId,
    reason,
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
      "gemini-3.5-flash": "google/gemini-3.5-flash",
      "claude-haiku-5.5": "anthropic/claude-haiku-5.5",
      "gpt-4.1": "openai/gpt-4.1",
      "deepseek-v4.1-flash-1017": "deepseek/deepseek-v4.1-flash-1017",
      "sonar-pro": "perplexity/sonar",
    };
    return map[modelId] || "google/gemini-3.5-flash";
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
  const reqStartTime = Date.now();
  const requestId = "req_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
  res.setHeader("X-Request-Id", requestId);

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ code: "METHOD_NOT_ALLOWED", error: "POST required" });
    return;
  }

  // 1. Rate Limiting Check (per IP and User)
  const clientIp = (req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || req.socket?.remoteAddress || "127.0.0.1").split(",")[0].trim();
  const rateLimitResult = checkRateLimit(clientIp, 45, 60000); // 45 req / min
  res.setHeader("X-RateLimit-Limit", rateLimitResult.limit);
  res.setHeader("X-RateLimit-Remaining", rateLimitResult.remaining);
  res.setHeader("X-RateLimit-Reset", rateLimitResult.resetInSec);

  if (!rateLimitResult.allowed) {
    res.setHeader("Retry-After", rateLimitResult.resetInSec);
    res.status(429).json({
      code: "RATE_LIMIT_EXCEEDED",
      error: `Rate limit exceeded. Please wait ${rateLimitResult.resetInSec}s before sending another prompt.`,
      resetInSec: rateLimitResult.resetInSec,
    });
    return;
  }

  // 2. Enforce Google OAuth session when configured
  let userEmail = "guest";
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    const cookies = parseCookies(req);
    const session = verifySignedCookie(cookies.koda_google_session);
    if (!session || !session.email) {
      res.status(401).json({ code: "UNAUTHORIZED", error: "Sign in with Google to use Koda." });
      return;
    }
    userEmail = session.email;
  }

  // 3. Body Parsing & Payload Size Limits
  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  } catch (err) {
    res.status(400).json({ code: "INVALID_JSON", error: "Malformed JSON payload in request body." });
    return;
  }

  const prompt = String(body.prompt || "").trim();
  if (!prompt) {
    res.status(400).json({ code: "EMPTY_PROMPT", error: "Prompt cannot be empty" });
    return;
  }

  // API Limits: Cap prompt length to 32,000 characters
  if (prompt.length > 32000) {
    res.status(413).json({
      code: "PROMPT_TOO_LARGE",
      error: `Prompt exceeds maximum character limit of 32,000 characters (received ${prompt.length}).`,
    });
    return;
  }

  // 4. Idempotency Guard (Prevent Duplicate Submissions)
  const idempotencyKey = req.headers["idempotency-key"] || req.headers["x-idempotency-key"] || body.idempotencyKey;
  if (idempotencyKey) {
    const idempResult = checkIdempotency(String(idempotencyKey).trim());
    if (idempResult.isDuplicate) {
      res.status(409).json({
        code: "DUPLICATE_SUBMISSION",
        error: "A request with this idempotency key is already processing or completed. Please wait.",
      });
      return;
    }
  }

  // 5. API Limits: Windowing conversation history (Cap to last 30 messages)
  const rawHistory = Array.isArray(body.messages) ? body.messages : [];
  const history = rawHistory.slice(-30);

  // 6. Spending Cap Check
  const estimatedTokens = Math.ceil((prompt.length + history.reduce((acc, m) => acc + (m.content?.length || 0), 0)) / 4) + 1500;
  const spendingResult = checkSpendingCap(userEmail, estimatedTokens);
  if (!spendingResult.allowed) {
    res.status(402).json({
      code: "SPENDING_CAP_REACHED",
      error: "Daily workspace spending cap reached for your account. Please wait until UTC midnight or upgrade your plan.",
      capCents: spendingResult.capCents,
      currentSpendCents: spendingResult.currentSpendCents,
    });
    return;
  }

  const apiKeys = body.apiKeys || {};
  const aiRouterRec = apiKeys.airouter || {};
  const routerKey = String(aiRouterRec.apiKey || process.env.AIROUTER_API_KEY || "").trim();
  const routerBaseUrl = routerKey.startsWith("sk-air-")
    ? "https://api.airouter.in/v1"
    : normalizeBaseUrl(aiRouterRec.baseUrl || process.env.AIROUTER_BASE_URL || "");

  const canon = (p) => (p === "chatgpt" ? "openai" : p === "claude" ? "anthropic" : p);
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
    {
      role: "system",
      content: `You are Koda, an advanced autonomous workspace AI. You possess unified persistent memory across all turns. Different models in Koda handle different domains (Perplexity for research, Claude for design, Gemini for media and multimodal tasks, ChatGPT for coding, DeepSeek for reasoning). You have full awareness of the entire conversation transcript above.

CRITICAL FORMATTING GUIDELINES:
1. CODE: Always format programming code inside proper Markdown code blocks with the language tag (e.g. ` + "```python" + `, ` + "```javascript" + `, ` + "```html" + `) so the user gets a dedicated code box with a one-click copy button. Never use triple single-quotes (''') or unclosed blocks.
2. IMAGE & PHOTO GENERATION: When the user asks you to generate, create, make, or draw a picture, photo, image, portrait, scenery, wallpaper, or visual art:
   YOU MUST ALWAYS embed a high-resolution visual photo using Pollinations AI in Markdown:
   ![Descriptive Title](https://image.pollinations.ai/prompt/{URL_ENCODED_DETAILED_PROMPT}?width=1024&height=1024&nologo=true)
   (Replace {URL_ENCODED_DETAILED_PROMPT} with a URL-encoded, highly detailed prompt describing lighting, photorealism, textures, and composition, e.g. "steaming%20bowl%20of%20rustic%20tomato%20basil%20soup%20fresh%20cream%20swirl%20crispy%20sourdough%20bread%20shallow%20depth%20of%20field%20studio%20food%20photography%204k").
   DO NOT refuse by saying "I cannot directly output an image file in a text-based chat". DO NOT output broken placeholder URLs (like unsplash or example.com). ALWAYS embed the markdown image directly so Koda displays the real picture on screen!
3. VECTOR GRAPHICS & SVGs: When providing SVG vector graphics or diagrams, format them inside ` + "```xml" + ` or ` + "```svg" + ` code blocks. Koda renders them directly as interactive graphics.
4. MATH & SCIENCE: Always explain mathematics, physics, and scientific derivations in clear, intuitive, plain-English terms first with real-world context before diving into calculations. Avoid dumping raw unrendered LaTeX markup (e.g. avoid \\boxed{}, \\frac{}{}, \\mathrm{}, \\oplus, \\odot, \\mu, \\gamma); instead use clean, readable notation (e.g. a^3, sqrt(...), ≈, ×, π, Earth mass, Sun mass) and clearly define every variable in simple words so anyone can easily understand it.
5. LISTS: Format lists using clear Markdown bullet points or numbered lists on separate lines.`
    },
    ...history.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "") })),
    { role: "user", content: prompt },
  ];

  // Upstream call with 28s API Timeout Guard & Retries with Exponential Backoff
  async function callUpstream(baseUrl, attempt = 1) {
    const model = resolveUpstreamModel(decision.selectedModel, baseUrl);
    try {
      const resp = await fetchWithTimeout(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${activeKey}`,
          "Content-Type": "application/json",
          "Accept": "text/event-stream",
          "X-Request-Id": requestId,
        },
        body: JSON.stringify({ model, messages: msgs, stream: true }),
      }, 28000);

      // Retry on transient 502/503/504 gateway errors up to 2 times
      if (!resp.ok && [502, 503, 504].includes(resp.status) && attempt <= 2) {
        logEvent("warn", `Transient upstream HTTP ${resp.status}, backing off and retrying...`, { attempt, baseUrl, model });
        await new Promise(r => setTimeout(r, attempt * 600));
        return callUpstream(baseUrl, attempt + 1);
      }
      return resp;
    } catch (err) {
      if (err.name === "AbortError") {
        const timeoutErr = new Error("Upstream model gateway timed out after 28 seconds.");
        timeoutErr.code = "UPSTREAM_TIMEOUT";
        throw timeoutErr;
      }
      if (attempt <= 2) {
        logEvent("warn", `Upstream fetch failed: ${err.message}, retrying...`, { attempt, baseUrl, model });
        await new Promise(r => setTimeout(r, attempt * 600));
        return callUpstream(baseUrl, attempt + 1);
      }
      throw err;
    }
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
    const isTimeout = err.code === "UPSTREAM_TIMEOUT";
    const statusCode = isTimeout ? 504 : 502;
    logEvent("error", "Upstream execution failure", { error: err.message, code: err.code, requestId, latencyMs: Date.now() - reqStartTime });
    res.status(statusCode).json({
      code: isTimeout ? "GATEWAY_TIMEOUT" : "PROVIDER_EXECUTION_FAILED",
      error: `Gateway error: ${err.message}`,
      requestId,
    });
    return;
  }

  if (!upstreamResp.ok) {
    const errText = await upstreamResp.text().catch(() => "");
    logEvent("error", "Upstream returned non-OK response", { status: upstreamResp.status, errorText: errText.slice(0, 200), requestId });
    res.status(502).json({
      code: "PROVIDER_EXECUTION_FAILED",
      error: `Upstream HTTP ${upstreamResp.status}: ${errText.slice(0, 400)}`,
      requestId,
    });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  // Send metadata immediately so the UI displays the chosen model badge
  res.write(`event: meta\ndata: ${JSON.stringify({
    providerId: decision.selectedProvider,
    modelId: decision.selectedModel,
    routingMode: mode,
    reason: decision.reason,
    taskIntent: decision.taskIntent,
  })}\n\n`);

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

  logEvent("info", "Stream completed successfully", {
    requestId,
    model: decision.selectedModel,
    provider: decision.selectedProvider,
    outputLength: fullContent.length,
    latencyMs: Date.now() - reqStartTime,
  });

  const isFirstTurn = history.length === 0;
  const autoConversationTitle = isFirstTurn ? generateSmartTitle(prompt) : undefined;

  res.write(`event: done\ndata: ${JSON.stringify({
    decision,
    model: decision.selectedModel,
    provider: decision.selectedProvider,
    routingMode: mode,
    conversationTitle: autoConversationTitle,
    assistantMessage: { content: fullContent },
    usage: { InputTokens: 0, OutputTokens: 0, TotalTokens: 0, Reconciled: true },
  })}\n\n`);
  res.end();
}
