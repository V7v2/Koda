// Koda — main entry point (ES2024, native modules)
// Replaces the old monolithic main.js.
// Imports: store, dispatch, render, stream adapter, legacy API client.

import { kodaAPI } from "./api.js";
import { setStreamToken, openKodaStream, openMockStream, openSplitConsensusMock } from "./koda-stream.js";
import {
  getState, setState, resetFeed, showToast, subscribe,
  getActiveConversation, setActiveConversation,
  appendMessageToActive, updateActiveMessage, appendActiveAssistantDelta, updateConversationTitle,
} from "./koda-store.js";
import { dispatch } from "./koda-dispatch.js";
import { render, autoScroll } from "./koda-render.js";
import { initVideoBackground } from "../scripts/koda-shared.js";

export async function reloadBootstrap(silent = true) {
  let data;
  try {
    data = await kodaAPI.bootstrap();
  } catch (e) {
    if (!silent) throw e;
    return false;
  }

  const tok = data.sessionToken || "";
  setStreamToken(tok);
  kodaAPI.setSessionToken(tok);

  const isNativeAuthed = !!(data.nativeAuth && data.nativeAuth.authenticated && data.nativeAuth.user);
  const isGoogleServerAuthed = !!(data.googleAuth && data.googleAuth.authenticated && data.googleAuth.user);
  let savedGoogleUser = null;
  if (!isNativeAuthed && (isGoogleServerAuthed || data.isWebDemo)) {
    try {
      const raw = localStorage.getItem("koda_google_user");
      if (raw) savedGoogleUser = JSON.parse(raw);
    } catch (_) {}
  }

  let savedAccounts = [];
  try {
    const raw = localStorage.getItem("koda_byoa_accounts");
    if (raw) savedAccounts = JSON.parse(raw);
  } catch (_) {}

  if (savedGoogleUser && !savedAccounts.some(a => a.providerId === "gemini")) {
    savedAccounts.unshift({
      id: "acct_gemini_" + (savedGoogleUser.sub || "primary"),
      provider: "gemini",
      providerId: "gemini",
      label: "Google Gemini (BYOA)",
      email: savedGoogleUser.email,
      accountTier: "Google Workspace / AI Account",
      authType: "oauth_bearer",
      status: "active",
      providerStatus: "ready",
      connectionState: "connected",
      maskedSecret: "byoa_google_oidc_verified",
      statusNote: "Connected via Google OIDC Account Session",
      isPrimary: true,
      createdAt: new Date().toISOString()
    });
    try {
      localStorage.setItem("koda_byoa_accounts", JSON.stringify(savedAccounts));
    } catch (_) {}
  }

  const mergedMap = new Map();
  for (const a of (data.accounts || [])) { if (a && a.id) mergedMap.set(a.id, a); }
  for (const a of savedAccounts) { if (a && a.id) mergedMap.set(a.id, a); }

  const accounts = Array.from(mergedMap.values()).map(a => ({
    ...a,
    _uiState: a.status === "active" ? "ready" : "expired",
    masked_key: a.maskedSecret || "••••••••",
    quota_used: 0,
    quota_total: 10000,
  }));

  const activeProviderIds = new Set(accounts.filter(a => a.status === "active").map(a => a.providerId || a.provider));

  const providers = (data.providers || []).map(p => {
    if (activeProviderIds.has(p.id)) {
      return {
        ...p,
        authConfigured: true,
        connectionState: "connected_validated",
        providerStatus: "ready",
        statusNote: "Active BYOA Account Connected"
      };
    }
    return p;
  });

  const conversations = data.conversations || [];
  const projects = data.projects || [];
  const initialConv = conversations.length > 0 ? conversations[0] : null;

  setState({
    bootstrapped: true,
    isWebDemo: !!data.isWebDemo,
    sessionToken: tok,
    profile: data.profile || (savedGoogleUser ? {
      id: `user_google_${savedGoogleUser.sub}`,
      email: savedGoogleUser.email,
      name: savedGoogleUser.name,
      authStatus: "google_authenticated",
      isPrimary: true,
      linkedEmails: [savedGoogleUser.email],
      googleIdentity: savedGoogleUser
    } : null),
    googleAuth: isNativeAuthed
      ? { configured: !!(data.googleAuth && data.googleAuth.configured), authenticated: false, user: null }
      : ((data.googleAuth && data.googleAuth.user) ? data.googleAuth : (savedGoogleUser ? {
          configured: !!(data.googleAuth && data.googleAuth.configured),
          authenticated: true,
          user: savedGoogleUser
        } : {
          configured: !!(data.googleAuth && data.googleAuth.configured),
          authenticated: false,
          user: null
        })),
    nativeAuth: data.nativeAuth || {
      enabled: true,
      authenticated: false,
      authMethod: "",
      user: null,
      emailProviderConfigured: false,
    },
    accounts,
    conversations,
    providers,
    targetEcosystems: data.targetEcosystems || [],
    routingPreferences: data.routingPreferences || {
      defaultCodingPolicy: "ask_each_time",
      multiModelCollaboration: false,
    },
    projects,
    tools: data.tools || [],
    toolApprovals: data.toolApprovals || [],
    auditLog: data.auditLog || [],
    evidenceLedger: data.evidenceLedger || [],
    activeProjectId: (projects && projects[0]?.id) || "proj_genesis01",
    activeConversationId: initialConv ? initialConv.id : null,
    routingMode: (data.userModelPreferences?.routingMode === "manual") ? "manual" : "auto",
    router: { ...getState().router, mode: (data.userModelPreferences?.routingMode === "manual") ? "manual" : "auto" },
    executableModels: Array.isArray(data.executableModels) ? data.executableModels : [],
    userModelPreferences: data.userModelPreferences || { routingMode: "auto", preferredManualModel: "", enabledModels: [] },
    hasConfiguredProviders: !!data.hasConfiguredProviders,
    wallet: data.wallet || null,
    selectedProviderId: (() => {
      const prefs = data.userModelPreferences || {};
      if (prefs.routingMode !== "manual") return "auto";
      const execs = (data.executableModels || []).filter(m => m.executable && (prefs.enabledModels || []).includes(m.key));
      if (prefs.preferredManualModel && execs.some(m => m.key === prefs.preferredManualModel)) {
        return prefs.preferredManualModel.split("/")[0];
      }
      return execs[0]?.providerId || "";
    })(),
    selectedModelId: (() => {
      const prefs = data.userModelPreferences || {};
      if (prefs.routingMode !== "manual") return "auto";
      const execs = (data.executableModels || []).filter(m => m.executable && (prefs.enabledModels || []).includes(m.key));
      if (prefs.preferredManualModel && execs.some(m => m.key === prefs.preferredManualModel)) {
        return prefs.preferredManualModel.split("/")[1];
      }
      return execs[0]?.modelId || "";
    })(),
    composer: { draft: "", state: "empty", queued: 0 },
    conn: "closed",
  });

  // Hydrate live wallet summary & packages asynchronously
  await Promise.all([
    kodaAPI.getWalletSummary().catch(() => null),
    kodaAPI.getWalletTransactions().catch(() => null),
    kodaAPI.getWalletUsage().catch(() => null),
    kodaAPI.getUserPreferences().catch(() => null),
  ]).then(([walSum, walTx, walUsage, userPrefsRes]) => {
    const patch = {};
    if (walSum && walSum.wallet) {
      patch.wallet = walSum.wallet;
      if (Array.isArray(walSum.packages)) patch.walletPackages = walSum.packages;
      if (Array.isArray(walSum.recentTransactions)) patch.walletTransactions = walSum.recentTransactions;
    } else {
      patch.wallet = data.wallet || null;
      patch.walletTransactions = [];
    }
    if (walTx && Array.isArray(walTx.transactions)) {
      patch.walletTransactions = walTx.transactions;
    }
    if (walUsage) {
      patch.walletUsage = walUsage;
    }
    if (userPrefsRes && userPrefsRes.preferences) {
      const prefs = userPrefsRes.preferences;
      patch.userModelPreferences = prefs;
      patch.routingMode = prefs.routingMode === "manual" ? "manual" : "auto";
      if (Array.isArray(userPrefsRes.executableModels)) {
        patch.executableModels = userPrefsRes.executableModels;
      }
      if (typeof userPrefsRes.hasConfiguredProviders === "boolean") {
        patch.hasConfiguredProviders = userPrefsRes.hasConfiguredProviders;
      }
    }
    if (Object.keys(patch).length > 0) {
      setState(patch);
    }
  });
  return true;
}

if (typeof window !== "undefined") {
  window.__kodaReloadBootstrap = reloadBootstrap;
}

// ─── Bootstrap ────────────────────────────────────────────────────────────────
async function bootstrap() {
  // Mount boot screen immediately
  const root = document.getElementById("koda-app");
  if (!root) return;
  root.innerHTML = `
    <div class="boot-screen">
      <div class="boot-spinner"></div>
      <p class="boot-label">KODA · INITIALIZING</p>
    </div>`;

  try {
    await reloadBootstrap(false);
  } catch (e) {
    root.innerHTML = `
      <div class="boot-screen">
        <p class="boot-label" style="color:var(--err);">BOOT FAILED: ${e.message || "Network error"}</p>
        <button class="btn btn--primary" onclick="location.reload()">Retry</button>
      </div>`;
    return;
  }

  // Handle OAuth redirect notifications in URL query params
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get("auth") === "success") {
    let googleUser = null;
    const gAuthParam = urlParams.get("google_auth");
    if (gAuthParam) {
      try {
        googleUser = JSON.parse(atob(gAuthParam.replace(/-/g, "+").replace(/_/g, "/")));
        localStorage.setItem("koda_google_user", JSON.stringify(googleUser));
      } catch (e) {
        try {
          googleUser = JSON.parse(decodeURIComponent(gAuthParam));
          localStorage.setItem("koda_google_user", JSON.stringify(googleUser));
        } catch (_) {}
      }
    }
    if (!googleUser) {
      try {
        const stored = localStorage.getItem("koda_google_user");
        if (stored) googleUser = JSON.parse(stored);
      } catch (_) {}
    }
    if (googleUser) {
      setState({
        profile: {
          id: `user_google_${googleUser.sub}`,
          email: googleUser.email,
          name: googleUser.name,
          authStatus: "google_authenticated",
          isPrimary: true,
          linkedEmails: [googleUser.email],
          googleIdentity: googleUser
        },
        googleAuth: {
          configured: true,
          authenticated: true,
          user: googleUser
        }
      });
      showToast(`Signed in with Google as ${googleUser.email}`, "ok", 4500);
    } else {
      showToast("Signed in with Google successfully", "ok", 4000);
    }
    const sessionParam = urlParams.get("session");
    if (sessionParam) {
      kodaAPI.setSessionToken(sessionParam);
      setStreamToken(sessionParam);
      setState({ sessionToken: sessionParam });
    }
    window.history.replaceState(null, "", window.location.pathname);
  } else if (urlParams.get("auth") === "logged_out") {
    localStorage.removeItem("koda_google_user");
    setState({
      googleAuth: {
        configured: true,
        authenticated: false,
        user: null
      }
    });
    showToast("Signed out of Google session", "ok", 3000);
    window.history.replaceState(null, "", window.location.pathname);
  } else if (urlParams.get("auth_error")) {
    const errCode = urlParams.get("auth_error");
    if (errCode === "google_oauth_not_configured") {
      showToast("Google OAuth 2.0 is not configured in backend .env", "warn", 6000);
      setState({ googleAuthModalOpen: true });
    } else {
      showToast("Google authentication notice: " + errCode, "err", 6000);
    }
    window.history.replaceState(null, "", window.location.pathname);
  }

  // Initial render
  render();
  try { initVideoBackground(); } catch (_) {}
  try { initGoogleOneTap(); } catch (_) {}

  // Wire re-render on every state change
  subscribe(() => {
    render();
    autoScroll();
  });

  // Dev: check if we're on the mock stream path
  if (location.search.includes("mock=split")) {
    startMockStream("split");
  } else if (location.search.includes("mock=1") || location.pathname.includes("/dev/")) {
    startMockStream("full");
  }

  // Attach global event handlers
  attachGlobalHandlers(tok);
}

function initGoogleOneTap() {
  const s = getState();
  const isNativeAuthed = !!(s.nativeAuth && s.nativeAuth.authenticated && s.nativeAuth.user);
  const isGoogleAuthed = !!(s.googleAuth && s.googleAuth.authenticated && s.googleAuth.user);
  if (isNativeAuthed || isGoogleAuthed) return;
  try {
    if (sessionStorage.getItem("koda_onetap_dismissed") === "1") return;
  } catch (_) {}

  const clientId = s.googleAuth?.clientId || "996217055398-nb71jjvd4pjmscb2spjtv1dtfckocpob.apps.googleusercontent.com";
  if (!clientId) return;

  const startPrompt = () => {
    if (!window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      auto_select: false,
      cancel_on_tap_outside: true,
      callback: async (response) => {
        if (!response?.credential) return;
        try {
          const res = await kodaAPI.googleOneTapLogin(response.credential);
          if (res?.user) {
            localStorage.setItem("koda_google_user", JSON.stringify(res.user));
            await reloadBootstrap(true);
            showToast(`Signed in with Google as ${res.user.email}`, "ok", 4000);
          }
        } catch (err) {
          showToast(err.message || "Google sign-in failed", "err", 4000);
        }
      },
    });
    window.google.accounts.id.prompt((notification) => {
      if (notification.isDismissedMoment?.() || notification.isSkippedMoment?.()) {
        try { sessionStorage.setItem("koda_onetap_dismissed", "1"); } catch (_) {}
      }
    });
  };

  if (window.google?.accounts?.id) {
    startPrompt();
    return;
  }
  const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
  if (existing) {
    existing.addEventListener("load", startPrompt, { once: true });
    return;
  }
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.async = true;
  script.defer = true;
  script.onload = startPrompt;
  document.head.appendChild(script);
}

// ─── Handlers ─────────────────────────────────────────────────────────────────
function attachGlobalHandlers(tok) {
  // Composer send
  document.addEventListener("koda:send", async (e) => {
    const { prompt } = e.detail;
    if (!prompt?.trim()) return;

    const s = getState();
    const activeAccounts = (s.accounts || []).filter(a => a._uiState === "ready" || a._uiState === "active" || a.status === "active");
    const requestedProv = e.detail?.providerId || s.selectedProviderId || "auto";

    // Clear draft from textarea
    const ta = document.getElementById("koda-textarea");
    if (ta) { ta.value = ""; ta.style.height = "auto"; }

    setState({ composer: { ...getState().composer, draft: "", state: "sending" } });

    // Multi-Agent Debate mode
    if (s.router.mode === "debate") {
      const prefs = s.routingPreferences || {};
      const targets = (s.debateTargets && s.debateTargets.length > 0)
        ? s.debateTargets
        : (activeAccounts.length > 0
            ? activeAccounts.slice(0, 3).map(a => ({
                accountId: a.id,
                providerId: a.provider || a.providerId || "koda-sandbox",
                modelId: a.defaultModel || "gemini-2.0-flash",
              }))
            : [
                { providerId: "koda-sandbox", modelId: "koda-diagnostic-v1", modelName: "Diagnostic v1 (Simulated)" },
                { providerId: "koda-sandbox", modelId: "koda-critic-v1", modelName: "Critic v1 (Simulated)" },
              ]
          );

      if (!prefs.multiModelCollaboration && !e.detail?.optInCollaboration) {
        setState({
          pendingCollaboration: { prompt, targets },
          composer: { ...getState().composer, state: "ready" },
        });
        render();
        return;
      }

      resetFeed();
      render();

      let closeStream = null;
      if (s.isWebDemo) {
        showToast("Initiating Multi-Model Debate & Consensus Engine...", "ok", 3000);
        closeStream = openMockStream(dispatch);
        setState({ closeStream, composer: { ...getState().composer, state: "locked" } });
        return;
      }

      try {
        closeStream = openKodaStream(
          "session-" + Date.now(),
          dispatch,
          {
            endpoint: "/api/v1/debate/stream",
            payload: { prompt, targets, mode: "debate", optInCollaboration: true },
          }
        );
        setState({ closeStream, composer: { ...getState().composer, state: "locked" } });
      } catch (err) {
        showToast("Failed to start debate: " + err.message, "err");
        setState({ composer: { ...getState().composer, state: "error" } });
      }
      return;
    }

    // Standard Managed Conversation Flow (Zero local bridges, zero client fake fallbacks)
    const activeMode = (s.routingMode === "manual") ? "manual" : "auto";
    let provId = "auto";
    let modId = "auto";

    if (activeMode === "manual") {
      provId = e.detail?.providerId || s.selectedProviderId || "";
      modId = e.detail?.modelId || s.selectedModelId || "";
      if (!provId || provId === "auto" || !modId || modId === "auto") {
        showToast("Select an enabled model in Manual mode or switch to Auto.", "warn", 3500);
        setState({ composer: { ...getState().composer, state: "ready" } });
        return;
      }
    }

    let activeConv = getActiveConversation();
    // Ownerless legacy seed conversations cannot be billed/executed on /api/chat -> create a user-owned conversation automatically
    if (!activeConv || !activeConv.userId) {
      const projId = (s.projects && s.projects[0]?.id) || "proj_genesis01";
      try {
        activeConv = await kodaAPI.createConversation({
          projectId: projId,
          title: "Workspace Session",
          providerId: activeMode === "manual" ? provId : "",
          modelId: activeMode === "manual" ? modId : "",
        });
        setState({
          conversations: [activeConv, ...(getState().conversations || []).filter(c => c.id !== activeConv.id)],
          activeConversationId: activeConv.id,
        });
      } catch (err) {
        showToast("Failed to start conversation: " + err.message, "err");
        setState({ composer: { ...getState().composer, state: "error" } });
        return;
      }
    }

    const userMsgId = "msg_user_" + Date.now();
    const assistantMsgId = "msg_asst_" + Date.now();

    const userMsg = {
      id: userMsgId,
      conversationId: activeConv.id,
      role: "user",
      content: prompt,
      providerId: provId,
      modelId: modId,
      createdAt: new Date().toISOString(),
    };

    const assistantMsg = {
      id: assistantMsgId,
      conversationId: activeConv.id,
      role: "assistant",
      content: "",
      providerId: provId,
      modelId: modId,
      simulated: provId === "koda-sandbox",
      isStreaming: true,
      createdAt: new Date().toISOString(),
    };

    appendMessageToActive(userMsg);
    appendMessageToActive(assistantMsg);
    setState({
      conn: "live",
      scrollAtBottom: true,
      composer: { ...getState().composer, state: "sending" }
    });
    render();
    autoScroll();

    const abortCtrl = new AbortController();
    setState({
      closeStream: () => abortCtrl.abort()
    });

    try {
      await kodaAPI.streamMessage(
        activeConv.id,
        {
          content: prompt,
          mode: activeMode,
          providerId: provId,
          modelId: modId,
          confirmedCodingSelection: !!e.detail?.confirmedCodingSelection,
        },
        {
          onMeta: (meta) => {
            updateActiveMessage(assistantMsgId, {
              providerId: meta.providerId || provId,
              modelId: meta.modelId || modId,
            });
            if (meta.conversationTitle) {
              updateConversationTitle(activeConv.id, meta.conversationTitle);
            }
            render();
          },
          onDelta: (text) => {
            appendActiveAssistantDelta(assistantMsgId, text);
            render();
            autoScroll();
          },
          onDone: (doneData = {}) => {
            const finalMsg = doneData.assistantMessage || {};
            if (doneData.conversationTitle) {
              updateConversationTitle(activeConv.id, doneData.conversationTitle);
            }
            updateActiveMessage(assistantMsgId, {
              isStreaming: false,
              providerId: doneData.provider || undefined,
              modelId: doneData.model || undefined,
              content: finalMsg.content || undefined,
              tokens: doneData.usage?.TotalTokens || finalMsg.tokenEstimate || doneData.tokens,
              latencyMs: doneData.latencyMs,
              simulated: finalMsg.simulated ?? false,
            });
            setState({
              conn: "closed",
              closeStream: null,
              composer: { ...getState().composer, state: "ready" }
            });
            render();
            autoScroll();

            // Refresh live wallet balance, usage, and sidebar conversation titles (including async AI title updates)
            Promise.all([
              kodaAPI.getWalletSummary().catch(() => null),
              kodaAPI.getWalletUsage().catch(() => null),
              kodaAPI.getWalletTransactions().catch(() => null),
            ]).then(([walSum, walUsage, walTx]) => {
              const patch = {};
              if (walSum?.wallet) patch.wallet = walSum.wallet;
              if (walUsage) patch.walletUsage = walUsage;
              if (walTx?.transactions) patch.walletTransactions = walTx.transactions;
              if (Object.keys(patch).length > 0) {
                setState(patch);
                render();
              }
            });
            setTimeout(() => {
              kodaAPI.bootstrap().then(b => {
                if (b && Array.isArray(b.conversations)) {
                  const updated = b.conversations.find(c => c.id === activeConv.id);
                  if (updated && updated.title) {
                    updateConversationTitle(activeConv.id, updated.title);
                    render();
                  }
                }
              }).catch(() => {});
            }, 2500);
          },
          onError: (errData) => {
            const isInsufficientBalance = errData.code === "INSUFFICIENT_BALANCE" || (errData.error && errData.error.toLowerCase().includes("insufficient"));
            const errorMsg = isInsufficientBalance
              ? "You're running low on Koda credits. Your current balance isn't sufficient for this request. Add credits to continue."
              : (errData.error || "Generation error");
            updateActiveMessage(assistantMsgId, {
              isStreaming: false,
              isError: true,
              error_code: errData.code || "STREAM_ERROR",
              error_msg: errorMsg,
              insufficientBalance: isInsufficientBalance,
            });
            showToast(errorMsg, isInsufficientBalance ? "warn" : "err", 4000);
            setState({
              conn: "closed",
              closeStream: null,
              composer: { ...getState().composer, state: "error" }
            });
            render();
          }
        },
        abortCtrl.signal
      );
    } catch (err) {
      if (err.code === "CODING_SELECTION_REQUIRED") {
        const curConv = getActiveConversation();
        if (curConv && curConv.messages) {
          curConv.messages = curConv.messages.filter(m => m.id !== assistantMsgId);
        }
        setState({
          pendingCodingTask: {
            conversationId: activeConv.id,
            prompt,
            details: err.details || {},
            eligibleProviders: err.details?.eligibleProviders || [],
            unavailableProviders: err.details?.unavailableProviders || [],
          },
          conn: "closed",
          closeStream: null,
          composer: { ...getState().composer, state: "ready" },
        });
        render();
        return;
      }
      if (err.name === "AbortError") {
        updateActiveMessage(assistantMsgId, { isStreaming: false, isInterrupted: true });
      } else {
        const isInsufficientBalance = err.code === "INSUFFICIENT_BALANCE" || (err.message && err.message.toLowerCase().includes("insufficient"));
        const errorMsg = isInsufficientBalance
          ? "You're running low on Koda credits. Your current balance isn't sufficient for this request. Add credits to continue."
          : (err.message || "Failed to stream message");
        updateActiveMessage(assistantMsgId, {
          isStreaming: false,
          isError: true,
          error_code: err.code || "REQUEST_FAILED",
          error_msg: errorMsg,
          insufficientBalance: isInsufficientBalance,
        });
        showToast(errorMsg, isInsufficientBalance ? "warn" : "err", 4000);
      }
      setState({
        conn: "closed",
        closeStream: null,
        composer: { ...getState().composer, state: "ready" }
      });
      render();
    }
  });

  // Stop stream
  document.addEventListener("koda:stop-stream", () => {
    const s = getState();
    if (typeof s.closeStream === "function") {
      s.closeStream();
      setState({ closeStream: null, composer: { ...s.composer, state: "ready" }, conn: "closed" });
    }
  });
}

// ─── Mock stream launcher ─────────────────────────────────────────────────────
function startMockStream(kind = "full") {
  resetFeed();

  // Seed mock accounts if none
  if (getState().accounts.length === 0) {
    setState({
      accounts: [
        { id: "acct-a", label: "kai@work", provider: "anthropic", masked_key: "••••3f9a", _uiState: "ready", quota_used: 7600, quota_total: 10000 },
        { id: "acct-b", label: "kai@personal", provider: "openai",    masked_key: "••••9c2d", _uiState: "cooling", quota_used: 10000, quota_total: 10000, resets_at: "14:00 UTC" },
        { id: "acct-c", label: "work-gemini",  provider: "google",    masked_key: "••••8e1b", _uiState: "exhausted", quota_used: 10000, quota_total: 10000, resets_at: "00:00 UTC" },
      ],
      cooldowns: { "acct-b": 42 },
    });
  }

  render();

  let close;
  if (kind === "split") {
    close = openSplitConsensusMock(dispatch);
  } else {
    close = openMockStream(dispatch);
  }
  setState({ closeStream: close });
}

// ─── Application Bootstrap Initialization ─────────────────────────────────────
// Safe against late-loading modules where DOMContentLoaded already fired
function launchApp() {
  if (location.pathname.startsWith("/dev")) {
    bootstrap().then(() => {
      const kind = location.search.includes("split") ? "split" : "full";
      setTimeout(() => startMockStream(kind), 500);
    }).catch(err => {
      console.error("Koda bootstrap error:", err);
    });
  } else {
    bootstrap().catch(err => {
      console.error("Koda bootstrap error:", err);
      const root = document.getElementById("koda-app");
      if (root) {
        root.innerHTML = `
          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#F3EDE0;color:#1A1A1A;font-family:sans-serif;text-align:center;padding:20px;">
            <h2 style="margin-bottom:8px;">Koda Workspace Initialization Notice</h2>
            <p style="color:#666;max-width:500px;margin-bottom:16px;">${err?.message || "An unexpected error occurred while starting the workspace interface."}</p>
            <button onclick="location.reload()" style="padding:8px 16px;background:#C85A32;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:600;">Reload Workspace</button>
          </div>`;
      }
    });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", launchApp);
} else {
  launchApp();
}
