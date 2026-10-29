const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'web', 'dist', 'app', 'koda-render.js');
let code = fs.readFileSync(filePath, 'utf8');

const targetStr = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--s-2);font-size:11px;">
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
        </div>`;

const newStr = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--s-2);font-size:11px;">
          <div style="padding:6px 10px;background:var(--bg-1);border:1px solid var(--line-1);border-radius:var(--r-1);">
            <strong style="color:var(--tx-1);">Google Gemini</strong> <span class="chip chip--live" style="font-size:9px;">Free Tier Available</span>
            <div style="color:var(--tx-3);margin-top:2px;">Get a 100% free API key at <code>aistudio.google.com</code> (15 RPM, no card required).</div>
          </div>
          <div style="padding:6px 10px;background:var(--bg-1);border:1px solid var(--line-1);border-radius:var(--r-1);">
            <strong style="color:var(--tx-1);">Meta AI / Llama 3</strong> <span class="chip chip--live" style="font-size:9px;">Free Tier Available</span>
            <div style="color:var(--tx-3);margin-top:2px;">Llama 3.3 70B &amp; 3.1 8B via Groq free tier (30 RPM, 14.4k RPD, no card needed).</div>
          </div>
          <div style="padding:6px 10px;background:var(--bg-1);border:1px solid var(--line-1);border-radius:var(--r-1);">
            <strong style="color:var(--tx-1);">Mistral AI</strong> <span class="chip chip--live" style="font-size:9px;">Live SSE Adapter</span>
            <div style="color:var(--tx-3);margin-top:2px;">Mistral Large &amp; Codestral via <code>console.mistral.ai</code> API key.</div>
          </div>
          <div style="padding:6px 10px;background:var(--bg-1);border:1px solid var(--line-1);border-radius:var(--r-1);">
            <strong style="color:var(--tx-1);">OpenAI / Claude / DeepSeek</strong> <span class="chip chip--idle" style="font-size:9px;">Developer API</span>
            <div style="color:var(--tx-3);margin-top:2px;">GPT-4o, Claude 3.5, and DeepSeek R1/V3 via respective developer consoles.</div>
          </div>
        </div>

        <div style="margin-top:var(--s-3);padding:var(--s-2) var(--s-3);background:var(--bg-1);border:1px solid rgba(59,130,246,0.3);border-radius:var(--r-1);display:flex;align-items:center;justify-content:space-between;gap:var(--s-3);">
          <div style="font-size:11px;color:var(--tx-2);text-align:left;">
            <strong style="color:var(--blue-400);">⚡ Model Context Protocol (MCP 2024-11-05) Server Active:</strong>
            Connect Claude Desktop, Cursor, or Gemini CLI to Koda workspace tools &amp; memory.
          </div>
          <code style="font-size:10px;color:var(--amber-400);white-space:nowrap;background:var(--bg-0);padding:2px 6px;border-radius:3px;">koda.exe -mcp</code>
        </div>`;

if (code.includes(targetStr)) {
  code = code.replace(targetStr, newStr);
  console.log("Updated ecosystem grid and added MCP badge in Welcome Hub");
  fs.writeFileSync(filePath, code, 'utf8');
} else {
  console.warn("Target string not found in koda-render.js");
}
