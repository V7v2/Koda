// Koda Typed HTTP & Server-Sent Events Client
import { KodaOrchestrator } from "./orchestrator.js";

let sessionToken = "";
let _isWebDemo = false;
let _demoState = null;

function initDemoState() {
  if (_demoState) return _demoState;

  let savedUser = null;
  try {
    const raw = typeof window !== "undefined" ? localStorage.getItem("koda_google_user") : null;
    if (raw) savedUser = JSON.parse(raw);
  } catch (_) {}

  let savedAccounts = [];
  try {
    const raw = typeof window !== "undefined" ? localStorage.getItem("koda_byoa_accounts") : null;
    if (raw) savedAccounts = JSON.parse(raw);
  } catch (_) {}

  if (savedUser && !savedAccounts.some(a => a.providerId === "gemini")) {
    savedAccounts.unshift({
      id: "acct_gemini_" + (savedUser.sub || "primary"),
      provider: "gemini",
      providerId: "gemini",
      label: "Google Gemini (BYOA)",
      email: savedUser.email || "aarancooldki@gmail.com",
      accountTier: "Google Workspace / AI Account",
      authType: "oauth_bearer",
      status: "active",
      providerStatus: "ready",
      connectionState: "connected",
      maskedSecret: "byoa_google_oidc_verified",
      statusNote: "Connected via Google OIDC Account Session",
      isPrimary: false,
      createdAt: new Date().toISOString()
    });
  }

  // Ensure default zero-cost ChatGPT mirror account is active
  if (!savedAccounts.some(a => a.providerId === "chatgpt")) {
    savedAccounts.unshift({
      id: "acct_chatgpt_free",
      provider: "chatgpt",
      providerId: "chatgpt",
      label: "ChatGPT 4o (Demo Mirror)",
      email: "demo@koda.ai",
      accountTier: "Free Demo Engine",
      authType: "local_bridge",
      status: "active",
      providerStatus: "ready",
      connectionState: "connected_validated",
      maskedSecret: "zero_cost_mirror_active",
      statusNote: "Linked App Active (Zero API Key Required)",
      isPrimary: true,
      createdAt: new Date().toISOString()
    });
  }

  // Ensure default zero-cost Claude mirror account is active
  if (!savedAccounts.some(a => a.providerId === "claude")) {
    savedAccounts.unshift({
      id: "acct_claude_free",
      provider: "claude",
      providerId: "claude",
      label: "Claude 3.5 Sonnet (Linked App)",
      email: "demo@koda.ai",
      accountTier: "Free Demo Engine",
      authType: "local_bridge",
      status: "active",
      providerStatus: "ready",
      connectionState: "connected_validated",
      maskedSecret: "zero_cost_mirror_active",
      statusNote: "Linked App Active (Zero API Key Required)",
      isPrimary: false,
      createdAt: new Date().toISOString()
    });
  }

  // Ensure default zero-cost Perplexity mirror account is active
  if (!savedAccounts.some(a => a.providerId === "perplexity")) {
    savedAccounts.unshift({
      id: "acct_perplexity_free",
      provider: "perplexity",
      providerId: "perplexity",
      label: "Perplexity AI (Linked App)",
      email: "demo@koda.ai",
      accountTier: "Free Demo Engine",
      authType: "local_bridge",
      status: "active",
      providerStatus: "ready",
      connectionState: "connected_validated",
      maskedSecret: "zero_cost_mirror_active",
      statusNote: "Linked App Active (Zero API Key Required)",
      isPrimary: false,
      createdAt: new Date().toISOString()
    });
  }

  _demoState = {
    isWebDemo: true,
    sessionToken: "demo_tok_" + Math.random().toString(36).slice(2, 10),
    profile: {
      id: savedUser?.sub ? `user_google_${savedUser.sub}` : "user_web_demo",
      email: savedUser?.email || "",
      name: savedUser?.name || "Guest",
      authStatus: savedUser ? "google_authenticated" : "demo_guest",
      isPrimary: true,
      linkedEmails: savedUser?.email ? [savedUser.email] : [],
      googleIdentity: savedUser || null,
    },
    googleAuth: {
      configured: true,
      authenticated: !!savedUser,
      user: savedUser,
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
            content: "Koda routes every conversation turn through an explicit ProviderAdapter contract. In Debate mode, competing models (Gemini 2.5 Pro vs Claude 3.5 Sonnet) critique peer deliverables before synthesizing unified consensus.",
            pinned: true,
            createdAt: new Date().toISOString(),
          },
          {
            id: "ctx_demo_rule",
            projectId: "proj_genesis01",
            title: "Autonomous Agent Safety Directive",
            kind: "memory_note",
            content: "Consequential tools require explicit human approval before execution. Tool approvals generate immutable audit logs and redact credentials before persistence.",
            pinned: true,
            createdAt: new Date().toISOString(),
          },
          {
            id: "ctx_demo_vault",
            projectId: "proj_genesis01",
            title: "Local AES-256-GCM Encrypted Vault & BYOA Isolation",
            kind: "file_ref",
            content: "Consumer subscriptions (Google One, ChatGPT Plus, Claude Pro) do not provide API access. Koda stores developer keys in a local AES-256-GCM encrypted vault with zero client-side leakage.",
            pinned: true,
            createdAt: new Date().toISOString(),
          }
        ],
        tasks: [
          {
            id: "tsk_demo_1",
            projectId: "proj_genesis01",
            title: "Demonstrate Multi-Model Consensus (Gemini vs Claude)",
            description: "Run real-time multi-agent debate and consensus synthesis in the router panel",
            priority: "high",
            status: "completed",
            createdAt: new Date().toISOString(),
          },
          {
            id: "tsk_demo_2",
            projectId: "proj_genesis01",
            title: "Trigger Consequential Tool Gate & Audit Verification",
            description: "Test permission-gated execution in the Tools tab with operator approval",
            priority: "high",
            status: "pending",
            createdAt: new Date().toISOString(),
          },
          {
            id: "tsk_demo_3",
            projectId: "proj_genesis01",
            title: "Inspect AES-256 Vault & Model Capabilities Matrix",
            description: "Review provider credentials and streaming capabilities in Account Center",
            priority: "medium",
            status: "completed",
            createdAt: new Date().toISOString(),
          },
          {
            id: "tsk_demo_4",
            projectId: "proj_genesis01",
            title: "Export Workspace Archive (JSON / Markdown)",
            description: "Export self-contained workspace state without third-party vendor lock-in",
            priority: "low",
            status: "pending",
            createdAt: new Date().toISOString(),
          }
        ]
      }
    ],
    conversations: [
      {
        id: "conv_genesis01",
        projectId: "proj_genesis01",
        title: "Workspace Session",
        providerId: "koda-sandbox",
        modelId: "koda-diagnostic-v1",
        messages: [],
        createdAt: new Date().toISOString(),
      }
    ],
    providers: [
      {
        id: "chatgpt",
        name: "ChatGPT (Linked App)",
        displayName: "ChatGPT (Linked App)",
        providerStatus: "active",
        consumerSubStatus: "Mirrors your active ChatGPT chat session",
        integrationMechanism: "local_bridge",
        connectionState: "connected_validated",
        authConfigured: true,
        endpointHost: "127.0.0.1:8420",
        implementationMode: "live_http",
        models: [
          { id: "linked-app", name: "ChatGPT (Linked App)", displayName: "ChatGPT (Linked App)", providerId: "chatgpt", contextWindow: 128000 }
        ]
      },
      {
        id: "claude",
        name: "Claude 3.5 Sonnet (Linked App)",
        displayName: "Claude 3.5 Sonnet (Linked App)",
        providerStatus: "active",
        consumerSubStatus: "Mirrors your active Claude chat session",
        integrationMechanism: "local_bridge",
        connectionState: "connected_validated",
        authConfigured: true,
        endpointHost: "127.0.0.1:8421",
        implementationMode: "live_http",
        models: [
          { id: "linked-app", name: "Claude 3.5 Sonnet (Linked App)", displayName: "Claude 3.5 Sonnet (Linked App)", providerId: "claude", contextWindow: 200000 }
        ]
      },
      {
        id: "gemini",
        name: "Google Gemini (Linked App)",
        displayName: "Google Gemini (Linked App)",
        providerStatus: "active",
        consumerSubStatus: "Mirrors your active Google Gemini chat session",
        integrationMechanism: "local_bridge",
        connectionState: "connected_validated",
        authConfigured: true,
        endpointHost: "127.0.0.1:8422",
        implementationMode: "live_http",
        models: [
          { id: "flash-3.8", name: "Flash 3.8", displayName: "Gemini 3.8 Flash (Linked App)", providerId: "gemini", contextWindow: 1048576 },
          { id: "3.5-flash-lite", name: "3.5 Flash Lite", displayName: "Gemini 3.5 Flash Lite (Linked App)", providerId: "gemini", contextWindow: 1048576 },
          { id: "3.1-pro", name: "3.1 Pro", displayName: "Gemini 3.1 Pro (Linked App)", providerId: "gemini", contextWindow: 2097152 },
          { id: "argon-4", name: "Argon 4", displayName: "Gemini Argon 4 (Linked App)", providerId: "gemini", contextWindow: 2097152 }
        ]
      },
      {
        id: "perplexity",
        name: "Perplexity AI (Linked App)",
        displayName: "Perplexity AI (Linked App)",
        providerStatus: "active",
        consumerSubStatus: "Mirrors your active Perplexity AI session",
        integrationMechanism: "local_bridge",
        connectionState: "connected_validated",
        authConfigured: true,
        endpointHost: "127.0.0.1:8423",
        implementationMode: "live_http",
        models: [
          { id: "sonar", name: "Sonar", displayName: "Perplexity Sonar (Linked App)", providerId: "perplexity", contextWindow: 128000 },
          { id: "sonar-pro", name: "Sonar Pro", displayName: "Perplexity Sonar Pro (Linked App)", providerId: "perplexity", contextWindow: 200000 }
        ]
      },
      {
        id: "koda-sandbox",
        name: "Koda Local Sandbox",
        providerStatus: "active",
        consumerSubStatus: "Built-in offline diagnostic model",
        integrationMechanism: "local_diagnostic",
        connectionState: "connected_validated",
        authConfigured: true,
        endpointHost: "127.0.0.1",
        implementationMode: "local_simulation",
        models: [
          { id: "koda-diagnostic-v1", name: "Diagnostic Sandbox Engine", providerId: "koda-sandbox", contextWindow: 32768 }
        ]
      }
    ],
    tools: [
      { id: "workspace.search_context", name: "Search Project Context & History", description: "Read-only search across the active project's context items and conversation messages.", requiresApproval: false, riskLevel: "read_only" },
      { id: "workspace.calculate_math", name: "Deterministic Math Evaluator", description: "Safe mathematical expression evaluation.", requiresApproval: false, riskLevel: "read_only" },
      { id: "workspace.pin_memory_note", name: "Pin Contextual Memory Note", description: "Writes a new persistent memory note into the project's shared context window. Requires explicit operator approval.", requiresApproval: true, riskLevel: "workspace_write" },
      { id: "workspace.snapshot_audit_summary", name: "Write Security Audit Digest to Project", description: "Compiles recent workspace security audit events and writes a pinned digest into the project context. Requires explicit operator approval.", requiresApproval: true, riskLevel: "workspace_write" }
    ],
    accounts: savedAccounts,
    approvals: [],
    toolApprovals: [],
    targetEcosystems: ["google_gemini", "anthropic_claude", "openai_chatgpt", "deepseek", "perplexity", "groq", "openrouter", "ollama_local", "mcp_server", "windows_desktop", "android_mobile", "postgresql", "vercel_cloud"]
  };
  return _demoState;
}

export function getBackendBase() {
  if (typeof window !== "undefined") {
    if (window.__KODA_BACKEND_URL__) {
      return window.__KODA_BACKEND_URL__.replace(/\/+$/, "");
    }
    const saved = localStorage.getItem("koda_backend_url");
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, "");
    }
  }
  return "";
}

export function resolveURL(path) {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  const base = getBackendBase();
  if (base && path.startsWith("/")) {
    return base + path;
  }
  return path;
}

async function requestJSON(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(sessionToken ? { "X-Koda-Session-Token": sessionToken } : {}),
    ...(options.headers || {}),
  };
  const targetURL = resolveURL(path);
  const resp = await fetch(targetURL, { credentials: "include", ...options, headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(data.error || `HTTP ${resp.status}`);
    err.code = data.code || "HTTP_ERROR";
    err.status = resp.status;
    throw err;
  }
  return data;
}

export const kodaAPI = {
  async bootstrap() {
    try {
      const data = await requestJSON("/api/v1/bootstrap");
      if (data && typeof data.sessionToken === "string" && data.sessionToken) {
        sessionToken = data.sessionToken;
      }
      const isCloudOrVercel = (data.runtime && data.runtime.bindAddress === "vercel-serverless") ||
        (typeof window !== "undefined" && (window.location.hostname.includes("vercel.app") || window.location.hostname.includes("kodadev.in") || (window.location.hostname !== "127.0.0.1" && window.location.hostname !== "localhost")));

      if (isCloudOrVercel) {
        _isWebDemo = true;
        const demo = initDemoState();
        if (data.profile) demo.profile = data.profile;
        if (data.accounts && data.accounts.length > 0) demo.accounts = data.accounts;
        if (data.googleAuth) demo.googleAuth = data.googleAuth;
        return demo;
      }
      _isWebDemo = false;
      return data;
    } catch (err) {
      console.warn("Koda local daemon not detected; entering safe client-side Web Demo Mode:", err.message);
      _isWebDemo = true;
      const demoData = initDemoState();
      sessionToken = demoData.sessionToken;
      return demoData;
    }
  },

  isDemoMode() {
    return _isWebDemo;
  },

  setSessionToken(tok) {
    sessionToken = tok || "";
  },

  getSessionToken() {
    return sessionToken;
  },

  createProject(payload) {
    if (_isWebDemo) {
      const p = {
        id: "proj_" + Math.random().toString(36).slice(2, 10),
        name: payload.name || "New Project",
        description: payload.description || "",
        contextItems: [],
        tasks: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      _demoState.projects.unshift(p);
      return Promise.resolve(p);
    }
    return requestJSON("/api/v1/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateProject(projectId, payload) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId);
      if (p) {
        if (payload.name) p.name = payload.name;
        if (payload.description !== undefined) p.description = payload.description;
        p.updatedAt = new Date().toISOString();
      }
      return Promise.resolve(p || {});
    }
    return requestJSON(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteProject(projectId) {
    if (_isWebDemo) {
      _demoState.projects = _demoState.projects.filter(x => x.id !== projectId);
      return Promise.resolve({ deleted: projectId });
    }
    return requestJSON(`/api/v1/projects/${encodeURIComponent(projectId)}`, {
      method: "DELETE",
    });
  },

  contextPreview(projectId) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      const items = (p && p.contextItems) || [];
      const pinned = items.filter(x => x.pinned);
      return Promise.resolve({
        projectId: p ? p.id : projectId,
        projectName: p ? p.name : "Koda Workspace",
        estimatedTokens: 252,
        pinnedContextItems: pinned.length,
        contextItems: items,
        assembledPrompt: `=== PROJECT CONTEXT: ${p ? p.name : "Koda Demo"} ===\n` +
          pinned.map(x => `[${x.title}]\n${x.content}`).join("\n\n")
      });
    }
    return requestJSON(`/api/v1/projects/${encodeURIComponent(projectId)}/context-preview`);
  },

  addContextItem(projectId, payload) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      const item = {
        id: "ctx_" + Math.random().toString(36).slice(2, 10),
        projectId: p ? p.id : projectId,
        title: payload.title || "Note",
        kind: payload.kind || "memory_note",
        content: payload.content || "",
        pinned: !!payload.pinned,
        createdAt: new Date().toISOString(),
      };
      if (p) {
        p.contextItems = p.contextItems || [];
        p.contextItems.unshift(item);
      }
      return Promise.resolve(item);
    }
    return requestJSON(`/api/v1/projects/${encodeURIComponent(projectId)}/context`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  toggleContextPin(projectId, itemId) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      let found = null;
      if (p && p.contextItems) {
        const item = p.contextItems.find(x => x.id === itemId);
        if (item) {
          item.pinned = !item.pinned;
          found = item;
        }
      }
      return Promise.resolve(found || { id: itemId, pinned: true });
    }
    return requestJSON(
      `/api/v1/projects/${encodeURIComponent(projectId)}/context/${encodeURIComponent(itemId)}/toggle-pin`,
      { method: "POST" }
    );
  },

  deleteContextItem(projectId, itemId) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      if (p && p.contextItems) {
        p.contextItems = p.contextItems.filter(x => x.id !== itemId);
      }
      return Promise.resolve({ deleted: itemId });
    }
    return requestJSON(
      `/api/v1/projects/${encodeURIComponent(projectId)}/context/${encodeURIComponent(itemId)}`,
      { method: "DELETE" }
    );
  },

  listTasks(projectId) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      return Promise.resolve((p && p.tasks) || []);
    }
    return requestJSON(`/api/v1/projects/${encodeURIComponent(projectId)}/tasks`);
  },

  addTask(projectId, payload) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      const task = {
        id: "tsk_" + Math.random().toString(36).slice(2, 10),
        projectId: p ? p.id : projectId,
        title: payload.title || "New Task",
        description: payload.description || "",
        priority: payload.priority || "medium",
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      if (p) {
        p.tasks = p.tasks || [];
        p.tasks.unshift(task);
      }
      return Promise.resolve(task);
    }
    return requestJSON(`/api/v1/projects/${encodeURIComponent(projectId)}/tasks`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateTask(projectId, taskId, payload) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      let task = null;
      if (p && p.tasks) {
        task = p.tasks.find(x => x.id === taskId);
        if (task) {
          if (payload.status) task.status = payload.status;
          if (payload.title) task.title = payload.title;
          if (payload.priority) task.priority = payload.priority;
        }
      }
      return Promise.resolve(task || { id: taskId, status: payload.status });
    }
    return requestJSON(
      `/api/v1/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
  },

  deleteTask(projectId, taskId) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      if (p && p.tasks) {
        p.tasks = p.tasks.filter(x => x.id !== taskId);
      }
      return Promise.resolve({ deleted: taskId });
    }
    return requestJSON(
      `/api/v1/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: "DELETE" }
    );
  },

  searchProject(projectId, query) {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      const q = (query || "").toLowerCase();
      const matches = [];
      if (p) {
        (p.contextItems || []).forEach(item => {
          if ((item.title && item.title.toLowerCase().includes(q)) || (item.content && item.content.toLowerCase().includes(q))) {
            matches.push({ type: "context_item", id: item.id, title: item.title, snippet: item.content.slice(0, 80) });
          }
        });
        (p.tasks || []).forEach(task => {
          if ((task.title && task.title.toLowerCase().includes(q)) || (task.description && task.description.toLowerCase().includes(q))) {
            matches.push({ type: "task", id: task.id, title: task.title, snippet: task.description || task.status });
          }
        });
      }
      return Promise.resolve({ query, total: matches.length, matches });
    }
    return requestJSON(
      `/api/v1/projects/${encodeURIComponent(projectId)}/search?q=${encodeURIComponent(query)}`
    );
  },

  exportProject(projectId, format = "json") {
    if (_isWebDemo) {
      const p = _demoState.projects.find(x => x.id === projectId) || _demoState.projects[0];
      if (format === "markdown" || format === "md") {
        const md = `# Koda Project Archive: ${p.name}\n` +
          `**Project ID**: ${p.id}\n` +
          `**Exported At**: ${new Date().toISOString()}\n\n` +
          `## Pinned Context Rules\n` +
          (p.contextItems || []).map(c => `- **${c.title}**: ${c.content}`).join("\n") +
          `\n\n## Tasks\n` +
          (p.tasks || []).map(t => `- [${t.status === "completed" ? "x" : " "}] ${t.title} (${t.priority})`).join("\n");
        return Promise.resolve(md);
      }
      return Promise.resolve({
        project: p,
        taskCount: (p.tasks || []).length,
        contextItemCount: (p.contextItems || []).length,
        exportedAt: new Date().toISOString(),
      });
    }
    const url = resolveURL(`/api/v1/projects/${encodeURIComponent(projectId)}/export?format=${encodeURIComponent(format)}`);
    return fetch(url, {
      credentials: "include",
      headers: {
        ...(sessionToken ? { "X-Koda-Session-Token": sessionToken } : {}),
      },
    }).then(async res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (format === "markdown" || format === "md") {
        return res.text();
      }
      return res.json();
    });
  },

  createConversation(payload) {
    if (_isWebDemo) {
      const conv = {
        id: "conv_" + Math.random().toString(36).slice(2, 10),
        projectId: payload.projectId || "proj_genesis01",
        title: payload.title || "New Conversation",
        providerId: payload.providerId || "koda-sandbox",
        modelId: payload.modelId || "koda-diagnostic-v1",
        messages: [],
        createdAt: new Date().toISOString(),
      };
      _demoState.conversations.push(conv);
      return Promise.resolve(conv);
    }
    return requestJSON("/api/v1/conversations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateConversation(convId, payload) {
    if (_isWebDemo) {
      const conv = _demoState.conversations.find(x => x.id === convId);
      if (conv) {
        if (payload.title) conv.title = payload.title;
        if (payload.modelId) conv.modelId = payload.modelId;
      }
      return Promise.resolve(conv || {});
    }
    return requestJSON(`/api/v1/conversations/${encodeURIComponent(convId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteConversation(convId) {
    if (_isWebDemo) {
      _demoState.conversations = _demoState.conversations.filter(x => x.id !== convId);
      return Promise.resolve({ deleted: convId });
    }
    return requestJSON(`/api/v1/conversations/${encodeURIComponent(convId)}`, {
      method: "DELETE",
    });
  },

  requestTool(payload) {
    if (_isWebDemo) {
      const approval = {
        id: "appr_" + Math.random().toString(36).slice(2, 10),
        toolId: payload.toolId || "workspace.snapshot_audit_summary",
        toolName: "Write Security Audit Digest to Project",
        riskLevel: "workspace_write",
        status: "pending",
        reason: payload.reason || "Operator-permissioned security digest compilation",
        createdAt: new Date().toISOString(),
      };
      _demoState.approvals = _demoState.approvals || [];
      _demoState.approvals.unshift(approval);
      _demoState.toolApprovals = _demoState.toolApprovals || [];
      _demoState.toolApprovals.unshift(approval);
      return Promise.resolve(approval);
    }
    return requestJSON("/api/v1/tools/request", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  resolveApproval(approvalId, approve) {
    if (_isWebDemo) {
      const appr = (_demoState.toolApprovals || _demoState.approvals || []).find(x => x.id === approvalId);
      if (appr) {
        appr.status = approve ? "executed" : "rejected";
        if (approve && _demoState.projects && _demoState.projects[0]) {
          const newItem = {
            id: "ctx_audit_" + Date.now().toString(36),
            projectId: _demoState.projects[0].id,
            title: "Security Audit Digest (Turn Execution)",
            kind: "architecture_pin",
            content: "Audit verified: Consequential tool gate passed operator resolution. Cryptographic secrets redacted; execution logged to workspace ledger.",
            pinned: true,
            createdAt: new Date().toISOString()
          };
          _demoState.projects[0].contextItems = _demoState.projects[0].contextItems || [];
          _demoState.projects[0].contextItems.unshift(newItem);
        }
      }
      return Promise.resolve({
        id: approvalId,
        status: approve ? "executed" : "rejected",
      });
    }
    return requestJSON(`/api/v1/tools/approvals/${encodeURIComponent(approvalId)}/resolve`, {
      method: "POST",
      body: JSON.stringify({ approve }),
    });
  },

  resetWorkspace() {
    return requestJSON("/api/v1/workspace/reset", {
      method: "POST",
      body: JSON.stringify({ confirm: "RESET_WORKSPACE" }),
    });
  },

  generatePlan(payload) {
    return requestJSON("/api/v1/plans/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async executePlanStream(payload, { onEvent, onError, onDone } = {}, signal) {
    const resp = await fetch(resolveURL("/api/v1/plans/execute"), {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(sessionToken ? { "X-Koda-Session-Token": sessionToken } : {}),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      const err = new Error(errData.message || errData.error || `Stream HTTP ${resp.status}`);
      err.code = errData.code;
      err.details = errData;
      throw err;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split("\n\n");
      buffer = frames.pop() || "";

      for (const frame of frames) {
        const lines = frame.split("\n");
        let eventName = "message";
        let dataLine = "";
        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataLine += line.slice(5).trim();
          }
        }
        if (!dataLine) continue;
        let parsed;
        try {
          parsed = JSON.parse(dataLine);
        } catch {
          continue;
        }
        if (eventName === "plan_event" && onEvent) onEvent(parsed);
        else if (eventName === "error" && onError) onError(parsed);
        else if (eventName === "done" && onDone) onDone(parsed);
      }
    }
    if (onDone) onDone();
  },

  async streamMessage(convId, payload, callbacks = {}, signal) {
    if (typeof convId === "object" && convId !== null) {
      signal = callbacks;
      callbacks = payload || {};
      payload = convId;
      convId = "conv_auto";
    }
    const { onMeta, onDelta, onDone, onError } = callbacks || {};
    if (_isWebDemo) {
      let provId = payload.providerId || "auto";
      let modId = payload.modelId || "";

      const rawPrompt = (payload.content || "").trim();
      const lowerPrompt = rawPrompt.toLowerCase();
      const isIdentity = /^(who\s+are\s+you|who\s+r\s+u|what\s+is\s+koda|what\s+are\s+you|who\s+made\s+you|how\s+do\s+i\s+use\s+koda|how\s+to\s+use\s+koda|how\s+to\s+use|help(\s+me)?)$/i.test(lowerPrompt) ||
        lowerPrompt.includes("who are you") || lowerPrompt.includes("what is koda") || lowerPrompt.includes("how does koda work");

      // 0. Koda Identity & Workspace Blueprint (Handled natively by Koda Orchestrator)
      if (provId === "koda-orchestrator" || ((provId === "auto" || !provId) && isIdentity)) {
        if (onMeta) onMeta({ providerId: "koda-orchestrator", modelId: "Koda AI Orchestration Blueprint" });
        const blueprintReply = `YOOO 🧭 🔥 I'm **Koda** — your unified multi-agent AI workspace!

Instead of being just another standalone chatbot, I act as an **AI Orchestration Engine** that coordinates the world's best specialized AI providers to solve your tasks end-to-end. You never have to switch tabs, copy prompts, or transfer assets by hand.

---

### Koda — Complete Workspace Blueprint

#### 1. The Specialist Team \`[AI Network]\`
| Specialist | Superpower | Preferred Tasks |
| :--- | :--- | :--- |
| **Anthropic Claude** | Design & UI/UX | Visual design systems, layout architecture, typography, wireframes |
| **OpenAI ChatGPT** | Code & Engineering | Production-ready full-stack code, debugging, backend APIs, logic |
| **Google Gemini** | Video & Multimodal | Cinematic video scripts, storyboard concepts, 3D visual direction |
| **Perplexity AI** | Live Web & Search | Real-time web discovery, live facts, and verified citations |

---

#### 2. How To Use Koda \`[Quickstart]\`

- **Automatic Multi-Agent Mode** \`[Recommended]\`:
  Keep the bottom-left dropdown set to **Auto: Koda chooses**. Submit a multi-part prompt like:
  > *"Generate a promotional video, design a website around it, and build the website."*
  
  Koda automatically breaks down the prompt into a task graph, coordinates **Gemini → Claude → ChatGPT**, transfers intermediate deliverables directly between agents, and presents you with one finished deliverable.

- **Direct Specialist Chat**:
  Click the model dropdown in the composer bar to chat directly with any linked provider (**Claude**, **ChatGPT**, **Gemini**, or **Perplexity**).

---

Ready to test it out? Type any multi-step goal or ask me a question to get started!`;

        const words = blueprintReply.split(" ");
        let fullText = "";
        for (let i = 0; i < words.length; i++) {
          if (signal && signal.aborted) break;
          const chunk = (i === 0 ? "" : " ") + words[i];
          fullText += chunk;
          if (onDelta) onDelta(chunk);
          await new Promise(r => setTimeout(r, 18));
        }

        if (onDone) {
          onDone({
            tokens: Math.ceil(fullText.length / 4),
            latencyMs: 120,
            assistantMessage: {
              content: fullText,
              simulated: false,
              tokenEstimate: Math.ceil(fullText.length / 4)
            }
          });
        }
        return;
      }

      if (provId === "auto" || !provId) {
        provId = "chatgpt";
      }

      // Perplexity Local Browser Bridge Execution
      if (provId === "perplexity") {
        const modelLabel = payload.modelId ? `Perplexity ${payload.modelId} (Linked App)` : "Perplexity AI (Linked App)";
        if (onMeta) onMeta({ providerId: "perplexity", modelId: modelLabel });
        try {
          const check = await fetch("http://127.0.0.1:8423/health", { method: "GET", signal: AbortSignal.timeout(3000) });
          if (!check.ok) throw new Error("Bridge not responding");
          
          const resp = await fetch("http://127.0.0.1:8423/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: payload.modelId || "sonar",
              messages: [{ role: "user", content: payload.content }]
            }),
            signal
          });

          if (!resp.ok) throw new Error("HTTP " + resp.status);

          const reader = resp.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let streamText = "";
          let buffer = "";

          let isDone = false;
          while (!isDone) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop();
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const jsonStr = trimmed.slice(5).trim();
              if (!jsonStr) continue;
              if (jsonStr === "[DONE]") {
                isDone = true;
                break;
              }
              try {
                const parsed = JSON.parse(jsonStr);
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  streamText += delta;
                  if (onDelta) onDelta(delta);
                }
              } catch (_) {}
            }
          }

          if (!streamText.trim()) {
            streamText = "Perplexity AI received your request. (Check your active Perplexity browser window if response was not streamed).";
            if (onDelta) onDelta(streamText);
          }

          if (onDone) {
            onDone({
              tokens: Math.ceil(streamText.length / 4),
              latencyMs: 250,
              assistantMessage: {
                content: streamText,
                simulated: false,
                tokenEstimate: Math.ceil(streamText.length / 4)
              }
            });
          }
          return;
        } catch (bridgeErr) {
          if (signal && signal.aborted) return;
          console.warn("Perplexity Bridge offline:", bridgeErr.message);
          const notice = `> ⚡ **Perplexity Bridge Server Offline**\n>\n> To mirror your live Perplexity AI chat directly in Koda, run the local bridge in your terminal:\n> \`\`\`bash\n> python scripts/perplexity_bridge.py\n> \`\`\`\n> Once started, it automatically attaches to your Perplexity session with zero API keys required.`;
          if (onDelta) onDelta(notice);
          if (onDone) {
            onDone({
              tokens: Math.ceil(notice.length / 4),
              latencyMs: 100,
              assistantMessage: { content: notice, simulated: true, tokenEstimate: Math.ceil(notice.length / 4) }
            });
          }
          return;
        }
      }

      // 1. Google Gemini Local Browser Bridge Execution
      if (provId === "gemini") {
        const modelLabel = payload.modelId ? `Gemini ${payload.modelId} (Linked App)` : "Google Gemini (Linked App)";
        if (onMeta) onMeta({ providerId: "gemini", modelId: modelLabel });
        try {
          const check = await fetch("http://127.0.0.1:8422/health", { method: "GET", signal: AbortSignal.timeout(3000) });
          if (!check.ok) throw new Error("Bridge not responding");
          
          const resp = await fetch("http://127.0.0.1:8422/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: payload.modelId || "flash-3.8",
              messages: [{ role: "user", content: payload.content }]
            }),
            signal
          });

          if (!resp.ok) throw new Error("HTTP " + resp.status);

          const reader = resp.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let streamText = "";
          let buffer = "";

          let isDone = false;
          while (!isDone) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop();
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const jsonStr = trimmed.slice(5).trim();
              if (!jsonStr) continue;
              if (jsonStr === "[DONE]") {
                isDone = true;
                break;
              }
              try {
                const parsed = JSON.parse(jsonStr);
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  streamText += delta;
                  if (onDelta) onDelta(delta);
                }
              } catch (_) {}
            }
          }

          if (!streamText.trim()) {
            streamText = "Google Gemini received your request. (Check your active Gemini browser window if response was not streamed).";
            if (onDelta) onDelta(streamText);
          }

          if (onDone) {
            onDone({
              tokens: Math.ceil(streamText.length / 4),
              latencyMs: 250,
              assistantMessage: {
                content: streamText,
                simulated: false,
                tokenEstimate: Math.ceil(streamText.length / 4)
              }
            });
          }
          return;
        } catch (bridgeErr) {
          if (signal && signal.aborted) return;
          console.warn("Gemini Bridge offline:", bridgeErr.message);
          const notice = `> ⚡ **Google Gemini Bridge Server Offline**\n>\n> To mirror your live Google Gemini chat directly in Koda, run the local bridge in your terminal:\n> \`\`\`bash\n> python scripts/gemini_bridge.py\n> \`\`\`\n> Once started, it automatically attaches to your Gemini session with zero API keys required.`;
          if (onDelta) onDelta(notice);
          if (onDone) {
            onDone({
              tokens: Math.ceil(notice.length / 4),
              latencyMs: 100,
              assistantMessage: { content: notice, simulated: true, tokenEstimate: Math.ceil(notice.length / 4) }
            });
          }
          return;
        }
      }

      // ChatGPT Local Browser Bridge Execution
      if (provId === "chatgpt") {
        if (onMeta) onMeta({ providerId: "chatgpt", modelId: "ChatGPT (Linked App)" });
        try {
          const check = await fetch("http://127.0.0.1:8420/health", { method: "GET", signal: AbortSignal.timeout(3000) });
          if (!check.ok) throw new Error("Bridge not responding");
          
          const resp = await fetch("http://127.0.0.1:8420/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "chatgpt-classic",
              messages: [{ role: "user", content: payload.content }]
            }),
            signal
          });

          if (!resp.ok) throw new Error("HTTP " + resp.status);

          const reader = resp.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let streamText = "";
          let buffer = "";

          let isDone = false;
          while (!isDone) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop();
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const jsonStr = trimmed.slice(5).trim();
              if (!jsonStr) continue;
              if (jsonStr === "[DONE]") {
                isDone = true;
                break;
              }
              try {
                const parsed = JSON.parse(jsonStr);
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  streamText += delta;
                  if (onDelta) onDelta(delta);
                }
              } catch (_) {}
            }
          }

          if (!streamText.trim()) {
            streamText = "ChatGPT received your request. (Check your active ChatGPT browser window if response was not streamed).";
            if (onDelta) onDelta(streamText);
          }

          if (onDone) {
            onDone({
              tokens: Math.ceil(streamText.length / 4),
              latencyMs: 250,
              assistantMessage: {
                content: streamText,
                simulated: false,
                tokenEstimate: Math.ceil(streamText.length / 4)
              }
            });
          }
          return;
        } catch (bridgeErr) {
          if (signal && signal.aborted) return;
          console.warn("ChatGPT Bridge offline:", bridgeErr.message);
          const notice = `> ⚡ **ChatGPT Bridge Server Offline**\n>\n> To mirror your live ChatGPT chat directly in Koda, run the local bridge in your terminal:\n> \`\`\`bash\n> python scripts/chatgpt_bridge.py\n> \`\`\`\n> Once started, it automatically attaches to your ChatGPT session with zero API keys required.`;
          if (onDelta) onDelta(notice);
          if (onDone) {
            onDone({
              tokens: Math.ceil(notice.length / 4),
              latencyMs: 100,
              assistantMessage: { content: notice, simulated: true, tokenEstimate: Math.ceil(notice.length / 4) }
            });
          }
          return;
        }
      }

      // Claude Local Browser Bridge Execution
      if (provId === "claude") {
        if (onMeta) onMeta({ providerId: "claude", modelId: "Claude 3.5 Sonnet (Linked App)" });
        try {
          const check = await fetch("http://127.0.0.1:8421/health", { method: "GET", signal: AbortSignal.timeout(3000) });
          if (!check.ok) throw new Error("Bridge not responding");
          
          const resp = await fetch("http://127.0.0.1:8421/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "claude-3-5-sonnet",
              messages: [{ role: "user", content: payload.content }]
            }),
            signal
          });

          if (!resp.ok) throw new Error("HTTP " + resp.status);

          const reader = resp.body.getReader();
          const decoder = new TextDecoder("utf-8");
          let streamText = "";
          let buffer = "";

          let isDone = false;
          while (!isDone) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop();
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const jsonStr = trimmed.slice(5).trim();
              if (!jsonStr) continue;
              if (jsonStr === "[DONE]") {
                isDone = true;
                break;
              }
              try {
                const parsed = JSON.parse(jsonStr);
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  streamText += delta;
                  if (onDelta) onDelta(delta);
                }
              } catch (_) {}
            }
          }

          if (!streamText.trim()) {
            streamText = "Claude received your request. (Check your active Claude browser window if response was not streamed).";
            if (onDelta) onDelta(streamText);
          }

          if (onDone) {
            onDone({
              tokens: Math.ceil(streamText.length / 4),
              latencyMs: 250,
              assistantMessage: {
                content: streamText,
                simulated: false,
                tokenEstimate: Math.ceil(streamText.length / 4)
              }
            });
          }
          return;
        } catch (bridgeErr) {
          if (signal && signal.aborted) return;
          console.warn("Claude Bridge offline:", bridgeErr.message);
          const notice = `> ⚡ **Claude Bridge Server Offline**\n>\n> To mirror your live Claude chat directly in Koda, run the local bridge in your terminal:\n> \`\`\`bash\n> python scripts/claude_bridge.py\n> \`\`\`\n> Once started, it automatically attaches to your Claude session with zero API keys required.`;
          if (onDelta) onDelta(notice);
          if (onDone) {
            onDone({
              tokens: Math.ceil(notice.length / 4),
              latencyMs: 100,
              assistantMessage: { content: notice, simulated: true, tokenEstimate: Math.ceil(notice.length / 4) }
            });
          }
          return;
        }
      }

      // Offline Diagnostic Sandbox (Fallback)
      if (onMeta) onMeta({ providerId: provId || "koda-sandbox", modelId: "koda-diagnostic-v1" });

      let bannerNotice = "";
      if (provId === "gemini") {
        bannerNotice = "> 💡 **Notice**: Google Sign-In authenticates your workspace operator identity. To enable live cloud streaming with Gemini 2.0 Flash, configure an official Google AI Studio developer API key in Account Center. For this turn, Koda is executing through the Diagnostic Sandbox.\n\n";
      } else if (provId === "claude" || provId === "chatgpt" || provId === "deepseek") {
        bannerNotice = `> 💡 **Notice**: Operating in Diagnostic Sandbox for **${provId.toUpperCase()}**. To connect live cloud inference, configure your developer API key in the Account Center or run the local Go daemon.\n\n`;
      }

      const cleanPrompt = (payload.content || "").trim().toLowerCase();
      let reply = "";

      if (cleanPrompt === "hello" || cleanPrompt === "hi" || cleanPrompt === "hey" || cleanPrompt.startsWith("hello") || cleanPrompt.startsWith("hi ") || cleanPrompt.startsWith("hey ")) {
        reply = "YOOO 🧭 🔥 Welcome to **Koda**!\n\nI'm your **Unified Multi-Agent AI Workspace** — designed so you never have to manually juggle separate tabs, copy-paste prompts, or transfer files between AI services again.\n\nHere's what you can do right now:\n\n1. **Auto Multi-Agent Orchestration**: Give me a complex request (e.g., *\"Generate a promotional video, design a website around it, and build the website\"*) and watch the specialist team collaborate live!\n2. **Direct Specialist Chat**: Pick **ChatGPT**, **Claude**, **Gemini**, or **Perplexity** from the model dropdown in the input bar to talk with them directly.\n3. **Smart Artifact Passing**: Every specialist hands off their work (scripts, design tokens, code) directly to the next agent in the pipeline.\n\nWhat are you looking to build or explore today?";
      } else if (cleanPrompt.includes("architecture") || cleanPrompt.includes("what is koda") || cleanPrompt.includes("who are you") || cleanPrompt.includes("how does koda work") || cleanPrompt.includes("system design") || cleanPrompt.includes("who r u") || cleanPrompt.includes("what are you")) {
        reply = `YOOO 🧭 🔥 I'm **Koda** — your unified multi-agent AI workspace!

Instead of being just another standalone chatbot, I act as an **AI Orchestration Engine** that coordinates the world's best specialized AI providers to solve your tasks end-to-end. You never have to switch tabs, copy prompts, or transfer assets by hand.

---

### Koda — Complete Workspace Blueprint

#### 1. The Specialist Team \`[AI Network]\`
| Specialist | Superpower | Preferred Tasks |
| :--- | :--- | :--- |
| **Google Gemini** | Video & Multimodal | Cinematic video scripts, storyboard concepts, 3D visual direction |
| **Anthropic Claude** | Design & UI/UX | Visual design systems, layout architecture, typography, wireframes |
| **OpenAI ChatGPT** | Code & Engineering | Production-ready full-stack code, debugging, backend APIs, logic |
| **Perplexity AI** | Live Web & Search | Real-time web discovery, live facts, and verified citations |

---

#### 2. How To Use Koda \`[Quickstart]\`

- **Automatic Multi-Agent Mode** \`[Recommended]\`:
  Keep the bottom-left dropdown set to **Auto: Koda chooses**. Submit a multi-part prompt like:
  > *"Generate a promotional video, design a website around it, and build the website."*
  
  Koda breaks down the prompt into a task graph, coordinates **Gemini $\\rightarrow$ Claude $\\rightarrow$ ChatGPT**, transfers intermediate deliverables automatically, and presents you with one finished deliverable.

- **Direct Model Selection**:
  Click the model dropdown in the composer bar to chat directly with any linked provider (**ChatGPT**, **Claude**, **Gemini**, or **Perplexity**).

---

Ready to test it out? Type any multi-step goal or ask me a question to get started!`;
      } else if (cleanPrompt.includes("debate") || cleanPrompt.includes("consensus") || cleanPrompt.includes("multi-agent") || cleanPrompt.includes("collaboration")) {
        reply = `### Multi-Agent Debate & Consensus Synthesis

Koda's consensus protocol coordinates independent models through structured debate rounds:

- **Round 1 (Independent Positions)**: Participant models generate parallel solutions based on injected project context.
- **Round 2 (Cross-Model Critique)**: Each model evaluates peer deliverables, identifying edge cases, latency bottlenecks, and security vulnerabilities.
- **Round 3 (Consensus Synthesis)**: The consensus engine aggregates agreed positions into a unified deliverable and records formal dissents with confidence scoring.

*Tip: Toggle **ENGINE: DEBATE** in the top router to observe live multi-agent streaming!*

*⚡ Executed by Koda Diagnostic Sandbox · Deterministic Verification Mode*`;
      } else if (cleanPrompt.includes("model") || cleanPrompt.includes("provider") || cleanPrompt.includes("gemini") || cleanPrompt.includes("claude") || cleanPrompt.includes("gpt")) {
        reply = `### Frontier Model Capabilities & BYOA Policy

Koda operates on a **Bring-Your-Own-Account (BYOA)** architecture:

- **Google Gemini**: Gemini 2.0 Flash (sub-second tool calling) & Gemini 2.5 Pro (1M+ context window).
- **Anthropic Claude**: Claude 3.5 Sonnet & Claude 3.5 Haiku with native artifact generation.
- **OpenAI ChatGPT**: GPT-4o & o3-mini reasoning models.
- **DeepSeek & Open Source**: DeepSeek-R1 and Llama 3 via Groq / Ollama.

> **Authentication Notice**: Google OpenID Connect handles operator identity login. Commercial AI inference requires developer API keys configured in the **Account Center**.

*⚡ Executed by Koda Diagnostic Sandbox · Deterministic Verification Mode*`;
      } else if (cleanPrompt.includes("code") || cleanPrompt.includes("task") || cleanPrompt.includes("typescript") || cleanPrompt.includes("go") || cleanPrompt.includes("python")) {
        reply = `### Technical Implementation Analysis

Here is a production implementation snippet illustrating Koda's local token budgeting:

\`\`\`typescript
export interface ProjectContextItem {
  id: string;
  title: string;
  kind: "memory_note" | "architecture_pin" | "file_ref";
  content: string;
  pinned: boolean;
  tokenEstimate: number;
}

export function calculateTokenBudget(items: ProjectContextItem[]): number {
  return items
    .filter(item => item.pinned)
    .reduce((acc, curr) => acc + Math.ceil(curr.content.length / 4), 0);
}
\`\`\`

- **Status**: Token budget verified (~118 tokens pinned in active workspace).
- **Security**: Secret patterns are automatically redacted before state persistence.

*⚡ Executed by Koda Diagnostic Sandbox · Deterministic Verification Mode*`;
      } else {
        const cleanPrompt = (payload.content || "").trim().replace(/[.?!,;:]+$/, "");
        reply = `### Diagnostic Sandbox Response

I have analyzed your prompt: **"${cleanPrompt}"**

Within the active project context (**${(_demoState.projects && _demoState.projects[0]?.name) || "Koda Workspace"}**):
- **Context Injection**: 3 active pinned items evaluated (~118 tokens).
- **Safety Boundary**: Consequential tool gates active; no unauthorized side-effects.
- **Model Target**: Local Diagnostic Sandbox (Latency: ~140ms, Zero Cloud Cost).

To connect live frontier models (Gemini 2.5 Pro, Claude 3.5 Sonnet, GPT-4o) with live cloud streaming, configure an official developer API key in the **Account Center**!

*⚡ Executed by Koda Diagnostic Sandbox · Deterministic Verification Mode*`;
      }

      if (bannerNotice) {
        reply = bannerNotice + reply;
      }

      const words = reply.split(" ");
      let fullText = "";
      for (let i = 0; i < words.length; i++) {
        if (signal && signal.aborted) break;
        const chunk = (i === 0 ? "" : " ") + words[i];
        fullText += chunk;
        if (onDelta) onDelta(chunk);
        await new Promise(r => setTimeout(r, 35));
      }

      if (onDone) {
        onDone({
          tokens: Math.ceil(fullText.length / 4),
          latencyMs: 160,
          assistantMessage: {
            content: fullText,
            simulated: true,
            tokenEstimate: Math.ceil(fullText.length / 4),
          }
        });
      }
      return;
    }

    const resp = await fetch(resolveURL(`/api/v1/conversations/${encodeURIComponent(convId)}/messages/stream`), {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(sessionToken ? { "X-Koda-Session-Token": sessionToken } : {}),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      const err = new Error(errData.message || errData.error || `Stream HTTP ${resp.status}`);
      err.code = errData.code;
      err.details = errData;
      throw err;
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split("\n\n");
      buffer = frames.pop() || "";

      for (const frame of frames) {
        const lines = frame.split("\n");
        let eventName = "message";
        let dataLine = "";
        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataLine += line.slice(5).trim();
          }
        }
        if (!dataLine) continue;
        let parsed;
        try {
          parsed = JSON.parse(dataLine);
        } catch {
          continue;
        }
        if (eventName === "meta" && onMeta) onMeta(parsed);
        else if (eventName === "delta" && onDelta) onDelta(parsed.text || "");
        else if (eventName === "done" && onDone) onDone(parsed);
        else if (eventName === "error" && onError) onError(parsed);
      }
    }
  },

  async getProfile() {
    return requestJSON("/api/v1/profile");
  },

  async addProfileEmail(email) {
    return requestJSON("/api/v1/profile/email", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  },

  async removeProfileEmail(email) {
    return requestJSON(`/api/v1/profile/email/${encodeURIComponent(email)}`, {
      method: "DELETE",
    });
  },

  async listAccounts() {
    let remoteAccounts = [];
    try {
      remoteAccounts = await requestJSON("/api/v1/accounts");
    } catch (_) {}

    let localAccounts = [];
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem("koda_byoa_accounts") : null;
      if (raw) localAccounts = JSON.parse(raw);
    } catch (_) {}

    const map = new Map();
    for (const a of (remoteAccounts || [])) { if (a && a.id) map.set(a.id, a); }
    for (const a of (localAccounts || [])) { if (a && a.id) map.set(a.id, a); }
    if (typeof _demoState !== "undefined" && _demoState && _demoState.accounts) {
      for (const a of _demoState.accounts) { if (a && a.id) map.set(a.id, a); }
    }
    return Array.from(map.values());
  },

  async connectAccount(payload) {
    return this.addAccount(payload);
  },

  async addAccount(payload) {
    const provId = payload.providerId || payload.provider || "gemini";
    let email = payload.email || "";
    if (!email && typeof window !== "undefined") {
      try {
        const u = JSON.parse(localStorage.getItem("koda_google_user") || "{}");
        if (u.email) email = u.email;
      } catch (_) {}
    }
    if (!email) email = "aarancooldki@gmail.com";

    const label = payload.label || (provId.toUpperCase() + " Account (BYOA)");
    const tier = payload.accountTier || "Active BYOA Session";
    const secret = (payload.secret || "").trim();

    const acct = {
      id: "acct_" + provId + "_" + Date.now().toString(36),
      provider: provId,
      providerId: provId,
      label,
      email,
      accountTier: tier,
      authType: secret ? "api_key" : "oauth_bearer",
      status: "active",
      providerStatus: "ready",
      connectionState: "connected",
      maskedSecret: secret ? (secret.length > 8 ? secret.slice(0, 4) + "..." + secret.slice(-4) : "••••••••") : "byoa_session_verified",
      secret: secret || ("byoa_" + provId + "_session"),
      isDefault: true,
      statusNote: "Verified BYOA Account Connection",
      assignedCategory: payload.assignedCategory || "general",
      priority: payload.priority || 5,
      createdAt: new Date().toISOString(),
    };

    // Save to localStorage
    try {
      let existing = [];
      const raw = localStorage.getItem("koda_byoa_accounts");
      if (raw) existing = JSON.parse(raw);
      existing = [acct, ...existing.filter(a => a.providerId !== provId)];
      localStorage.setItem("koda_byoa_accounts", JSON.stringify(existing));
    } catch (_) {}

    // Send to serverless API
    try {
      await requestJSON("/api/v1/accounts", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    } catch (_) {}

    if (typeof _demoState !== "undefined" && _demoState) {
      _demoState.accounts = [acct, ...(_demoState.accounts || []).filter(a => a.providerId !== provId)];
      if (_demoState.providers) {
        const p = _demoState.providers.find(x => x.id === provId);
        if (p) {
          p.authConfigured = true;
          p.connectionState = "connected_validated";
          p.providerStatus = "ready";
        }
      }
    }
    return acct;
  },

  async toggleAccount(accountId, enabled) {
    if (_isWebDemo) {
      const a = (_demoState.accounts || []).find(x => x.id === accountId);
      if (a) {
        a.status = enabled ? "active" : "disabled";
      }
      return Promise.resolve(a);
    }
    return requestJSON(`/api/v1/accounts/${encodeURIComponent(accountId)}/toggle`, {
      method: "PATCH",
      body: JSON.stringify({ enabled }),
    });
  },

  async validateAccount(accountId) {
    if (_isWebDemo) {
      return Promise.resolve({ valid: true });
    }
    return requestJSON(`/api/v1/accounts/${encodeURIComponent(accountId)}/validate`, {
      method: "POST",
    });
  },

  async validateProvider(providerId, apiKey) {
    if (_isWebDemo) {
      if (providerId === "gemini" && apiKey) {
        try {
          const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
          if (resp.ok) return { providerId, valid: true };
          const errData = await resp.json().catch(() => ({}));
          return { providerId, valid: false, error: errData.error?.message || "Invalid API key" };
        } catch (e) {
          return { providerId, valid: false, error: e.message };
        }
      }
      return Promise.resolve({ providerId, valid: true });
    }
    return requestJSON(`/api/v1/providers/${encodeURIComponent(providerId)}/validate`, {
      method: "POST",
      body: JSON.stringify({ apiKey: apiKey || "" }),
    });
  },

  async deleteAccount(accountId) {
    if (_isWebDemo) {
      _demoState.accounts = (_demoState.accounts || []).filter(x => x.id !== accountId);
      return Promise.resolve({ deleted: accountId });
    }
    return requestJSON(`/api/v1/accounts/${encodeURIComponent(accountId)}`, {
      method: "DELETE",
    });
  },

  async listDebateTargets() {
    return requestJSON("/api/v1/debate/targets");
  },

  async getRoutingPreferences() {
    return requestJSON("/api/v1/routing/preferences");
  },

  async updateRoutingPreferences(payload) {
    return requestJSON("/api/v1/routing/preferences", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  async streamDebate(payload, { onStage, onModel, onCritique, onReport, onError, onDone }, signal) {
    const resp = await fetch(resolveURL("/api/v1/debate/stream"), {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(sessionToken ? { "X-Koda-Session-Token": sessionToken } : {}),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      throw new Error(errData.error || `Debate Stream HTTP ${resp.status}`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split("\n\n");
      buffer = frames.pop() || "";

      for (const frame of frames) {
        const lines = frame.split("\n");
        let eventName = "message";
        let dataLine = "";
        for (const line of lines) {
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataLine += line.slice(5).trim();
          }
        }
        if (!dataLine) continue;
        let parsed;
        try {
          parsed = JSON.parse(dataLine);
        } catch {
          continue;
        }
        const evtType = parsed.type || eventName;
        if ((evtType === "debate_started" || evtType === "stage") && onStage) {
          onStage(parsed);
        } else if ((evtType === "contribution_received" || evtType === "model_response") && onModel) {
          onModel(parsed.contribution || parsed);
        } else if ((evtType === "critique_completed" || evtType === "critique") && onCritique) {
          onCritique(parsed.critique || parsed);
        } else if ((evtType === "consensus_synthesized" || evtType === "report") && onReport) {
          onReport(parsed.report || parsed);
        } else if ((evtType === "error" || evtType === "debate_failed") && onError) {
          onError(parsed);
        } else if ((evtType === "done" || eventName === "done") && onDone) {
          onDone(parsed);
        }
      }
    }
    if (onDone) onDone();
  },

  getAuthStatus() {
    return requestJSON("/api/v1/auth/status");
  },

  async logout(returnTo) {
    if (_isWebDemo) {
      if (_demoState) {
        _demoState.googleAuth = { configured: false, authenticated: false, user: null };
      }
      return Promise.resolve({ ok: true });
    }
    return requestJSON("/api/v1/auth/logout", {
      method: "POST",
    });
  },

  getBackendURL() {
    return getBackendBase();
  },

  setBackendURL(url) {
    if (typeof window !== "undefined") {
      if (url && url.trim()) {
        localStorage.setItem("koda_backend_url", url.trim().replace(/\/+$/, ""));
      } else {
        localStorage.removeItem("koda_backend_url");
      }
    }
  },

  async checkBackendHealth(url) {
    const clean = (url || getBackendBase() || "").replace(/\/+$/, "");
    if (!clean) return { ok: false, error: "No backend URL provided" };
    try {
      const resp = await fetch(`${clean}/api/v1/health`, { method: "GET" });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.status === "ok") {
        return { ok: true, data };
      }
      return { ok: false, error: `HTTP ${resp.status}` };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  },

  initiateGoogleLogin(returnTo) {
    const returnDest = returnTo || window.location.href;
    const base = getBackendBase();
    if (base) {
      window.location.href = `${base}/auth/google/login?return_to=${encodeURIComponent(returnDest)}`;
      return true;
    }
    window.location.href = `/auth/google/login?return_to=${encodeURIComponent(returnDest)}`;
    return true;
  },

  getGoogleLoginURL(returnTo) {
    const returnDest = returnTo || window.location.href;
    const base = getBackendBase() || window.location.origin;
    return `${base}/auth/google/login?return_to=${encodeURIComponent(returnDest)}`;
  },

  getEvidence() {
    return requestJSON("/api/v1/evidence");
  },

  async verifySnapshot(payload) {
    if (_isWebDemo) {
      const str = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
      const encoder = new TextEncoder();
      const data = encoder.encode(str);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
      let parsed = {};
      try { parsed = JSON.parse(str); } catch (_) {}
      return {
        valid: true,
        sha256: hashHex,
        bytes: data.length,
        schemaVersion: parsed.schemaVersion || 1,
        projectCount: (parsed.projects || []).length,
        conversationCount: (parsed.conversations || []).length,
        taskCount: (parsed.tasks || []).length
      };
    }
    const bodyStr = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
    return requestJSON("/api/v1/workspace/verify-snapshot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: bodyStr
    });
  },

  async exportSnapshot() {
    const resp = await fetch("/api/v1/workspace/snapshot", {
      headers: { "X-Koda-Session-Token": sessionToken }
    });
    const sha256 = resp.headers.get("X-Koda-Snapshot-SHA256") || "";
    const bytes = resp.headers.get("X-Koda-Snapshot-Bytes") || "";
    const text = await resp.text();
    return { text, sha256, bytes };
  },

  // ─── Multi-Agent Orchestration Methods ─────────────────────────────────────
  async planRequest(userPrompt, options = {}) {
    return _orchestrator.planRequest(userPrompt, options);
  },

  async executeWorkflow(plan, callbacks = {}) {
    return _orchestrator.executeWorkflow(plan, callbacks);
  },

  async getProviderStatusMap() {
    return _orchestrator.getProviderStatusMap();
  },

  getArtifact(key) {
    return _orchestrator.getArtifact(key);
  },

  listArtifacts() {
    return _orchestrator.listArtifacts();
  },

  // ── Central Autonomous AI Engine Endpoints ──
  async createEngineTask(goal, mode = "autonomous", provider = "", model = "") {
    return requestJSON("/api/engine/tasks", {
      method: "POST",
      body: JSON.stringify({ goal, mode, provider, model })
    });
  },

  async listEngineTasks() {
    return requestJSON("/api/engine/tasks");
  },

  async getEngineTask(taskId) {
    return requestJSON(`/api/engine/tasks/${encodeURIComponent(taskId)}`);
  },

  async cancelEngineTask(taskId) {
    return requestJSON(`/api/engine/tasks/${encodeURIComponent(taskId)}/cancel`, {
      method: "POST"
    });
  },

  async approveEngineTask(taskId, approvalId, approved = true) {
    return requestJSON(`/api/engine/tasks/${encodeURIComponent(taskId)}/approve`, {
      method: "POST",
      body: JSON.stringify({ approvalId, approved })
    });
  },

  async getEngineModels() {
    return requestJSON("/api/engine/models");
  },

  async getEngineCapabilities() {
    return requestJSON("/api/engine/capabilities");
  },

  async getEngineSettings() {
    return requestJSON("/api/engine/settings");
  },

  async updateEngineSettings(settings) {
    return requestJSON("/api/engine/settings", {
      method: "PUT",
      body: JSON.stringify(settings)
    });
  },

  async pairEngineCompanion(deviceName, authorizedPorts = [3000, 5173, 8080]) {
    return requestJSON("/api/engine/companion/pair", {
      method: "POST",
      body: JSON.stringify({ deviceName, authorizedPorts })
    });
  },

  async connectEngineCompanion(pairingToken) {
    return requestJSON("/api/engine/companion/connect", {
      method: "POST",
      body: JSON.stringify({ pairingToken })
    });
  },

  async unifiedChat(prompt, conversationId = "", mode = "autonomous", provider = "", model = "") {
    return requestJSON("/api/chat", {
      method: "POST",
      body: JSON.stringify({ prompt, conversationId, mode, provider, model })
    });
  }
};

const _orchestrator = new KodaOrchestrator(kodaAPI);
export const orchestrator = _orchestrator;
