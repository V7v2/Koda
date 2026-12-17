"""Minimal Incident Intelligence Web Console (OrderFlow + Hindsight + Airouter)."""

import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any, Dict

from hindsight_client import Hindsight

from orderflow_sim.agent_runner import AgentRunner, RunnerConfig
from orderflow_sim.memory import HindsightAdapter
from orderflow_sim.simulator import OrderFlowSimulator
from orderflow_sim.smoke_test import AirouterLLMClient, _load_dotenv

HTML_PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>Incident Intelligence — OrderFlow + Hindsight</title>
<style>
  body { font-family: system-ui, sans-serif; background: #0b0f17; color: #e2e8f0; margin: 0; padding: 24px; }
  .wrap { max-width: 1040px; margin: 0 auto; }
  h1 { font-size: 22px; margin: 0 0 4px; color: #f8fafc; }
  .sub { color: #94a3b8; font-size: 13px; margin-bottom: 20px; }
  .bar { display: flex; gap: 12px; align-items: center; background: #131a26; padding: 14px; border-radius: 8px; border: 1px solid #1e293b; margin-bottom: 18px; }
  select, button { background: #1e293b; color: #f8fafc; border: 1px solid #334155; padding: 8px 12px; border-radius: 6px; font-size: 13px; }
  button { background: #2563eb; border-color: #3b82f6; cursor: pointer; font-weight: 600; }
  button:disabled { opacity: 0.5; cursor: wait; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .card { background: #131a26; border: 1px solid #1e293b; border-radius: 8px; padding: 14px; }
  .card h2 { font-size: 14px; text-transform: uppercase; letter-spacing: .05em; color: #94a3b8; margin: 0 0 10px; }
  pre { background: #0b0f17; padding: 10px; border-radius: 6px; overflow-x: auto; font-size: 12px; color: #cbd5e1; white-space: pre-wrap; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 600; }
  .ok { background: #064e3b; color: #6ee7b7; }
  .err { background: #7f1d1d; color: #fca5a5; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Incident Intelligence Console</h1>
  <div class="sub">OrderFlow Simulator &bull; Evidence-First Agent &bull; Hindsight Cloud Memory &bull; Airouter (openai/gpt-oss-120b)</div>
  <div class="bar">
    <label>Scenario:
      <select id="scenario">
        <option value="F1">F1 — Worker Memory Growth</option>
        <option value="F2">F2 — DB Pool Exhaustion</option>
        <option value="F3">F3 — Cache Stampede</option>
        <option value="F4">F4 — Queue Backlog</option>
      </select>
    </label>
    <label>Version:
      <select id="version">
        <option value="v2.15">v2.15</option>
        <option value="v2.14">v2.14</option>
      </select>
    </label>
    <button id="runBtn" onclick="runIncident()">Run Investigation</button>
    <span id="status" class="sub" style="margin:0;">Ready</span>
  </div>
  <div class="grid">
    <div class="card"><h2>1. Investigation Timeline</h2><pre id="timeline">Click "Run Investigation" to start.</pre></div>
    <div class="card"><h2>2. Hindsight Memory Evidence</h2><pre id="memory">—</pre></div>
    <div class="card"><h2>3. Fix &amp; Verification Outcome</h2><pre id="outcome">—</pre></div>
    <div class="card"><h2>4. Run Telemetry</h2><pre id="telemetry">—</pre></div>
  </div>
</div>
<script>
async function runIncident() {
  const btn = document.getElementById('runBtn');
  const st = document.getElementById('status');
  btn.disabled = true; st.textContent = 'Running live investigation...';
  try {
    const res = await fetch('/api/run', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        scenario: document.getElementById('scenario').value,
        version: document.getElementById('version').value
      })
    });
    const d = await res.json();
    document.getElementById('timeline').textContent = JSON.stringify(d.tool_calls, null, 2);
    document.getElementById('memory').textContent = d.recalled_items.length ? d.recalled_items.join('\\n\\n') : '(No prior Hindsight memories for this bank yet)';
    document.getElementById('outcome').textContent = JSON.stringify(d.fix_attempts, null, 2);
    document.getElementById('telemetry').textContent = JSON.stringify({
      resolved: d.resolved, attempts: d.attempts, investigation_calls: d.investigation_calls,
      tokens: d.total_tokens, runtime_sec: d.runtime_sec, error: d.error || 'none'
    }, null, 2);
    st.innerHTML = d.resolved ? '<span class="badge ok">RESOLVED</span>' : '<span class="badge err">UNRESOLVED</span>';
  } catch (e) {
    st.textContent = 'Error: ' + e;
  } finally {
    btn.disabled = false;
  }
}
</script>
</body>
</html>
"""


class ConsoleHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        if self.path == "/":
            body = HTML_PAGE.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif self.path == "/health":
            self._send_json(200, {"status": "ok"})
        else:
            self.send_error(404)

    def do_POST(self) -> None:
        if self.path != "/api/run":
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length", "0"))
        payload = json.loads(self.rfile.read(length) or b"{}")
        scenario = str(payload.get("scenario", "F1"))
        version = str(payload.get("version", "v2.15"))

        root = Path(__file__).resolve().parent.parent
        _load_dotenv(root / "hindsight_poc" / ".env")
        airouter_key = os.environ.get("AIROUTER_API_KEY", "")
        hs_key = os.environ.get("HINDSIGHT_API_KEY", "")
        if not airouter_key or not hs_key:
            self._send_json(500, {"error": "Missing AIROUTER_API_KEY or HINDSIGHT_API_KEY"})
            return

        sim = OrderFlowSimulator()
        snap = sim.create_incident(f"DEMO-{scenario}-{version}", scenario, version, seed=777)
        hs_client = Hindsight(base_url="https://api.hindsight.vectorize.io", api_key=hs_key)
        mem = HindsightAdapter("demo", 777, use_reflect=False, client=hs_client)
        trace = AgentRunner(RunnerConfig(), AirouterLLMClient(airouter_key)).run_incident(
            run_id=f"demo-{scenario}-{version}",
            arm="C",
            seed=777,
            simulator=sim,
            snapshot=snap,
            memory=mem,
            incident_index=1,
        )
        self._send_json(200, trace.__dict__)

    def _send_json(self, code: int, data: Dict[str, Any]) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main() -> None:
    port = int(os.environ.get("PORT", "8787"))
    server = HTTPServer(("127.0.0.1", port), ConsoleHandler)
    print(f"Incident Intelligence Console running at http://127.0.0.1:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
