#!/usr/bin/env python3
"""
Koda Perplexity AI Browser Bridge Server
Bridges Koda directly to your active Perplexity AI browser session using your local Chrome profile.
Exposes an OpenAI-compatible /v1/chat/completions endpoint with Server-Sent Events (SSE).
Zero API keys required.
"""

import os
import sys
import json
import time
import asyncio
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import threading
from urllib.parse import urlparse

# Ensure unbuffered UTF-8 output
sys.stdout.reconfigure(line_buffering=True, encoding="utf-8")
sys.stderr.reconfigure(line_buffering=True, encoding="utf-8")

# Ensure playwright is available
try:
    from playwright.async_api import async_playwright
except ImportError:
    print("Playwright is required. Run: python -m pip install playwright", flush=True)
    sys.exit(1)

PROFILE_DIR = Path.home() / ".koda" / "perplexity_profile"
PROFILE_DIR.mkdir(parents=True, exist_ok=True)

HOST = "127.0.0.1"
PORT = 8423

class BridgeState:
    def __init__(self):
        self.playwright = None
        self.context = None
        self.page = None
        self.is_ready = False
        self.is_generating = False
        self.loop = None

state = BridgeState()

async def get_or_create_chat_page():
    """Finds the active Perplexity tab or navigates to perplexity.ai."""
    if not state.context:
        await init_browser(headless=False)
        
    pages = [p for p in state.context.pages if not p.is_closed()]
    chat_page = None
    for p in pages:
        if "perplexity.ai" in p.url:
            chat_page = p
            break
            
    if not chat_page:
        chat_page = pages[0] if pages else await state.context.new_page()
        try:
            print("[*] Navigating to https://www.perplexity.ai ...", flush=True)
            await chat_page.goto("https://www.perplexity.ai", wait_until="domcontentloaded", timeout=30000)
        except Exception as e:
            print(f"[!] Warning during navigation: {e}", flush=True)
            
    state.page = chat_page
    return chat_page

async def init_browser(headless=False):
    """Initializes persistent Chrome browser context for Perplexity with anti-bot evasion."""
    if state.page and not state.page.is_closed():
        return state.page

    print(f"[*] Launching Chrome with profile at: {PROFILE_DIR}", flush=True)
    state.playwright = await async_playwright().start()
    
    # Launch persistent Chrome without automation banner
    state.context = await state.playwright.chromium.launch_persistent_context(
        user_data_dir=str(PROFILE_DIR),
        channel="chrome",
        headless=headless,
        ignore_default_args=["--enable-automation"],
        args=[
            "--disable-blink-features=AutomationControlled",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-infobars",
            "--disable-background-timer-throttling",
            "--disable-backgrounding-occluded-windows",
            "--disable-renderer-backgrounding",
            "--start-maximized"
        ]
    )
    
    # Mask navigator.webdriver
    await state.context.add_init_script("""
        Object.defineProperty(navigator, 'webdriver', {
            get: () => undefined,
        });
    """)
    
    chat_page = await get_or_create_chat_page()
    state.is_ready = True
    print("[+] Perplexity Bridge ready! Connected to Perplexity AI browser session.", flush=True)
    return chat_page

async def ask_perplexity(prompt, is_new_chat, delta_callback):
    """Sends prompt into Perplexity and streams responses back via delta_callback in real-time."""
    page = await get_or_create_chat_page()
    state.is_generating = True

    try:
        if "perplexity.ai" not in page.url:
            await page.goto("https://www.perplexity.ai", wait_until="domcontentloaded")
            await asyncio.sleep(2)

        # 1. Stop any lingering generation
        try:
            stop_btn = page.locator('button[aria-label*="Stop"], button:has-text("Stop")').first
            if await stop_btn.count() > 0 and await stop_btn.is_visible():
                await stop_btn.click(force=True)
                await asyncio.sleep(0.4)
        except Exception:
            pass

        # 2. Dismiss any cookie/login banners if present
        try:
            for dismiss_sel in ['button:has-text("Accept all")', 'button:has-text("Accept")', 'button[aria-label="Close"]', 'button:has-text("Dismiss")']:
                btn = page.locator(dismiss_sel).first
                if await btn.count() > 0 and await btn.is_visible():
                    await btn.click(force=True)
                    await asyncio.sleep(0.1)
        except Exception:
            pass

        # 3. Snapshot initial assistant state
        init_state = await page.evaluate("""() => {
            const proseBlocks = Array.from(document.querySelectorAll('.prose, [class*="prose"]'))
                .filter(el => !el.closest('.composer-editable, [contenteditable="true"]'));
            
            let lastText = '';
            if (proseBlocks.length > 0) {
                const last = proseBlocks[proseBlocks.length - 1];
                const clone = last.cloneNode(true);
                clone.querySelectorAll('button, svg, .citation-nbsp, [data-pplx-citation]').forEach(b => b.remove());
                lastText = (clone.textContent || '').trim();
            }

            return {
                count: proseBlocks.length,
                lastText: lastText
            };
        }""")
        initial_count = init_state.get("count", 0)
        initial_last_text = init_state.get("lastText", "")

        # 4. Locate prompt editor (Perplexity uses div.composer-editable or [contenteditable="true"] or textarea)
        editor_loc = page.locator('div.composer-editable, [contenteditable="true"], textarea').first
        try:
            await editor_loc.wait_for(state="visible", timeout=8000)
        except Exception:
            await page.goto("https://www.perplexity.ai", wait_until="domcontentloaded")
            await asyncio.sleep(2)
            editor_loc = page.locator('div.composer-editable, [contenteditable="true"], textarea').first
            await editor_loc.wait_for(state="visible", timeout=10000)

        # 5. Type prompt cleanly
        await editor_loc.click()
        await asyncio.sleep(0.15)
        await page.keyboard.press("Control+A")
        await page.keyboard.press("Backspace")
        await asyncio.sleep(0.1)
        await page.keyboard.type(prompt)
        await asyncio.sleep(0.3)

        # 6. Click Submit button or press Enter
        submit_btn = page.locator('button[aria-label="Submit"], button[aria-label*="Submit"]').first
        if await submit_btn.count() > 0 and await submit_btn.is_enabled():
            try:
                await submit_btn.click(force=True, timeout=2000)
            except Exception:
                await page.keyboard.press("Enter")
        else:
            await page.keyboard.press("Enter")

        print(f"[*] Prompt submitted to Perplexity: {prompt[:40]}...", flush=True)

        # 7. Stream response in real-time
        last_length = 0
        idle_ticks = 0
        max_wait_ticks = 300  # ~60s
        saw_generation_start = False

        for tick in range(max_wait_ticks):
            await asyncio.sleep(0.2)

            # Re-press submit if editor still has text after 2s
            if tick == 10 and not saw_generation_start:
                has_text = await page.evaluate("""() => {
                    const el = document.querySelector('div.composer-editable, [contenteditable="true"], textarea');
                    return el ? (el.innerText || el.textContent || '').trim().length > 0 : false;
                }""")
                if has_text:
                    sub = page.locator('button[aria-label="Submit"]').first
                    if await sub.count() > 0 and await sub.is_enabled():
                        await sub.click(force=True)
                    else:
                        await page.keyboard.press("Enter")

            try:
                res = await page.evaluate("""(args) => {
                    const initCount = args.initCount;
                    const initLastText = args.initLastText;
                    
                    let stopBtn = !!document.querySelector('button[aria-label*="Stop" i], button[aria-label*="stop" i]');
                    if (!stopBtn) {
                        const buttons = Array.from(document.querySelectorAll('button'));
                        stopBtn = buttons.some(b => (b.innerText || b.textContent || '').includes('Stop'));
                    }
                    
                    const proseBlocks = Array.from(document.querySelectorAll('.prose, [class*="prose"]'))
                        .filter(el => !el.closest('.composer-editable, [contenteditable="true"]'));
                    
                    let text = "";
                    const count = proseBlocks.length;

                    if (count > 0) {
                        const lastBlock = proseBlocks[proseBlocks.length - 1];
                        const clone = lastBlock.cloneNode(true);
                        clone.querySelectorAll('button, svg, .citation-nbsp, [data-pplx-citation], [class*="citation"]').forEach(el => el.remove());
                        const extracted = (clone.textContent || clone.innerText || '').trim();
                        
                        if (count > initCount || (extracted && extracted !== initLastText)) {
                            text = extracted;
                        }
                    }

                    return { stopBtn, text: text.trim(), count };
                }""", {"initCount": initial_count, "initLastText": initial_last_text})
            except Exception:
                continue

            current_text = res.get("text", "")
            has_stop_btn = res.get("stopBtn", False)

            if has_stop_btn or (len(current_text) > 0 and current_text != initial_last_text):
                saw_generation_start = True

            if len(current_text) > last_length:
                delta = current_text[last_length:]
                last_length = len(current_text)
                delta_callback(delta)
                idle_ticks = 0
            else:
                idle_ticks += 1

            # Complete when:
            # 1. Stop button is gone and idle for ~3.2s after generation started
            # 2. OR idle for ~7s overall
            if saw_generation_start and last_length > 0:
                if not has_stop_btn and idle_ticks > 16:
                    break
                if idle_ticks > 35:
                    break

        print(f"[+] Finished response stream from Perplexity ({last_length} chars).", flush=True)

    except Exception as err:
        print(f"[!] Error during Perplexity streaming: {err}", flush=True)
        delta_callback(f"\n[Bridge Notice: {str(err)}]")
    finally:
        state.is_generating = False

class HTTPHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        if "OPTIONS" not in args[0]:
            print(f"[{time.strftime('%H:%M:%S')}] {args[0]}", flush=True)

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/" or path == "/health":
            curr_url = ""
            if state.page and not state.page.is_closed():
                curr_url = state.page.url
                
            body = json.dumps({
                "ok": True,
                "status": "ready" if state.is_ready else "initializing",
                "authenticated": True,
                "provider": "perplexity",
                "models": ["sonar", "sonar-pro"],
                "url": curr_url,
                "profile": str(PROFILE_DIR),
                "timestamp": int(time.time())
            }).encode("utf-8")
            
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif path == "/new" or path == "/reset":
            if state.loop and state.page:
                async def _reset():
                    try:
                        await state.page.goto("https://www.perplexity.ai", wait_until="domcontentloaded")
                    except Exception as e:
                        print(f"[!] Error in /new handler: {e}", flush=True)
                asyncio.run_coroutine_threadsafe(_reset(), state.loop)
            body = b'{"status": "new_chat_started"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/v1/chat/completions":
            content_len = int(self.headers.get("Content-Length", 0))
            body = self.rfile.read(content_len).decode("utf-8")
            
            try:
                data = json.loads(body)
            except Exception:
                data = {}

            messages = data.get("messages", [])
            prompt = ""
            for m in reversed(messages):
                if m.get("role") == "user":
                    prompt = m.get("content", "")
                    break

            if not prompt:
                prompt = data.get("prompt", "")

            is_new_chat = len(messages) <= 1
            model_id = data.get("model", "sonar")

            # Start SSE response
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache, no-transform")
            self.send_header("Connection", "close")
            self.send_header("X-Accel-Buffering", "no")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.end_headers()

            try:
                self.wfile.write(b": ping\n\n")
                self.wfile.flush()
            except Exception:
                pass

            stream_id = f"chatcmpl-pplx-bridge-{int(time.time())}"

            def on_delta(chunk):
                payload = {
                    "id": stream_id,
                    "object": "chat.completion.chunk",
                    "created": int(time.time()),
                    "model": model_id,
                    "choices": [
                        {
                            "index": 0,
                            "delta": {"content": chunk},
                            "finish_reason": None
                        }
                    ]
                }
                msg = f"data: {json.dumps(payload)}\n\n".encode("utf-8")
                try:
                    self.wfile.write(msg)
                    self.wfile.flush()
                except Exception:
                    pass

            if state.loop:
                future = asyncio.run_coroutine_threadsafe(ask_perplexity(prompt, is_new_chat, on_delta), state.loop)
                try:
                    future.result(timeout=180)
                except Exception as e:
                    print(f"[!] Future error: {e}", flush=True)

            try:
                self.wfile.write(b"data: [DONE]\n\n")
                self.wfile.flush()
            except Exception:
                pass
            self.close_connection = True
        else:
            self.send_response(404)
            self.send_header("Content-Length", "0")
            self.end_headers()

def run_browser_loop():
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    state.loop = loop
    loop.run_until_complete(init_browser(headless=False))
    loop.run_forever()

def main():
    print("=" * 60)
    print(" KODA PERPLEXITY AI LOCAL BROWSER BRIDGE")
    print(f" Server Port: http://{HOST}:{PORT}")
    print(f" Profile Dir: {PROFILE_DIR}")
    print("=" * 60)

    # Start browser loop in separate thread
    b_thread = threading.Thread(target=run_browser_loop, daemon=True)
    b_thread.start()

    server = ThreadingHTTPServer((HOST, PORT), HTTPHandler)
    print(f"[*] Bridge HTTP server listening on http://{HOST}:{PORT}", flush=True)
    
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Perplexity bridge server...", flush=True)
        server.server_close()

if __name__ == "__main__":
    main()
