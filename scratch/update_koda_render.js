const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'web', 'dist', 'app', 'koda-render.js');
let code = fs.readFileSync(filePath, 'utf8');

// 1. Update Welcome State in renderFeed
const welcomeStart = code.indexOf('  if (messages.length === 0) {');
const welcomeEnd = code.indexOf('  } else {\n    contentHTML = `\n    <div class="thread-header"', welcomeStart);

if (welcomeStart === -1 || welcomeEnd === -1) {
  console.error("Failed to find welcome block boundaries", welcomeStart, welcomeEnd);
  process.exit(1);
}

const newWelcome = `  if (messages.length === 0) {
    const isSandbox = s.selectedProviderId === "koda-sandbox";
    const activeProv = (s.providers || []).find(p => p.id === s.selectedProviderId) || { displayName: s.selectedProviderId, AuthConfigured: false };
    const accounts = s.accounts || [];
    const activeAccounts = accounts.filter(a => a._uiState === "ready" || a._uiState === "active" || a.status === "active");
    const hasKeys = activeAccounts.length > 0;

    contentHTML = \`
    <div class="welcome-box surface" style="padding:var(--s-6) var(--s-5);border-radius:var(--r-2);border:1px solid var(--line-1);background:var(--bg-1);max-width:720px;margin:var(--s-6) auto;text-align:center;">
      <div style="display:inline-flex;align-items:center;gap:6px;padding:3px 12px;border-radius:var(--r-full);background:rgba(59,130,246,0.1);border:1px solid rgba(59,130,246,0.3);font-size:11px;font-weight:700;color:var(--blue-400);margin-bottom:var(--s-3);">
        🌐 MULTI-PROVIDER AI ORCHESTRATION PLATFORM
      </div>
      <h2 style="font-size:20px;font-weight:700;color:var(--tx-1);margin:0 0 var(--s-2);">Koda Genesis Sovereign Workspace</h2>
      <p style="font-size:var(--fs-body);color:var(--tx-2);line-height:1.5;max-width:580px;margin:0 auto var(--s-4);">
        Unified control center orchestrating external AI providers, model routing, project context memory, token budgeting, and permission-gated execution.
      </p>

      \${isSandbox ? \`
      <div style="background:rgba(245,158,11,0.08);border:1px solid var(--amber-500);border-radius:var(--r-1);padding:var(--s-3);margin-bottom:var(--s-4);text-align:left;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
          <strong style="color:var(--amber-500);font-size:12px;">⚡ Mode: Developer Diagnostic Simulator</strong>
          <button type="button" class="btn btn--ghost" data-action="select-model-gemini" style="height:24px;font-size:11px;color:var(--amber-400);border:1px solid var(--line-1);padding:0 8px;">Switch to Gemini Cloud AI</button>
        </div>
        <p style="margin:0;font-size:11px;color:var(--tx-3);line-height:1.4;">
          The local sandbox is an offline testing utility that verifies SSE streaming and approval gates deterministically. It does not replace live cloud AI.
        </p>
      </div>\` : ""}

      <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:var(--s-3);text-align:left;margin-bottom:var(--s-5);">
        <div style="padding:var(--s-3);background:var(--bg-0);border:1px solid var(--line-1);border-radius:var(--r-1);">
          <div style="font-size:10px;font-weight:700;color:var(--blue-400);text-transform:uppercase;margin-bottom:2px;">Selected Model</div>
          <div style="font-size:13px;font-weight:600;color:var(--tx-1);">\${esc(s.selectedModelId)}</div>
          <div style="font-size:11px;color:var(--tx-3);margin-top:2px;">Provider: \${esc(activeProv.displayName || s.selectedProviderId)}</div>
        </div>
        <div style="padding:var(--s-3);background:var(--bg-0);border:1px solid var(--line-1);border-radius:var(--r-1);">
          <div style="font-size:10px;font-weight:700;color:var(--amber-500);text-transform:uppercase;margin-bottom:2px;">Connected Vault Accounts</div>
          <div style="font-size:13px;font-weight:600;color:var(--tx-1);">\${activeAccounts.length} Verified Credentials</div>
          <div style="font-size:11px;color:var(--tx-3);margin-top:2px;">\${hasKeys ? "Ready to query cloud models" : "Authorization required"}</div>
        </div>
        <div style="padding:var(--s-3);background:var(--bg-0);border:1px solid var(--line-1);border-radius:var(--r-1);">
          <div style="font-size:10px;font-weight:700;color:var(--emerald-500);text-transform:uppercase;margin-bottom:2px;">Target Ecosystems</div>
          <div style="font-size:13px;font-weight:600;color:var(--tx-1);">12 AI Networks</div>
          <div style="font-size:11px;color:var(--tx-3);margin-top:2px;">OpenAI, Gemini, Claude, Mistral +8</div>
        </div>
      </div>

      <!-- Quick Setup / Ecosystem Guide -->
      <div style="text-align:left;background:var(--bg-0);border:1px solid var(--line-1);border-radius:var(--r-1);padding:var(--s-3);margin-bottom:var(--s-4);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:var(--s-2);">
          <span style="font-size:11px;font-weight:700;color:var(--tx-2);text-transform:uppercase;letter-spacing:0.04em;">Supported Real Provider Connections</span>
          <span style="font-size:10px;color:var(--tx-3);">Bring Your Own Key (Stored locally in AES-256 Vault)</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--s-2);font-size:11px;">
          <div style="padding:6px 10px;background:var(--bg-1);border:1px solid var(--line-1);border-radius:var(--r-1);">
            <strong style="color:var(--tx-1);">Google Gemini</strong> <span class="chip chip--live" style="font-size:9px;">Free Tier Available</span>
            <div style="color:var(--tx-3);margin-top:2px;">Get a 100% free API key at <code>aistudio.google.com</code> (15 RPM, no card required).</div>
          </div>
          <div style="padding:6px 10px;background:var(--bg-1);border:1px solid var(--line-1);border-radius:var(--r-1);">
            <strong style="color:var(--tx-1);">Mistral AI</strong> <span class="chip chip--live" style="font-size:9px;">Live SSE Adapter</span>
            <div style="color:var(--tx-3);margin-top:2px;">Mistral Large &amp; Codestral via <code>console.mistral.ai</code> API key.</div>
          </div>
          <div style="padding:6px 10px;background:var(--bg-1);border:1px solid var(--line-1);border-radius:var(--r-1);">
            <strong style="color:var(--tx-1);">OpenAI / ChatGPT</strong> <span class="chip chip--idle" style="font-size:9px;">Developer API</span>
            <div style="color:var(--tx-3);margin-top:2px;">GPT-4o, o3-mini via <code>platform.openai.com</code>. Consumer Plus does not grant API keys.</div>
          </div>
          <div style="padding:6px 10px;background:var(--bg-1);border:1px solid var(--line-1);border-radius:var(--r-1);">
            <strong style="color:var(--tx-1);">Anthropic Claude</strong> <span class="chip chip--idle" style="font-size:9px;">Developer API</span>
            <div style="color:var(--tx-3);margin-top:2px;">Claude 3.5 Sonnet via <code>console.anthropic.com</code>. Pro subscription does not grant API keys.</div>
          </div>
        </div>
      </div>

      <div style="display:flex;align-items:center;justify-content:center;gap:var(--s-3);flex-wrap:wrap;">
        <button type="button" class="btn btn--primary" data-action="open-account-center" style="height:36px;font-size:var(--fs-meta);padding:0 var(--s-4);">
          + Open Account Center to Connect API Key
        </button>
        \${!isSandbox ? \`
        <button type="button" class="btn btn--ghost" data-action="select-diagnostic-sandbox" style="height:36px;font-size:11px;color:var(--tx-3);border:1px solid var(--line-1);" title="Offline simulation for developer testing">
          Developer Diagnostic Sandbox
        </button>\` : \`
        <button type="button" class="btn btn--ghost" data-action="select-model-gemini" style="height:36px;font-size:var(--fs-meta);border:1px solid var(--line-1);">
          Select Google Gemini
        </button>\`}
      </div>
    </div>\`;`;

code = code.slice(0, welcomeStart) + newWelcome + code.slice(welcomeEnd);

// 2. Update Gateway Banner in Composer
const oldBanner = `<span class="gateway-banner__msg" style="font-size:var(--fs-meta);color:var(--tx-2);"><strong>Account Required:</strong> No connected credentials for \${esc(s.selectedProviderId || 'Gemini')} in Vault. Connect in Account Center, or switch to Diagnostic Sandbox for offline simulation.</span>
      </div>
      <div style="display:flex;gap:var(--s-2);">
        <button type="button" class="btn btn--primary" style="height:26px;font-size:11px;padding:0 10px;white-space:nowrap;" data-action="open-account-center">+ Account Center</button>
        <button type="button" class="btn btn--ghost" style="height:26px;font-size:11px;padding:0 10px;white-space:nowrap;border:1px solid var(--line-1);" data-action="select-diagnostic-sandbox">Diagnostic Sandbox</button>
      </div>`;

const newBanner = `<span class="gateway-banner__msg" style="font-size:var(--fs-meta);color:var(--tx-2);"><strong>Account Required:</strong> No validated credentials for \${esc(s.selectedProviderId || 'Gemini')} in Vault. Connect your official API key in Account Center to query live models.</span>
      </div>
      <div style="display:flex;align-items:center;gap:var(--s-2);">
        <button type="button" class="btn btn--primary" style="height:26px;font-size:11px;padding:0 10px;white-space:nowrap;" data-action="open-account-center">+ Connect API Key</button>
        <button type="button" class="btn btn--ghost" style="height:26px;font-size:10px;padding:0 8px;white-space:nowrap;opacity:0.75;" data-action="select-diagnostic-sandbox" title="Developer simulation test only">Dev Sandbox</button>
      </div>`;

if (code.includes(oldBanner)) {
  code = code.replace(oldBanner, newBanner);
  console.log("Updated gateway banner in composer");
} else {
  console.warn("Old banner text not found exactly");
}

// 3. Update Add Account Provider Dropdown
const oldDropdown = `<select id="new-acct-provider" class="well" style="width:100%;height:32px;font-size:var(--fs-meta);border-radius:var(--r-1);background:var(--bg-2);color:var(--tx-1);border:1px solid var(--line-1);padding:0 var(--s-2);">
                <option value="gemini">Google / Gemini (Ecosystem 3)</option>
                <option value="claude">Anthropic / Claude (Ecosystem 2)</option>
                <option value="chatgpt">OpenAI / ChatGPT (Ecosystem 1)</option>
                <option value="deepseek">DeepSeek (Ecosystem 4)</option>
                <option value="perplexity">Perplexity (Ecosystem 5)</option>
                <option value="grok">xAI / Grok (Ecosystem 7)</option>
                <option value="koda-sandbox">Koda Local Sandbox (Diagnostic)</option>
              </select>`;

const newDropdown = `<select id="new-acct-provider" class="well" style="width:100%;height:32px;font-size:var(--fs-meta);border-radius:var(--r-1);background:var(--bg-2);color:var(--tx-1);border:1px solid var(--line-1);padding:0 var(--s-2);">
                <option value="gemini">Google Gemini (Ecosystem 2 — Free tier available via AI Studio)</option>
                <option value="chatgpt">OpenAI / ChatGPT (Ecosystem 1 — GPT-4o, o3)</option>
                <option value="claude">Anthropic / Claude (Ecosystem 3 — Claude 3.5 Sonnet)</option>
                <option value="deepseek">DeepSeek (Ecosystem 4 — DeepSeek-V3, R1)</option>
                <option value="mistral">Mistral AI (Ecosystem 9 — Mistral Large, Codestral)</option>
                <option value="perplexity">Perplexity (Ecosystem 5 — Sonar Search)</option>
                <option value="grok">xAI / Grok (Ecosystem 7 — Grok-2)</option>
              </select>`;

if (code.includes(oldDropdown)) {
  code = code.replace(oldDropdown, newDropdown);
  console.log("Updated add account provider dropdown");
} else {
  console.warn("Old dropdown not found exactly");
}

// 4. Update submit-add-account to require secret for all external accounts
const oldSecCheck = `      if (!sec && prov !== "koda-sandbox") {
        showToast("Error: API Key or secret is required. Koda does not save empty credentials.", "err");
        break;
      }
      kodaAPI.addAccount({
        providerId: prov,
        label: lbl,
        email: "aarancooldki@gmail.com",
        accountTier: prov === "koda-sandbox" ? "Diagnostic Sandbox" : "Standard Key",
        authType: prov === "koda-sandbox" ? "session_token" : "api_key",
        secret: sec,
        priority: 5,
        assignedCategory: cat,
      })`;

const newSecCheck = `      if (!sec) {
        showToast("Error: API Key is required. Koda never stores empty or placeholder credentials.", "err");
        break;
      }
      kodaAPI.addAccount({
        providerId: prov,
        label: lbl,
        email: "aarancooldki@gmail.com",
        accountTier: "Standard Key",
        authType: "api_key",
        secret: sec,
        priority: 5,
        assignedCategory: cat,
      })`;

if (code.includes(oldSecCheck)) {
  code = code.replace(oldSecCheck, newSecCheck);
  console.log("Updated submit-add-account credential validation");
} else {
  console.warn("Old sec check not found exactly");
}

// 5. Add select-model-gemini action handler
const targetAction = `    case "select-diagnostic-sandbox": {`;
const newActionHandler = `    case "select-model-gemini": {
      if (e && e.preventDefault) e.preventDefault();
      setState({
        selectedProviderId: "gemini",
        selectedModelId: "gemini-2.0-flash",
      });
      showToast("Selected Google Gemini (Gemini 2.0 Flash)", "ok", 2000);
      render();
      break;
    }
    case "select-diagnostic-sandbox": {`;

if (code.includes(targetAction) && !code.includes("select-model-gemini")) {
  code = code.replace(targetAction, newActionHandler);
  console.log("Added select-model-gemini action handler");
}

fs.writeFileSync(filePath, code, 'utf8');
console.log("Successfully wrote updated web/dist/app/koda-render.js");
