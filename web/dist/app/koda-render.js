// koda-render.js — Pure DOM renderer for Koda
// All UI is rendered here. Each section is a function that writes innerHTML.
// Call render() after any state change to reconcile.

import { getState, setState, updateTurn, participantLabel, accountLabel, showToast } from "./koda-store.js";
import { kodaAPI } from "./api.js";

// ─── Escape ───────────────────────────────────────────────────────────────────
function esc(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function fmt(n) {
  if (n == null) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

// ─── Safe Markdown Renderer ───────────────────────────────────────────────────
export function renderMarkdownSafe(text) {
  if (!text) return "";
  // 1. Safe HTML escape first to prevent any script or arbitrary tag injection
  let s = esc(text);

  // 2. Extract and protect code blocks
  const codeBlocks = [];
  s = s.replace(/```([a-zA-Z0-9_\-\+]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang, code });
    return `@@KODA_CODE_BLOCK_${idx}@@`;
  });

  // 3. Extract and protect inline code
  const inlineCodes = [];
  s = s.replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = inlineCodes.length;
    inlineCodes.push(code);
    return `@@KODA_INLINE_CODE_${idx}@@`;
  });

  // 4. Headings (###, ##, #)
  s = s.replace(/^### (.*$)/gim, '<h4 style="font-size:13px;font-weight:700;margin:10px 0 4px 0;color:var(--tx-1);letter-spacing:0.02em;">$1</h4>');
  s = s.replace(/^## (.*$)/gim, '<h3 style="font-size:14px;font-weight:700;margin:12px 0 6px 0;color:var(--tx-1);letter-spacing:0.02em;">$1</h3>');
  s = s.replace(/^# (.*$)/gim, '<h2 style="font-size:15px;font-weight:700;margin:14px 0 6px 0;color:var(--tx-1);letter-spacing:0.02em;">$1</h2>');

  // 5. Blockquotes (> ...)
  s = s.replace(/^\&gt; (.*$)/gim, '<blockquote style="border-left:3px solid var(--amber-500);padding-left:10px;margin:6px 0;color:var(--tx-2);font-style:italic;">$1</blockquote>');

  // 6. Strong / bold (**text** or __text__)
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong style="color:var(--tx-1);font-weight:600;">$1</strong>');
  s = s.replace(/__([^_]+)__/g, '<strong style="color:var(--tx-1);font-weight:600;">$1</strong>');

  // 7. Emphasis / italic (*text* or _text_)
  s = s.replace(/\*([^*]+)\*/g, '<em style="color:var(--tx-2);">$1</em>');
  s = s.replace(/\b_([^_]+)_\b/g, '<em style="color:var(--tx-2);">$1</em>');

  // 8. Bullet points (- item or * item)
  s = s.replace(/^[\*\-] (.*$)/gim, '<div style="display:flex;gap:6px;margin:3px 0;padding-left:4px;"><span style="color:var(--amber-500);flex-shrink:0;">•</span><span>$1</span></div>');

  // 9. Restore inline code
  s = s.replace(/@@KODA_INLINE_CODE_(\d+)@@/g, (_, idx) => {
    return `<code style="font-family:var(--font-mono);font-size:0.9em;background:rgba(255,255,255,0.06);padding:1px 5px;border-radius:3px;border:1px solid var(--line-1);color:var(--amber-400);">${inlineCodes[idx]}</code>`;
  });

  // 10. Restore code blocks
  s = s.replace(/@@KODA_CODE_BLOCK_(\d+)@@/g, (_, idx) => {
    const item = codeBlocks[idx];
    const langTag = item.lang ? `<div style="font-size:10px;color:var(--tx-3);font-family:var(--font-mono);margin-bottom:4px;text-transform:uppercase;">${item.lang}</div>` : "";
    return `<div class="code-wrapper" style="margin:8px 0;background:var(--bg-2);border:1px solid var(--line-1);border-radius:var(--r-1);padding:var(--s-3);overflow-x:auto;">${langTag}<pre style="margin:0;font-family:var(--font-mono);font-size:12px;color:var(--tx-1);line-height:1.5;"><code>${item.code}</code></pre></div>`;
  });

  return s;
}

// ─── Connection indicator ─────────────────────────────────────────────────────
function renderConn(conn) {
  const cls = conn === "live" ? "live" : conn === "reconnecting" ? "reconnecting" : "closed";
  const label = conn === "live" ? "" : conn === "reconnecting" ? "reconnecting…" : "";
  return `<span class="conn-dot conn-dot--${cls}"></span>${label ? `<span class="num" style="font-size:var(--fs-meta);color:var(--tx-3);margin-left:var(--s-1);">${esc(label)}</span>` : ""}`;
}

// ─── Topbar ───────────────────────────────────────────────────────────────────
function renderTopbar(s) {
  const gAuth = s.googleAuth || {};
  const isGoogleAuthed = gAuth.authenticated && gAuth.user;
  const user = gAuth.user;
  const isSandbox = s.selectedProviderId === "koda-sandbox";
  const isWebDemo = !!s.isWebDemo;
  const isDark = typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark";

  const modeBadge = isWebDemo
    ? `<span class="stamp-tag stamp-tag--approved" style="font-size:10px;letter-spacing:0.06em;">⚡ WEB DEMO SANDBOX</span>`
    : isSandbox
    ? `<span class="stamp-tag stamp-tag--pending" style="font-size:10px;letter-spacing:0.06em;">⚡ OFFLINE DIAGNOSTIC</span>`
    : `<span class="stamp-tag stamp-tag--approved" style="font-size:10px;letter-spacing:0.06em;">🌐 CLOUD ROUTER</span>`;

  let authPillHTML = "";
  if (isGoogleAuthed) {
    authPillHTML = `
      <div style="display:flex;align-items:center;gap:var(--s-2);padding:2px 8px;border-radius:2px;background:var(--moss-tint);border:1.5px solid var(--ink);">
        ${user.picture ? `<img src="${esc(user.picture)}" alt="Avatar" style="width:18px;height:18px;border-radius:50%;object-fit:cover;border:1px solid var(--ink);" onerror="this.style.display='none'">` : `<span style="font-size:12px;">👤</span>`}
        <span class="mono" style="font-size:11px;font-weight:700;color:var(--ink);">${esc(user.name || user.email)}</span>
        <button type="button" class="btn btn-secondary" data-action="google-sign-out" style="height:20px;padding:0 6px;font-size:10px;color:var(--ink);" title="Sign out from Google">Sign Out</button>
      </div>`;
  } else {
    authPillHTML = `
      <button type="button" class="btn btn-secondary" data-action="google-sign-in" style="height:28px;font-size:11px;padding:0 10px;display:inline-flex;align-items:center;gap:6px;font-weight:700;" title="Authenticate with Google via OpenID Connect & PKCE">
        <svg width="12" height="12" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
        <span>Sign in</span>
      </button>`;
  }

  return `
  <header class="top surface" style="border-radius:0;border-left:none;border-top:none;border-right:none;display:flex;align-items:center;justify-content:space-between;padding:0 var(--s-4);background:var(--paper);border-bottom:1.5px solid var(--ink);">
    <div style="display:flex;align-items:center;gap:var(--s-3);">
      <a href="/" style="text-decoration:none;display:inline-flex;align-items:baseline;gap:6px;">
        <span style="font-family:var(--font-display);font-weight:900;font-size:20px;letter-spacing:-0.03em;color:var(--ink);">KODA</span>
        <span class="mono" style="font-size:11px;font-weight:700;color:var(--ink-soft);padding:1px 5px;background:var(--paper-3);border:1px solid var(--ink);border-radius:2px;">kodadev.in</span>
      </a>
      ${modeBadge}
    </div>
    <div style="display:flex;align-items:center;gap:var(--s-2);">
      <a href="/" class="btn btn-secondary" style="height:28px;font-size:11px;padding:0 8px;text-decoration:none;font-weight:700;" title="Back to Koda Homepage">
        <span>← Website</span>
      </a>
      <button type="button" class="btn btn-secondary" data-action="open-search-modal" style="height:28px;font-size:11px;padding:0 8px;font-weight:700;" title="Search Workspace (Notes, Tasks, Transcripts)">
        <span>🔍 Search</span>
      </button>
      <button type="button" class="btn btn-secondary" data-action="toggle-inspector" style="height:28px;font-size:11px;padding:0 8px;font-weight:700;" title="Toggle Project Inspector">
        <span>${s.vaultCollapsed ? '◧ Inspector' : '◨ Inspector'}</span>
      </button>
      <button type="button" class="btn btn-secondary theme-toggle-btn" data-action="toggle-theme" id="app-theme-toggle" style="height:28px;padding:0 8px;font-size:11px;font-family:var(--font-mono);font-weight:700;" title="Toggle Ink/Paper Mode">
        <span id="theme-icon">${isDark ? '☀️ Paper' : '🌒 Ink'}</span>
      </button>
      ${authPillHTML}
      ${renderConn(s.conn)}
      <span class="mono label top__session" style="font-size:11px;color:var(--ink-soft);background:var(--paper-3);border:1px solid var(--ink);padding:2px 6px;border-radius:2px;">#sess_${esc(s.sessionToken ? s.sessionToken.slice(0,6) : 'ledger')}</span>
    </div>
  </header>`;
}

// ─── Rail ─────────────────────────────────────────────────────────────────────
function renderRail(s) {
  return `
  <nav class="rail" aria-label="Navigation" style="background:var(--paper-2);border-right:1.5px solid var(--ink);">
    <div class="rail__logo" title="Koda" style="color:var(--kiln);">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="3" width="8" height="8" rx="1" fill="currentColor"/>
        <rect x="13" y="3" width="8" height="8" rx="1" fill="currentColor" opacity=".5"/>
        <rect x="3" y="13" width="8" height="8" rx="1" fill="currentColor" opacity=".5"/>
        <rect x="13" y="13" width="8" height="8" rx="1" fill="currentColor"/>
      </svg>
    </div>
    <nav class="rail__nav">
      <button class="rail__btn" aria-label="Feed" aria-current="${s.activeTab === 'feed' ? 'page' : 'false'}" data-tab="feed" title="Ledger Feed">
        <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2 4h12M2 8h8M2 12h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      </button>
      <button class="rail__btn" aria-label="Router" aria-current="${s.activeTab === 'router' ? 'page' : 'false'}" data-tab="router" title="Router">
        <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="3" cy="8" r="2" stroke="currentColor" stroke-width="1.8"/>
          <circle cx="13" cy="4" r="2" stroke="currentColor" stroke-width="1.8"/>
          <circle cx="13" cy="12" r="2" stroke="currentColor" stroke-width="1.8"/>
          <path d="M5 8l6-4M5 8l6 4" stroke="currentColor" stroke-width="1.8"/>
        </svg>
      </button>
      <button class="rail__btn" aria-label="Vault" aria-current="${s.activeTab === 'vault' ? 'page' : 'false'}" data-tab="vault" title="Inspector & Vault">
        <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="5" width="12" height="9" rx="1" stroke="currentColor" stroke-width="1.8"/>
          <path d="M5 5V4a3 3 0 016 0v1" stroke="currentColor" stroke-width="1.8"/>
          <circle cx="8" cy="10" r="1.5" fill="currentColor"/>
        </svg>
      </button>
      <button class="rail__btn" aria-label="New Thread" data-action="new-conversation" title="New Workspace Thread" style="margin-top:var(--s-4);color:var(--kiln);border:1.5px solid var(--ink);background:var(--paper);box-shadow:2px 2px 0 var(--ink);">
        <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        </svg>
      </button>
    </nav>
  </nav>`;
}

// ─── Router panel ─────────────────────────────────────────────────────────────
function renderRouterPanel(s) {
  const r = s.router;
  let borderClass = "";
  if (r.state === "overridden") borderClass = "router-panel--overridden";
  else if (r.state === "fallback") borderClass = "router-panel--fallback";
  else if (r.state === "failed")   borderClass = "router-panel--failed";

  const mode = r.mode || "auto";

  // Determine active provider & model dynamically from state and configured providers
  let activeProv = s.selectedProviderId;
  let activeMod = s.selectedModelId;

  if (!activeProv) {
    const readyProv = (s.providers || []).find(p => (p.authConfigured || p.connectionState === "connected" || p.connectionState === "connected_validated") && p.id !== "koda-sandbox");
    if (readyProv) {
      activeProv = readyProv.id;
      activeMod = (readyProv.models && readyProv.models[0]?.id) || "";
    } else {
      activeProv = "koda-sandbox";
      activeMod = "koda-diagnostic-v1";
    }
  }

  // Build model options from s.providers
  let cloudOptionsHTML = "";
  let diagOptionsHTML = "";
  if (s.providers && s.providers.length > 0) {
    for (const p of s.providers) {
      const isProvConnected = p.authConfigured || p.connectionState === "connected" || p.connectionState === "connected_validated";
      for (const m of (p.models || [])) {
        const val = `${p.id}:${m.id}`;
        const selected = (p.id === activeProv && m.id === activeMod);
        if (p.id === "koda-sandbox") {
          diagOptionsHTML += `<option value="${esc(val)}" ${selected ? "selected" : ""}>Koda Diagnostic Sandbox — Offline (${esc(m.displayName || m.id)})</option>`;
        } else {
          const suffix = isProvConnected ? "" : " (BYOA Required)";
          cloudOptionsHTML += `<option value="${esc(val)}" ${selected ? "selected" : ""}>${esc(p.displayName || p.name || p.id)}: ${esc(m.displayName || m.id)}${suffix}</option>`;
        }
      }
    }
  }

  let modelOptionsHTML = "";
  if (diagOptionsHTML) {
    modelOptionsHTML += `<optgroup label="Local Diagnostics & Sandbox">${diagOptionsHTML}</optgroup>`;
  }
  if (cloudOptionsHTML) {
    modelOptionsHTML += `<optgroup label="Cloud AI Providers">${cloudOptionsHTML}</optgroup>`;
  }
  if (!modelOptionsHTML) {
    modelOptionsHTML = `
      <optgroup label="Local Diagnostics & Sandbox">
        <option value="koda-sandbox:koda-diagnostic-v1" selected>Koda Diagnostic Sandbox — Offline (koda-diagnostic-v1)</option>
      </optgroup>
      <optgroup label="Cloud AI Models (BYOA Required)">
        <option value="gemini:gemini-1.5-flash">Google Gemini: Gemini 1.5 Flash (BYOA Required)</option>
        <option value="chatgpt:gpt-4o">OpenAI ChatGPT: GPT-4o (BYOA Required)</option>
        <option value="claude:claude-3-5-sonnet-20241022">Anthropic Claude: Claude 3.5 Sonnet (BYOA Required)</option>
      </optgroup>
    `;
  }

  const selectedProvObj = (s.providers || []).find(p => p.id === activeProv);
  const isSandbox = activeProv === "koda-sandbox";
  const isConnected = selectedProvObj && (selectedProvObj.authConfigured || selectedProvObj.connectionState === "connected" || selectedProvObj.connectionState === "connected_validated");

  let statusChip = "";
  if (isSandbox) {
    statusChip = `<span class="stamp-tag stamp-tag--approved" style="font-size:10px;">OFFLINE SIMULATION</span>`;
  } else if (isConnected) {
    statusChip = `<span class="stamp-tag stamp-tag--approved" style="font-size:10px;">CLOUD AI CONNECTED</span>`;
  } else {
    statusChip = `<span class="stamp-tag stamp-tag--pending" style="font-size:10px;">BYOA REQUIRED</span>`;
  }

  return `
  <section class="router surface router-panel ${borderClass}" aria-label="Omni-Router" role="region" style="display:flex;align-items:center;justify-content:space-between;gap:var(--s-4);padding:var(--s-2) var(--s-4);background:var(--paper-2);border-bottom:1.5px solid var(--ink);border-radius:0;">
    <div style="display:flex;align-items:center;gap:var(--s-3);">
      <span class="label mono" style="font-weight:700;color:var(--ink);letter-spacing:0.08em;">ENGINE:</span>
      <div class="seg-ctrl" role="radiogroup" aria-label="Route mode" style="background:var(--paper-3);border:1.5px solid var(--ink);border-radius:2px;box-shadow:2px 2px 0 var(--ink);">
        ${["auto","single","debate"].map(m => `
          <button class="seg-ctrl__btn" role="radio" aria-selected="${mode === m}" data-action="set-mode" data-mode="${m}" style="font-family:var(--font-mono);font-size:11px;font-weight:700;">${m.toUpperCase()}</button>
        `).join("")}
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:var(--s-3);">
      ${statusChip}
      <span class="label mono" style="color:var(--ink-soft);font-weight:700;">MODEL:</span>
      <select id="model-selector" name="model-selector" class="well" data-action="select-model" style="height:32px;padding:0 var(--s-3);font-family:var(--font-mono);font-size:11px;font-weight:600;border-radius:0;color:var(--ink);background:var(--paper);border:1.5px solid var(--ink);box-shadow:2px 2px 0 var(--ink);">
        ${modelOptionsHTML}
      </select>
    </div>
  </section>`;
}

// ─── Trace node helper ────────────────────────────────────────────────────────
function renderTraceNode(nodeState, top) {
  return `<div class="trace__node trace__node--${esc(nodeState)}" style="top:${top}px;" aria-hidden="true"></div>`;
}

// ─── Turn card ────────────────────────────────────────────────────────────────
function renderTurnCard(item, participants) {
  const p = (participants || []).find(p => p.id === item.participant_id);
  const modelName = p?.model || item.participant_id;
  const acctName  = p?.account_id || "";
  const metrics   = (item.tokens || item.elapsed_ms)
    ? `<span class="turn-card__metrics num">${fmt(item.tokens)} tok · ${item.elapsed_ms ? (item.elapsed_ms/1000).toFixed(1) + "s" : "—"}</span>`
    : "";

  let stateClass = "";
  if (item.state === "streaming")    stateClass = "turn-card--streaming";
  else if (item.state === "errored") stateClass = "turn-card--errored";
  else if (item.state === "interrupted") stateClass = "turn-card--interrupted";
  else if (item.state === "superseded")  stateClass = "turn-card--superseded";
  else if (item.state === "queued")  stateClass = "turn-card--queued";
  const isComplete = item.state === "complete" || item.state === "collapsed";

  // Queued skeleton
  if (item.state === "queued") {
    return `
    <article class="turn-card surface turn-card--queued" data-participant="${esc(item.participant_id)}" data-round="${item.round}" aria-label="Queued: ${esc(modelName)}">
      <div class="turn-card__header">
        <span class="turn-card__model">${esc(modelName)}</span>
        <span class="turn-card__acct">${esc(acctName)}</span>
        <span class="chip chip--idle" style="margin-left:auto;">Waiting</span>
      </div>
      <div class="turn-skeleton" aria-hidden="true">
        <div class="skel-line"></div>
        <div class="skel-line"></div>
        <div class="skel-line"></div>
      </div>
    </article>`;
  }

  // Rebuttal quote strip
  let quoteHTML = "";
  if (item.replies_to) {
    const replyModel = (participants || []).find(p => p.id === item.replies_to.participant_id)?.model || item.replies_to.participant_id;
    quoteHTML = `<div class="rebuttal-quote">
      <span class="rebuttal-quote__ref">↳ responding to ${esc(replyModel)}${item.replies_to.point ? ", " + esc(item.replies_to.point) : ""}</span>
    </div>`;
  }

  // Interruption banner
  let bannerHTML = "";
  if (item.state === "interrupted") {
    bannerHTML = `<div style="background:var(--idle-a12);border:1px solid var(--idle);border-radius:var(--r-1);padding:var(--s-2) var(--s-3);font-size:var(--fs-meta);color:var(--idle);margin-bottom:var(--s-3);" role="alert">Stream interrupted · reconnecting</div>`;
  }
  if (item.state === "errored") {
    bannerHTML = `<div style="background:var(--err-a12);border:1px solid var(--err);border-radius:var(--r-1);padding:var(--s-2) var(--s-3);font-size:var(--fs-meta);color:var(--err);margin-bottom:var(--s-3);" role="alert">
      <span class="num">${esc(item.error_code || "ERR")}</span>: ${esc(item.error_msg || "Stream error")}
      <button class="btn btn-secondary" style="height:24px;font-size:var(--fs-meta);margin-left:var(--s-2);" data-action="retry-turn" data-participant="${esc(item.participant_id)}" data-round="${item.round}">Retry turn</button>
    </div>`;
  }
  if (item.state === "superseded") {
    bannerHTML = `<div style="margin-bottom:var(--s-2);"><span class="chip chip--idle">SUPERSEDED</span></div>`;
  }

  // Body
  const displayText = item.collapsed ? (item.text.slice(0, 140) + (item.text.length > 140 ? "…" : "")) : item.text;
  const caret = item.state === "streaming" ? `<span class="caret" aria-hidden="true"></span>` : "";
  const bodyHTML = `<div class="turn-card__body"${item.collapsed ? ' style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"' : ' style="font-size:var(--fs-body);line-height:1.6;word-break:break-word;white-space:pre-wrap;"'}>${renderMarkdownSafe(displayText)}${caret}</div>`;

  // Footer
  const footerHTML = isComplete ? `
    <div class="turn-card__footer">
      <button class="btn btn-secondary" style="height:32px;font-size:var(--fs-meta);" data-action="copy-turn" data-participant="${esc(item.participant_id)}" data-round="${item.round}">Copy</button>
      <button class="btn btn-secondary" style="height:32px;font-size:var(--fs-meta);" data-action="collapse-turn" data-participant="${esc(item.participant_id)}" data-round="${item.round}">${item.collapsed ? "Expand" : "Collapse"}</button>
      <button class="btn btn-secondary" style="height:32px;font-size:var(--fs-meta);" data-action="pin-turn" data-participant="${esc(item.participant_id)}" data-round="${item.round}">Pin as answer</button>
    </div>` : "";

  return `
  <article class="turn-card surface ${stateClass} ${isComplete ? "is-complete" : ""}" 
           data-participant="${esc(item.participant_id)}" data-round="${item.round}"
           aria-label="${esc(modelName)} — ${esc(item.state)}"
           aria-live="${item.state === 'streaming' ? 'polite' : 'off'}"
           aria-busy="${item.state === 'streaming' ? 'true' : 'false'}">
    <div class="turn-card__header">
      <span class="turn-card__model">${esc(modelName)}</span>
      <span class="turn-card__acct num">${esc(acctName)}</span>
      ${metrics}
    </div>
    ${bannerHTML}
    ${quoteHTML}
    ${bodyHTML}
    ${footerHTML}
  </article>`;
}

// ─── Consensus block ──────────────────────────────────────────────────────────
function renderConsensus(c, participants) {
  if (c.state === "idle") return "";

  const isReached = c.state === "reached";
  const isSplit   = c.state === "split";
  const isFailed  = c.state === "failed";

  // Agreement meter
  const meterHTML = (participants || []).map(p => {
    const stance = (c.stances || []).find(s => s.participant_id === p.id)?.stance || "abstain";
    const cls = stance === "agree" ? "agreement-tick--agree" : stance === "dissent" ? "agreement-tick--dissent" : "agreement-tick--abstain";
    return `<div class="agreement-tick ${cls}" title="${esc(p.model || p.id)}: ${esc(stance)}"></div>`;
  }).join("");

  const headerLabel = isSplit ? "NO CONSENSUS" : isFailed ? "FAILED" : "CONSENSUS";
  const agreeLabel = `<span class="num" style="font-family:var(--font-mono);font-size:var(--fs-meta);color:var(--tx-2);">${c.agree_count} / ${c.total} agree</span>`;

  // Body
  let bodyHTML = "";
  if (c.state === "forming") {
    bodyHTML = `<div class="consensus-block__body" style="color:var(--tx-3);">Comparing positions…</div>`;
  } else if (c.answer) {
    bodyHTML = `<div class="consensus-block__body">${esc(c.answer)}</div>`;
  }

  // Dissent notes (never hidden)
  const dissentHTML = (c.dissents || []).length > 0 ? `
    <div class="dissent-notes" aria-label="Dissenting positions">
      ${(c.dissents || []).map(d => {
        const dModel = (participants || []).find(p => p.id === d.participant_id)?.model || d.participant_id;
        return `
        <div class="dissent-row">
          <div class="dissent-node" aria-hidden="true"></div>
          <div>
            <span class="label" style="color:var(--amber-500);">${esc(dModel)}</span>
            <div class="dissent-reason">${esc(d.reason)}</div>
          </div>
        </div>`;
      }).join("")}
    </div>` : "";

  const actions = `
    <div class="consensus-block__actions">
      <button class="btn btn--primary" data-action="use-consensus" style="height:32px;font-size:var(--fs-meta);">Use this</button>
      <button class="btn" data-action="run-round" style="height:32px;font-size:var(--fs-meta);">Run another round</button>
      ${(c.dissents || []).length > 0 ? `<button class="btn btn-secondary" data-action="show-disagreement" style="height:32px;font-size:var(--fs-meta);">Show disagreement</button>` : ""}
    </div>`;

  return `
  <div class="consensus consensus-block surface surface--raised ${isReached ? "is-reached" : ""} ${isSplit ? "consensus-block--split" : ""}"
       aria-label="${headerLabel}" aria-live="polite">
    <div class="consensus-block__amber-edge" aria-hidden="true"></div>
    <div class="consensus-block__header">
      <span class="label" style="${isSplit || isFailed ? "color:var(--err);" : ""}">${esc(headerLabel)}</span>
      <div class="agreement-meter" aria-hidden="true">${meterHTML}</div>
      ${agreeLabel}
    </div>
    ${bodyHTML}
    ${dissentHTML}
    ${c.state !== "forming" && c.state !== "idle" ? actions : ""}
  </div>`;
}

// ─── Feed ─────────────────────────────────────────────────────────────────────
function renderConversationMessage(m) {
  if (m.role === "user") {
    return `
    <article class="turn-card surface turn-card--user" data-msg-id="${esc(m.id)}" style="border:1.5px solid var(--ink);border-left:4px solid var(--kiln) !important;background:var(--paper-2);border-radius:var(--radius-card);box-shadow:3px 3px 0 var(--ink);margin-bottom:var(--s-4);">
      <div class="turn-card__header">
        <span class="mono" style="color:var(--kiln);font-weight:800;font-size:12px;letter-spacing:0.06em;">YOU</span>
        <span class="turn-card__metrics mono" style="color:var(--ink-soft);font-size:11px;">${m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ""}</span>
      </div>
      <div class="turn-card__body" style="white-space:pre-wrap;font-size:var(--fs-body);line-height:1.6;word-break:break-word;color:var(--ink);">${renderMarkdownSafe(m.content)}</div>
    </article>`;
  }

  // Assistant turn
  const isComplete = !m.isStreaming;
  const isErrored = !!m.isError;
  const metrics = (m.tokens || m.latencyMs)
    ? `<span class="turn-card__metrics mono" style="font-size:11px;font-weight:700;color:var(--ink-soft);padding:2px 6px;background:var(--paper-3);border:1px solid var(--ink);border-radius:2px;">${m.tokens ? fmt(m.tokens) + " tok" : ""}${m.latencyMs ? " · " + (m.latencyMs/1000).toFixed(1) + "s" : ""}</span>`
    : "";

  let errHTML = "";
  if (isErrored) {
    const isConnRequired = m.error_code === "ACCOUNT_REQUIRED" ||
                           m.error_code === "NO_ACTIVE_PROVIDER_ACCOUNT" ||
                           m.error_code === "STRICT_ACCOUNT_GATEWAY" ||
                           m.error_code === "PROVIDER_CREDENTIALS_MISSING";
    if (isConnRequired) {
      errHTML = `
      <div class="well surface" style="border:1.5px solid var(--kiln);border-radius:var(--radius-card);padding:var(--s-4);margin-bottom:var(--s-3);background:var(--kiln-tint);box-shadow:3px 3px 0 var(--ink);" role="alert">
        <div style="display:flex;align-items:center;gap:var(--s-2);margin-bottom:var(--s-2);">
          <span style="font-size:16px;">⚠️</span>
          <strong style="color:var(--kiln);font-size:var(--fs-body);font-family:var(--font-mono);">No AI Provider Connected</strong>
          <span class="stamp-tag stamp-tag--rejected mono" style="font-size:9px;margin-left:auto;">${esc(m.error_code || "CONNECTION_REQUIRED")}</span>
        </div>
        <p style="font-size:var(--fs-meta);color:var(--ink-soft);line-height:1.5;margin-bottom:var(--s-4);">
          ${esc(m.error_msg || "Strict Account Gateway: A valid authorized account connection is required for live cloud models. No credentials are configured for this provider in Vault.")}
        </p>
        <div style="display:flex;gap:var(--s-2);flex-wrap:wrap;">
          <button type="button" class="btn btn-kiln" style="height:32px;font-size:12px;padding:0 12px;" data-action="open-account-center">Connect Account in Account Center</button>
          <button type="button" class="btn btn-secondary" style="height:32px;font-size:12px;border:1.5px solid var(--ink);" data-action="select-diagnostic-sandbox">Switch to Offline Diagnostic Sandbox</button>
        </div>
      </div>`;
    } else {
      errHTML = `<div style="background:var(--kiln-tint);border:1.5px solid var(--kiln);border-radius:2px;padding:var(--s-2) var(--s-3);font-size:var(--fs-meta);color:var(--kiln);margin-bottom:var(--s-3);box-shadow:2px 2px 0 var(--ink);" role="alert">
        <span class="mono" style="font-weight:700;">${esc(m.error_code || "ERR")}</span>: ${esc(m.error_msg || "Generation failed")}
      </div>`;
    }
  }

  const caret = m.isStreaming ? `<span class="caret" aria-hidden="true" style="background:var(--kiln);width:8px;height:1.1em;display:inline-block;vertical-align:text-bottom;"></span>` : "";
  const bodyHTML = `<div class="turn-card__body" style="font-size:var(--fs-body);line-height:1.6;word-break:break-word;white-space:pre-wrap;color:var(--ink);">${renderMarkdownSafe(m.content || "")}${caret}</div>`;

  const footerHTML = (isComplete && m.content) ? `
    <div class="turn-card__footer" style="margin-top:var(--s-3);display:flex;gap:var(--s-2);">
      <button class="btn btn-secondary" style="height:28px;font-size:11px;font-weight:700;" data-action="copy-msg" data-msg-id="${esc(m.id)}">📋 Copy</button>
    </div>` : "";

  return `
  <article class="turn-card surface ${m.isStreaming ? "turn-card--streaming" : "is-complete"} ${isErrored ? "turn-card--errored" : ""}"
           data-msg-id="${esc(m.id)}"
           style="border:1.5px solid var(--ink);border-radius:var(--radius-card);background:var(--paper);box-shadow:3px 3px 0 var(--ink);margin-bottom:var(--s-4);"
           aria-live="${m.isStreaming ? "polite" : "off"}"
           aria-busy="${m.isStreaming ? "true" : "false"}">
    <div class="turn-card__header">
      <span class="turn-card__model" style="font-family:var(--font-body);font-weight:700;color:var(--ink);font-size:14px;">${esc(m.modelId || "Koda Assistant")}</span>
      <span class="turn-card__acct mono" style="font-size:11px;color:var(--ink-soft);">${esc(m.providerId || "")}</span>
      ${m.simulated ? `<span class="stamp-tag stamp-tag--pending" style="font-size:9px;margin-left:var(--s-2);">SIMULATED / SANDBOX</span>` : ""}
      ${metrics}
    </div>
    ${errHTML}
    ${bodyHTML}
    ${footerHTML}
  </article>`;
}

function renderFeed(s) {
  // If in debate mode with active rounds, render debate feed
  if (s.router.mode === "debate" && (s.rounds || []).length > 0) {
    const roundsHTML = s.rounds.map(r => {
      const kindLabel = r.kind === "rebuttal" ? "REBUTTAL" : "INITIAL";
      return `
      <div>
        <div class="round-header">
          <span class="label mono" style="font-weight:700;color:var(--ink);">ROUND ${r.round} · ${kindLabel}</span>
          <div class="round-header__rule" aria-hidden="true" style="background:var(--ink);height:1.5px;"></div>
        </div>
        <div class="lanes" style="--lane-count:${(s.participants || []).length}">
          ${(r.items || []).map(item => renderTurnCard(item, s.participants)).join("")}
        </div>
      </div>`;
    }).join("");

    const consensusHTML = renderConsensus(s.consensus, s.participants);

    return `
    <main class="feed" id="koda-feed" role="main" aria-label="Debate feed">
      <div class="feed__inner">
        <div class="trace" style="--trace-p:${s.traceProgress}" aria-hidden="true">
          <div class="trace__track"></div>
          <div class="trace__progress"></div>
        </div>
        ${roundsHTML}
        ${consensusHTML}
      </div>
    </main>`;
  }

  // Standard Conversation Thread Feed
  const conv = (s.conversations || []).find(c => c.id === s.activeConversationId) || (s.conversations && s.conversations[0]) || null;
  const messages = conv?.messages || [];

  let contentHTML = "";
  if (messages.length === 0) {
    const isSandbox = s.selectedProviderId === "koda-sandbox";
    const activeProv = (s.providers || []).find(p => p.id === s.selectedProviderId) || { displayName: s.selectedProviderId, AuthConfigured: false };
    const accounts = s.accounts || [];
    const activeAccounts = accounts.filter(a => a._uiState === "ready" || a._uiState === "active" || a.status === "active");
    const hasKeys = activeAccounts.length > 0;
    const projects = s.projects || [];
    const activeProject = projects.find(p => p.id === s.activeProjectId) || projects[0] || { context: [] };
    const pinnedCount = (activeProject.context || []).filter(c => c.pinned).length;

    contentHTML = `
    <div class="welcome-box card-logbook" style="max-width:760px;margin:var(--s-4) auto var(--s-8);background:var(--paper);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:6px 6px 0 var(--ink);padding:var(--s-6);">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-4);border-bottom:1.5px solid var(--ink);padding-bottom:var(--s-3);">
        <div style="display:inline-flex;align-items:center;gap:6px;">
          <span class="stamp-tag stamp-tag--approved">SOVEREIGN WORKSPACE LEDGER</span>
          <span class="mono" style="font-size:11px;color:var(--ink-soft);">SESSION #001</span>
        </div>
        <span class="mono" style="font-size:11px;font-weight:700;color:var(--ink-soft);background:var(--paper-3);border:1px solid var(--ink);padding:2px 8px;border-radius:2px;">~171 tok pinned</span>
      </div>

      <h2 style="font-family:var(--font-display);font-size:26px;font-weight:900;letter-spacing:-0.03em;color:var(--ink);margin:0 0 var(--s-2);">A clean ledger page.</h2>
      <p style="font-family:var(--font-body);font-size:16px;color:var(--ink-soft);line-height:1.5;max-width:620px;margin:0 0 var(--s-4);">
        Pinned rules are active. Your project context, tools, and credentials remain locally isolated. What are we building today?
      </p>

      ${isSandbox ? `
      <div style="background:var(--paper-3);border:1.5px solid var(--ochre);border-radius:var(--radius-card);padding:var(--s-3);margin-bottom:var(--s-4);box-shadow:2px 2px 0 var(--ink);text-align:left;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
          <strong style="color:var(--ink);font-family:var(--font-mono);font-size:12px;font-weight:700;">⚡ Active Engine: Local Diagnostic Simulator</strong>
          <button type="button" class="btn btn-secondary" data-action="select-model-gemini" style="height:24px;font-size:11px;padding:0 8px;font-weight:700;">Switch to Gemini Cloud AI</button>
        </div>
        <p style="margin:0;font-size:11px;color:var(--ink-soft);line-height:1.4;">
          The local sandbox is an offline testing utility that verifies SSE streaming, context injection, and approval gates without external API keys.
        </p>
      </div>` : ""}

      <div style="margin-bottom:var(--s-5);text-align:left;">
        <div class="mono" style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--ink);letter-spacing:0.06em;margin-bottom:var(--s-2);">
          Quick Starter Prompts:
        </div>
        <div style="display:grid;grid-template-columns:1fr;gap:var(--s-2);">
          <button type="button" class="btn btn-secondary" data-action="quick-prompt" data-prompt="Draft the architecture rules and SQLite table schemas for persistent local workspace memory." style="justify-content:flex-start;text-align:left;height:auto;padding:10px 14px;background:var(--paper-2);border:1.5px solid var(--ink);box-shadow:2px 2px 0 var(--ink);font-family:var(--font-body);font-size:13.5px;color:var(--ink);font-weight:600;">
            <span style="color:var(--kiln);margin-right:6px;">↳</span> Draft architecture rules and SQLite table schemas for local workspace memory
          </button>
          <button type="button" class="btn btn-secondary" data-action="quick-prompt" data-prompt="Audit the security boundary for multi-provider API keys and verify AES-256-GCM vault isolation." style="justify-content:flex-start;text-align:left;height:auto;padding:10px 14px;background:var(--paper-2);border:1.5px solid var(--ink);box-shadow:2px 2px 0 var(--ink);font-family:var(--font-body);font-size:13.5px;color:var(--ink);font-weight:600;">
            <span style="color:var(--kiln);margin-right:6px;">↳</span> Audit security boundary for multi-provider API keys &amp; AES-256 vault isolation
          </button>
          <button type="button" class="btn btn-secondary" data-action="quick-prompt" data-prompt="Simulate a human-in-the-loop tool execution gate and inspect the cryptographic audit digest." style="justify-content:flex-start;text-align:left;height:auto;padding:10px 14px;background:var(--paper-2);border:1.5px solid var(--ink);box-shadow:2px 2px 0 var(--ink);font-family:var(--font-body);font-size:13.5px;color:var(--ink);font-weight:600;">
            <span style="color:var(--kiln);margin-right:6px;">↳</span> Simulate a human-in-the-loop tool gate and inspect the cryptographic audit digest
          </button>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:var(--s-3);text-align:left;margin-bottom:var(--s-5);">
        <div style="padding:var(--s-3);background:var(--paper-2);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:2px 2px 0 var(--ink);">
          <div class="mono" style="font-size:10px;font-weight:700;color:var(--ink-soft);text-transform:uppercase;margin-bottom:2px;">Selected Model</div>
          <div class="mono" style="font-size:12px;font-weight:700;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(s.selectedModelId)}</div>
          <div style="font-size:11px;color:var(--ink-soft);margin-top:2px;">Provider: ${esc(activeProv.displayName || s.selectedProviderId)}</div>
        </div>
        <div style="padding:var(--s-3);background:var(--paper-2);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:2px 2px 0 var(--ink);">
          <div class="mono" style="font-size:10px;font-weight:700;color:var(--ink-soft);text-transform:uppercase;margin-bottom:2px;">Vault Accounts</div>
          <div class="mono" style="font-size:12px;font-weight:700;color:var(--ink);">${activeAccounts.length} Connected</div>
          <div style="font-size:11px;color:var(--ink-soft);margin-top:2px;">${hasKeys ? "Ready to query" : "Offline Sandbox Active"}</div>
        </div>
        <div style="padding:var(--s-3);background:var(--paper-2);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:2px 2px 0 var(--ink);">
          <div class="mono" style="font-size:10px;font-weight:700;color:var(--ink-soft);text-transform:uppercase;margin-bottom:2px;">Data Residency</div>
          <div class="mono" style="font-size:12px;font-weight:700;color:var(--moss);">100% On Laptop</div>
          <div style="font-size:11px;color:var(--ink-soft);margin-top:2px;">Zero server telemetry</div>
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:center;gap:var(--s-3);flex-wrap:wrap;">
        <button type="button" class="btn btn-kiln" data-action="open-account-center" style="height:36px;font-size:13px;padding:0 var(--s-4);">
          + Connect AI Provider Account (BYOA)
        </button>
        ${!isSandbox ? `
        <button type="button" class="btn btn-secondary" data-action="select-diagnostic-sandbox" style="height:36px;font-size:12px;padding:0 var(--s-3);font-weight:700;" title="Offline simulation for developer testing">
          Developer Diagnostic Sandbox
        </button>` : `
        <button type="button" class="btn btn-secondary" data-action="select-model-gemini" style="height:36px;font-size:12px;padding:0 var(--s-3);font-weight:700;">
          Select Google Gemini
        </button>`}
      </div>
    </div>`;
  } else {
    contentHTML = `
    <div class="thread-header" style="margin-bottom: var(--s-4); padding-bottom: var(--s-2); border-bottom: 1.5px solid var(--ink); display: flex; align-items: center; justify-content: space-between;">
      <span class="mono" style="font-weight: 700; font-size: 13px; color: var(--ink);">${esc(conv?.title || "Workspace Thread")}</span>
      <span class="mono" style="font-size: 11px; color: var(--ink-soft); background: var(--paper-3); border: 1px solid var(--ink); padding: 1px 6px; border-radius: 2px;">${messages.length} turn${messages.length === 1 ? "" : "s"}</span>
    </div>
    ${messages.map(renderConversationMessage).join("")}`;
  }

  return `
  <main class="feed" id="koda-feed" data-conv-id="${esc(conv?.id || '')}" role="main" aria-label="Conversation feed">
    <div class="feed__inner">
      ${renderCodingSelectionPrompt(s)}
      ${renderCollaborationOptInPrompt(s)}
      ${contentHTML}
    </div>
  </main>`;
}

// ─── Vault panel ──────────────────────────────────────────────────────────────
function renderAccountRow(acct, cooldowns) {
  const uiState = acct._uiState || "ready";
  const cooldownSec = cooldowns[acct.id] || 0;

  // Status dot
  let dotCls = "status-dot--ready";
  if (uiState === "active")    dotCls = "status-dot--active";
  else if (uiState === "cooling")   dotCls = "status-dot--cooling";
  else if (uiState === "exhausted") dotCls = "status-dot--exhausted";
  else if (uiState === "expired" || uiState === "revoked") dotCls = "status-dot--expired";
  else if (uiState === "error") dotCls = "status-dot--error";

  // Row state class
  let rowCls = "";
  if (uiState === "active")  rowCls = "account-row--active";
  else if (uiState === "cooling") rowCls = "account-row--cooling";

  // Quota meter (6 ticks)
  const quotaUsed  = acct.quota_used  || 0;
  const quotaTotal = acct.quota_total || 10000;
  const ratio = Math.min(1, quotaUsed / Math.max(1, quotaTotal));
  const TICKS = 6;
  const filledTicks = Math.round(ratio * TICKS);
  const remainingRatio = 1 - ratio;
  const quotaHTML = Array.from({ length: TICKS }, (_, i) => {
    let cls = "quota-tick";
    if (i < filledTicks) {
      // last 2 filled ticks are warn if <20% remaining, all err if 0
      if (remainingRatio === 0) cls += " quota-tick--err";
      else if (remainingRatio < 0.2 && i >= filledTicks - 2) cls += " quota-tick--warn";
    } else {
      cls += " quota-tick--empty";
    }
    return `<div class="${cls}"></div>`;
  }).join("");

  const quotaLabel = `<span class="num" style="font-size:var(--fs-meta);color:var(--tx-3);">${fmt(quotaUsed)}/${fmt(quotaTotal)}</span>`;

  // Tags
  let tag = "";
  if (uiState === "active")   tag = `<span class="chip chip--amber">IN USE</span>`;
  else if (uiState === "cooling")  tag = `<span class="chip chip--idle num">${cooldownSec > 0 ? Math.floor(cooldownSec/60) + ":" + String(cooldownSec%60).padStart(2,"0") : "0:00"}</span>`;
  else if (uiState === "exhausted") tag = `<span class="chip chip--err">EXHAUSTED</span>`;
  else if (uiState === "expired" || uiState === "revoked") tag = `<button class="btn btn--danger" style="height:28px;font-size:var(--fs-meta);" data-action="reconnect-account" data-account-id="${esc(acct.id)}">Reconnect</button>`;

  // Masked key
  const maskedKey = acct.masked_key || (acct.label ? "••••" + acct.label.slice(-4) : "••••????");

  return `
  <div class="account-row ${rowCls}" data-account-id="${esc(acct.id)}" role="row">
    <div class="status-dot ${dotCls}" role="img" aria-label="${esc(uiState)}"></div>
    <div class="account-row__body">
      <div class="account-row__label">${esc(acct.label || acct.id)}</div>
      <div class="account-row__meta">${esc(acct.provider || "")} · <span class="num">${esc(maskedKey)}</span>${acct.resets_at ? ` · resets ${esc(acct.resets_at)}` : ""}</div>
    </div>
    <div class="account-row__right">
      ${tag}
      <div class="quota-meter" title="${quotaUsed} / ${quotaTotal} tokens used" aria-label="Quota: ${Math.round(ratio * 100)}%">${quotaHTML}</div>
      ${quotaLabel}
    </div>
    <button class="reveal-btn" data-action="reveal-key" data-account-id="${esc(acct.id)}" aria-label="Hold to reveal key">
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <ellipse cx="8" cy="8" rx="7" ry="4.5" stroke="currentColor" stroke-width="1.5"/>
        <circle cx="8" cy="8" r="2" fill="currentColor"/>
      </svg>
      <div class="reveal-ring" aria-hidden="true"></div>
    </button>
  </div>`;
}

function renderInspector(s) {
  const currentTab = s.inspectorTab || "context";
  const open = s.vaultOpen;
  const accounts = s.accounts || [];
  const projects = s.projects || [];
  const activeProjectId = s.activeProjectId || (projects[0] ? projects[0].id : "proj_genesis01");
  const activeProject = projects.find(p => p.id === activeProjectId) || projects[0] || {
    id: "proj_genesis01",
    name: "Genesis Workspace",
    context: [],
  };
  const contextItems = activeProject.context || activeProject.contextItems || [];
  const pinnedItems = contextItems.filter(c => c.pinned);
  const tasks = activeProject.tasks || s.tasks || [];
  const completedTasks = tasks.filter(t => t.status === "completed");

  let pinnedChars = 0;
  for (const item of pinnedItems) {
    pinnedChars += (item.title || "").length + (item.content || "").length;
  }
  const estPinnedTokens = Math.max(1, Math.round(pinnedChars / 4));

  const tools = s.tools || [
    { id: "workspace.search_context", name: "Search Context", description: "Search pinned notes and project memory" },
    { id: "workspace.pin_memory_note", name: "Pin Memory Note", description: "Append and pin a persistent note to active workspace" },
    { id: "runtime.export_snapshot", name: "Export Snapshot", description: "Export telemetry, audit log, and workspace state" },
  ];
  const approvals = s.toolApprovals || [];
  const pendingApprovals = approvals.filter(a => a.status === "pending");
  const auditEvents = (s.auditLog || []).slice(0, 5);

  let tabContentHTML = "";

  if (currentTab === "context") {
    tabContentHTML = `
      <div style="padding:var(--s-3);display:flex;flex-direction:column;gap:var(--s-3);">
        <div class="well surface" style="padding:var(--s-3);background:var(--paper);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:3px 3px 0 var(--ink);">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <span class="mono" style="font-size:10px;font-weight:700;color:var(--ink-soft);letter-spacing:0.06em;">WORKSPACE TOKEN BUDGET</span>
            <span class="mono token-badge">~${estPinnedTokens} tok pinned</span>
          </div>
          <div style="font-size:12px;color:var(--ink-soft);line-height:1.45;">
            Pinned items are injected into the system prompt for every turn in <strong>${esc(activeProject.name)}</strong>.
          </div>
          <div style="display:flex;gap:var(--s-2);margin-top:var(--s-3);flex-wrap:wrap;">
            <button type="button" class="btn btn-kiln" style="height:26px;font-size:11px;padding:0 10px;font-weight:700;" data-action="open-add-context">+ Add Note</button>
            <button type="button" class="btn btn-secondary" style="height:26px;font-size:11px;padding:0 8px;font-weight:700;" data-action="open-context-preview" title="View prompt as assembled for AI">Inspect Prompt</button>
            <button type="button" class="btn btn-secondary" style="height:26px;font-size:11px;padding:0 8px;font-weight:700;" data-action="export-project-json" title="Download sovereign JSON archive">Export JSON</button>
            <button type="button" class="btn btn-secondary" style="height:26px;font-size:11px;padding:0 8px;font-weight:700;" data-action="export-project-md" title="Download sovereign Markdown archive">Export MD</button>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span class="mono" style="font-size:11px;font-weight:700;color:var(--ink);letter-spacing:0.04em;">PROJECT MEMORY (${contextItems.length})</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:var(--s-3);padding-top:4px;">
          ${contextItems.length === 0 ? `
            <div class="empty-state" style="padding:var(--s-6) var(--s-4);text-align:center;border:1.5px dashed var(--ink);border-radius:var(--radius-card);background:var(--paper);">
              <div class="empty-state__icon" style="font-size:24px;margin-bottom:6px;">📌</div>
              <div class="mono" style="font-size:12px;font-weight:700;color:var(--ink);">No project memory pinned yet.</div>
              <div style="font-size:11px;color:var(--ink-soft);margin-top:4px;line-height:1.4;">The agent is working with an empty ledger. Click <strong>+ Add Note</strong> to anchor architecture rules, constraints, or schemas.</div>
            </div>
          ` : contextItems.map((item, idx) => {
            const itemChars = (item.title || "").length + (item.content || "").length;
            const itemTokens = Math.max(1, Math.round(itemChars / 4));
            const rotations = ["-1deg", "0.8deg", "-0.6deg", "1.2deg"];
            const rot = item.pinned ? rotations[idx % rotations.length] : "0deg";
            return `
            <div class="sticky-note" style="position:relative;background:${item.pinned ? 'var(--paper)' : 'var(--paper-3)'};border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:3px 3px 0 var(--ink);padding:var(--s-3) var(--s-3) var(--s-2);transform:rotate(${rot});transition:transform var(--t-fast);">
              ${item.pinned ? `<div class="sticky-note__pin" style="position:absolute;top:-7px;left:50%;transform:translateX(-50%);width:14px;height:14px;border-radius:50%;background:var(--kiln);border:1.5px solid var(--ink);box-shadow:1px 1px 0 rgba(0,0,0,0.3);"></div>` : ''}
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
                <span class="mono" style="font-size:10px;font-weight:700;text-transform:uppercase;color:var(--ink-soft);letter-spacing:0.04em;">${esc(item.kind || 'note')}</span>
                <span class="mono token-badge" style="font-size:10px;">~${itemTokens} tok</span>
              </div>
              <h4 style="font-family:var(--font-body);font-size:12.5px;font-weight:700;color:var(--ink);margin:0 0 4px 0;line-height:1.3;">${esc(item.title)}</h4>
              <p style="font-size:11.5px;color:var(--ink-soft);line-height:1.4;margin:0 0 var(--s-2) 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">
                ${esc(item.content)}
              </p>
              <div style="display:flex;align-items:center;justify-content:flex-end;gap:6px;border-top:1px solid rgba(20,17,15,0.15);padding-top:4px;">
                <button type="button" class="btn ${item.pinned ? 'btn-kiln' : 'btn-secondary'}" style="height:22px;font-size:10px;padding:0 8px;font-weight:700;" data-action="toggle-context-pin" data-item-id="${esc(item.id)}" title="${item.pinned ? 'Unpin from prompt' : 'Pin to prompt'}">
                  ${item.pinned ? '★ Pinned' : '☆ Pin'}
                </button>
                <button type="button" class="btn btn-secondary" style="height:22px;width:24px;padding:0;font-size:11px;font-weight:700;" data-action="delete-context-item" data-item-id="${esc(item.id)}" title="Delete item">✕</button>
              </div>
            </div>`;
          }).join("")}
        </div>
      </div>
    `;
  } else if (currentTab === "tools") {
    tabContentHTML = `
      <div style="padding:var(--s-3);display:flex;flex-direction:column;gap:var(--s-3);">
        <div class="well surface" style="padding:var(--s-3);background:var(--paper);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:3px 3px 0 var(--ink);">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
            <span class="mono" style="font-size:10px;font-weight:700;color:var(--ink-soft);letter-spacing:0.06em;">BOUNDED AGENT RUNTIME</span>
            <span class="stamp-tag stamp-tag--approved" style="font-size:9px;">Gate Active</span>
          </div>
          <div style="font-size:11.5px;color:var(--ink-soft);line-height:1.45;">
            Consequential tools require explicit operator sign-off. Every decision is stamped and written to the local audit ledger.
          </div>
          <button type="button" class="btn btn-kiln" style="width:100%;height:32px;font-size:11.5px;font-weight:700;margin-top:var(--s-3);" data-action="request-demo-tool">
            ⚡ Trigger Tool Gate (Audit Digest)
          </button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:var(--s-2);">
          <span class="mono" style="font-size:11px;font-weight:700;color:var(--ink);letter-spacing:0.04em;">APPROVAL QUEUE (${approvals.length})</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:var(--s-3);">
          ${approvals.length === 0 ? `
            <div class="empty-state" style="padding:var(--s-6) var(--s-4);text-align:center;border:1.5px dashed var(--ink);border-radius:var(--radius-card);background:var(--paper);">
              <div class="empty-state__icon" style="font-size:24px;margin-bottom:6px;">📭</div>
              <div class="mono" style="font-size:12px;font-weight:700;color:var(--ink);">Nothing waiting on you.</div>
              <div style="font-size:11px;color:var(--ink-soft);margin-top:4px;line-height:1.4;">Suspicious, but fine. The approval queue is completely clear. Click above to trigger a test tool gate.</div>
            </div>
          ` : approvals.map(a => {
            const isPending = a.status === "pending";
            const isApproved = a.status === "approved" || a.status === "executed";
            return `
            <div class="card-logbook" style="padding:var(--s-3);background:var(--paper);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:3px 3px 0 var(--ink);position:relative;">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;border-bottom:1px solid rgba(20,17,15,0.15);padding-bottom:4px;">
                <span class="mono" style="font-size:11px;font-weight:700;color:var(--ink);">${esc(a.toolId)}</span>
                ${isPending ? `<span class="stamp-tag stamp-tag--pending" style="font-size:9px;">Awaiting Decision</span>` : ''}
              </div>
              <div style="font-size:11.5px;color:var(--ink-soft);margin-bottom:var(--s-3);line-height:1.4;">
                ${esc(a.reason || 'Requested bounded runtime execution')}
              </div>

              ${isPending ? `
              <div style="display:flex;gap:var(--s-2);">
                <button type="button" class="btn btn-kiln" style="flex:1;height:32px;background:var(--moss);border-color:var(--ink);color:#fff;font-family:var(--font-mono);font-size:12px;font-weight:800;letter-spacing:0.06em;box-shadow:2px 2px 0 var(--ink);" data-action="resolve-approval" data-approval-id="${esc(a.id)}" data-decision="approve">
                  ✓ APPROVE
                </button>
                <button type="button" class="btn btn-destructive" style="flex:1;height:32px;font-family:var(--font-mono);font-size:12px;font-weight:800;letter-spacing:0.06em;box-shadow:2px 2px 0 var(--ink);" data-action="resolve-approval" data-approval-id="${esc(a.id)}" data-decision="deny">
                  ✕ REJECT
                </button>
              </div>
              ` : isApproved ? `
              <div style="display:flex;align-items:center;justify-content:space-between;padding-top:4px;border-top:1.5px solid var(--ink);">
                <div class="rubber-stamp rubber-stamp--approved" style="font-size:13px;padding:2px 10px;transform:rotate(-6deg);">
                  APPROVED
                </div>
                <span class="mono" style="font-size:10px;color:var(--moss);font-weight:700;">Operator Sign-Off Recorded</span>
              </div>
              ` : `
              <div style="display:flex;align-items:center;justify-content:space-between;padding-top:4px;border-top:1.5px solid var(--ink);">
                <div class="rubber-stamp rubber-stamp--rejected" style="font-size:13px;padding:2px 10px;transform:rotate(6deg);">
                  REJECTED
                </div>
                <span class="mono" style="font-size:10px;color:var(--kiln);font-weight:700;">Execution Gated</span>
              </div>
              `}
            </div>`;
          }).join("")}
        </div>

        <div style="margin-top:var(--s-2);">
          <span class="mono" style="font-size:11px;font-weight:700;color:var(--ink);letter-spacing:0.04em;">AVAILABLE TOOLS (${tools.length})</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:var(--s-2);">
          ${tools.map(t => `
            <div style="padding:var(--s-2) var(--s-3);border-radius:var(--radius-card);background:var(--paper-2);border:1.5px solid var(--ink);box-shadow:2px 2px 0 var(--ink);">
              <div class="mono" style="font-size:11px;font-weight:700;color:var(--ink);">${esc(t.id)}</div>
              <div style="font-size:10.5px;color:var(--ink-soft);margin-top:2px;">${esc(t.description || t.name)}</div>
            </div>
          `).join("")}
        </div>

        ${auditEvents.length > 0 ? `
          <div style="margin-top:var(--s-3);">
            <span class="mono" style="font-size:10px;font-weight:700;color:var(--ink-soft);letter-spacing:0.06em;">RECENT AUDIT LOG ENTRIES</span>
            <div style="display:flex;flex-direction:column;gap:4px;margin-top:var(--s-1);">
              ${auditEvents.map(e => `
                <div class="mono" style="font-size:10px;color:var(--ink-soft);padding:3px 6px;background:var(--paper-3);border:1px solid var(--ink);border-radius:2px;">
                  <strong style="color:var(--ink);">${esc(e.action)}</strong> · ${esc(e.status || 'verified')}
                </div>
              `).join("")}
            </div>
          </div>
        ` : ""}
      </div>
    `;
  } else if (currentTab === "tasks") {
    tabContentHTML = `
      <div style="padding:var(--s-3);display:flex;flex-direction:column;gap:var(--s-3);">
        <div class="well surface" style="padding:var(--s-3);background:var(--paper);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:3px 3px 0 var(--ink);">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
            <span class="mono" style="font-size:10px;font-weight:700;color:var(--ink-soft);letter-spacing:0.06em;">KEYLESS WORKSPACE TASKS</span>
            <span class="stamp-tag stamp-tag--approved" style="font-size:9px;">${completedTasks.length}/${tasks.length} Done</span>
          </div>
          <div style="font-size:11.5px;color:var(--ink-soft);line-height:1.45;">
            Track sovereign action items and project milestones locally without external AI costs.
          </div>
          <div style="margin-top:var(--s-3);">
            <button type="button" class="btn btn-kiln" style="height:26px;font-size:11px;padding:0 10px;width:100%;font-weight:700;" data-action="open-add-task">+ New Action Item</button>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span class="mono" style="font-size:11px;font-weight:700;color:var(--ink);letter-spacing:0.04em;">ACTION ITEMS (${tasks.length})</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:var(--s-2);">
          ${tasks.length === 0 ? `
            <div class="empty-state" style="padding:var(--s-6) var(--s-4);text-align:center;border:1.5px dashed var(--ink);border-radius:var(--radius-card);background:var(--paper);">
              <div class="empty-state__icon" style="font-size:24px;margin-bottom:6px;">📋</div>
              <div class="mono" style="font-size:12px;font-weight:700;color:var(--ink);">No tasks yet.</div>
              <div style="font-size:11px;color:var(--ink-soft);margin-top:4px;">The ledger is clean. Click <strong>+ New Action Item</strong> to add a task.</div>
            </div>
          ` : tasks.map(t => `
            <div class="well surface" style="padding:var(--s-2) var(--s-3);background:var(--paper);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:2px 2px 0 var(--ink);display:flex;align-items:flex-start;justify-content:space-between;gap:var(--s-2);">
              <div style="display:flex;align-items:flex-start;gap:var(--s-2);min-width:0;flex:1;">
                <input type="checkbox" id="task-${esc(t.id)}" name="task-status-${esc(t.id)}" ${t.status === 'completed' ? 'checked' : ''} data-action="toggle-task-status" data-task-id="${esc(t.id)}" style="margin-top:3px;accent-color:var(--kiln);cursor:pointer;">
                <div style="min-width:0;flex:1;">
                  <div style="display:flex;align-items:center;gap:6px;">
                    <span class="mono" style="font-size:9px;font-weight:700;padding:1px 4px;border:1px solid var(--ink);border-radius:2px;text-transform:uppercase;${t.priority === 'high' ? 'color:var(--kiln);background:var(--kiln-tint);' : 'color:var(--ink-soft);background:var(--paper-3);'}">${esc(t.priority || 'medium')}</span>
                    <span style="font-size:11.5px;font-weight:700;color:var(--ink);${t.status === 'completed' ? 'text-decoration:line-through;color:var(--ink-soft);' : ''}">${esc(t.title)}</span>
                  </div>
                  ${t.description ? `<div style="font-size:10.5px;color:var(--ink-soft);margin-top:2px;line-height:1.3;">${esc(t.description)}</div>` : ''}
                </div>
              </div>
              <button type="button" class="btn btn-secondary" style="height:20px;width:20px;padding:0;font-size:11px;font-weight:700;" data-action="delete-task" data-task-id="${esc(t.id)}" title="Delete task">✕</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  } else {
    tabContentHTML = `
      <div class="vault-panel__header" style="border-top:none;padding:var(--s-2) var(--s-3);border-bottom:1.5px solid var(--ink);">
        <span class="mono label" style="font-weight:700;color:var(--ink);">VAULT <span class="num" style="font-size:var(--fs-meta);color:var(--ink-soft);">${accounts.length}</span></span>
        <button class="btn btn-secondary" style="height:26px;font-size:11px;font-weight:700;" data-action="open-account-center">+ Manage</button>
      </div>
      <div class="vault-panel__list" role="table" aria-label="Accounts">
        ${accounts.length === 0
          ? `<div style="padding:var(--s-4);color:var(--ink-soft);font-size:var(--fs-body);">No accounts connected.</div><button class="btn btn-kiln" style="margin:var(--s-4);" data-action="open-account-center">Connect in Account Center</button>`
          : accounts.map(a => renderAccountRow(a, s.cooldowns)).join("")
        }
      </div>
    `;
  }

  const inner = `
    <div class="sheet-handle" aria-hidden="true"></div>
    <div class="vault-panel__header" style="flex-direction:column;align-items:stretch;gap:var(--s-2);padding:var(--s-3) var(--s-3) 0 var(--s-3);background:var(--paper-2);border-bottom:1.5px solid var(--ink);">
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <span class="mono label" style="font-weight:800;letter-spacing:0.06em;color:var(--ink);">PROJECT INSPECTOR</span>
        <span class="mono" style="font-size:10px;font-weight:700;padding:2px 6px;background:var(--paper-3);border:1px solid var(--ink);border-radius:2px;">${esc(activeProject.name || "Genesis OS")}</span>
      </div>
      <div class="folder-tabs" role="tablist" style="margin-top:6px;padding-left:4px;border-bottom:none;">
        <button class="folder-tab ${currentTab === 'context' ? 'is-active' : ''}" role="tab" aria-selected="${currentTab === 'context'}" data-action="set-inspector-tab" data-tab="context" style="flex:1;font-size:10.5px;padding:6px 4px;text-align:center;">Memory (${pinnedItems.length})</button>
        <button class="folder-tab ${currentTab === 'tasks' ? 'is-active' : ''}" role="tab" aria-selected="${currentTab === 'tasks'}" data-action="set-inspector-tab" data-tab="tasks" style="flex:1;font-size:10.5px;padding:6px 4px;text-align:center;">Tasks (${tasks.length})</button>
        <button class="folder-tab ${currentTab === 'tools' ? 'is-active' : ''}" role="tab" aria-selected="${currentTab === 'tools'}" data-action="set-inspector-tab" data-tab="tools" style="flex:1;font-size:10.5px;padding:6px 4px;text-align:center;">Approvals (${pendingApprovals.length ? `! ${pendingApprovals.length}` : approvals.length})</button>
        <button class="folder-tab ${currentTab === 'vault' ? 'is-active' : ''}" role="tab" aria-selected="${currentTab === 'vault'}" data-action="set-inspector-tab" data-tab="vault" style="flex:1;font-size:10.5px;padding:6px 4px;text-align:center;">Vault (${accounts.length})</button>
      </div>
    </div>
    <div class="vault-panel__body" style="overflow-y:auto;flex:1;background:var(--paper-2);">
      ${tabContentHTML}
    </div>
  `;

  return `
  <aside class="vault vault-panel surface" data-open="${open}" data-vault="${s.vaultCollapsed ? 'collapsed' : 'open'}" role="complementary" aria-label="Project Inspector">
    ${inner}
  </aside>`;
}

function renderVault(s) {
  return renderInspector(s);
}

// ─── Composer ─────────────────────────────────────────────────────────────────
function renderComposer(s) {
  const c = s.composer;
  const accounts = s.accounts || [];
  const activeAccounts = accounts.filter(a => a._uiState === "ready" || a._uiState === "active" || a.status === "active");
  const isSandbox = s.selectedProviderId === "koda-sandbox";
  const hasActiveAccount = activeAccounts.length > 0 || isSandbox;

  const isEmpty   = !c.draft || !c.draft.trim();
  const isSending = c.state === "sending";
  const isLocked  = c.state === "locked";
  const sendDisabled = isEmpty || isSending || isLocked;

  const placeholderText = !hasActiveAccount
    ? `Ask ${esc(s.selectedModelId || 'Gemini')} (account required to query cloud AI)...`
    : (isSandbox ? "Ask anything or draft rules with Offline Sandbox..." : "Ask, paste, or describe a task...");

  return `
  <form class="comp" id="koda-composer" aria-label="Compose message" onsubmit="return false;" style="padding:var(--s-3) var(--s-8) var(--s-4);">
    ${!hasActiveAccount ? `
    <div class="gateway-banner" style="background:var(--paper-3);border:1.5px solid var(--ochre);border-radius:var(--radius-card);box-shadow:3px 3px 0 var(--ink);padding:var(--s-2) var(--s-3);display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-2);">
      <div class="gateway-banner__content" style="display:flex;align-items:center;gap:var(--s-2);">
        <span class="gateway-banner__icon">🔒</span>
        <span class="gateway-banner__msg" style="font-size:var(--fs-meta);color:var(--ink-soft);"><strong style="color:var(--ink);">Provider Setup:</strong> Configure your AI Provider in Account Center or use the Sovereign Diagnostic Sandbox.</span>
      </div>
      <div style="display:flex;align-items:center;gap:var(--s-2);">
        <button type="button" class="btn btn-kiln" style="height:28px;font-size:11px;padding:0 10px;white-space:nowrap;font-weight:700;" data-action="show-add-account-form">+ Connect AI Provider</button>
        <button type="button" class="btn btn-secondary" style="height:28px;font-size:11px;padding:0 8px;white-space:nowrap;font-weight:700;" data-action="select-diagnostic-sandbox" title="Developer simulation test only">Dev Sandbox</button>
      </div>
    </div>` : ""}
    <div class="composer surface surface--raised" style="display:flex;align-items:flex-end;gap:var(--s-2);padding:var(--s-3);background:var(--paper);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:4px 4px 0 var(--ink);">
      <div style="display:flex;gap:var(--s-2);flex-shrink:0;">
        <button class="btn btn-secondary" type="button" style="height:36px;width:36px;padding:0;font-weight:700;" aria-label="Attach file" data-action="attach">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M13 8.5v3a3.5 3.5 0 01-7 0V4a2 2 0 114 0v7a.5.5 0 01-1 0V5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
        </button>
        <div class="seg-ctrl" style="height:36px;background:var(--paper-3);border:1.5px solid var(--ink);border-radius:2px;">
          <button class="seg-ctrl__btn" type="button" style="height:30px;font-family:var(--font-mono);font-size:11px;font-weight:700;" aria-selected="${c.mode === 'auto'}" data-mode="auto">Auto</button>
        </div>
      </div>
      <textarea
        id="koda-textarea"
        class="composer__textarea well"
        placeholder="${esc(placeholderText)}"
        rows="1"
        aria-label="Message input"
        aria-multiline="true"
        style="border:1.5px solid var(--ink);border-radius:0;background:var(--paper-3);color:var(--ink);padding:8px 10px;font-family:var(--font-body);font-size:14.5px;min-height:36px;"
      >${esc(c.draft)}</textarea>
      <div style="flex-shrink:0;display:flex;flex-direction:column;align-items:flex-end;gap:var(--s-1);">
        ${c.queued > 0 ? `<span class="mono label" style="color:var(--ink-soft);font-size:10px;">${c.queued} queued</span>` : ""}
        <button
          class="btn-kiln ${isSending ? "composer__send--stop" : ""}"
          type="submit"
          id="koda-send"
          aria-label="${isSending ? "Stop stream" : "Send"}"
          ${sendDisabled && !isSending ? "disabled" : ""}
          data-action="${isSending ? "stop-stream" : "send"}"
          title="${isSending ? "Stop stream" : "Send Turn (Enter)"}"
          style="width:40px;height:38px;padding:0;box-shadow:2px 2px 0 var(--ink);border-radius:6px;"
        >
          ${isSending
            ? `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="2" width="8" height="8" fill="currentColor"/></svg>`
            : `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M14 2L2 7l5 2 2 5 5-12z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`
          }
        </button>
      </div>
    </div>
  </form>`;
}

// ─── Coding Task Selection Gate ───────────────────────────────────────────────
function renderCodingSelectionPrompt(s) {
  const task = s.pendingCodingTask;
  if (!task) return "";

  const eligible = task.eligibleProviders || (task.details && task.details.eligibleProviders) || [];
  const unavailable = task.unavailableProviders || (task.details && task.details.unavailableProviders) || [];

  return `
  <div class="coding-gate-card card-logbook" style="border:1.5px solid var(--ink);border-radius:var(--radius-card);padding:var(--s-4);margin-bottom:var(--s-4);background:var(--paper-2);box-shadow:4px 4px 0 var(--ink);" role="region" aria-label="Coding selection gate">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-2);">
      <div style="display:flex;align-items:center;gap:var(--s-2);">
        <span style="color:var(--kiln);font-size:16px;">⚡</span>
        <span class="mono" style="color:var(--ink);font-weight:800;letter-spacing:0.06em;font-size:12px;">CODING TASK DETECTED · SELECTION REQUIRED</span>
      </div>
      <span class="stamp-tag stamp-tag--pending" style="font-size:9px;">POLICY: ASK EACH TIME</span>
    </div>
    <p style="font-size:var(--fs-body);color:var(--ink-soft);margin-bottom:var(--s-3);line-height:1.5;">
      In accordance with your persistent Default Routing Policy (<strong>Ask each time</strong>), select which authorized integration should execute this coding turn:
    </p>
    <div style="display:flex;flex-wrap:wrap;gap:var(--s-2);margin-bottom:var(--s-3);">
      ${eligible.map(p => `
        <button type="button" class="btn btn-kiln" data-action="confirm-coding-provider" data-provider="${esc(p.providerId)}" data-model="${esc(p.modelId)}" style="height:32px;font-size:var(--fs-meta);display:inline-flex;align-items:center;gap:var(--s-2);">
          <span>${esc(p.modelName || p.modelId)}</span>
          <span style="opacity:0.85;font-size:10px;font-family:var(--font-mono);">(${esc(p.providerName)})</span>
        </button>
      `).join("")}
    </div>
    <div style="padding-top:var(--s-2);border-top:1.5px solid var(--ink);font-size:var(--fs-meta);color:var(--ink-soft);">
      <strong>Unavailable integrations:</strong> ${unavailable.map(u => `${esc(u.name)} (${esc(u.reason)})`).join(" · ")}
    </div>
  </div>`;
}

// ─── Multi-Model Collaboration Opt-In Gate ────────────────────────────────────
function renderCollaborationOptInPrompt(s) {
  const c = s.pendingCollaboration;
  if (!c) return "";

  return `
  <div class="collab-gate-card card-logbook" style="border:1.5px solid var(--ink);border-radius:var(--radius-card);padding:var(--s-4);margin-bottom:var(--s-4);background:var(--paper-2);box-shadow:4px 4px 0 var(--ink);" role="region" aria-label="Collaboration gate">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-2);">
      <div style="display:flex;align-items:center;gap:var(--s-2);">
        <span style="color:var(--kiln);font-size:16px;">⚖️</span>
        <span class="mono" style="color:var(--ink);font-weight:800;letter-spacing:0.06em;font-size:12px;">MULTI-MODEL COLLABORATION · OPT-IN REQUIRED</span>
      </div>
      <span class="stamp-tag stamp-tag--pending" style="font-size:9px;">POLICY: DISABLED BY DEFAULT</span>
    </div>
    <p style="font-size:var(--fs-body);color:var(--ink-soft);margin-bottom:var(--s-3);line-height:1.5;">
      Multi-model collaboration is turned <strong>OFF by default</strong>. Executing this request across multiple providers will query ${(c.targets || []).length} models concurrently. Do you wish to opt-in for this request?
    </p>
    <div style="display:flex;gap:var(--s-2);margin-bottom:var(--s-2);">
      <button type="button" class="btn btn-kiln" data-action="confirm-collaboration-opt-in" style="height:32px;font-size:var(--fs-meta);">Opt-In &amp; Run Collaboration</button>
      <button type="button" class="btn btn-secondary" data-action="cancel-collaboration" style="height:32px;font-size:var(--fs-meta);border:1.5px solid var(--ink);">Cancel (Single Model)</button>
    </div>
  </div>`;
}

// ─── Account Center & Intelligent Routing Modal ───────────────────────────────
function renderAccountCenterOverlay(s) {
  const accounts = s.accounts || [];
  const activeAccounts = accounts.filter(a => a._uiState === "ready" || a._uiState === "active" || a.status === "active");
  const hasActiveAccount = activeAccounts.length > 0;

  // Show only if explicitly opened
  if (!s.accountCenterModalOpen) return "";
  const canDismiss = true;

  const gAuth = s.googleAuth || {};
  const isGoogleAuthed = gAuth.authenticated && gAuth.user;
  const user = gAuth.user || {};

  const prefs = s.routingPreferences || {
    defaultCodingPolicy: "ask_each_time",
    multiModelCollaboration: false,
    providerAssignments: {},
  };
  const codingPolicy = prefs.defaultCodingPolicy || "ask_each_time";
  const multiModel = !!prefs.multiModelCollaboration;
  const ecosystems = s.targetEcosystems || [];

  return `
  <div class="gateway-overlay-backdrop is-dismissible" role="dialog" aria-modal="true" aria-labelledby="acct-center-title">
    <div class="gateway-overlay-card" style="max-width:760px;max-height:88vh;overflow-y:auto;padding:var(--s-6);background:var(--paper);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:8px 8px 0 var(--ink);">
      <div class="gateway-overlay-header" style="margin-bottom:var(--s-4);">
        <div class="gateway-overlay-badge">
          <span class="gateway-badge-dot"></span>
          <span>KODA ACCOUNT CENTER &amp; INTELLIGENT ROUTING</span>
        </div>
        <button type="button" class="btn gateway-close-btn" data-action="close-account-center" aria-label="Close" style="width:28px;height:28px;padding:0;font-weight:700;">✕</button>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-2);flex-wrap:wrap;gap:var(--s-2);">
        <h2 id="acct-center-title" class="gateway-overlay-title" style="margin:0;font-family:var(--font-display);font-size:22px;color:var(--ink);">Koda User Identity &amp; Account Center</h2>
        <span class="stamp-tag ${isGoogleAuthed ? 'stamp-tag--approved' : ''}" style="font-size:11px;">
          ${isGoogleAuthed ? 'Google Authenticated: ' + esc(user.email) : 'Local Workspace Profile: ' + esc(s.profile?.email || 'operator@laptop.local')}
        </span>
      </div>
      <p class="gateway-overlay-desc" style="margin-bottom:var(--s-5);color:var(--ink-soft);font-size:13px;line-height:1.5;">
        ${isGoogleAuthed 
          ? 'You are signed in with your Google account (' + esc(user.email) + '). Your Google identity is authenticated via OIDC and tied to this active Koda session. Provider credentials remain securely isolated in your local Vault.'
          : 'Koda stores your workspace configuration locally on this machine. Authenticate with Google below for verified OpenID Connect session identity, or operate with your local workspace profile.'}
      </p>

      <!-- Section 0: Google OpenID Connect Identity -->
      <div style="padding:var(--s-4);margin-bottom:var(--s-5);border-radius:var(--radius-card);border:1.5px solid var(--ink);background:${isGoogleAuthed ? 'var(--paper-2)' : 'var(--paper-2)'};box-shadow:3px 3px 0 var(--ink);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-3);">
          <div style="display:flex;align-items:center;gap:var(--s-2);">
            <svg width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
            <span class="mono" style="font-weight:700;color:var(--ink);font-size:11px;letter-spacing:0.04em;">GOOGLE OPENID CONNECT IDENTITY</span>
          </div>
          ${isGoogleAuthed 
            ? `<span class="stamp-tag stamp-tag--approved" style="font-size:10px;">Authenticated</span>` 
            : `<span class="stamp-tag stamp-tag--pending" style="font-size:10px;">${gAuth.configured ? 'Configured · Ready' : 'OAuth Not Configured in .env'}</span>`}
        </div>

        ${isGoogleAuthed ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--s-4);background:var(--paper);padding:var(--s-3);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:2px 2px 0 var(--ink);">
            <div style="display:flex;align-items:center;gap:var(--s-3);">
              ${user.picture ? `<img src="${esc(user.picture)}" alt="Google Avatar" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:1.5px solid var(--ink);" onerror="this.style.display='none'">` : `<div style="width:40px;height:40px;border-radius:50%;background:var(--paper-3);border:1.5px solid var(--ink);display:flex;align-items:center;justify-content:center;font-size:18px;">👤</div>`}
              <div>
                <div style="font-weight:700;font-size:var(--fs-body);color:var(--ink);display:flex;align-items:center;gap:6px;">
                  <span>${esc(user.name || 'Google User')}</span>
                  <span class="stamp-tag stamp-tag--approved" style="font-size:9px;padding:1px 5px;">Verified Email</span>
                </div>
                <div style="font-size:var(--fs-meta);color:var(--ink-soft);font-family:var(--font-mono);">${esc(user.email)}</div>
                <div style="font-size:10px;color:var(--ink-soft);font-family:var(--font-mono);margin-top:2px;">Google sub: ${esc(user.sub || user.subject || 'N/A')}</div>
              </div>
            </div>
            <button type="button" class="btn btn-secondary" data-action="google-sign-out" style="font-size:11px;padding:4px 10px;">
              Sign Out of Google
            </button>
          </div>
          <p style="font-size:11px;color:var(--ink-soft);margin-top:var(--s-2);margin-bottom:0;">
            Authenticating via Google OpenID Connect attaches your verified identity to your Koda session. Identity scopes: <code>openid</code>, <code>email</code>, <code>profile</code>. No Google Drive, Gmail, or cloud data is accessed.
          </p>
        ` : `
          <div style="background:var(--paper);padding:var(--s-3);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:2px 2px 0 var(--ink);">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:var(--s-4);flex-wrap:wrap;">
              <div>
                <div style="font-weight:700;font-size:var(--fs-body);color:var(--ink);">Sign in with Google</div>
                <div style="font-size:12px;color:var(--ink-soft);margin-top:2px;">
                  Attach your verified Google operator identity via OpenID Connect &amp; PKCE.
                </div>
              </div>
              <button type="button" class="btn btn-kiln" data-action="google-sign-in" style="display:flex;align-items:center;gap:8px;padding:6px 14px;font-size:12px;">
                <svg width="14" height="14" viewBox="0 0 24 24"><path fill="#ffffff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#ffffff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#ffffff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#ffffff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
                <span>Continue with Google</span>
              </button>
            </div>
            ${s.isWebDemo ? `
              <div style="margin-top:var(--s-3);padding:var(--s-2) var(--s-3);background:var(--paper-2);border:1.5px solid var(--ink);border-radius:var(--radius-card);font-size:11px;color:var(--ink);">
                <strong>Web Demo Notice:</strong> You are viewing Koda on Vercel (static frontend). Google OpenID Connect OAuth with PKCE runs via the sovereign Go backend daemon (<code>kodadev.in/koda</code>) to protect OAuth credentials and verify tokens server-side.
              </div>
              <div style="margin-top:var(--s-3);padding:var(--s-3);background:var(--paper-2);border:1.5px solid var(--ink);border-radius:var(--radius-card);">
                <div style="font-weight:700;font-size:12px;color:var(--ink);margin-bottom:var(--s-2);">Backend Connection &amp; Deployment</div>
                <div style="display:flex;flex-direction:column;gap:var(--s-2);">
                  <div style="display:flex;gap:var(--s-2);align-items:center;">
                    <input id="koda-backend-url-input" type="text" placeholder="https://koda-backend-xyz.run.app or http://127.0.0.1:8420" value="${esc(kodaAPI.getBackendURL())}" style="flex:1;height:32px;background:var(--paper);border:1.5px solid var(--ink);border-radius:0;padding:0 8px;font-size:11px;color:var(--ink);font-family:var(--font-mono);">
                    <button type="button" class="btn btn-kiln" data-action="connect-backend-url" style="height:32px;font-size:11px;white-space:nowrap;">Connect Backend</button>
                    ${kodaAPI.getBackendURL() ? `<button type="button" class="btn btn-secondary" data-action="clear-backend-url" style="height:32px;font-size:11px;">Reset</button>` : ''}
                  </div>
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;">
                    <span style="font-size:11px;color:var(--ink-soft);">Running local Go daemon?</span>
                    <button type="button" class="btn btn-secondary" data-action="launch-local-workspace" style="font-size:11px;padding:3px 8px;display:inline-flex;align-items:center;gap:4px;">
                      <span>🚀 Open Local Workspace (127.0.0.1:8420)</span>
                    </button>
                  </div>
                </div>
              </div>
            ` : !gAuth.configured ? `
              <div style="margin-top:var(--s-3);padding:var(--s-2) var(--s-3);background:var(--paper-3);border:1.5px solid var(--ochre);border-radius:var(--radius-card);font-size:11px;color:var(--ink);">
                <strong>Setup note:</strong> To enable real Google Sign-In, configure <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in your <code>.env</code> file and restart Koda. In the meantime, local workspace profile mode is active.
              </div>
            ` : ''}
          </div>
          <p style="font-size:11px;color:var(--ink-soft);margin-top:var(--s-2);margin-bottom:0;">
            Koda uses standard OpenID Connect authorization code flow with PKCE (S256). Scopes requested: <code>openid</code>, <code>email</code>, <code>profile</code>.
          </p>
        `}
      </div>

      <!-- Section 1: Default Routing Policies -->
      <div style="padding:var(--s-4);margin-bottom:var(--s-5);border-radius:var(--radius-card);border:1.5px solid var(--ink);background:var(--paper-2);box-shadow:3px 3px 0 var(--ink);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-3);">
          <span class="mono" style="font-weight:700;color:var(--kiln);font-size:11px;letter-spacing:0.04em;">INTELLIGENT ROUTING POLICIES</span>
          <span class="stamp-tag" style="font-size:10px;">Persistent Preferences</span>
        </div>

        <div style="margin-bottom:var(--s-3);">
          <div style="font-weight:700;font-size:var(--fs-body);color:var(--ink);margin-bottom:var(--s-1);">
            Coding Selection Policy:
          </div>
          <div style="display:flex;gap:var(--s-4);align-items:center;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:var(--s-2);cursor:pointer;font-size:13px;color:var(--ink);">
              <input type="radio" name="coding-policy" value="ask_each_time" ${codingPolicy === 'ask_each_time' ? 'checked' : ''} data-action="set-coding-policy">
              <strong>Ask each time (Default Gate)</strong>
            </label>
            <label style="display:flex;align-items:center;gap:var(--s-2);cursor:pointer;font-size:13px;color:var(--ink-soft);">
              <input type="radio" name="coding-policy" value="assigned_provider" ${codingPolicy === 'assigned_provider' ? 'checked' : ''} data-action="set-coding-policy">
              Route to assigned coding provider
            </label>
          </div>
          <p style="font-size:11px;color:var(--ink-soft);margin-top:var(--s-1);margin-bottom:0;">
            When Koda identifies a coding task, it prompts you to confirm your authorized model before dispatching.
          </p>
        </div>

        <div style="padding-top:var(--s-3);border-top:1px dashed var(--ink);">
          <div style="font-weight:700;font-size:var(--fs-body);color:var(--ink);margin-bottom:var(--s-1);">
            Multi-Model Collaboration:
          </div>
          <label style="display:flex;align-items:center;gap:var(--s-2);cursor:pointer;font-size:13px;color:var(--ink);">
            <input type="checkbox" id="multi-model-toggle" name="multi-model-toggle" ${multiModel ? 'checked' : ''} data-action="toggle-multi-model-policy">
            <strong>Enable Multi-Model Collaboration</strong>
          </label>
          <p style="font-size:11px;color:var(--ink-soft);margin-top:var(--s-1);margin-bottom:0;">
            Off by default. Ordinary requests use a single provider. Explicit user opt-in is required before dispatching to multiple models.
          </p>
        </div>
      </div>

      <!-- Section 2: Connected Provider Accounts -->
      <div style="margin-bottom:var(--s-5);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-3);flex-wrap:wrap;gap:var(--s-2);">
          <div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="mono" style="font-weight:700;color:var(--ink);font-size:11px;letter-spacing:0.04em;">AI PROVIDER VAULT &amp; CREDENTIALS</span>
              <span class="stamp-tag stamp-tag--approved" style="font-size:9px;">Vault Active</span>
            </div>
            <div style="font-size:11px;color:var(--ink-soft);margin-top:2px;">
              Connect your provider API keys (BYOK) for live cloud inference, or run through the Sovereign Diagnostic Sandbox.
            </div>
          </div>
          <button type="button" class="btn btn-kiln" style="height:28px;font-size:11px;padding:0 12px;display:flex;align-items:center;gap:6px;" data-action="show-add-account-form">
            <span>+ Add Provider Key</span>
          </button>
        </div>

        <div class="accounts-table" style="border:1.5px solid var(--ink);border-radius:var(--radius-card);overflow:hidden;margin-bottom:var(--s-3);background:var(--paper-2);box-shadow:3px 3px 0 var(--ink);">
          ${accounts.length === 0 ? `
            <div style="padding:var(--s-4);color:var(--ink-soft);font-size:var(--fs-meta);text-align:center;">
              No AI provider accounts connected. Click any quick-connector below or <strong>+ Connect AI Provider Account</strong> to link your subscription.
            </div>
          ` : accounts.map(a => {
            const isConn = a.connectionState === 'connected';
            const isSandbox = a.providerId === 'koda-sandbox';
            const hasRealKey = a.secret && !a.secret.startsWith('byoa_') && a.secret.length > 5;
            const provStatus = a.providerStatus || (isConn ? 'ready' : 'configured');
            let chipText = 'API KEY REQUIRED';
            let chipClass = '';
            if (isSandbox) {
              chipText = 'SANDBOX READY';
              chipClass = 'stamp-tag--approved';
            } else if (hasRealKey && (provStatus === 'ready' || isConn)) {
              chipText = 'READY (VERIFIED)';
              chipClass = 'stamp-tag--approved';
            } else if (provStatus === 'validating') {
              chipText = 'VALIDATING...';
              chipClass = 'stamp-tag--pending';
            } else if (provStatus === 'error') {
              chipText = 'VALIDATION ERROR';
              chipClass = 'stamp-tag--pending';
            } else {
              chipText = 'CONFIGURED (SANDBOX)';
              chipClass = '';
            }
            return `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:var(--s-3) var(--s-4);border-bottom:1px solid var(--ink);background:var(--paper);">
              <div style="display:flex;align-items:center;gap:var(--s-3);">
                <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${isConn ? 'var(--moss)' : 'var(--ochre)'};border:1px solid var(--ink);"></span>
                <div>
                  <div style="font-weight:700;font-size:13px;color:var(--ink);">${esc(a.label || a.providerId)}</div>
                  <div class="mono" style="font-size:11px;color:var(--ink-soft);">${esc(a.email || 'Primary Identity')} · ${esc(a.accountTier || 'Active')} · ${esc(a.maskedSecret || '••••')}</div>
                  ${a.statusNote ? `<div style="font-size:10px;color:${provStatus === 'error' ? 'var(--kiln)' : 'var(--ink-soft)'};margin-top:2px;">${esc(a.statusNote)}</div>` : ''}
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:var(--s-2);">
                <span class="stamp-tag ${chipClass}" style="font-size:10px;">${esc(chipText)}</span>
                ${!isSandbox ? `<button type="button" class="btn btn-secondary" style="height:24px;font-size:10px;padding:0 8px;" data-action="validate-account" data-id="${esc(a.id)}">Validate</button>` : ''}
                ${!isSandbox ? `<button type="button" class="btn btn-destructive" style="height:24px;font-size:10px;padding:0 8px;" data-action="remove-account" data-id="${esc(a.id)}">Disconnect</button>` : ''}
              </div>
            </div>
          `}).join('')}
        </div>

        <!-- Quick 1-Click BYOA Connectors -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(160px, 1fr));gap:var(--s-2);margin-bottom:var(--s-3);">
          <button type="button" class="btn btn-secondary" data-action="quick-connect-provider" data-provider="gemini" style="padding:var(--s-2);border-radius:var(--radius-card);display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;background:var(--paper);">
            <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
              <strong style="color:var(--ink);font-size:12px;">Google Gemini</strong>
              <span class="mono" style="font-size:10px;color:var(--moss);font-weight:700;">+ Connect</span>
            </div>
            <div style="font-size:10px;color:var(--ink-soft);">Workspace / Gemini 2.5</div>
          </button>

          <button type="button" class="btn btn-secondary" data-action="quick-connect-provider" data-provider="claude" style="padding:var(--s-2);border-radius:var(--radius-card);display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;background:var(--paper);">
            <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
              <strong style="color:var(--ink);font-size:12px;">Anthropic Claude</strong>
              <span class="mono" style="font-size:10px;color:var(--moss);font-weight:700;">+ Connect</span>
            </div>
            <div style="font-size:10px;color:var(--ink-soft);">Claude 3.5 Sonnet / Pro</div>
          </button>

          <button type="button" class="btn btn-secondary" data-action="quick-connect-provider" data-provider="chatgpt" style="padding:var(--s-2);border-radius:var(--radius-card);display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;background:var(--paper);">
            <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
              <strong style="color:var(--ink);font-size:12px;">OpenAI ChatGPT</strong>
              <span class="mono" style="font-size:10px;color:var(--moss);font-weight:700;">+ Connect</span>
            </div>
            <div style="font-size:10px;color:var(--ink-soft);">GPT-4o &amp; Plus Session</div>
          </button>

          <button type="button" class="btn btn-secondary" data-action="quick-connect-provider" data-provider="deepseek" style="padding:var(--s-2);border-radius:var(--radius-card);display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;background:var(--paper);">
            <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
              <strong style="color:var(--ink);font-size:12px;">DeepSeek</strong>
              <span class="mono" style="font-size:10px;color:var(--moss);font-weight:700;">+ Connect</span>
            </div>
            <div style="font-size:10px;color:var(--ink-soft);">DeepSeek-R1 / V3 Session</div>
          </button>
        </div>

        <!-- Add Secondary Account Form (Inline toggle) -->
        <div id="add-account-form-container" style="display:${s.showAddAccountForm ? 'block' : 'none'};background:var(--paper-2);border:1.5px solid var(--ink);border-radius:var(--radius-card);padding:var(--s-4);margin-top:var(--s-3);box-shadow:3px 3px 0 var(--ink);">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-3);">
            <div style="font-weight:700;color:var(--kiln);font-size:var(--fs-body);">Connect an AI Provider Key (BYOK & Vault)</div>
            <span class="stamp-tag stamp-tag--approved" style="font-size:9px;">Encrypted Local Vault</span>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--s-3);margin-bottom:var(--s-3);">
            <div>
              <label class="mono" style="display:block;margin-bottom:4px;font-size:11px;font-weight:700;">Provider Ecosystem</label>
              <select id="new-acct-provider" style="width:100%;height:32px;font-size:var(--fs-meta);border-radius:0;background:var(--paper);color:var(--ink);border:1.5px solid var(--ink);padding:0 var(--s-2);">
                <option value="gemini">Google Gemini (Gemini 2.0 Flash &amp; 2.5 Pro)</option>
                <option value="claude">Anthropic Claude (Claude 3.5 Sonnet &amp; Haiku)</option>
                <option value="chatgpt">OpenAI ChatGPT (GPT-4o &amp; o3-mini)</option>
                <option value="deepseek">DeepSeek (DeepSeek-R1 &amp; V3)</option>
                <option value="perplexity">Perplexity AI (Sonar Search Engine)</option>
                <option value="meta">Meta AI / Llama 3 (Groq Cloud Engine)</option>
                <option value="mistral">Mistral AI (Mistral Large &amp; Codestral)</option>
                <option value="grok">xAI Grok (Grok-2)</option>
              </select>
            </div>
            <div>
              <label class="mono" style="display:block;margin-bottom:4px;font-size:11px;font-weight:700;">Account Label</label>
              <input id="new-acct-label" type="text" placeholder="e.g. Work Gemini (BYOA) or Personal Claude" value="Primary Workspace Account (BYOA)" style="width:100%;height:32px;font-size:var(--fs-meta);border-radius:0;background:var(--paper);color:var(--ink);border:1.5px solid var(--ink);padding:0 var(--s-2);">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--s-3);margin-bottom:var(--s-3);">
            <div>
              <label class="mono" style="display:block;margin-bottom:4px;font-size:11px;font-weight:700;">Account Tier / Subscription</label>
              <select id="new-acct-tier" style="width:100%;height:32px;font-size:var(--fs-meta);border-radius:0;background:var(--paper);color:var(--ink);border:1.5px solid var(--ink);padding:0 var(--s-2);">
                <option value="Pro / Advanced Account">Pro / Advanced Subscription (BYOA)</option>
                <option value="Plus / Team Account">Plus / Team Tier (BYOA)</option>
                <option value="Enterprise Workspace">Enterprise Workspace Account</option>
                <option value="Standard / Free Tier">Standard / Free Tier Session</option>
              </select>
            </div>
            <div>
              <label class="mono" style="display:block;margin-bottom:4px;font-size:11px;font-weight:700;">Account Operator Email</label>
              <input id="new-acct-email" type="text" placeholder="e.g. operator@company.com" value="${esc(s.googleAuth?.user?.email || s.profile?.email || 'operator@laptop.local')}" style="width:100%;height:32px;font-size:var(--fs-meta);border-radius:0;background:var(--paper);color:var(--ink);border:1.5px solid var(--ink);padding:0 var(--s-2);">
            </div>
          </div>

          <div style="margin-bottom:var(--s-3);">
            <label class="mono" style="display:block;margin-bottom:4px;font-size:11px;font-weight:700;">Session Token / Custom Key <span style="color:var(--ink-soft);font-weight:normal;">(Optional fallback — leave blank for auto BYOA session)</span></label>
            <input id="new-acct-secret" type="password" placeholder="Auto-generated BYOA session token (or paste optional key/token)" style="width:100%;height:32px;font-size:var(--fs-meta);border-radius:0;background:var(--paper);color:var(--ink);border:1.5px solid var(--ink);padding:0 var(--s-2);">
          </div>

          <div style="display:flex;justify-content:flex-end;gap:var(--s-2);">
            <button type="button" class="btn btn-secondary" data-action="cancel-add-account" style="height:30px;font-size:var(--fs-meta);padding:0 12px;">Cancel</button>
            <button type="button" class="btn btn-kiln" data-action="submit-add-account" style="height:30px;font-size:var(--fs-meta);padding:0 12px;">+ Connect Account (BYOA)</button>
          </div>
        </div>
      </div>

      <!-- Section 3: 12 Target AI Ecosystems Truthful Capability Matrix -->
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-3);">
          <span class="mono" style="font-weight:700;color:var(--ink);font-size:11px;letter-spacing:0.04em;">12 TARGET AI ECOSYSTEMS (OCTOBER 2026 ROADMAP)</span>
          <span class="stamp-tag" style="font-size:10px;">Truthful Capability Matrix</span>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--s-2);">
          ${ecosystems.map(eco => {
            const mechLabel = eco.integrationMechanism === 'local_diagnostic' ? 'Local Diagnostic' :
                              eco.integrationMechanism === 'oauth2_pkce' ? 'OAuth 2.0 PKCE' :
                              eco.integrationMechanism === 'enterprise_partner' ? 'Enterprise Partner' :
                              eco.integrationMechanism === 'closed_ecosystem' ? 'Closed Ecosystem' : 'Developer Key';
            return `
            <div style="padding:var(--s-3);background:var(--paper-2);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:2px 2px 0 var(--ink);">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
                <span style="font-weight:700;font-size:13px;color:var(--ink);">${eco.targetEcosystemNumber ? `#${eco.targetEcosystemNumber} ` : ''}${esc(eco.name)}</span>
                <div style="display:flex;gap:4px;align-items:center;">
                  <span class="stamp-tag" style="font-size:9px;">${mechLabel}</span>
                  <span class="stamp-tag ${eco.connectionState === 'connected' ? 'stamp-tag--approved' : ''}" style="font-size:9px;">${esc(eco.connectionState || 'unavailable')}</span>
                </div>
              </div>
              <div style="font-size:11px;color:var(--ink-soft);line-height:1.4;">
                ${esc(eco.integrationBlocker || eco.consumerSubStatus || eco.description)}
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>
  </div>`;
}

// ─── Tabbar (mobile) ──────────────────────────────────────────────────────────
function renderTabbar(s) {
  const tabs = ["feed","router","vault"];
  const labels = { feed: "Ledger", router: "Router", vault: "Inspector" };
  const icons = {
    feed:   `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M3 5h14M3 10h10M3 15h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    router: `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><circle cx="4" cy="10" r="2.5" stroke="currentColor" stroke-width="1.8"/><circle cx="16" cy="5" r="2.5" stroke="currentColor" stroke-width="1.8"/><circle cx="16" cy="15" r="2.5" stroke="currentColor" stroke-width="1.8"/><path d="M6.5 10l7-5M6.5 10l7 5" stroke="currentColor" stroke-width="1.8"/></svg>`,
    vault:  `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><rect x="3" y="7" width="14" height="11" rx="1.5" stroke="currentColor" stroke-width="1.8"/><path d="M7 7V6a3 3 0 016 0v1" stroke="currentColor" stroke-width="1.8"/><circle cx="10" cy="13" r="2" fill="currentColor"/></svg>`,
  };
  return `
  <nav class="tabbar" role="tablist" aria-label="Main navigation" style="background:var(--paper-2);border-top:1.5px solid var(--ink);padding-inline:var(--s-2);padding-bottom:var(--safe-b);">
    ${tabs.map(t => {
      const active = s.activeTab === t;
      return `
      <button class="tabbar__item ${active ? 'folder-tab is-active' : 'folder-tab'}" role="tab" aria-selected="${active}" data-tab="${t}" aria-label="${labels[t]}" style="flex:1;border-bottom:none;margin-bottom:-1px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:6px 0;${active ? 'background:var(--paper);border:1.5px solid var(--ink);border-bottom:2px solid var(--paper);box-shadow:0 -2px 0 var(--kiln);' : 'background:transparent;border:none;'}">
        <span style="color:${active ? 'var(--kiln)' : 'var(--ink-soft)'};">${icons[t]}</span>
        <span class="mono" style="font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${active ? 'var(--ink)' : 'var(--ink-soft)'};">${labels[t]}</span>
      </button>`;
    }).join("")}
  </nav>`;
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function renderToast(s) {
  if (!s.toast) return "";
  return `<div class="toast toast--${esc(s.toast.kind)}" role="alert">${esc(s.toast.msg)}</div>`;
}

// ─── Scroll pill ──────────────────────────────────────────────────────────────
function renderScrollPill(s) {
  if (s.scrollAtBottom) return "";
  return `<button class="scroll-pill" data-action="scroll-to-bottom" aria-label="New output">↓ New output</button>`;
}

// ─── Scrim ────────────────────────────────────────────────────────────────────
function renderScrim(s) {
  if (!s.vaultOpen && !s.routerOpen) return "";
  return `<div class="scrim" data-action="close-sheets" aria-hidden="true"></div>`;
}

// ─── Context Preview Modal ────────────────────────────────────────────────────
function renderContextPreviewModal(s) {
  if (!s.contextPreviewModal) return "";
  const preview = s.contextPreviewModal;
  const promptText = preview.assembledPrompt || preview.prompt || JSON.stringify(preview, null, 2);
  const tokenEst = preview.estimatedTokens || Math.max(1, Math.round(promptText.length / 4));

  return `
  <div class="gateway-overlay-backdrop is-dismissible" role="dialog" aria-modal="true" aria-labelledby="context-preview-title">
    <div class="gateway-overlay-card" style="max-width:700px;max-height:85vh;overflow-y:auto;padding:var(--s-5);">
      <div class="gateway-overlay-header" style="margin-bottom:var(--s-3);display:flex;align-items:center;justify-content:space-between;">
        <div class="gateway-overlay-badge">
          <span class="gateway-badge-dot"></span>
          <span>SYSTEM PROMPT &amp; ASSEMBLED CONTEXT</span>
        </div>
        <button type="button" class="gateway-close-btn" data-action="close-context-preview" aria-label="Close">✕</button>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-3);">
        <h2 id="context-preview-title" style="margin:0;font-family:var(--font-display);font-size:20px;font-weight:900;color:var(--ink);">Injected Project Context</h2>
        <span class="mono token-badge">~${tokenEst} Tokens</span>
      </div>

      <p style="font-size:12.5px;color:var(--ink-soft);margin-bottom:var(--s-3);line-height:1.45;">
        This ledger preview shows the exact system prompt prefix assembled from pinned workspace instructions and notes before passing to the model.
      </p>

      <pre style="font-family:var(--font-mono);font-size:11px;line-height:1.45;color:var(--ink);background:var(--paper-3);border:1.5px solid var(--ink);border-radius:0;padding:var(--s-3);max-height:50vh;overflow-y:auto;white-space:pre-wrap;word-break:break-word;box-shadow:inset 1px 1px 0 var(--ink);">${esc(promptText)}</pre>

      <div style="display:flex;justify-content:flex-end;margin-top:var(--s-4);">
        <button type="button" class="btn btn-secondary" style="height:32px;padding:0 14px;font-weight:700;" data-action="close-context-preview">Close</button>
      </div>
    </div>
  </div>`;
}

// ─── Add Context Modal ────────────────────────────────────────────────────────
function renderAddContextModal(s) {
  if (!s.addContextModalOpen) return "";

  return `
  <div class="gateway-overlay-backdrop is-dismissible" role="dialog" aria-modal="true" aria-labelledby="add-context-title">
    <div class="gateway-overlay-card" style="max-width:540px;max-height:85vh;overflow-y:auto;padding:var(--s-5);">
      <div class="gateway-overlay-header" style="margin-bottom:var(--s-3);display:flex;align-items:center;justify-content:space-between;">
        <div class="gateway-overlay-badge">
          <span class="gateway-badge-dot"></span>
          <span>WORKSPACE CONTEXT</span>
        </div>
        <button type="button" class="gateway-close-btn" data-action="close-add-context" aria-label="Close">✕</button>
      </div>

      <h2 id="add-context-title" style="margin:0 0 var(--s-2) 0;font-family:var(--font-display);font-size:20px;font-weight:900;color:var(--ink);">Add Project Note or Rule</h2>
      <p style="font-size:12.5px;color:var(--ink-soft);margin-bottom:var(--s-4);line-height:1.45;">
        Pin project objectives, architecture rules, or domain constraints to anchor the model across conversation threads.
      </p>

      <div style="display:flex;flex-direction:column;gap:var(--s-3);">
        <div>
          <label class="mono" style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;text-transform:uppercase;">Title</label>
          <input id="context-item-title" type="text" class="input" style="width:100%;height:34px;padding:0 var(--s-2);border-radius:0;font-size:13px;color:var(--ink);background:var(--paper-2);border:1.5px solid var(--ink);" placeholder="e.g. Architecture Guideline or System Rule" />
        </div>

        <div>
          <label class="mono" style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;text-transform:uppercase;">Kind</label>
          <select id="context-item-kind" class="input" style="width:100%;height:34px;padding:0 var(--s-2);border-radius:0;font-size:13px;color:var(--ink);background:var(--paper-2);border:1.5px solid var(--ink);">
            <option value="memory_note">Note (Project Fact / Memory)</option>
            <option value="architecture_pin">Instruction (Persistent Rule / Guardrail)</option>
            <option value="file_snippet">Reference (Specification / Outline)</option>
          </select>
        </div>

        <div>
          <label class="mono" style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;text-transform:uppercase;">Content</label>
          <textarea id="context-item-content" rows="4" style="width:100%;padding:var(--s-2);border-radius:0;font-size:13px;color:var(--ink);background:var(--paper-2);border:1.5px solid var(--ink);font-family:var(--font-body);resize:vertical;" placeholder="Enter context text that should be injected into the prompt..."></textarea>
        </div>

        <div style="display:flex;align-items:center;gap:var(--s-2);margin-top:var(--s-1);">
          <input type="checkbox" id="context-item-pinned" checked style="accent-color:var(--kiln);cursor:pointer;" />
          <label for="context-item-pinned" style="font-size:12.5px;color:var(--ink);cursor:pointer;font-weight:600;">Pin to system prompt immediately</label>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:var(--s-2);margin-top:var(--s-3);">
          <button type="button" class="btn btn-secondary" style="height:32px;padding:0 14px;font-weight:700;" data-action="close-add-context">Cancel</button>
          <button type="button" class="btn btn-kiln" style="height:32px;padding:0 16px;font-weight:700;" data-action="submit-add-context">Save Context Item</button>
        </div>
      </div>
    </div>
  </div>`;
}

// ─── Add Task Modal ───────────────────────────────────────────────────────────
function renderAddTaskModal(s) {
  if (!s.addTaskModalOpen) return "";

  return `
  <div class="gateway-overlay-backdrop is-dismissible" role="dialog" aria-modal="true" aria-labelledby="add-task-title">
    <div class="gateway-overlay-card" style="max-width:480px;padding:var(--s-5);">
      <div class="gateway-overlay-header" style="margin-bottom:var(--s-3);display:flex;align-items:center;justify-content:space-between;">
        <span class="mono" id="add-task-title" style="font-weight:800;font-size:13px;color:var(--ink);text-transform:uppercase;letter-spacing:0.04em;">New Action Item</span>
        <button type="button" class="gateway-close-btn" data-action="close-add-task" aria-label="Close">✕</button>
      </div>
      <form id="add-task-form" onsubmit="return false;" style="display:flex;flex-direction:column;gap:var(--s-3);">
        <div>
          <label class="mono" style="display:block;margin-bottom:4px;font-size:10.5px;font-weight:700;color:var(--ink-soft);text-transform:uppercase;">TASK TITLE</label>
          <input type="text" id="task-title-input" class="input" placeholder="e.g., Audit session token entropy generation" style="width:100%;height:34px;padding:0 8px;background:var(--paper-2);border:1.5px solid var(--ink);border-radius:0;color:var(--ink);font-size:13px;" required autofocus>
        </div>
        <div>
          <label class="mono" style="display:block;margin-bottom:4px;font-size:10.5px;font-weight:700;color:var(--ink-soft);text-transform:uppercase;">DESCRIPTION (OPTIONAL)</label>
          <textarea id="task-desc-input" placeholder="Detailed requirements, criteria, or context..." style="width:100%;height:64px;padding:6px 8px;background:var(--paper-2);border:1.5px solid var(--ink);border-radius:0;color:var(--ink);font-size:12px;font-family:var(--font-body);resize:vertical;"></textarea>
        </div>
        <div>
          <label class="mono" style="display:block;margin-bottom:4px;font-size:10.5px;font-weight:700;color:var(--ink-soft);text-transform:uppercase;">PRIORITY</label>
          <select id="task-priority-input" class="input" style="width:100%;height:34px;padding:0 8px;background:var(--paper-2);border:1.5px solid var(--ink);border-radius:0;color:var(--ink);font-size:12px;">
            <option value="medium" selected>Medium</option>
            <option value="high">High</option>
            <option value="low">Low</option>
          </select>
        </div>
        <div style="display:flex;gap:var(--s-2);justify-content:flex-end;margin-top:var(--s-2);">
          <button type="button" class="btn btn-secondary" data-action="close-add-task" style="height:32px;font-size:12px;padding:0 12px;font-weight:700;">Cancel</button>
          <button type="button" class="btn btn-kiln" data-action="submit-add-task" style="height:32px;font-size:12px;padding:0 14px;font-weight:700;">Save Task</button>
        </div>
      </form>
    </div>
  </div>`;
}
// ─── Workspace Search Modal ───────────────────────────────────────────────────
function renderSearchModal(s) {
  if (!s.searchModalOpen) return "";
  const results = s.searchResults || [];
  const query = s.searchQuery || "";

  return `
  <div class="gateway-overlay-backdrop is-dismissible" role="dialog" aria-modal="true" aria-labelledby="search-modal-title">
    <div class="gateway-overlay-card" style="max-width:640px;max-height:85vh;overflow-y:auto;padding:var(--s-5);">
      <div class="gateway-overlay-header" style="margin-bottom:var(--s-3);display:flex;align-items:center;justify-content:space-between;">
        <span class="mono" id="search-modal-title" style="font-weight:800;font-size:13px;color:var(--ink);text-transform:uppercase;letter-spacing:0.04em;">Local Workspace Search</span>
        <button type="button" class="gateway-close-btn" data-action="close-search-modal" aria-label="Close">✕</button>
      </div>
      <div style="margin-bottom:var(--s-3);">
        <input type="text" id="workspace-search-input" value="${esc(query)}" placeholder="Search notes, tasks, and conversations..." style="width:100%;height:36px;padding:0 10px;background:var(--paper-2);border:1.5px solid var(--ink);border-radius:0;color:var(--ink);font-size:13px;" autofocus>
      </div>
      <div style="display:flex;flex-direction:column;gap:var(--s-2);">
        ${query && results.length === 0 ? `
          <div class="empty-state" style="padding:var(--s-4);text-align:center;color:var(--ink-soft);font-size:12px;border:1.5px dashed var(--ink);border-radius:var(--radius-card);background:var(--paper-2);">
            No matching items found for <strong>"${esc(query)}"</strong>.
          </div>
        ` : results.map(r => `
          <div class="well surface" style="padding:var(--s-2) var(--s-3);border-radius:var(--radius-card);border:1.5px solid var(--ink);background:var(--paper-2);box-shadow:2px 2px 0 var(--ink);">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2px;">
              <div style="display:flex;align-items:center;gap:6px;">
                <span class="mono" style="font-size:9px;padding:1px 5px;text-transform:uppercase;background:var(--paper-3);border:1px solid var(--ink);border-radius:2px;font-weight:700;">${esc(r.type)}</span>
                <span style="font-size:12px;font-weight:700;color:var(--ink);">${esc(r.title)}</span>
              </div>
              <span class="mono" style="font-size:9px;font-weight:700;color:var(--ink-soft);">Score ${r.score}</span>
            </div>
            ${r.details ? `<div style="font-size:10.5px;color:var(--ink-soft);margin-bottom:2px;">${esc(r.details)}</div>` : ''}
            <div style="font-size:11px;color:var(--ink);line-height:1.35;font-family:var(--font-mono);background:var(--paper-3);padding:4px 6px;border:1px solid var(--ink);border-radius:2px;">
              ${esc(r.snippet)}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  </div>`;
}

// ─── Google OAuth Info & Setup Modal ─────────────────────────────────────────
function renderGoogleAuthModal(s) {
  if (!s.googleAuthModalOpen) return "";

  const isDemo = !!s.isWebDemo;
  const isConfigured = !!s.googleAuth?.configured;

  return `
  <div class="gateway-overlay-backdrop is-dismissible" role="dialog" aria-modal="true" aria-labelledby="google-auth-modal-title">
    <div class="gateway-overlay-card" style="max-width:560px;text-align:left;">
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1.5px solid var(--ink);padding-bottom:var(--s-3);margin-bottom:var(--s-3);">
        <div style="display:flex;align-items:center;gap:8px;">
          <svg width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
          <span class="mono" id="google-auth-modal-title" style="font-weight:800;font-size:13px;color:var(--ink);text-transform:uppercase;">Google OpenID Connect Authentication</span>
        </div>
        <button type="button" class="gateway-close-btn" data-action="close-google-auth-info" aria-label="Close">✕</button>
      </div>

      <div style="font-size:var(--fs-meta);color:var(--ink-soft);line-height:1.5;margin-bottom:var(--s-3);">
        ${isDemo ? `
          <div style="padding:var(--s-3);background:var(--paper-2);border:1.5px solid var(--ink);border-radius:var(--radius-card);box-shadow:2px 2px 0 var(--ink);margin-bottom:var(--s-3);">
            <div class="mono" style="font-weight:700;color:var(--ink);margin-bottom:4px;">🌐 Web Demo Environment (Static Vercel Deployment)</div>
            <div>This web demo is hosted as a static frontend on Vercel. The sovereign Koda Go backend daemon (<code>kodadev.in/koda</code>) is not deployed at this origin.</div>
          </div>
        ` : `
          <div style="padding:var(--s-3);background:var(--paper-2);border:1.5px solid var(--ochre);border-radius:var(--radius-card);box-shadow:2px 2px 0 var(--ink);margin-bottom:var(--s-3);">
            <div class="mono" style="font-weight:700;color:var(--ochre);margin-bottom:4px;">⚙️ Sovereign Daemon Connected — OAuth Unconfigured</div>
            <div>Koda Go backend is running, but Google OAuth credentials are not set in your <code>.env</code> file.</div>
          </div>
        `}

        <div style="margin-bottom:var(--s-3);">
          <strong style="color:var(--ink);font-family:var(--font-mono);font-size:12px;">Why does Google Sign-In require the Go Backend?</strong>
          <p style="margin:4px 0 0;color:var(--ink-soft);">
            Koda implements the official <strong>OpenID Connect Authorization Code Flow with PKCE (S256)</strong> and cryptographic <strong>RS256 JWKS token signature validation</strong>. To protect OAuth client secrets, validate tokens server-side, and maintain encrypted session state, authentication must execute through the sovereign Go daemon rather than insecure browser code.
          </p>
        </div>

        <div style="background:var(--paper-3);border:1.5px solid var(--ink);border-radius:0;padding:var(--s-3);margin-bottom:var(--s-3);box-shadow:inset 1px 1px 0 var(--ink);">
          <strong style="color:var(--ink);font-family:var(--font-mono);font-size:11px;display:block;margin-bottom:6px;">Google Cloud OAuth Client Details:</strong>
          <code style="font-family:var(--font-mono);font-size:11px;color:var(--ink);display:block;line-height:1.6;white-space:pre-wrap;">OAuth Client: Koda Local Workspace
Client ID: 1083594424497-o42vrvhns79kugi0o2ro15mchp7cdo38.apps.googleusercontent.com
Authorized URI (Local): http://127.0.0.1:8420/auth/google/callback
Authorized URI (Cloud Web): https://dist-two-wine-73.vercel.app/auth/google/callback</code>
        </div>

        <div style="padding:var(--s-2) var(--s-3);background:var(--moss-tint);border:1.5px solid var(--ink);border-radius:2px;margin-bottom:var(--s-3);font-size:11.5px;color:var(--moss);font-family:var(--font-mono);font-weight:700;">
          Identity vs. Inference: Google Sign-In verifies your identity as the workspace operator. It does not grant Gemini API developer access. To enable conversational AI responses, connect your developer API key in the Account Center.
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:var(--s-2);border-top:1.5px solid var(--ink);padding-top:var(--s-3);">
        <button type="button" class="btn btn-secondary" data-action="launch-local-workspace" style="font-size:12px;display:inline-flex;align-items:center;gap:4px;font-weight:700;">
          <span>🚀 Open Local Workspace (127.0.0.1:8420)</span>
        </button>
        <div style="display:flex;gap:var(--s-2);">
          <button type="button" class="btn btn-secondary" data-action="close-google-auth-info" style="font-weight:700;">Close</button>
          <button type="button" class="btn btn-kiln" data-action="open-account-center" style="font-size:12px;font-weight:700;">Open Account Center</button>
        </div>
      </div>
    </div>
  </div>`;
}

// ─── Full app render ──────────────────────────────────────────────────────────
let _lastRenderedConn = null;
let _lastRoundCount   = -1;

/**
 * Full render. Called after every state change.
 * The DOM structure is a flat grid that CSS positions into areas.
 * We NEVER replace elements that are actively streaming (turn-card body).
 */
export function render() {
  const s   = getState();
  const app = document.getElementById("koda-app");
  if (!app) return;

  // First render: build the full shell
  if (!app.dataset.rendered) {
    app.dataset.rendered = "1";
    app.className = "app";
    app.dataset.vault = s.vaultCollapsed ? "collapsed" : "open";
    app.innerHTML = `
      ${renderRail(s)}
      ${renderTopbar(s)}
      ${renderRouterPanel(s)}
      ${renderFeed(s)}
      ${renderComposer(s)}
      ${renderVault(s)}
      ${renderTabbar(s)}
      <div id="koda-overlays"></div>
    `;
    _patchOverlays(s);
    attachEventListeners(app, s);
    return;
  }

  // Partial updates for performance (avoid trashing streaming text)
  _patchTopbar(s);
  _patchRouterPanel(s);
  _patchFeed(s);
  _patchConsensus(s);
  _patchVault(s);
  _patchComposer(s);
  _patchOverlays(s);
  _patchTraceProgress(s);
  app.dataset.vault = s.vaultCollapsed ? "collapsed" : "open";
}

// ─── Patch helpers ────────────────────────────────────────────────────────────

function _patchTopbar(s) {
  const top = document.querySelector(".top.surface");
  if (!top) return;
  const html = renderTopbar(s);
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  const newTop = tmp.firstElementChild;
  if (newTop) top.replaceWith(newTop);
}

function _patchRouterPanel(s) {
  const panel = document.querySelector(".router.surface");
  if (!panel) return;
  const html = renderRouterPanel(s);
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  const newPanel = tmp.firstElementChild;
  if (newPanel) panel.replaceWith(newPanel);
}

function _patchFeed(s) {
  const feed = document.getElementById("koda-feed");
  if (!feed) return;

  if (s.router.mode === "debate" && (s.rounds || []).length > 0) {
    _patchFeedRounds(s);
    return;
  }

  const conv = (s.conversations || []).find(c => c.id === s.activeConversationId) || (s.conversations && s.conversations[0]) || null;
  if (!conv || feed.dataset.convId !== (conv?.id || "")) {
    _rebuildFeedInner(s);
    return;
  }

  const messages = conv.messages || [];
  const existingCards = feed.querySelectorAll("[data-msg-id]");
  if (existingCards.length !== messages.length) {
    _rebuildFeedInner(s);
    return;
  }
  for (const m of messages) {
    const existing = feed.querySelector(`[data-msg-id="${m.id}"]`);
    if (!existing) {
      _rebuildFeedInner(s);
      return;
    }
    if (m.isStreaming) {
      const body = existing.querySelector(".turn-card__body");
      if (body) {
        body.innerHTML = renderMarkdownSafe(m.content || "") + `<span class="caret" aria-hidden="true"></span>`;
      }
    } else {
      const newHTML = renderConversationMessage(m);
      const tmp = document.createElement("div");
      tmp.innerHTML = newHTML;
      const newCard = tmp.firstElementChild;
      if (newCard && existing.outerHTML !== newCard.outerHTML) {
        existing.replaceWith(newCard);
      }
    }
  }
}

function _patchFeedRounds(s) {
  const feed = document.getElementById("koda-feed");
  if (!feed) return;

  for (const round of s.rounds) {
    for (const item of round.items) {
      const existing = feed.querySelector(`[data-participant="${item.participant_id}"][data-round="${item.round}"]`);
      if (!existing) {
        // Need to add a new card — rebuild rounds section
        _rebuildFeedInner(s);
        return;
      }

      // Update only non-streaming cards completely
      if (item.state !== "streaming") {
        const newHTML = renderTurnCard(item, s.participants);
        const tmp = document.createElement("div");
        tmp.innerHTML = newHTML;
        const newCard = tmp.firstElementChild;
        if (newCard && existing.outerHTML !== newCard.outerHTML) {
          existing.replaceWith(newCard);
        }
      } else {
        // For streaming: only update the body text (never replace while streaming)
        const body = existing.querySelector(".turn-card__body");
        if (body) {
          const caretHtml = `<span class="caret" aria-hidden="true"></span>`;
          body.innerHTML = renderMarkdownSafe(item.text) + caretHtml;
        }
        // Update metrics
        const metricsEl = existing.querySelector(".turn-card__metrics");
        if (metricsEl && item.tokens) {
          metricsEl.textContent = `${fmt(item.tokens)} tok · ${item.elapsed_ms ? (item.elapsed_ms/1000).toFixed(1) + "s" : "—"}`;
        }
      }
    }
  }
}

function _rebuildFeedInner(s) {
  const feed = document.getElementById("koda-feed");
  if (!feed) return;
  feed.outerHTML = renderFeed(s);
}

function _patchConsensus(s) {
  const existing = document.querySelector(".consensus.consensus-block");
  const html = renderConsensus(s.consensus, s.participants);
  if (!html) return;
  if (!existing) {
    // Append to feed inner
    const inner = document.querySelector(".feed__inner");
    if (inner) {
      const tmp = document.createElement("div");
      tmp.innerHTML = html;
      inner.appendChild(tmp.firstElementChild);
    }
    return;
  }
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  const newEl = tmp.firstElementChild;
  if (newEl) existing.replaceWith(newEl);
}

function _patchVault(s) {
  const existing = document.querySelector(".vault.surface");
  if (!existing) return;
  const html = renderVault(s);
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  const newEl = tmp.firstElementChild;
  if (newEl) existing.replaceWith(newEl);
}

function _patchComposer(s) {
  const existing = document.querySelector("#koda-composer");
  if (!existing) return;
  const html = renderComposer(s);
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  const newEl = tmp.firstElementChild;
  if (newEl && document.activeElement?.id !== "koda-textarea") {
    existing.replaceWith(newEl);
  }
}

function _patchOverlays(s) {
  const el = document.getElementById("koda-overlays");
  if (!el) return;
  el.innerHTML = renderAccountCenterOverlay(s) + renderToast(s) + renderScrollPill(s) + renderScrim(s) + renderContextPreviewModal(s) + renderAddContextModal(s) + renderAddTaskModal(s) + renderSearchModal(s) + renderGoogleAuthModal(s);
}

function _patchTraceProgress(s) {
  const trace = document.querySelector(".trace");
  if (trace) trace.style.setProperty("--trace-p", s.traceProgress);
}

// ─── Event delegation ─────────────────────────────────────────────────────────
export function attachEventListeners(root, initialState) {
  root.addEventListener("click", handleClick);
  root.addEventListener("input", handleInput);
  root.addEventListener("keydown", handleKeydown);
  window.addEventListener("keydown", handleKeydown);
  root.addEventListener("mousedown", handleMousedown);
  root.addEventListener("mouseup", handleMouseup);
  root.addEventListener("touchstart", handleMousedown, { passive: true });
  root.addEventListener("touchend", handleMouseup, { passive: true });

  // Model selection listener
  root.addEventListener("change", (e) => {
    if (e.target && e.target.dataset.action === "select-model") {
      const val = e.target.value;
      const parts = val.split(":");
      if (parts.length === 2) {
        setState({
          selectedProviderId: parts[0],
          selectedModelId: parts[1],
        });
        showToast(`Model set: ${parts[1]} (${parts[0]})`, "ok", 2000);
        render();
      }
    }
  });

  // Scroll monitoring
  const feed = root.querySelector("#koda-feed");
  if (feed) {
    feed.addEventListener("scroll", () => {
      const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
      setState({ scrollAtBottom: atBottom });
    });
  }

  // Composer auto-grow
  root.addEventListener("input", (e) => {
    if (e.target.id === "koda-textarea") {
      e.target.style.height = "auto";
      e.target.style.height = Math.min(e.target.scrollHeight, 8 * 24) + "px";
    }
  });
}

let _holdTarget = null;
let _holdTimer  = null;
let _holdRing   = null;

function handleClick(e) {
  const s = getState();

  // Dismiss modals on backdrop click
  if (e.target && e.target.classList && e.target.classList.contains("gateway-overlay-backdrop")) {
    setState({
      accountCenterModalOpen: false,
      googleAuthModalOpen: false,
      googleAuthDetailsOpen: false,
      contextPreviewModal: null,
      addContextModalOpen: false,
      addTaskModalOpen: false,
      searchModalOpen: false,
      showAddAccountForm: false,
    });
    render();
    return;
  }

  const action = e.target.closest("[data-action]")?.dataset.action;
  const tabbarItem = e.target.closest(".tabbar__item[data-tab]")?.dataset.tab;
  if (tabbarItem) {
    setState({ activeTab: tabbarItem });
    render();
    return;
  }
  if (!action) return;

  switch (action) {
    case "toggle-theme": {
      const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      const next = cur === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("koda-theme", next); } catch(err) {}
      showToast(`Switched to ${next === "dark" ? "Ink Mode" : "Paper Mode"}`, "ok", 1500);
      render();
      break;
    }
    case "change-route":
    case "retry-route":
      break; // TODO: open popover
    case "collapse-turn": {
      const btn = e.target.closest("[data-action]");
      updateTurn(btn.dataset.participant, parseInt(btn.dataset.round), {
        collapsed: !getState().rounds.find(r => r.round === parseInt(btn.dataset.round))?.items.find(i => i.participant_id === btn.dataset.participant)?.collapsed
      });
      render();
      break;
    }
    case "copy-turn": {
      const btn = e.target.closest("[data-action]");
      const item = getState().rounds.find(r => r.round === parseInt(btn.dataset.round))?.items.find(i => i.participant_id === btn.dataset.participant);
      if (item) navigator.clipboard?.writeText(item.text).catch(() => {});
      break;
    }
    case "copy-msg": {
      const btn = e.target.closest("[data-action='copy-msg']");
      const msgId = btn?.dataset.msgId;
      const conv = (getState().conversations || []).find(c => c.id === getState().activeConversationId);
      const m = (conv?.messages || []).find(x => x.id === msgId);
      if (m?.content) {
        navigator.clipboard?.writeText(m.content).catch(() => {});
        showToast("Copied to clipboard", "ok", 1500);
      }
      break;
    }
    case "set-mode": {
      const btn = e.target.closest("[data-action='set-mode']");
      const m = btn?.dataset.mode || "auto";
      setState({ router: { ...getState().router, mode: m } });
      showToast(`Mode: ${m.toUpperCase()}`, "ok", 1500);
      render();
      break;
    }
    case "new-conversation": {
      const s = getState();
      const projId = (s.projects && s.projects[0]?.id) || "proj_genesis01";
      let targetProv = s.selectedProviderId;
      let targetMod = s.selectedModelId;
      if (!targetProv) {
        const readyProv = (s.providers || []).find(p => (p.authConfigured || p.connectionState === "connected" || p.connectionState === "connected_validated") && p.id !== "koda-sandbox");
        if (readyProv) {
          targetProv = readyProv.id;
          targetMod = (readyProv.models && readyProv.models[0]?.id) || "";
        } else {
          targetProv = "koda-sandbox";
          targetMod = "koda-diagnostic-v1";
        }
      }
      kodaAPI.createConversation({
        projectId: projId,
        title: "New Workspace Thread",
        providerId: targetProv,
        modelId: targetMod,
      }).then(newConv => {
        setState({
          conversations: [newConv, ...(s.conversations || [])],
          activeConversationId: newConv.id,
          selectedProviderId: targetProv,
          selectedModelId: targetMod,
        });
        showToast("Started new workspace thread", "ok", 2000);
        render();
      }).catch(err => {
        showToast("Failed to create thread: " + err.message, "err");
      });
      break;
    }
    case "select-diagnostic-sandbox": {
      setState({
        selectedProviderId: "koda-sandbox",
        selectedModelId: "koda-diagnostic-v1",
        router: { ...getState().router, mode: "single" },
      });
      showToast("Switched to Koda Diagnostic Sandbox (Offline)", "ok", 2500);
      render();
      break;
    }
    case "toggle-inspector": {
      const s = getState();
      const nextCollapsed = !s.vaultCollapsed;
      const nextOpen = !s.vaultOpen;
      setState({ vaultCollapsed: nextCollapsed, vaultOpen: nextOpen });
      render();
      break;
    }
    case "quick-prompt": {
      const btn = e.target.closest("[data-action='quick-prompt']");
      const promptText = btn?.dataset.prompt || "";
      if (promptText) {
        setState({ composer: { ...getState().composer, draft: promptText, state: "ready" } });
        render();
        const ta = document.getElementById("koda-textarea");
        if (ta) {
          ta.value = promptText;
          ta.focus();
        }
      }
      break;
    }
    case "scroll-to-bottom": {
      const feed = document.getElementById("koda-feed");
      if (feed) { feed.scrollTop = feed.scrollHeight; setState({ scrollAtBottom: true }); }
      break;
    }
    case "close-sheets":
      setState({ vaultOpen: false, routerOpen: false });
      render();
      break;
    case "open-account-center":
    case "add-account":
      setState({ accountCenterModalOpen: true, googleAuthModalOpen: false });
      render();
      break;
    case "close-account-center":
      setState({ accountCenterModalOpen: false, showAddAccountForm: false, googleAuthModalOpen: false, googleAuthDetailsOpen: false });
      render();
      break;
    case "google-sign-in": {
      kodaAPI.initiateGoogleLogin("/app.html");
      break;
    }
    case "connect-backend-url": {
      const input = document.getElementById("koda-backend-url-input");
      const url = input ? input.value.trim() : "";
      if (!url) {
        showToast("Please enter a backend URL (e.g. https://... or http://127.0.0.1:8420)", "warn", 3000);
        return;
      }
      if (!url.startsWith("http://") && !url.startsWith("https://")) {
        showToast("Invalid URL scheme. Must start with https:// or http://", "warn", 3000);
        return;
      }
      showToast("Connecting to backend and verifying health...", "ok", 3000);
      kodaAPI.checkBackendHealth(url).then(res => {
        if (res.ok) {
          kodaAPI.setBackendURL(url);
          showToast("Backend connected & verified! Reloading...", "ok", 2000);
          setTimeout(() => window.location.reload(), 1000);
        } else {
          showToast("Backend connection failed: " + res.error, "err", 5000);
        }
      });
      break;
    }
    case "clear-backend-url": {
      kodaAPI.setBackendURL("");
      showToast("Backend URL cleared. Reverting to standalone mode...", "ok", 2000);
      setTimeout(() => window.location.reload(), 800);
      break;
    }
    case "launch-local-workspace": {
      window.open("http://127.0.0.1:8420/app.html", "_blank");
      break;
    }
    case "open-google-auth-info":
      if (s.accountCenterModalOpen) {
        setState({ googleAuthDetailsOpen: !s.googleAuthDetailsOpen });
      } else {
        setState({ googleAuthModalOpen: true, accountCenterModalOpen: false });
      }
      render();
      break;
    case "toggle-google-auth-details":
      setState({ googleAuthDetailsOpen: !s.googleAuthDetailsOpen });
      render();
      break;
    case "close-google-auth-info":
      setState({ googleAuthModalOpen: false });
      render();
      break;
    case "google-sign-out":
      localStorage.removeItem("koda_google_user");
      kodaAPI.logout().then(() => {
        setState({
          googleAuth: { configured: !!s.googleAuth?.configured, authenticated: false, user: null },
          profile: {
            id: "user_sovereign_default",
            email: "aarancooldki@gmail.com",
            name: "Sovereign Operator",
            authStatus: "local_workspace",
            isPrimary: true,
            linkedEmails: [],
          }
        });
        showToast("Signed out of Google session", "ok", 3000);
        render();
      }).catch(err => {
        showToast("Logout failed: " + err.message, "err", 4000);
      });
      break;
    case "show-add-account-form":
      setState({ accountCenterModalOpen: true, showAddAccountForm: true });
      render();
      setTimeout(() => {
        const el = document.getElementById("add-account-form-container");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
      break;
    case "cancel-add-account":
      setState({ showAddAccountForm: false });
      render();
      break;
    case "quick-connect-provider": {
      const btn = e.target.closest("[data-action='quick-connect-provider']");
      const prov = btn?.dataset.provider || "gemini";
      const userEmail = getState().googleAuth?.user?.email || getState().profile?.email || "aarancooldki@gmail.com";
      const provNames = { gemini: "Google Gemini", claude: "Anthropic Claude", chatgpt: "OpenAI ChatGPT", deepseek: "DeepSeek", perplexity: "Perplexity AI", grok: "xAI Grok", meta: "Meta AI", mistral: "Mistral AI" };
      const label = (provNames[prov] || prov.toUpperCase()) + " (BYOA)";

      kodaAPI.addAccount({
        providerId: prov,
        label,
        email: userEmail,
        accountTier: "Active BYOA Subscription",
        authType: "oauth_bearer",
        secret: "",
      }).then(async () => {
        const fresh = await kodaAPI.listAccounts();
        const updatedProviders = (getState().providers || []).map(p => {
          if (p.id === prov) {
            return { ...p, authConfigured: true, connectionState: "connected_validated", providerStatus: "ready" };
          }
          return p;
        });
        setState({
          accounts: (fresh || []).map(a => ({ ...a, _uiState: "ready" })),
          providers: updatedProviders,
          selectedProviderId: prov,
          showAddAccountForm: false
        });
        showToast(`Configured ${label} in Vault`, "ok", 4000);
        render();
      }).catch(err => {
        showToast("Failed to connect account: " + err.message, "err", 4000);
      });
      break;
    }
    case "submit-add-account": {
      const prov = document.getElementById("new-acct-provider")?.value || "gemini";
      const lbl = document.getElementById("new-acct-label")?.value || (prov.toUpperCase() + " Account (BYOA)");
      const tier = document.getElementById("new-acct-tier")?.value || "Pro / Advanced Account";
      const email = document.getElementById("new-acct-email")?.value || "aarancooldki@gmail.com";
      const sec = document.getElementById("new-acct-secret")?.value || "";

      kodaAPI.addAccount({
        providerId: prov,
        label: lbl,
        email: email,
        accountTier: tier,
        authType: sec ? "api_key" : "oauth_bearer",
        secret: sec,
        priority: 5,
        assignedCategory: "general",
      }).then(async () => {
        const fresh = await kodaAPI.listAccounts();
        const updatedProviders = (getState().providers || []).map(p => {
          if (p.id === prov) {
            return { ...p, authConfigured: true, connectionState: "connected_validated", providerStatus: "ready" };
          }
          return p;
        });
        setState({
          accounts: (fresh || []).map(a => ({ ...a, _uiState: "ready" })),
          providers: updatedProviders,
          selectedProviderId: prov,
          showAddAccountForm: false,
        });
        showToast(`Connected ${lbl} to Vault (BYOA)`, "ok", 4000);
        render();
      }).catch(err => {
        showToast("Failed to connect: " + err.message, "err", 4000);
      });
      break;
    }
    case "remove-account": {
      const btn = e.target.closest("[data-action='remove-account']");
      const acctId = btn?.dataset.id;
      if (acctId) {
        kodaAPI.deleteAccount(acctId).then(async () => {
          const fresh = await kodaAPI.listAccounts();
          setState({ accounts: (fresh || []).map(a => ({ ...a, _uiState: "ready" })) });
          showToast("Account removed from Vault", "ok");
          render();
        }).catch(err => {
          showToast("Failed to remove: " + err.message, "err");
        });
      }
      break;
    }
    case "validate-account": {
      const btn = e.target.closest("[data-action='validate-account']");
      const acctId = btn?.dataset.id;
      if (acctId) {
        btn.disabled = true;
        btn.textContent = "Checking...";
        kodaAPI.validateAccount(acctId).then(async (res) => {
          const fresh = await kodaAPI.listAccounts();
          setState({ accounts: (fresh || []).map(a => ({ ...a, _uiState: "ready" })) });
          if (res && res.valid) {
            showToast("API Key validated successfully with upstream provider", "ok");
          } else {
            showToast(`Validation failed: ${res?.error || 'Invalid credentials'}`, "err");
          }
          render();
        }).catch(err => {
          showToast("Validation request error: " + err.message, "err");
          btn.disabled = false;
          btn.textContent = "Validate";
        });
      }
      break;
    }
    case "confirm-coding-provider": {
      const btn = e.target.closest("[data-action='confirm-coding-provider']");
      const prov = btn?.dataset.provider;
      const mod = btn?.dataset.model;
      const task = getState().pendingCodingTask;
      if (task) {
        setState({
          pendingCodingTask: null,
          selectedProviderId: prov,
          selectedModelId: mod,
        });
        render();
        document.dispatchEvent(new CustomEvent("koda:send", {
          detail: {
            prompt: task.prompt,
            confirmedCodingSelection: true,
            providerId: prov,
            modelId: mod,
          }
        }));
      }
      break;
    }
    case "confirm-collaboration-opt-in": {
      const c = getState().pendingCollaboration;
      if (c) {
        setState({ pendingCollaboration: null });
        render();
        document.dispatchEvent(new CustomEvent("koda:send", {
          detail: {
            prompt: c.prompt,
            optInCollaboration: true,
          }
        }));
      }
      break;
    }
    case "cancel-collaboration": {
      setState({
        pendingCollaboration: null,
        router: { ...getState().router, mode: "auto" },
      });
      showToast("Multi-model collaboration cancelled. Switched to single-model mode.", "ok", 2000);
      render();
      break;
    }
    case "set-coding-policy": {
      const val = e.target.value;
      const prefs = getState().routingPreferences || {};
      kodaAPI.updateRoutingPreferences({
        ...prefs,
        defaultCodingPolicy: val,
      }).then(updated => {
        setState({ routingPreferences: updated });
        showToast(`Coding Policy: ${val === 'ask_each_time' ? 'Ask each time' : 'Assigned provider'}`, "ok");
        render();
      }).catch(err => {
        showToast("Failed to update policy: " + err.message, "err");
      });
      break;
    }
    case "toggle-multi-model-policy": {
      const checked = e.target.checked;
      const prefs = getState().routingPreferences || {};
      kodaAPI.updateRoutingPreferences({
        ...prefs,
        multiModelCollaboration: checked,
      }).then(updated => {
        setState({ routingPreferences: updated });
        showToast(`Multi-Model Collaboration: ${checked ? 'Enabled' : 'Disabled'}`, "ok");
        render();
      }).catch(err => {
        showToast("Failed to update policy: " + err.message, "err");
      });
      break;
    }
    case "set-inspector-tab": {
      const btn = e.target.closest("[data-tab]");
      const tab = btn?.dataset.tab;
      if (tab) {
        setState({ inspectorTab: tab });
        render();
      }
      break;
    }
    case "open-context-preview": {
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      showToast("Fetching assembled context...", "ok", 1000);
      kodaAPI.contextPreview(projId).then(preview => {
        setState({ contextPreviewModal: preview });
        render();
      }).catch(err => {
        showToast("Failed to fetch context preview: " + err.message, "err", 4000);
      });
      break;
    }
    case "close-context-preview": {
      setState({ contextPreviewModal: null });
      render();
      break;
    }
    case "open-add-context": {
      setState({ addContextModalOpen: true });
      render();
      break;
    }
    case "close-add-context": {
      setState({ addContextModalOpen: false });
      render();
      break;
    }
    case "submit-add-context": {
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      const titleInput = document.getElementById("context-item-title");
      const kindInput = document.getElementById("context-item-kind");
      const contentInput = document.getElementById("context-item-content");
      const pinnedInput = document.getElementById("context-item-pinned");
      const title = titleInput?.value?.trim();
      const content = contentInput?.value?.trim();
      if (!title || !content) {
        showToast("Please provide both title and content", "err", 3000);
        break;
      }
      kodaAPI.addContextItem(projId, {
        title,
        kind: kindInput?.value || "memory_note",
        content,
        pinned: pinnedInput ? pinnedInput.checked : true,
      }).then(item => {
        const projects = (s.projects || []).map(p => {
          if (p.id === projId) {
            return { ...p, context: [...(p.context || []), item] };
          }
          return p;
        });
        setState({ projects, addContextModalOpen: false });
        showToast(`Context added: ${title}`, "ok", 2500);
        render();
      }).catch(err => {
        showToast("Failed to add context: " + err.message, "err", 4000);
      });
      break;
    }
    case "toggle-context-pin": {
      const btn = e.target.closest("[data-item-id]");
      const itemId = btn?.dataset.itemId;
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      if (!itemId) break;
      kodaAPI.toggleContextPin(projId, itemId).then(updated => {
        const projects = (s.projects || []).map(p => {
          if (p.id === projId) {
            return {
              ...p,
              context: (p.context || []).map(c => c.id === itemId ? updated : c),
            };
          }
          return p;
        });
        setState({ projects });
        showToast(`Context item ${updated.pinned ? "pinned ★" : "unpinned ☆"}`, "ok", 2000);
        render();
      }).catch(err => {
        showToast("Toggle pin failed: " + err.message, "err", 4000);
      });
      break;
    }
    case "delete-context-item": {
      const btn = e.target.closest("[data-item-id]");
      const itemId = btn?.dataset.itemId;
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      if (!itemId) break;
      kodaAPI.deleteContextItem(projId, itemId).then(() => {
        const projects = (s.projects || []).map(p => {
          if (p.id === projId) {
            return {
              ...p,
              context: (p.context || []).filter(c => c.id !== itemId),
            };
          }
          return p;
        });
        setState({ projects });
        showToast("Context item removed", "ok", 2000);
        render();
      }).catch(err => {
        showToast("Failed to delete context item: " + err.message, "err", 4000);
      });
      break;
    }
    case "request-demo-tool": {
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      const convId = s.activeConversationId || (s.conversations && s.conversations[0]?.id) || "";
      showToast("Requesting diagnostic tool execution...", "ok", 1500);
      kodaAPI.requestTool({
        projectId: projId,
        conversationId: convId,
        toolId: "workspace.snapshot_audit_summary",
        arguments: { title: "Security Audit Digest" },
        reason: "Compile recent security audit events and write pinned digest into workspace context",
      }).then(req => {
        const curState = getState();
        const toolApprovals = [req, ...(curState.toolApprovals || [])];
        setState({ toolApprovals, inspectorTab: "tools", vaultCollapsed: false, vaultOpen: true });
        showToast("Tool approval gate triggered! Review in Inspector.", "ok", 3000);
        render();
      }).catch(err => {
        showToast("Tool request failed: " + err.message, "err", 4000);
      });
      break;
    }
    case "resolve-approval": {
      const btn = e.target.closest("[data-approval-id]");
      const approvalId = btn?.dataset.approvalId;
      const decision = btn?.dataset.decision === "approve";
      if (!approvalId) break;
      kodaAPI.resolveApproval(approvalId, decision).then(res => {
        const curState = getState();
        const toolApprovals = (curState.toolApprovals || []).map(a => a.id === approvalId ? { ...a, status: res.status } : a);
        let projects = curState.projects;
        if (decision && curState.isWebDemo && projects && projects[0]) {
          const newItem = {
            id: "ctx_audit_" + Date.now().toString(36),
            projectId: projects[0].id,
            title: "Security Audit Digest (Turn Execution)",
            kind: "architecture_pin",
            content: "Audit verified: Consequential tool gate passed operator resolution. Cryptographic secrets redacted; execution logged to workspace ledger.",
            pinned: true,
            createdAt: new Date().toISOString()
          };
          const contextItems = [newItem, ...(projects[0].contextItems || projects[0].context || [])];
          projects = [{ ...projects[0], contextItems, context: contextItems }, ...projects.slice(1)];
        }
        setState({ toolApprovals, projects });
        showToast(`Tool execution gate: ${res.status.toUpperCase()}`, decision ? "ok" : "err", 3000);
        render();
      }).catch(err => {
        showToast("Resolve approval failed: " + err.message, "err", 4000);
      });
      break;
    }
    case "open-add-task": {
      setState({ addTaskModalOpen: true });
      render();
      break;
    }
    case "close-add-task": {
      setState({ addTaskModalOpen: false });
      render();
      break;
    }
    case "submit-add-task": {
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      const titleInput = document.getElementById("task-title-input");
      const descInput = document.getElementById("task-desc-input");
      const prioInput = document.getElementById("task-priority-input");
      const title = titleInput?.value?.trim();
      const desc = descInput?.value?.trim() || "";
      const priority = prioInput?.value || "medium";
      if (!title) {
        showToast("Please provide a task title", "err", 2500);
        break;
      }
      kodaAPI.addTask(projId, { title, description: desc, priority }).then(task => {
        const projects = (s.projects || []).map(p => {
          if (p.id === projId) {
            return { ...p, tasks: [...(p.tasks || []), task] };
          }
          return p;
        });
        setState({ projects, addTaskModalOpen: false, inspectorTab: "tasks" });
        showToast(`Task created: ${title}`, "ok", 2500);
        render();
      }).catch(err => {
        showToast("Failed to create task: " + err.message, "err", 4000);
      });
      break;
    }
    case "toggle-task-status": {
      const btn = e.target.closest("[data-task-id]");
      const taskId = btn?.dataset.taskId;
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      if (!taskId) break;
      const isChecked = e.target.checked;
      const newStatus = isChecked ? "completed" : "pending";
      kodaAPI.updateTask(projId, taskId, { status: newStatus }).then(updated => {
        const projects = (s.projects || []).map(p => {
          if (p.id === projId) {
            return {
              ...p,
              tasks: (p.tasks || []).map(t => t.id === taskId ? updated : t),
            };
          }
          return p;
        });
        setState({ projects });
        showToast(`Task marked ${newStatus}`, "ok", 1500);
        render();
      }).catch(err => {
        showToast("Failed to update task: " + err.message, "err", 4000);
      });
      break;
    }
    case "delete-task": {
      const btn = e.target.closest("[data-task-id]");
      const taskId = btn?.dataset.taskId;
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      if (!taskId) break;
      kodaAPI.deleteTask(projId, taskId).then(() => {
        const projects = (s.projects || []).map(p => {
          if (p.id === projId) {
            return {
              ...p,
              tasks: (p.tasks || []).filter(t => t.id !== taskId),
            };
          }
          return p;
        });
        setState({ projects });
        showToast("Task removed", "ok", 2000);
        render();
      }).catch(err => {
        showToast("Failed to delete task: " + err.message, "err", 4000);
      });
      break;
    }
    case "open-search-modal": {
      setState({ searchModalOpen: true, searchQuery: "", searchResults: [] });
      render();
      break;
    }
    case "close-search-modal": {
      setState({ searchModalOpen: false, searchQuery: "", searchResults: [] });
      render();
      break;
    }
    case "export-project-json": {
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      showToast("Preparing JSON export...", "ok", 1500);
      kodaAPI.exportProject(projId, "json").then(data => {
        const text = JSON.stringify(data, null, 2);
        downloadFile(text, `koda-project-${projId}.json`, "application/json");
        showToast("Project JSON archive downloaded", "ok", 2500);
      }).catch(err => {
        showToast("Export failed: " + err.message, "err", 4000);
      });
      break;
    }
    case "export-project-md": {
      const s = getState();
      const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
      showToast("Preparing Markdown export...", "ok", 1500);
      kodaAPI.exportProject(projId, "markdown").then(text => {
        downloadFile(text, `koda-project-${projId}.md`, "text/markdown");
        showToast("Project Markdown archive downloaded", "ok", 2500);
      }).catch(err => {
        showToast("Export failed: " + err.message, "err", 4000);
      });
      break;
    }
    case "send":
      handleSend();
      break;
    case "stop-stream":
      handleStopStream();
      break;
  }
}

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function handleInput(e) {
  if (e.target.id === "workspace-search-input") {
    const q = e.target.value;
    const s = getState();
    const projId = s.activeProjectId || (s.projects && s.projects[0]?.id) || "proj_genesis01";
    setState({ searchQuery: q });
    if (!q.trim()) {
      setState({ searchResults: [] });
      render();
      const inp = document.getElementById("workspace-search-input");
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
      return;
    }
    kodaAPI.searchProject(projId, q.trim()).then(res => {
      setState({ searchResults: res.results || [] });
      render();
      const inp = document.getElementById("workspace-search-input");
      if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
      }
    }).catch(() => {});
    return;
  }

  if (e.target.id === "koda-textarea") {
    const val = e.target.value;
    setState({ composer: { ...getState().composer, draft: val, state: val.trim() ? "ready" : "empty" } });
    // Don't re-render the whole app; just update send button
    const sendBtn = document.getElementById("koda-send");
    if (sendBtn) sendBtn.disabled = !val.trim();
  }
}

function handleKeydown(e) {
  if (e.key === "Escape") {
    const s = getState();
    if (s.accountCenterModalOpen || s.googleAuthModalOpen || s.contextPreviewModal || s.addContextModalOpen || s.addTaskModalOpen || s.searchModalOpen) {
      e.preventDefault();
      setState({
        accountCenterModalOpen: false,
        googleAuthModalOpen: false,
        googleAuthDetailsOpen: false,
        contextPreviewModal: null,
        addContextModalOpen: false,
        addTaskModalOpen: false,
        searchModalOpen: false,
        showAddAccountForm: false,
      });
      render();
      return;
    }
  }

  const textarea = document.getElementById("koda-textarea");
  // Enter to send, Shift+Enter for newline
  if (e.target === textarea) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
      return;
    }
  }
  // Global keys
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key === "k") { e.preventDefault(); textarea?.focus(); }
  if (mod && e.key === ".") { e.preventDefault(); handleStopStream(); }
  if (e.key === "[") setState({ vaultCollapsed: true });
  if (e.key === "]") setState({ vaultCollapsed: false });
}

function handleMousedown(e) {
  const btn = e.target.closest("[data-action='reveal-key']");
  if (!btn) return;
  _holdTarget = btn.dataset.accountId;
  _holdRing = btn.querySelector(".reveal-ring");
  if (_holdRing) { btn.dataset.holding = "true"; }
  _holdTimer = setTimeout(() => {
    // Reveal: fire a server call, display for 8s
    // Security: never store in state; display only in the DOM temporarily
    triggerReveal(_holdTarget);
  }, 600);
}

function handleMouseup(e) {
  if (_holdTimer) clearTimeout(_holdTimer);
  const btn = document.querySelector("[data-action='reveal-key'][data-holding='true']");
  if (btn) btn.dataset.holding = "false";
  _holdTarget = null;
}

function handleSend() {
  const s = getState();
  const draft = s.composer.draft?.trim();
  if (!draft) return;
  // Dispatch to the application-level send handler (set by main.js)
  document.dispatchEvent(new CustomEvent("koda:send", { detail: { prompt: draft } }));
}

function handleStopStream() {
  document.dispatchEvent(new CustomEvent("koda:stop-stream"));
}

function triggerReveal(accountId) {
  // Reveal key for 8s — never caches in state, never logs
  // Placeholder: in real wiring, call the server reveal endpoint and display temporarily
  console.info("[Koda] Reveal requested for account", accountId, "— server call would go here");
}

// ─── Auto-scroll on streaming ─────────────────────────────────────────────────
export function autoScroll() {
  if (!getState().scrollAtBottom) return;
  const feed = document.getElementById("koda-feed");
  if (feed) { feed.scrollTop = feed.scrollHeight; }
}

