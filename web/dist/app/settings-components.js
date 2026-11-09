// settings-components.js — Complete UI Component Suite for Koda Settings Control Centre

function esc(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// ─── 1. Shared UI Primitives ──────────────────────────────────────────────────

export function renderSettingRow({ label, helper, control, badge = "", danger = false }) {
  return `
  <div class="settings-row ${danger ? 'settings-row--danger' : ''}" style="display:flex;align-items:flex-start;justify-content:space-between;padding:16px 0;border-bottom:1px solid var(--line);gap:24px;">
    <div style="flex:1;min-width:0;">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
        <span style="font-weight:600;font-size:14px;color:var(--text);">${esc(label)}</span>
        ${badge ? `<span class="badge" style="font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(255,255,255,0.08);color:var(--text-muted);font-family:var(--font-mono);">${esc(badge)}</span>` : ''}
      </div>
      ${helper ? `<p style="font-size:12px;color:var(--text-muted);line-height:1.45;margin:0;">${esc(helper)}</p>` : ''}
    </div>
    <div style="flex-shrink:0;display:flex;align-items:center;justify-content:flex-end;">
      ${control}
    </div>
  </div>`;
}

export function renderToggle({ id, section, key, checked, disabled = false, subkey = null }) {
  const dataAttr = subkey 
    ? `data-setting-section="${esc(section)}" data-setting-key="${esc(key)}" data-setting-subkey="${esc(subkey)}"`
    : `data-setting-section="${esc(section)}" data-setting-key="${esc(key)}"`;
  
  return `
  <label class="koda-toggle-label" style="display:inline-flex;align-items:center;cursor:${disabled ? 'not-allowed' : 'pointer'};opacity:${disabled ? '0.5' : '1'};">
    <input type="checkbox" id="${esc(id)}" class="koda-toggle-input" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} ${dataAttr} data-action="toggle-setting" style="position:absolute;opacity:0;pointer-events:none;" />
    <span class="koda-toggle-slider" style="display:inline-block;width:38px;height:22px;background:${checked ? 'var(--text, #fff)' : 'rgba(255,255,255,0.15)'};border-radius:999px;position:relative;transition:background 0.2s ease;">
      <span style="position:absolute;top:3px;left:${checked ? '19px' : '3px'};width:16px;height:16px;border-radius:50%;background:${checked ? '#000' : '#fff'};transition:left 0.2s ease;"></span>
    </span>
  </label>`;
}

export function renderSelect({ id, section, key, value, options, disabled = false, subkey = null }) {
  const dataAttr = subkey 
    ? `data-setting-section="${esc(section)}" data-setting-key="${esc(key)}" data-setting-subkey="${esc(subkey)}"`
    : `data-setting-section="${esc(section)}" data-setting-key="${esc(key)}"`;

  return `
  <select id="${esc(id)}" class="koda-select" ${disabled ? 'disabled' : ''} ${dataAttr} data-action="select-setting" style="height:32px;padding:0 10px;background:rgba(255,255,255,0.06);border:1px solid var(--panel-border);color:var(--text);border-radius:6px;font-size:12.5px;font-family:inherit;cursor:pointer;">
    ${options.map(opt => `
      <option value="${esc(opt.value)}" ${opt.value === value ? 'selected' : ''}>${esc(opt.label)}</option>
    `).join('')}
  </select>`;
}

export function renderSegmentedControl({ id, section, key, value, options }) {
  return `
  <div class="segmented-control" style="display:inline-flex;background:rgba(255,255,255,0.06);border:1px solid var(--panel-border);border-radius:6px;padding:2px;gap:2px;">
    ${options.map(opt => `
      <button type="button" class="segmented-btn ${opt.value === value ? 'is-active' : ''}" data-action="segment-setting" data-setting-section="${esc(section)}" data-setting-key="${esc(key)}" data-value="${esc(opt.value)}" style="padding:4px 10px;font-size:12px;font-weight:600;border:none;background:${opt.value === value ? 'var(--text)' : 'transparent'};color:${opt.value === value ? 'var(--bg)' : 'var(--text-muted)'};border-radius:4px;cursor:pointer;transition:all 0.15s ease;">
        ${esc(opt.label)}
      </button>
    `).join('')}
  </div>`;
}

export function renderSlider({ id, section, key, value, min, max, step = 1, unit = "" }) {
  return `
  <div style="display:flex;align-items:center;gap:12px;width:180px;">
    <input type="range" id="${esc(id)}" min="${min}" max="${max}" step="${step}" value="${value}" data-setting-section="${esc(section)}" data-setting-key="${esc(key)}" data-action="slider-setting" style="flex:1;accent-color:var(--text);cursor:pointer;" />
    <span class="slider-val" style="font-family:var(--font-mono);font-size:12px;color:var(--text);min-width:36px;text-align:right;">${value}${unit}</span>
  </div>`;
}

export function renderTextInput({ id, section, key, value, placeholder = "", type = "text", masked = false, isTextarea = false }) {
  if (isTextarea) {
    return `
    <div style="width:100%;">
      <textarea id="${esc(id)}" class="koda-textarea" placeholder="${esc(placeholder)}" data-setting-section="${esc(section)}" data-setting-key="${esc(key)}" style="width:100%;min-height:80px;background:rgba(255,255,255,0.04);border:1px solid var(--panel-border);color:var(--text);border-radius:6px;padding:8px 10px;font-size:13px;font-family:inherit;resize:vertical;">${esc(value)}</textarea>
      <div style="display:flex;justify-content:flex-end;margin-top:6px;">
        <button type="button" class="btn btn-secondary" data-action="save-text-setting" data-target-id="${esc(id)}" style="font-size:11.5px;padding:4px 12px;">Save</button>
      </div>
    </div>`;
  }

  return `
  <div style="display:flex;align-items:center;gap:8px;">
    <input type="${esc(type)}" id="${esc(id)}" class="koda-input" value="${esc(value)}" placeholder="${esc(placeholder)}" data-setting-section="${esc(section)}" data-setting-key="${esc(key)}" style="height:32px;padding:0 10px;background:rgba(255,255,255,0.05);border:1px solid var(--panel-border);color:var(--text);border-radius:6px;font-size:12.5px;width:200px;" />
    <button type="button" class="btn btn-secondary" data-action="save-text-setting" data-target-id="${esc(id)}" style="font-size:11.5px;padding:4px 12px;height:32px;">Save</button>
  </div>`;
}

export function renderStatusBadge({ status, text }) {
  const colors = {
    connected: "#10b981",
    available: "#3b82f6",
    coming_soon: "#8b929e",
    disconnected: "#ef4444",
    built_in: "#a855f7",
  };
  const dotColor = colors[status] || "#8b929e";
  return `
  <span style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-family:var(--font-mono);color:var(--text-muted);background:rgba(255,255,255,0.04);padding:2px 8px;border-radius:4px;border:1px solid var(--panel-border);">
    <span style="width:6px;height:6px;border-radius:50%;background:${dotColor};"></span>
    <span>${esc(text)}</span>
  </span>`;
}

export function renderProviderCard({ id, name, category, status, badgeText, models = [], enabledModels = [], defaultModel, onTest = true }) {
  const modelItemsHTML = models.map(m => {
    const modelObj = typeof m === "string" ? { id: `${id}:${m.toLowerCase().replace(/[^a-z0-9.-]/g, "_")}`, name: m } : m;
    const isEnabled = enabledModels.length === 0 || enabledModels.includes(modelObj.id);
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.03);">
        <div style="font-size:12.5px;color:var(--text);display:flex;align-items:center;gap:6px;">
          <span style="width:5px;height:5px;border-radius:50%;background:${isEnabled ? '#10b981' : '#6b7280'};display:inline-block;"></span>
          ${esc(modelObj.name)}
        </div>
        <label class="toggle" style="transform:scale(0.85);margin:0;">
          <input type="checkbox" data-action="toggle-model-enabled" data-model-id="${esc(modelObj.id)}" ${isEnabled ? "checked" : ""}>
          <span class="toggle-slider"></span>
        </label>
      </div>`;
  }).join("");

  return `
  <div class="provider-card" style="background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:10px;padding:16px;margin-bottom:12px;">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <div style="width:32px;height:32px;border-radius:8px;background:rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;color:var(--text);">
          ${name.charAt(0)}
        </div>
        <div>
          <strong style="font-size:14px;color:var(--text);display:block;">${esc(name)}</strong>
          <span style="font-size:11px;color:var(--text-muted);">${esc(category)}</span>
        </div>
      </div>
      <div>
        ${renderStatusBadge({ status, text: badgeText })}
      </div>
    </div>

    <!-- Models List with Enable/Disable -->
    <div style="margin:10px 0;background:rgba(0,0,0,0.2);border-radius:8px;padding:8px 12px;">
      <div style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;font-family:var(--font-mono);">
        Available Models (${models.length})
      </div>
      ${modelItemsHTML}
    </div>

    <div style="display:flex;align-items:center;justify-content:space-between;border-top:1px solid rgba(255,255,255,0.06);padding-top:10px;margin-top:10px;flex-wrap:wrap;gap:10px;">
      <div style="font-size:12px;color:var(--text-muted);">
        Default Model: <strong style="color:var(--text);">${esc(defaultModel || (typeof models[0] === 'string' ? models[0] : models[0]?.name) || "Default")}</strong>
      </div>
      <div style="display:flex;gap:8px;">
        ${onTest ? `<button type="button" class="btn btn-secondary" data-action="test-provider-connection" data-provider-id="${esc(id)}" style="font-size:11.5px;padding:4px 10px;">Test</button>` : ''}
        ${status === 'connected' 
          ? `<button type="button" class="btn btn-secondary" data-action="disconnect-provider" data-provider-id="${esc(id)}" style="font-size:11.5px;padding:4px 10px;color:#ef4444;">Disconnect</button>`
          : `<button type="button" class="btn btn-secondary" data-action="connect-provider-flow" data-provider-id="${esc(id)}" style="font-size:11.5px;padding:4px 10px;">Connect</button>`}
      </div>
    </div>
  </div>`;
}

export function renderIntegrationCard({ id, name, category, status, badgeText, account, lastSync, permissions = [] }) {
  const isComingSoon = status === "coming_soon";
  return `
  <div class="integration-card" style="background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:10px;padding:16px;margin-bottom:12px;opacity:${isComingSoon ? '0.7' : '1'};">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <div style="width:32px;height:32px;border-radius:8px;background:rgba(255,255,255,0.06);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;color:var(--text);">
          ${name.slice(0, 2).toUpperCase()}
        </div>
        <div>
          <strong style="font-size:14px;color:var(--text);display:block;">${esc(name)}</strong>
          <span style="font-size:11px;color:var(--text-muted);">${esc(category)}</span>
        </div>
      </div>
      <div>
        ${renderStatusBadge({ status, text: badgeText })}
      </div>
    </div>

    <div style="font-size:12px;color:var(--text-muted);line-height:1.45;margin-bottom:10px;">
      ${account ? `<div>Identity: <strong style="color:var(--text);">${esc(account)}</strong></div>` : ''}
      ${lastSync ? `<div>Last Sync: <span>${esc(new Date(lastSync).toLocaleString())}</span></div>` : ''}
      ${permissions.length ? `<div>Scope: <span>${esc(permissions.join(", "))}</span></div>` : ''}
    </div>

    <div style="display:flex;justify-content:flex-end;border-top:1px solid rgba(255,255,255,0.06);padding-top:10px;">
      ${isComingSoon 
        ? `<span style="font-size:11.5px;color:var(--text-muted);font-style:italic;">Coming soon in next release</span>`
        : status === 'connected'
          ? `<div style="display:flex;gap:8px;">
               <button type="button" class="btn btn-secondary" data-action="reconnect-integration" data-integration-id="${esc(id)}" style="font-size:11.5px;padding:4px 10px;">Reconnect</button>
               <button type="button" class="btn btn-secondary" data-action="disconnect-integration" data-integration-id="${esc(id)}" style="font-size:11.5px;padding:4px 10px;color:#ef4444;">Disconnect</button>
             </div>`
          : `<button type="button" class="btn btn-secondary" data-action="connect-integration" data-integration-id="${esc(id)}" style="font-size:11.5px;padding:4px 10px;">Connect</button>`}
    </div>
  </div>`;
}

// ─── 2. Section Component Definitions ─────────────────────────────────────────

export const SECTIONS_METADATA = [
  { id: "account", title: "Account & Profile", desc: "Manage your operator credentials, regional preferences, and session identity.", icon: "user" },
  { id: "appearance", title: "Appearance & Personalization", desc: "Themes, typography, accent colors, layout density, and real-time canvas styling.", icon: "palette" },
  { id: "ai", title: "AI & Model Settings", desc: "Intelligent dispatch, fallback hierarchy, reasoning effort, and provider governance.", icon: "cpu" },
  { id: "automation", title: "Automation & Workflows", desc: "Task decomposition rules, approval gates, concurrency limits, and retry policies.", icon: "workflow" },
  { id: "integrations", title: "Integrations & Connected Apps", desc: "Workspace connectors, local file system boundaries, and local Ollama nodes.", icon: "link" },
  { id: "privacy", title: "Privacy & Security", desc: "Two-factor authentication, provider disclosure pre-flight, and data retention policies.", icon: "shield" },
  { id: "notifications", title: "Notifications", desc: "Alert thresholds, digest frequency, desktop notifications, and event triggers.", icon: "bell" },
  { id: "workspace", title: "Projects & Workspace", desc: "Default directories, task templates, context snapshots, and team roles.", icon: "folder" },
  { id: "memory", title: "Memory & Context", desc: "Persistent project memory ledger, context token bounds, and isolation policies.", icon: "brain" },
  { id: "developer", title: "Developer Settings", desc: "Masked credentials, request logs, diagnostic bundles, webhooks, and local nodes.", icon: "code" },
  { id: "usage", title: "Usage, Limits & Billing", desc: "Real token statistics, execution quotas, BYOA zero-cost tracking, and plan status.", icon: "chart" },
  { id: "help", title: "Help, About & Support", desc: "Version ledger, open-source licenses, system diagnostic audits, and updates.", icon: "help" },
];

export function renderSectionContent(sectionId, s) {
  switch (sectionId) {
    case "account": return renderAccountSection(s);
    case "appearance": return renderAppearanceSection(s);
    case "ai": return renderAISection(s);
    case "automation": return renderAutomationSection(s);
    case "integrations": return renderIntegrationsSection(s);
    case "privacy": return renderPrivacySection(s);
    case "notifications": return renderNotificationsSection(s);
    case "workspace": return renderWorkspaceSection(s);
    case "memory": return renderMemorySection(s);
    case "developer": return renderDeveloperSection(s);
    case "usage": return renderUsageSection(s);
    case "help": return renderHelpSection(s);
    default: return `<p>Section not found.</p>`;
  }
}

// ── Section 1: Account & Profile
function renderAccountSection(s) {
  const acct = s.account || {};
  const isConnected = !!acct.googleConnected;

  return `
  <div class="settings-group">
    ${isConnected ? `
      <!-- Signed In Profile Card -->
      <div class="settings-avatar-card" style="display:flex;align-items:center;gap:18px;margin-bottom:24px;padding:18px 20px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:12px;">
        ${acct.avatarUrl ? `
          <img src="${esc(acct.avatarUrl)}" alt="Avatar" id="profile-avatar-img" style="width:58px;height:58px;border-radius:50%;object-fit:cover;border:2px solid var(--line);flex-shrink:0;">
        ` : `
          <div id="profile-avatar-fallback" style="width:58px;height:58px;border-radius:50%;background:rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;color:var(--text);border:2px solid var(--line);flex-shrink:0;">
            ${esc((acct.displayName || "U").charAt(0).toUpperCase())}
          </div>
        `}
        <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="font-weight:700;font-size:16px;color:var(--text);">${esc(acct.displayName || "User")}</div>
            <span style="display:inline-flex;align-items:center;gap:5px;font-size:11px;padding:2px 8px;border-radius:12px;background:rgba(34,197,94,0.12);color:#22c55e;border:1px solid rgba(34,197,94,0.3);font-weight:500;">
              <span style="width:6px;height:6px;border-radius:50%;background:#22c55e;"></span>
              Google Account Connected
            </span>
          </div>
          <div style="font-size:12px;color:var(--text-muted);font-family:var(--font-mono);margin-top:2px;">${esc(acct.email || acct.googleEmail)}</div>
          <div class="settings-avatar-card-actions" style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <input type="file" id="avatar-file-input" accept="image/*" style="display:none;" />
            <button type="button" class="btn btn-secondary" data-action="upload-avatar-click" style="font-size:11px;padding:4px 12px;cursor:pointer;">Upload Avatar</button>
            <button type="button" class="btn btn-secondary" data-action="remove-avatar-click" style="font-size:11px;padding:4px 10px;cursor:pointer;color:var(--text-muted);">Remove</button>
            <button type="button" class="btn btn-secondary" data-action="log-out-account" style="font-size:11px;padding:4px 12px;cursor:pointer;color:#ef4444;border-color:rgba(239,68,68,0.35);font-weight:600;">Log Out</button>
          </div>
        </div>
      </div>
    ` : `
      <!-- Logged Out: Top Hero Card with Sign Up with Google / Log In -->
      <div class="settings-auth-hero-card" style="margin-bottom:24px;padding:22px 24px;background:linear-gradient(135deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 100%);border:1px solid var(--panel-border);border-radius:12px;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
          <div style="flex:1;min-width:240px;">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
              <span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:8px;background:rgba(255,255,255,0.08);border:1px solid var(--panel-border);flex-shrink:0;">
                <svg width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
              </span>
              <div>
                <h3 style="font-size:16px;font-weight:700;color:var(--text);margin:0;">Sign In to Koda</h3>
                <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Currently browsing as Guest</div>
              </div>
            </div>
            <p style="font-size:13px;color:var(--text-muted);margin:8px 0 0;line-height:1.5;">
              Sign in with your Google account to sync your chats, preferences, and workspace settings across all your devices.
            </p>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" data-action="connect-google-account" style="font-size:13px;padding:8px 18px;font-weight:600;display:inline-flex;align-items:center;gap:8px;border-radius:8px;cursor:pointer;">
              <svg width="15" height="15" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
              Sign Up with Google
            </button>
            <button type="button" class="btn btn-secondary" data-action="connect-google-account" style="font-size:13px;padding:8px 16px;border-radius:8px;cursor:pointer;">
              Log In
            </button>
          </div>
        </div>
      </div>
    `}

    ${isConnected ? `
      ${renderSettingRow({
        label: "Display Name",
        helper: "Your public handle displayed on multi-agent debate turns and workspace snapshots.",
        control: renderTextInput({ id: "acct-disp-name", section: "account", key: "displayName", value: acct.displayName || "", placeholder: "Your name" })
      })}

      ${renderSettingRow({
        label: "Email Address",
        helper: "Verified Google identity email.",
        control: `<span style="font-family:var(--font-mono);font-size:13px;color:var(--text);">${esc(acct.email || acct.googleEmail)}</span>`
      })}

      ${renderSettingRow({
        label: "Account Creation Date",
        helper: "Genesis timestamp when your profile was registered.",
        control: `<span style="font-family:var(--font-mono);font-size:12px;color:var(--text-muted);">${esc(new Date(acct.createdAt).toLocaleDateString())}</span>`
      })}
    ` : ''}

    ${renderSettingRow({
      label: "Language",
      helper: "Preferred language for workspace UI and default assistant replies.",
      control: renderSelect({
        id: "acct-lang",
        section: "account",
        key: "language",
        value: acct.language,
        options: [
          { value: "en-US", label: "English (United States)" },
          { value: "en-GB", label: "English (United Kingdom)" },
          { value: "es-ES", label: "Spanish (Español)" },
          { value: "fr-FR", label: "French (Français)" },
          { value: "de-DE", label: "German (Deutsch)" },
          { value: "ja-JP", label: "Japanese (日本語)" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Region & Timezone",
      helper: "Used for formatting timestamps and scheduling periodic workflow automation.",
      control: renderSelect({
        id: "acct-tz",
        section: "account",
        key: "timezone",
        value: acct.timezone,
        options: [
          { value: "UTC", label: "UTC (Coordinated Universal Time)" },
          { value: "America/New_York", label: "Eastern Time (US / Canada)" },
          { value: "America/Los_Angeles", label: "Pacific Time (US / Canada)" },
          { value: "Europe/London", label: "London / GMT" },
          { value: "Asia/Kolkata", label: "India Standard Time (IST)" },
          { value: "Asia/Tokyo", label: "Japan Standard Time (JST)" }
        ]
      })
    })}

    ${isConnected ? `
      <div style="margin-top:28px;padding-top:20px;border-top:1px solid rgba(255,255,255,0.1);">
        <h4 style="font-size:14px;color:#ef4444;margin:0 0 8px;">Danger Zone</h4>
        <div style="display:flex;gap:12px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary" data-action="sign-out-all-devices" style="font-size:12px;padding:6px 14px;">Sign Out of All Devices</button>
        </div>
      </div>
    ` : ''}
  </div>`;
}
// ── Section 2: Appearance & Personalization
function renderAppearanceSection(s) {
  const app = s.appearance || {};
  return `
  <div class="settings-group">
    <!-- Live Preview Canvas -->
    <div style="margin-bottom:24px;padding:16px;background:var(--panel);border:1.5px solid var(--panel-border);border-radius:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
        <span style="font-size:11px;font-family:var(--font-mono);color:var(--text-muted);text-transform:uppercase;letter-spacing:0.04em;">Live Preview Canvas</span>
        <span class="badge" style="font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(255,255,255,0.08);">Real-time</span>
      </div>
      <div style="padding:14px;background:var(--user-msg-bg);border:1px solid var(--user-msg-border);border-radius:8px;margin-bottom:10px;">
        <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;font-family:var(--font-mono);">Operator &middot; Just now</div>
        <div style="font-size:13.5px;color:var(--text);line-height:1.4;">Refactor the multi-provider consensus loop to support streaming diffs.</div>
      </div>
      <div style="padding:14px;background:var(--assistant-msg-bg);border:1px solid var(--assistant-msg-border);border-radius:8px;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
          <span style="width:6px;height:6px;border-radius:50%;background:var(--accent-primary, #fff);"></span>
          <span style="font-size:11px;font-weight:600;color:var(--text);font-family:var(--font-mono);">Koda AI</span>
        </div>
        <div style="font-size:13.5px;color:var(--text);line-height:1.4;">Changes applied live across the workspace. Typography, accents, and density update instantly.</div>
      </div>
    </div>

    ${renderSettingRow({
      label: "Interface Theme",
      helper: "Select your preferred contrast scheme. Pure black dark mode or crisp paper light mode.",
      control: renderSegmentedControl({
        id: "app-theme",
        section: "appearance",
        key: "theme",
        value: app.theme,
        options: [
          { value: "dark", label: "Dark" },
          { value: "light", label: "Light" },
          { value: "system", label: "System" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Accent Color",
      helper: "Primary highlight hue used for active tabs, status indicators, and key stamps.",
      control: renderSelect({
        id: "app-accent",
        section: "appearance",
        key: "accentColor",
        value: app.accentColor,
        options: [
          { value: "silver", label: "Monochrome Silver (#e7e9ee)" },
          { value: "kiln", label: "Burnt Kiln Vermilion (#D9411E)" },
          { value: "moss", label: "Forest Moss Green (#3F5B3A)" },
          { value: "ochre", label: "Warm Ochre Gold (#C9962B)" },
          { value: "cyan", label: "Electric Cyan (#00d2ff)" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Interface Density",
      helper: "Compact mode packs more context on screen; comfortable mode increases breathing room.",
      control: renderSegmentedControl({
        id: "app-density",
        section: "appearance",
        key: "density",
        value: app.density,
        options: [
          { value: "comfortable", label: "Comfortable" },
          { value: "compact", label: "Compact" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Font Size",
      helper: "Base scaling for chat feed, code blocks, and workspace inspector.",
      control: renderSelect({
        id: "app-font-size",
        section: "appearance",
        key: "fontSize",
        value: String(app.fontSize),
        options: [
          { value: "13", label: "Small (13px)" },
          { value: "14", label: "Medium (14px - Default)" },
          { value: "16", label: "Large (16px)" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Font Family",
      helper: "Display and body typeface engine.",
      control: renderSelect({
        id: "app-font-family",
        section: "appearance",
        key: "fontFamily",
        value: app.fontFamily,
        options: [
          { value: "Bricolage Grotesque", label: "Bricolage Grotesque (Geometric Display)" },
          { value: "Inter", label: "Inter / System Sans" },
          { value: "IBM Plex Mono", label: "IBM Plex Mono (Monospace Engine)" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Sidebar Position & State",
      helper: "Controls navigation rail layout on desktop displays.",
      control: renderSelect({
        id: "app-sidebar-pos",
        section: "appearance",
        key: "sidebarPosition",
        value: app.sidebarPosition,
        options: [
          { value: "left", label: "Left Dock (Standard)" },
          { value: "right", label: "Right Dock" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Animations & Motion",
      helper: "Smooth transitions or instant snaps. Reduced motion honors accessibility preferences.",
      control: renderSegmentedControl({
        id: "app-animations",
        section: "appearance",
        key: "animations",
        value: app.animations,
        options: [
          { value: "on", label: "On" },
          { value: "reduced", label: "Reduced" },
          { value: "off", label: "Off" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Background Customization",
      helper: "Workspace backdrop treatment behind the conversation feed.",
      control: renderSelect({
        id: "app-bg-style",
        section: "appearance",
        key: "backgroundStyle",
        value: app.backgroundStyle,
        options: [
          { value: "pure_black", label: "Pure Pitch Black (#000000)" },
          { value: "ambient", label: "Subtle Ambient Glow" },
          { value: "video", label: "Kinetic Video Shader" },
          { value: "grid", label: "Architectural Grid Lines" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Chat Bubble Style",
      helper: "Visual border treatment for turns in the ledger.",
      control: renderSegmentedControl({
        id: "app-bubble-style",
        section: "appearance",
        key: "chatBubbleStyle",
        value: app.chatBubbleStyle,
        options: [
          { value: "cards", label: "Cards" },
          { value: "minimal", label: "Minimal" },
          { value: "bubbles", label: "Bubbles" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Conversation Width",
      helper: "Maximum container width for the central reading column.",
      control: renderSelect({
        id: "app-msg-width",
        section: "appearance",
        key: "messageWidth",
        value: app.messageWidth,
        options: [
          { value: "narrow", label: "Narrow (680px)" },
          { value: "standard", label: "Standard (820px)" },
          { value: "wide", label: "Wide (1040px)" },
          { value: "full", label: "Full Fluid Width" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Code Syntax Theme",
      helper: "Syntax coloring for code blocks, terminal diffs, and JSON logs.",
      control: renderSelect({
        id: "app-code-theme",
        section: "appearance",
        key: "codeTheme",
        value: app.codeTheme,
        options: [
          { value: "koda-dark", label: "Koda High Contrast Monochrome" },
          { value: "dracula", label: "Dracula Purple" },
          { value: "github-dark", label: "GitHub Dark Dimmed" },
          { value: "one-dark", label: "One Dark Pro" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Date & Time Format",
      helper: "Timestamp display style in turn headers and session evidence cards.",
      control: renderSelect({
        id: "app-time-format",
        section: "appearance",
        key: "timeFormat",
        value: app.timeFormat,
        options: [
          { value: "12h", label: "12-hour AM/PM (e.g. 02:45 PM)" },
          { value: "24h", label: "24-hour Military (e.g. 14:45)" }
        ]
      })
    })}
  </div>`;
}

// ── Section 3: AI & Model Settings
function renderAISettings(s) {
  const ai = s.ai || {};
  const enabledModels = ai.enabledModels || [];
  const isManual = ai.routingMode === "manual";

  // Provider catalog definition
  const providers = [
    {
      id: "chatgpt",
      name: "OpenAI ChatGPT",
      category: "Frontier Reasoning & General Intelligence",
      status: "connected_zero_key",
      badgeText: "Connected (Zero-Key)",
      models: [
        { id: "chatgpt:gpt-4o", name: "ChatGPT 4o (Frontier)" },
        { id: "chatgpt:o1-mini", name: "o1-mini (Reasoning)" },
        { id: "chatgpt:o3-mini", name: "o3-mini (High-Speed)" }
      ],
      defaultModel: "ChatGPT 4o"
    },
    {
      id: "claude",
      name: "Anthropic Claude",
      category: "Complex Code Synthesis & Deep Nuance",
      status: "connected_zero_key",
      badgeText: "Connected (Zero-Key)",
      models: [
        { id: "claude:claude-3-7-sonnet-latest", name: "Claude 3.7 Sonnet (Hybrid)" },
        { id: "claude:claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet (Latest)" },
        { id: "claude:claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku (Fast)" }
      ],
      defaultModel: "Claude 3.5 Sonnet"
    },
    {
      id: "gemini",
      name: "Google Gemini",
      category: "Multimodal Analysis & Ultra Long Context",
      status: "connected",
      badgeText: "Connected",
      models: [
        { id: "gemini:gemini-2.0-flash", name: "Gemini 2.0 Flash (Speed)" },
        { id: "gemini:gemini-2.5-pro", name: "Gemini 2.5 Pro (Thinking)" }
      ],
      defaultModel: "Gemini 2.0 Flash"
    },
    {
      id: "perplexity",
      name: "Perplexity AI",
      category: "Real-time Web Search & Synthesis",
      status: "connected",
      badgeText: "Connected",
      models: [
        { id: "perplexity:sonar", name: "Sonar Small (Web Grounded)" },
        { id: "perplexity:sonar-pro", name: "Sonar Pro 32k (Deep Research)" }
      ],
      defaultModel: "Sonar Pro 32k"
    },
    {
      id: "deepseek",
      name: "DeepSeek",
      category: "Open Weights & Code Reasoning",
      status: "connected",
      badgeText: "Connected",
      models: [
        { id: "deepseek:deepseek-chat", name: "DeepSeek V3 (Chat)" },
        { id: "deepseek:deepseek-reasoner", name: "DeepSeek R1 (Chain of Thought)" }
      ],
      defaultModel: "DeepSeek R1"
    }
  ];

  // Options for preferred manual model
  const allModelsFlat = [];
  providers.forEach(p => {
    p.models.forEach(m => {
      if (enabledModels.length === 0 || enabledModels.includes(m.id)) {
        allModelsFlat.push({ value: m.id, label: `${p.name} — ${m.name}` });
      }
    });
  });

  return `
  <div class="settings-group">
    <div style="margin-bottom:16px;">
      <h3 style="font-size:14px;font-weight:700;color:var(--text);margin:0 0 4px;">Provider Fleet & Model Management</h3>
      <p style="font-size:12px;color:var(--text-muted);margin:0;">Koda orchestrates multiple AI models concurrently. Enable the models you want available for routing, or switch to Manual mode to pin your preferred model.</p>
    </div>

    <!-- Live Providers Fleet (No Diagnostic Sandbox) -->
    <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:20px;">
      ${providers.map(p => renderProviderCard({
        ...p,
        enabledModels: enabledModels,
        onTest: true
      })).join("")}
    </div>

    ${renderSettingRow({
      label: "Model Routing Mode",
      helper: "Automatic lets Koda analyze intent and pick the optimal model; Manual pins your chosen model.",
      control: renderSegmentedControl({
        id: "ai-routing-mode",
        section: "ai",
        key: "routingMode",
        value: ai.routingMode,
        options: [
          { value: "auto", label: "Auto (Recommended)" },
          { value: "manual", label: "Manual" }
        ]
      })
    })}

    ${isManual ? renderSettingRow({
      label: "Preferred Manual Model",
      helper: "Select which model to pin when Manual mode is active. Only models you have enabled above are listed.",
      control: renderSelect({
        id: "ai-preferred-manual-model",
        section: "ai",
        key: "preferredManualModel",
        value: ai.preferredManualModel || allModelsFlat[0]?.value,
        options: allModelsFlat
      })
    }) : ""}

    ${renderSettingRow({
      label: "Allow Koda to Create Workflows Automatically",
      helper: "Enables autonomous decomposition of multi-step goals into execution plans.",
      control: renderToggle({
        id: "ai-auto-workflows",
        section: "ai",
        key: "allowAutoWorkflows",
        checked: ai.allowAutoWorkflows
      })
    })}

    ${renderSettingRow({
      label: "Provider Transparency",
      helper: "Displays exact provider badge and routing reasoning on every assistant turn.",
      control: renderToggle({
        id: "ai-provider-transparency",
        section: "ai",
        key: "providerTransparency",
        checked: ai.providerTransparency
      })
    })}

    ${renderSettingRow({
      label: "Fallback Intelligence",
      helper: "Silently falls back to next best available provider if primary hits rate-limits or timeouts.",
      control: renderToggle({
        id: "ai-fallback-intel",
        section: "ai",
        key: "fallbackIntelligence",
        checked: ai.fallbackIntelligence
      })
    })}

    ${renderSettingRow({
      label: "Privacy-First Routing",
      helper: "Disallows cloud providers for prompts flagged with local file secrets or credentials.",
      control: renderToggle({
        id: "ai-privacy-routing",
        section: "ai",
        key: "privacyFirstRouting",
        checked: ai.privacyFirstRouting
      })
    })}
  </div>`;
}

// ── Section 4: Automation & Workflows
function renderAutomationSection(s) {
  const auto = s.automation || {};
  const gates = auto.approvalGates || {};
  return `
  <div class="settings-group">
    ${renderSettingRow({
      label: "Master Execution Control",
      helper: "Global policy governing autonomous agent execution.",
      control: renderSelect({
        id: "auto-master",
        section: "automation",
        key: "masterControl",
        value: auto.masterControl,
        options: [
          { value: "ask_first", label: "Ask before executing (Recommended)" },
          { value: "auto_permitted", label: "Execute automatically when permitted" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Enable Automatic Workflows",
      helper: "Allows Koda to assemble and trigger multi-step plans for complex requests.",
      control: renderToggle({
        id: "auto-enable",
        section: "automation",
        key: "enableAutoWorkflows",
        checked: auto.enableAutoWorkflows
      })
    })}

    ${renderSettingRow({
      label: "Automatic Task Decomposition",
      helper: "Deconstructs high-level objectives into granular atomic actions.",
      control: renderToggle({
        id: "auto-decomp",
        section: "automation",
        key: "autoTaskDecomposition",
        checked: auto.autoTaskDecomposition
      })
    })}

    ${renderSettingRow({
      label: "Max Workflow Steps",
      helper: "Ceiling on sequential actions an agent can take before requiring checkpoint review.",
      control: renderSlider({
        id: "auto-max-steps",
        section: "automation",
        key: "maxSteps",
        value: auto.maxSteps,
        min: 1,
        max: 20,
        unit: " steps"
      })
    })}

    ${renderSettingRow({
      label: "Max Parallel Tasks",
      helper: "Concurrency limit for simultaneous background worker subagents.",
      control: renderSlider({
        id: "auto-parallel",
        section: "automation",
        key: "maxParallelTasks",
        value: auto.maxParallelTasks,
        min: 1,
        max: 8,
        unit: " tasks"
      })
    })}

    ${renderSettingRow({
      label: "Workflow Timeout",
      helper: "Maximum execution window before an unverified workflow is paused.",
      control: renderSlider({
        id: "auto-timeout",
        section: "automation",
        key: "timeoutSeconds",
        value: auto.timeoutSeconds,
        min: 30,
        max: 300,
        step: 10,
        unit: "s"
      })
    })}

    <div style="margin-top:20px;padding:16px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:10px;">
      <h4 style="font-size:14px;color:var(--text);margin:0 0 4px;">Human Approval Gates</h4>
      <p style="font-size:12px;color:var(--text-muted);margin:0 0 16px;">Actions that require explicit operator approval before execution.</p>

      ${renderSettingRow({
        label: "Approval Required Before File Changes",
        helper: "Intercepts file writes, deletions, and workspace edits.",
        control: renderToggle({
          id: "gate-files",
          section: "automation",
          key: "approvalGates",
          subkey: "fileChanges",
          checked: gates.fileChanges
        })
      })}

      ${renderSettingRow({
        label: "Approval Required Before Tool Execution",
        helper: "Intercepts shell command runs, network requests, and external APIs.",
        control: renderToggle({
          id: "gate-tools",
          section: "automation",
          key: "approvalGates",
          subkey: "toolExecution",
          checked: gates.toolExecution
        })
      })}

      ${renderSettingRow({
        label: "Approval Required Before Deployment",
        helper: "Requires confirmation before triggering production or preview builds.",
        control: renderToggle({
          id: "gate-deploy",
          section: "automation",
          key: "approvalGates",
          subkey: "deployment",
          checked: gates.deployment
        })
      })}

      ${renderSettingRow({
        label: "Approval Required Before External Communications",
        helper: "Requires approval before dispatching emails, webhooks, or chat notifications.",
        control: renderToggle({
          id: "gate-comms",
          section: "automation",
          key: "approvalGates",
          subkey: "externalComms",
          checked: gates.externalComms
        })
      })}
    </div>

    ${renderSettingRow({
      label: "Failed-Workflow Handling",
      helper: "Protocol when an action fails or assertions cannot be validated.",
      control: renderSelect({
        id: "auto-fail-handle",
        section: "automation",
        key: "failedWorkflowHandling",
        value: auto.failedWorkflowHandling,
        options: [
          { value: "pause", label: "Pause for Operator Review" },
          { value: "rollback", label: "Rollback Changes Automatically" },
          { value: "continue", label: "Continue with Warning" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Automatic Recovery & Self-Healing",
      helper: "Attempts automated diagnostic recovery before notifying operator.",
      control: renderToggle({
        id: "auto-recovery",
        section: "automation",
        key: "autoRecovery",
        checked: auto.autoRecovery
      })
    })}
  </div>`;
}

// ── Section 5: Integrations & Connected Apps
function renderIntegrationsSection(s) {
  const integ = s.integrations || {};
  return `
  <div class="settings-group">
    <p style="font-size:12.5px;color:var(--text-muted);margin:0 0 20px;line-height:1.45;">
      Connect your development tools, cloud drives, and local model servers. Integrations not yet supported by your installation are accurately labeled as "Coming soon".
    </p>

    <!-- Supported integrations -->
    ${renderIntegrationCard({
      id: "local_fs",
      name: "Local File System",
      category: "Workspace Storage & Sandbox",
      status: "connected",
      badgeText: "Connected",
      account: "workspace://default",
      permissions: ["read", "write", "list", "bounded-audit"]
    })}

    ${renderIntegrationCard({
      id: "ollama",
      name: "Ollama / Local Inference Node",
      category: "Self-Hosted Open Weights (Llama, DeepSeek, Qwen)",
      status: integ.ollama?.connected ? "connected" : "disconnected",
      badgeText: integ.ollama?.connected ? "Connected" : "Disconnected",
      account: integ.ollama?.host || "http://127.0.0.1:11434"
    })}

    ${renderIntegrationCard({
      id: "github",
      name: "GitHub",
      category: "Version Control & Pull Requests",
      status: integ.github?.connected ? "connected" : "disconnected",
      badgeText: integ.github?.connected ? "Connected" : "Not connected",
      account: integ.github?.account || ""
    })}

    ${renderIntegrationCard({
      id: "gdrive",
      name: "Google Drive",
      category: "Cloud Document Access",
      status: integ.googleDrive?.connected ? "connected" : "disconnected",
      badgeText: integ.googleDrive?.connected ? "Connected" : "Not connected",
      account: integ.googleDrive?.account || ""
    })}

    <!-- Coming Soon Integrations (Strictly honest, no fake connection) -->
    ${renderIntegrationCard({
      id: "notion",
      name: "Notion",
      category: "Knowledge Base & Docs",
      status: "coming_soon",
      badgeText: "Coming soon"
    })}

    ${renderIntegrationCard({
      id: "slack",
      name: "Slack",
      category: "Team Chat & Notifications",
      status: "coming_soon",
      badgeText: "Coming soon"
    })}

    ${renderIntegrationCard({
      id: "discord",
      name: "Discord",
      category: "Community & Webhooks",
      status: "coming_soon",
      badgeText: "Coming soon"
    })}

    ${renderIntegrationCard({
      id: "gitlab",
      name: "GitLab",
      category: "CI/CD & Repository",
      status: "coming_soon",
      badgeText: "Coming soon"
    })}

    ${renderIntegrationCard({
      id: "msft",
      name: "Microsoft 365 / Graph",
      category: "Outlook & Office Sync",
      status: "coming_soon",
      badgeText: "Coming soon"
    })}
  </div>`;
}

// ── Section 6: Privacy & Security
function renderPrivacySection(s) {
  const priv = s.privacy || {};
  return `
  <div class="settings-group">
    ${renderSettingRow({
      label: "Two-Factor Authentication (2FA)",
      helper: "Require hardware key or authenticator code for workspace profile access.",
      control: renderToggle({
        id: "priv-2fa",
        section: "privacy",
        key: "twoFactorEnabled",
        checked: priv.twoFactorEnabled
      })
    })}

    ${renderSettingRow({
      label: "Session Expiration",
      helper: "Duration before inactive operator sessions are automatically locked.",
      control: renderSelect({
        id: "priv-session-exp",
        section: "privacy",
        key: "sessionExpiration",
        value: priv.sessionExpiration,
        options: [
          { value: "1h", label: "1 hour" },
          { value: "12h", label: "12 hours" },
          { value: "24h", label: "24 hours" },
          { value: "7d", label: "7 days (Recommended)" },
          { value: "30d", label: "30 days" },
          { value: "never", label: "Never expire" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Data Retention Policy",
      helper: "Automatic cleanup window for past conversation turns and trace history.",
      control: renderSelect({
        id: "priv-retention",
        section: "privacy",
        key: "dataRetentionDays",
        value: String(priv.dataRetentionDays),
        options: [
          { value: "7", label: "7 days" },
          { value: "30", label: "30 days" },
          { value: "90", label: "90 days (Default)" },
          { value: "365", label: "1 year" },
          { value: "-1", label: "Keep indefinitely" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Provider Disclosure Pre-Flight",
      helper: "Shows which AI provider will receive your prompt before transmission.",
      control: renderToggle({
        id: "priv-preflight",
        section: "privacy",
        key: "providerDisclosurePreflight",
        checked: priv.providerDisclosurePreflight
      })
    })}

    ${renderSettingRow({
      label: "Require Approval for Sensitive Prompts",
      helper: "Intercepts prompts containing keys, credentials, or PII before sending.",
      control: renderToggle({
        id: "priv-sensitive-prompt",
        section: "privacy",
        key: "requireApprovalSensitivePrompts",
        checked: priv.requireApprovalSensitivePrompts
      })
    })}

    ${renderSettingRow({
      label: "Tool Execution Approval Policy",
      helper: "Standard for security checks on tool execution requests.",
      control: renderSelect({
        id: "priv-tool-policy",
        section: "privacy",
        key: "toolApprovalPolicy",
        value: priv.toolApprovalPolicy,
        options: [
          { value: "strict", label: "Strict — Prompt for every execution" },
          { value: "prompt_category", label: "Category — Prompt for dangerous tools" },
          { value: "permissive", label: "Permissive — Auto-approve known safe tools" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Local Storage Engine",
      helper: "Underlying storage driver for encrypted settings and notes on your machine.",
      control: renderSelect({
        id: "priv-storage-engine",
        section: "privacy",
        key: "storageEngine",
        value: priv.storageEngine,
        options: [
          { value: "localStorage", label: "Browser LocalStorage (Fast & Standard)" },
          { value: "indexedDB", label: "IndexedDB (High Capacity)" },
          { value: "memory", label: "Ephemeral Memory Only (Zero Disk Trace)" }
        ]
      })
    })}

    <div style="margin-top:24px;padding:16px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:10px;">
      <h4 style="font-size:14px;color:var(--text);margin:0 0 6px;">Data Portability &amp; Cleanup</h4>
      <p style="font-size:12px;color:var(--text-muted);margin:0 0 14px;">Export or permanently purge your local workspace data.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary" data-action="export-project-data" style="font-size:12px;padding:6px 14px;">Export Workspace JSON</button>
        <button type="button" class="btn btn-secondary" data-action="delete-conversations-click" style="font-size:12px;padding:6px 14px;color:#ef4444;">Clear All Conversation History</button>
      </div>
    </div>
  </div>`;
}

// ── Section 7: Notifications
function renderNotificationsSection(s) {
  const notif = s.notifications || {};
  const trig = notif.triggers || {};
  return `
  <div class="settings-group">
    ${renderSettingRow({
      label: "Desktop Browser Notifications",
      helper: "Display system toasts when background agent tasks or workflows complete.",
      control: renderToggle({
        id: "notif-desktop",
        section: "notifications",
        key: "desktopEnabled",
        checked: notif.desktopEnabled
      })
    })}

    ${renderSettingRow({
      label: "Audio Sound Alerts",
      helper: "Play subtle acoustic feedback upon task completion or approval requests.",
      control: renderToggle({
        id: "notif-sound",
        section: "notifications",
        key: "soundEnabled",
        checked: notif.soundEnabled
      })
    })}

    ${renderSettingRow({
      label: "Sound Alert Volume",
      helper: "Volume level for task completion audio cues.",
      control: renderSlider({
        id: "notif-vol",
        section: "notifications",
        key: "volume",
        value: notif.volume,
        min: 0,
        max: 100,
        unit: "%"
      })
    })}

    ${renderSettingRow({
      label: "Notification Frequency / Digest",
      helper: "Frequency of batch summary reports.",
      control: renderSelect({
        id: "notif-freq",
        section: "notifications",
        key: "frequency",
        value: notif.frequency,
        options: [
          { value: "instant", label: "Instant (Real-time as events occur)" },
          { value: "hourly", label: "Hourly Digest" },
          { value: "daily", label: "Daily Summary" }
        ]
      })
    })}

    <div style="margin-top:20px;padding:16px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:10px;">
      <h4 style="font-size:14px;color:var(--text);margin:0 0 6px;">Event Triggers</h4>
      <p style="font-size:12px;color:var(--text-muted);margin:0 0 16px;">Select which events fire notifications.</p>

      ${renderSettingRow({
        label: "Workflow Completed",
        helper: "Triggered when an autonomous multi-step plan reaches success.",
        control: renderToggle({ id: "trig-wf-done", section: "notifications", key: "triggers", subkey: "workflowCompleted", checked: trig.workflowCompleted })
      })}

      ${renderSettingRow({
        label: "Workflow Failed",
        helper: "Triggered when an action halts or encounters an unhandled exception.",
        control: renderToggle({ id: "trig-wf-fail", section: "notifications", key: "triggers", subkey: "workflowFailed", checked: trig.workflowFailed })
      })}

      ${renderSettingRow({
        label: "Human Approval Required",
        helper: "Urgent notification when an agent pauses at a security checkpoint.",
        control: renderToggle({ id: "trig-approval", section: "notifications", key: "triggers", subkey: "approvalRequired", checked: trig.approvalRequired })
      })}

      ${renderSettingRow({
        label: "Provider Disconnected",
        helper: "Notifies if a cloud provider session expires or network fails.",
        control: renderToggle({ id: "trig-prov-disc", section: "notifications", key: "triggers", subkey: "providerDisconnected", checked: trig.providerDisconnected })
      })}
    </div>

    <div style="margin-top:16px;display:flex;justify-content:flex-end;">
      <button type="button" class="btn btn-secondary" data-action="test-notification" style="font-size:12px;padding:6px 14px;">Send Test Notification</button>
    </div>
  </div>`;
}

// ── Section 8: Projects & Workspace
function renderWorkspaceSection(s) {
  const ws = s.workspace || {};
  return `
  <div class="settings-group">
    ${renderSettingRow({
      label: "Default Active Project",
      helper: "Workspace folder loaded automatically upon starting Koda.",
      control: renderSelect({
        id: "ws-default-proj",
        section: "workspace",
        key: "defaultProject",
        value: ws.defaultProject,
        options: [
          { value: "proj_genesis01", label: "Genesis Core (proj_genesis01)" },
          { value: "proj_science", label: "Science Spectrum (proj_science)" },
          { value: "proj_scratch", label: "Scratch Playground (proj_scratch)" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Default Task Priority",
      helper: "Initial scheduling priority assigned to newly created background tasks.",
      control: renderSelect({
        id: "ws-task-prio",
        section: "workspace",
        key: "defaultTaskPriority",
        value: ws.defaultTaskPriority,
        options: [
          { value: "low", label: "Low (Background Idle)" },
          { value: "normal", label: "Normal (Standard)" },
          { value: "high", label: "High (Foreground)" },
          { value: "urgent", label: "Urgent (Preemptive)" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Project Starter Template",
      helper: "Initial prompt architecture and system rules applied to new project threads.",
      control: renderSelect({
        id: "ws-template",
        section: "workspace",
        key: "defaultTemplate",
        value: ws.defaultTemplate,
        options: [
          { value: "coding", label: "Software Engineering & Architecture" },
          { value: "research", label: "Deep Research & Evidence Synthesis" },
          { value: "debate", label: "Multi-Agent Consensus Debate" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Default Workspace Directory",
      helper: "Local path for reading and writing files.",
      control: renderTextInput({
        id: "ws-default-dir",
        section: "workspace",
        key: "defaultDirectory",
        value: ws.defaultDirectory
      })
    })}

    ${renderSettingRow({
      label: "Storage Preference",
      helper: "Local files on host disk vs sandboxed browser virtual memory.",
      control: renderSelect({
        id: "ws-storage-pref",
        section: "workspace",
        key: "storagePreference",
        value: ws.storagePreference,
        options: [
          { value: "local_dir", label: "Local Filesystem (Real Files)" },
          { value: "sandbox", label: "Browser Sandbox (Virtual)" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Operator Role & Permissions",
      helper: "Current workspace access level.",
      control: renderSelect({
        id: "ws-role",
        section: "workspace",
        key: "memberRole",
        value: ws.memberRole,
        options: [
          { value: "operator", label: "Lead Operator (Full Control)" },
          { value: "contributor", label: "Contributor (Prompt & Edit)" },
          { value: "readonly", label: "Observer (Read-Only)" }
        ]
      })
    })}

    <div style="margin-top:20px;padding:16px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:10px;">
      <h4 style="font-size:14px;color:var(--text);margin:0 0 6px;">Workspace Snapshots &amp; Export</h4>
      <p style="font-size:12px;color:var(--text-muted);margin:0 0 14px;">Package all conversations, memories, and audit logs into a single bundle.</p>
      <button type="button" class="btn btn-secondary" data-action="export-workspace-snapshot" style="font-size:12px;padding:6px 14px;">Download Full Workspace Snapshot</button>
    </div>
  </div>`;
}

// ── Section 9: Memory & Context
function renderMemorySection(s) {
  const mem = s.memory || {};
  const items = mem.customItems || [];
  return `
  <div class="settings-group">
    ${renderSettingRow({
      label: "Enable Persistent Memory",
      helper: "Allows Koda to remember project directives and conventions across all threads.",
      control: renderToggle({
        id: "mem-enable",
        section: "memory",
        key: "enabled",
        checked: mem.enabled
      })
    })}

    ${renderSettingRow({
      label: "Context Size Limit",
      helper: "Maximum token allowance injected from memory into assistant prompts.",
      control: renderSlider({
        id: "mem-max-tokens",
        section: "memory",
        key: "maxContextTokens",
        value: mem.maxContextTokens,
        min: 2000,
        max: 32000,
        step: 1000,
        unit: " tok"
      })
    })}

    ${renderSettingRow({
      label: "Context Retention Policy",
      helper: "Controls how long learned directives and project notes persist.",
      control: renderSelect({
        id: "mem-retention",
        section: "memory",
        key: "retentionPolicy",
        value: mem.retentionPolicy,
        options: [
          { value: "session", label: "Session Only (Clears on reload)" },
          { value: "project_lifetime", label: "Project Lifetime (Persists with project)" },
          { value: "indefinite", label: "Indefinite (Global permanent)" }
        ]
      })
    })}

    ${renderSettingRow({
      label: "Provider Memory Sharing",
      helper: "Governs which memory items are transmitted to external AI providers.",
      control: renderSelect({
        id: "mem-share",
        section: "memory",
        key: "shareWithProviders",
        value: mem.shareWithProviders,
        options: [
          { value: "relevant_only", label: "Relevant Only (Vector Matched)" },
          { value: "full", label: "Full System Memory" },
          { value: "none", label: "None (Zero Memory Transmitted)" }
        ]
      })
    })}

    <!-- Stored Memories Ledger -->
    <div style="margin-top:24px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
        <h4 style="font-size:14px;color:var(--text);margin:0;">Stored Project Memories (${items.length})</h4>
        <button type="button" class="btn btn-secondary" data-action="add-memory-item" style="font-size:11.5px;padding:4px 10px;">+ Add Note</button>
      </div>

      ${items.length === 0 ? `
        <div style="padding:24px;text-align:center;border:1px dashed var(--panel-border);border-radius:8px;color:var(--text-muted);font-size:13px;">
          No custom memories stored. Pinned notes and architectural directives will appear here.
        </div>
      ` : `
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${items.map(item => `
            <div style="padding:12px 14px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:8px;display:flex;align-items:flex-start;justify-content:space-between;gap:14px;">
              <div>
                <strong style="font-size:13px;color:var(--text);display:block;margin-bottom:3px;">${esc(item.title)}</strong>
                <p style="font-size:12px;color:var(--text-muted);margin:0;line-height:1.4;">${esc(item.content)}</p>
              </div>
              <button type="button" class="btn btn-secondary" data-action="delete-memory-item" data-id="${esc(item.id)}" style="font-size:11px;padding:3px 8px;color:#ef4444;flex-shrink:0;">Delete</button>
            </div>
          `).join('')}
        </div>
      `}
    </div>

    <div style="margin-top:20px;display:flex;justify-content:flex-end;">
      <button type="button" class="btn btn-secondary" data-action="clear-project-context" style="font-size:12px;padding:6px 14px;color:#ef4444;">Clear Pinned Project Context</button>
    </div>
  </div>`;
}

// ── Section 10: Developer Settings
function renderDeveloperSection(s) {
  const dev = s.developer || {};
  return `
  <div class="settings-group">
    <div style="margin-bottom:20px;padding:16px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:10px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="status-indicator status-indicator--approved"></span>
          <strong style="font-size:14px;color:var(--text);">Local Server Daemon (Jarvis)</strong>
        </div>
        <span style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-muted);">Port 8420 &middot; Healthy</span>
      </div>
      <p style="font-size:12px;color:var(--text-muted);margin:0 0 10px;line-height:1.45;">
        Powers zero-API-key local mirrors for ChatGPT and Claude with automatic fallbacks.
      </p>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-secondary" data-action="ping-local-server" style="font-size:11.5px;padding:4px 10px;">Ping Server Health</button>
        <button type="button" class="btn btn-secondary" data-action="export-system-logs" style="font-size:11.5px;padding:4px 10px;">Export System Logs</button>
      </div>
    </div>

    ${renderSettingRow({
      label: "Developer API Access",
      helper: "Expose local REST API for command-line tools and IDE extensions.",
      control: renderToggle({
        id: "dev-api-access",
        section: "developer",
        key: "developerApiAccess",
        checked: dev.developerApiAccess
      })
    })}

    ${renderSettingRow({
      label: "Ollama Host URL",
      helper: "Local endpoint for self-hosted open-weights models.",
      control: renderTextInput({
        id: "dev-ollama-host",
        section: "developer",
        key: "ollamaHost",
        value: dev.ollamaHost
      })
    })}

    ${renderSettingRow({
      label: "Debug Mode",
      helper: "Logs raw websocket deltas, trace spans, and prompt assembly tokens to console.",
      control: renderToggle({
        id: "dev-debug-mode",
        section: "developer",
        key: "debugMode",
        checked: dev.debugMode
      })
    })}

    ${renderSettingRow({
      label: "Fast Streaming Chunks",
      helper: "Streams tokens immediately as emitted without buffering pauses.",
      control: renderToggle({
        id: "dev-fast-stream",
        section: "developer",
        key: "fastStreaming",
        checked: dev.fastStreaming
      })
    })}

    ${renderSettingRow({
      label: "Experimental Multi-Model Debate",
      helper: "Enables N-model consensus stance evaluation and dissenting opinion logs.",
      control: renderToggle({
        id: "dev-debate",
        section: "developer",
        key: "experimentalMultiModelDebate",
        checked: dev.experimentalMultiModelDebate
      })
    })}

    <!-- Masked API Keys Management (Strict Hard Rule: Never show raw secrets) -->
    <div style="margin-top:20px;padding:16px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:10px;">
      <h4 style="font-size:14px;color:var(--text);margin:0 0 6px;">Provider API Keys &amp; Secrets (Masked)</h4>
      <p style="font-size:12px;color:var(--text-muted);margin:0 0 14px;">
        Saved credentials are encrypted locally with AES-256-GCM. Raw values are never revealed.
      </p>

      <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
        <div>
          <strong style="font-size:13px;color:var(--text);display:block;">Google Gemini Key</strong>
          <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">••••••••••••••••••••••••••••••</span>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-secondary" data-action="replace-secret" data-key="gemini" style="font-size:11px;padding:3px 8px;">Replace</button>
          <button type="button" class="btn btn-secondary" data-action="remove-secret" data-key="gemini" style="font-size:11px;padding:3px 8px;color:#ef4444;">Remove</button>
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;">
        <div>
          <strong style="font-size:13px;color:var(--text);display:block;">OpenAI ChatGPT Key</strong>
          <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">••••••••••••••••••••••••••••••</span>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-secondary" data-action="replace-secret" data-key="chatgpt" style="font-size:11px;padding:3px 8px;">Replace</button>
          <button type="button" class="btn btn-secondary" data-action="remove-secret" data-key="chatgpt" style="font-size:11px;padding:3px 8px;color:#ef4444;">Remove</button>
        </div>
      </div>
    </div>
  </div>`;
}

// ── Section 11: Usage, Limits & Billing
function renderUsageSection(s) {
  const w = s.wallet || { availableBalance: 10000, reservedBalance: 0, balance: 10000, currency: "CREDITS" };
  const usage = s.walletUsage || { totalCreditsConsumed: 0, byProvider: [] };
  const providers = [
    { id: "OpenAI", name: "OpenAI ChatGPT", models: "gpt-4o, o3-mini", reqs: 0, tokens: "0", credits: 0 },
    { id: "Anthropic", name: "Anthropic Claude", models: "claude-3-5-sonnet", reqs: 0, tokens: "0", credits: 0 },
    { id: "Google", name: "Google Gemini", models: "gemini-2.0-flash", reqs: 0, tokens: "0", credits: 0 },
    { id: "Perplexity AI", name: "Perplexity AI", models: "sonar, sonar-pro", reqs: 0, tokens: "0", credits: 0 },
    { id: "DeepSeek", name: "DeepSeek", models: "deepseek-chat, deepseek-reasoner", reqs: 0, tokens: "0", credits: 0 }
  ];

  // Merge real usage stats if available
  if (usage.byProvider && Array.isArray(usage.byProvider)) {
    usage.byProvider.forEach(p => {
      const match = providers.find(x => x.id.toLowerCase() === (p.provider || "").toLowerCase() || x.name.toLowerCase().includes((p.provider || "").toLowerCase()));
      if (match) {
        match.reqs = p.requests || 0;
        match.tokens = (p.totalTokens || 0).toLocaleString();
        match.credits = p.creditsConsumed || 0;
      }
    });
  }

  const tableRows = providers.map(p => `
    <tr style="border-bottom:1px solid rgba(255,255,255,0.04);">
      <td style="padding:10px 12px;font-weight:600;color:var(--text);">${esc(p.name)}</td>
      <td style="padding:10px 12px;color:var(--text-muted);font-family:var(--font-mono);font-size:11.5px;">${esc(p.models)}</td>
      <td style="padding:10px 12px;text-align:right;font-family:var(--font-mono);">${p.reqs}</td>
      <td style="padding:10px 12px;text-align:right;font-family:var(--font-mono);">${p.tokens}</td>
      <td style="padding:10px 12px;text-align:right;font-family:var(--font-mono);color:#10b981;font-weight:700;">${p.credits}</td>
    </tr>
  `).join("");

  return `
  <div class="settings-group">
    <!-- Koda Wallet Live Balances -->
    <div style="padding:20px;background:linear-gradient(135deg, rgba(16,185,129,0.06), rgba(255,255,255,0.02));border:1px solid rgba(16,185,129,0.25);border-radius:12px;margin-bottom:24px;">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px;">
        <div>
          <span style="font-size:11px;font-family:var(--font-mono);text-transform:uppercase;color:#10b981;letter-spacing:1px;display:block;margin-bottom:4px;">Koda Wallet · Managed AI Account</span>
          <h2 style="font-size:32px;font-weight:800;color:var(--text);margin:0;font-family:var(--font-mono);">
            ${(w.availableBalance || 0).toLocaleString()} <span style="font-size:14px;color:var(--text-muted);font-weight:500;">CREDITS</span>
          </h2>
          <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">
            Total Balance: ${(w.balance || 0).toLocaleString()} credits | Reserved: ${(w.reservedBalance || 0).toLocaleString()} credits
          </div>
        </div>
        <div style="display:flex;gap:10px;">
          <button type="button" class="btn btn-primary" data-action="open-wallet-topup" style="background:#10b981;color:#000;font-weight:700;font-size:12.5px;padding:8px 16px;">
            + Add Credits (Simulated)
          </button>
        </div>
      </div>
    </div>

    <!-- Transparent Pricing & Currency Conversion Details -->
    <div style="padding:16px;background:rgba(255,255,255,0.02);border:1px solid var(--panel-border);border-radius:10px;margin-bottom:24px;">
      <h4 style="font-size:13.5px;color:var(--text);margin:0 0 6px;">Transparent Pricing &amp; Currency Protection</h4>
      <p style="font-size:12px;color:var(--text-muted);line-height:1.5;margin:0 0 12px;">
        Koda never adds hidden subscription markups or inflates token usage. Real provider costs are converted using live exchange rates with transparent quoting:
      </p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;background:rgba(0,0,0,0.2);padding:12px;border-radius:8px;font-size:12px;">
        <div>
          <span style="color:var(--text-muted);display:block;">Illustrative Provider Cost:</span>
          <strong style="color:var(--text);">$100.00 USD</strong>
        </div>
        <div>
          <span style="color:var(--text-muted);display:block;">Live Forex (RBI Ref):</span>
          <strong style="color:var(--text);">₹9,403.70 INR</strong>
        </div>
        <div>
          <span style="color:var(--text-muted);display:block;">Transparent Quote:</span>
          <strong style="color:#10b981;">₹9,600.00 INR</strong>
        </div>
        <div>
          <span style="color:var(--text-muted);display:block;">Unused Buffer Refunded:</span>
          <strong style="color:#38bdf8;">₹196.30 INR</strong>
        </div>
      </div>
    </div>

    <!-- Simulated Top-Up Credit Packs -->
    <div style="margin-bottom:24px;">
      <h4 style="font-size:13.5px;color:var(--text);margin:0 0 10px;">Top-Up Credit Packages (Simulated Checkout)</h4>
      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:12px;">
        <div style="padding:14px;background:rgba(255,255,255,0.02);border:1px solid var(--panel-border);border-radius:10px;">
          <div style="font-weight:700;font-size:14px;color:var(--text);">Starter Pack</div>
          <div style="font-size:20px;font-weight:800;color:#10b981;margin:6px 0;">1,000 Credits</div>
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">₹99.00 INR (Zero setup fee)</div>
          <button type="button" class="btn btn-secondary" data-action="simulate-settings-topup" data-pkg="starter_1000" style="width:100%;font-size:12px;padding:6px 0;">
            Simulate Top-Up
          </button>
        </div>
        <div style="padding:14px;background:rgba(255,255,255,0.02);border:1px solid rgba(16,185,129,0.3);border-radius:10px;">
          <div style="font-weight:700;font-size:14px;color:var(--text);">Developer Pack</div>
          <div style="font-size:20px;font-weight:800;color:#10b981;margin:6px 0;">5,000 Credits</div>
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">₹450.00 INR (10% bonus)</div>
          <button type="button" class="btn btn-secondary" data-action="simulate-settings-topup" data-pkg="pro_5000" style="width:100%;font-size:12px;padding:6px 0;">
            Simulate Top-Up
          </button>
        </div>
        <div style="padding:14px;background:rgba(255,255,255,0.02);border:1px solid var(--panel-border);border-radius:10px;">
          <div style="font-weight:700;font-size:14px;color:var(--text);">Team Fleet</div>
          <div style="font-size:20px;font-weight:800;color:#10b981;margin:6px 0;">20,000 Credits</div>
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">₹1,600.00 INR (20% bonus)</div>
          <button type="button" class="btn btn-secondary" data-action="simulate-settings-topup" data-pkg="team_20000" style="width:100%;font-size:12px;padding:6px 0;">
            Simulate Top-Up
          </button>
        </div>
      </div>
    </div>

    <!-- Per-Provider Usage Analytics Table -->
    <div>
      <h4 style="font-size:13.5px;color:var(--text);margin:0 0 10px;">Per-Provider Usage Analytics</h4>
      <div style="overflow-x:auto;border:1px solid var(--panel-border);border-radius:10px;background:rgba(255,255,255,0.01);">
        <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left;">
          <thead>
            <tr style="border-bottom:1px solid var(--panel-border);background:rgba(255,255,255,0.02);color:var(--text-muted);font-family:var(--font-mono);font-size:11px;text-transform:uppercase;">
              <th style="padding:10px 12px;">Provider</th>
              <th style="padding:10px 12px;">Models Used</th>
              <th style="padding:10px 12px;text-align:right;">Requests</th>
              <th style="padding:10px 12px;text-align:right;">Total Tokens</th>
              <th style="padding:10px 12px;text-align:right;">Credits Used</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>
      </div>
    </div>
  </div>`;
}

// ── Section 12: Help, About & Support
function renderHelpSection(s) {
  return `
  <div class="settings-group">
    <div style="padding:20px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:12px;margin-bottom:20px;text-align:center;">
      <div style="display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:12px;background:rgba(255,255,255,0.08);margin-bottom:12px;">
        <svg width="24" height="24" viewBox="0 0 512 512" fill="none" stroke="currentColor" stroke-width="48" stroke-linecap="round" stroke-linejoin="round">
          <path d="M160 120 v272 M160 256 l192 -136 M208 224 l144 168"/>
        </svg>
      </div>
      <h3 style="font-size:18px;font-weight:800;color:var(--text);margin:0 0 4px;">Koda Autonomous Workspace</h3>
      <div style="font-family:var(--font-mono);font-size:12px;color:var(--text-muted);">Version 2.1.0 (Genesis Release)</div>
      <p style="font-size:12.5px;color:var(--text-muted);max-width:480px;margin:10px auto 16px;line-height:1.5;">
        Multi-AI autonomous desktop workspace with persistent memory, zero-key mirrors, and human-in-the-loop security gates.
      </p>
      <div style="display:flex;justify-content:center;gap:10px;">
        <button type="button" class="btn btn-secondary" data-action="check-for-updates" style="font-size:12px;padding:6px 14px;">Check for Updates</button>
        <a href="/docs.html" target="_blank" class="btn btn-secondary" style="font-size:12px;padding:6px 14px;text-decoration:none;">Documentation</a>
      </div>
    </div>

    ${renderSettingRow({
      label: "Release Notes & Changelog",
      helper: "Inspect recent updates, mirror enhancements, and security patches.",
      control: `<button type="button" class="btn btn-secondary" data-action="view-release-notes" style="font-size:12px;padding:4px 12px;">View Notes</button>`
    })}

    ${renderSettingRow({
      label: "Report a Bug",
      helper: "Submit issue logs or reproduction steps directly to the core engineering team.",
      control: `<a href="https://github.com/V7v2/Koda/issues/new" target="_blank" class="btn btn-secondary" style="font-size:12px;padding:4px 12px;text-decoration:none;">Open Issue</a>`
    })}

    ${renderSettingRow({
      label: "Legal & Open-Source Licenses",
      helper: "Review Apache 2.0 and MIT dependencies powering Koda's runtime.",
      control: `<div style="display:flex;gap:8px;"><a href="/licenses.html" target="_blank" class="btn btn-secondary" style="font-size:11.5px;padding:4px 10px;text-decoration:none;">Licenses</a><a href="/privacy.html" target="_blank" class="btn btn-secondary" style="font-size:11.5px;padding:4px 10px;text-decoration:none;">Privacy</a></div>`
    })}
  </div>`;
}

// ─── 3. Full Settings Page Layout & Global Search ─────────────────────────────

export function renderSettingsPage(activeSectionId, settings, searchQuery = "") {
  const s = settings || {};
  const currentSection = SECTIONS_METADATA.find(sec => sec.id === activeSectionId) || SECTIONS_METADATA[0];

  return `
  <div class="settings-page" style="display:flex;min-height:100vh;background:var(--bg);color:var(--text);font-family:var(--font-body);">
    <!-- Settings Sidebar -->
    <aside class="settings-sidebar" style="width:280px;background:var(--panel);border-right:1px solid var(--panel-border);display:flex;flex-direction:column;flex-shrink:0;">
      <!-- Sidebar Header / Back to Workspace -->
      <div style="padding:16px;border-bottom:1px solid var(--panel-border);display:flex;align-items:center;justify-content:space-between;">
        <a href="/app" style="display:inline-flex;align-items:center;gap:8px;color:var(--text);text-decoration:none;font-weight:700;font-size:14px;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg>
          <span>Workspace</span>
        </a>
        <span class="badge" style="font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(255,255,255,0.08);font-family:var(--font-mono);">v2.1</span>
      </div>

      <!-- User Card -->
      <div class="settings-sidebar-usercard" style="padding:16px;border-bottom:1px solid var(--panel-border);display:flex;align-items:center;gap:12px;">
        ${s.account?.avatarUrl ? `
          <img src="${esc(s.account.avatarUrl)}" alt="Avatar" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:1.5px solid var(--line);flex-shrink:0;">
        ` : `
          <div style="width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;color:var(--text);border:1.5px solid var(--line);flex-shrink:0;">
            ${esc(((s.account?.googleConnected ? s.account?.displayName : "G") || "G").charAt(0).toUpperCase())}
          </div>
        `}
        <div style="flex:1;min-width:0;">
          <div style="font-weight:600;font-size:13px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${esc(s.account?.googleConnected ? (s.account?.displayName || "Google User") : (s.account?.displayName && s.account.displayName !== "Workspace Operator" ? s.account.displayName : "Guest Profile"))}
          </div>
          <div style="font-size:11px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${esc(s.account?.googleConnected ? (s.account?.email || s.account?.googleEmail || "Connected") : "Not signed in")}
          </div>
        </div>
      </div>

      <!-- 12 Sections Nav -->
      <nav class="settings-nav" style="flex:1;overflow-y:auto;padding:8px;" aria-label="Settings navigation">
        ${SECTIONS_METADATA.map(sec => {
          const isActive = sec.id === currentSection.id;
          return `
          <a href="/settings/${sec.id}" class="settings-nav-item ${isActive ? 'is-active' : ''}" data-nav-section="${sec.id}" style="display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:6px;font-size:13px;font-weight:${isActive ? '600' : '400'};text-decoration:none;color:${isActive ? 'var(--text)' : 'var(--text-muted)'};background:${isActive ? 'rgba(255,255,255,0.08)' : 'transparent'};margin-bottom:2px;transition:all 0.12s ease;">
            <span>${getSectionIcon(sec.icon)}</span>
            <span>${esc(sec.title)}</span>
          </a>`;
        }).join('')}
      </nav>

      <!-- Sidebar Footer -->
      <div class="settings-sidebar-footer" style="padding:12px 16px;border-top:1px solid var(--panel-border);display:flex;justify-content:flex-end;align-items:center;font-size:11px;color:var(--text-muted);">
        <button type="button" class="btn-text" data-action="reset-all-settings" style="font-size:11px;color:var(--text-muted);background:none;border:none;cursor:pointer;">Reset to Defaults</button>
      </div>
    </aside>

    <!-- Main Settings Content Area -->
    <main class="settings-main" style="flex:1;display:flex;flex-direction:column;height:100vh;overflow-y:auto;">
      <!-- Sticky Top Header with Global Search -->
      <header class="settings-header" style="position:sticky;top:0;z-index:10;background:var(--bg);border-bottom:1px solid var(--panel-border);padding:14px 32px;display:flex;align-items:center;justify-content:space-between;gap:16px;">
        <div>
          <h1 style="font-size:18px;font-weight:700;margin:0;color:var(--text);font-family:var(--font-display);">Settings</h1>
          <span style="font-size:12px;color:var(--text-muted);">Manage your Koda experience</span>
        </div>

        <div style="display:flex;align-items:center;gap:12px;">
          <!-- Global Search Input -->
          <div style="position:relative;width:240px;">
            <input type="text" id="settings-global-search" class="koda-input" placeholder="Search settings..." value="${esc(searchQuery)}" data-action="search-settings" style="width:100%;height:32px;padding:0 28px 0 30px;background:rgba(255,255,255,0.05);border:1px solid var(--panel-border);border-radius:6px;font-size:12px;color:var(--text);" />
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="position:absolute;left:9px;top:9px;color:var(--text-muted);pointer-events:none;"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            ${searchQuery ? `<button type="button" class="btn-icon" data-action="clear-settings-search" style="position:absolute;right:4px;top:4px;width:24px;height:24px;padding:0;background:none;border:none;color:var(--text-muted);cursor:pointer;">✕</button>` : ''}
          </div>

          ${s.account?.googleConnected ? `
            <button type="button" class="btn btn-secondary" data-action="log-out-account" style="font-size:12px;padding:6px 14px;color:#ef4444;border-color:rgba(239,68,68,0.35);font-weight:600;cursor:pointer;">Log Out</button>
          ` : ''}
          <a href="/app" class="btn btn-secondary" style="font-size:12px;padding:6px 14px;text-decoration:none;">Done</a>
        </div>
      </header>

      <!-- Section Body Area -->
      <div class="settings-content-body" style="padding:32px;max-width:860px;width:100%;margin:0 auto;">
        ${searchQuery ? renderSearchResults(searchQuery, settings) : `
          <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:24px;padding-bottom:16px;border-bottom:1px solid var(--panel-border);">
            <div>
              <h2 style="font-size:22px;font-weight:800;margin:0 0 6px;color:var(--text);font-family:var(--font-display);">${esc(currentSection.title)}</h2>
              <p style="font-size:13px;color:var(--text-muted);margin:0;line-height:1.45;">${esc(currentSection.desc)}</p>
            </div>
            <button type="button" class="btn btn-secondary" data-action="reset-section-settings" data-section="${esc(currentSection.id)}" style="font-size:11.5px;padding:5px 12px;flex-shrink:0;">Reset to Defaults</button>
          </div>

          ${renderSectionContent(currentSection.id, settings)}
        `}
      </div>
    </main>
  </div>`;
}

// ─── Global Search Filtering ──────────────────────────────────────────────────
function renderSearchResults(query, settings) {
  const q = query.toLowerCase().trim();
  const matched = [];

  for (const sec of SECTIONS_METADATA) {
    if (sec.title.toLowerCase().includes(q) || sec.desc.toLowerCase().includes(q)) {
      matched.push(sec);
    }
  }

  if (matched.length === 0) {
    return `
    <div style="padding:60px 20px;text-align:center;color:var(--text-muted);">
      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-bottom:12px;"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
      <h3 style="font-size:16px;font-weight:600;color:var(--text);margin:0 0 4px;">No settings found</h3>
      <p style="font-size:13px;margin:0;">No settings matched "${esc(query)}". Try searching for theme, model, privacy, or tokens.</p>
    </div>`;
  }

  return `
  <div style="margin-bottom:20px;">
    <div style="font-size:13px;color:var(--text-muted);margin-bottom:16px;">
      Found <strong>${matched.length}</strong> matching sections for "${esc(query)}":
    </div>
    <div style="display:flex;flex-direction:column;gap:12px;">
      ${matched.map(m => `
        <a href="/settings/${m.id}" data-nav-section="${m.id}" style="display:block;padding:16px;background:rgba(255,255,255,0.03);border:1px solid var(--panel-border);border-radius:10px;text-decoration:none;color:inherit;transition:all 0.15s ease;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
            <span style="color:var(--text);">${getSectionIcon(m.icon)}</span>
            <strong style="font-size:15px;color:var(--text);">${esc(m.title)}</strong>
          </div>
          <p style="font-size:12.5px;color:var(--text-muted);margin:0;">${esc(m.desc)}</p>
        </a>
      `).join('')}
    </div>
  </div>`;
}

function getSectionIcon(iconName) {
  const icons = {
    user: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    palette: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.563-2.512 5.563-5.563C22 6.5 17.5 2 12 2Z"/></svg>`,
    cpu: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/></svg>`,
    workflow: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="8" height="8" x="3" y="3" rx="2"/><path d="M7 11v4a2 2 0 0 0 2 2h4"/><rect width="8" height="8" x="13" y="13" rx="2"/></svg>`,
    link: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
    shield: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    bell: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
    folder: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>`,
    brain: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.04Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.04Z"/></svg>`,
    code: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
    chart: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/></svg>`,
    help: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg>`,
  };
  return icons[iconName] || icons.user;
}
