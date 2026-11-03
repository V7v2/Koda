#!/usr/bin/env python3
"""
Koda ChatGPT Browser Bridge Server
Bridges Koda directly to your active ChatGPT browser session using your local Chrome profile.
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

# Ensure unbuffered output
sys.stdout.reconfigure(line_buffering=True)
sys.stderr.reconfigure(line_buffering=True)

# Ensure playwright is available
try:
    from playwright.async_api import async_playwright
except ImportError:
    print("Playwright is required. Run: python -m pip install playwright", flush=True)
    sys.exit(1)

PROFILE_DIR = Path.home() / ".koda" / "chatgpt_profile"
PROFILE_DIR.mkdir(parents=True, exist_ok=True)

HOST = "127.0.0.1"
PORT = 8420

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
    """Finds the active ChatGPT tab or navigates to chatgpt.com."""
    if not state.context:
        await init_browser(headless=False)
        
    pages = [p for p in state.context.pages if not p.is_closed()]
    chat_page = None
    for p in pages:
        if "chatgpt.com" in p.url:
            chat_page = p
            break
            
    if not chat_page:
        chat_page = pages[0] if pages else await state.context.new_page()
        try:
            print("[*] Navigating to https://chatgpt.com ...", flush=True)
            await chat_page.goto("https://chatgpt.com", wait_until="domcontentloaded", timeout=30000)
        except Exception as e:
            print(f"[!] Warning during navigation: {e}", flush=True)
            
    state.page = chat_page
    return chat_page

async def init_browser(headless=False):
    """Initializes persistent Chrome browser context for ChatGPT with anti-bot evasion."""
    if state.page and not state.page.is_closed():
        return state.page

    print(f"[*] Launching Chrome with profile at: {PROFILE_DIR}", flush=True)
    state.playwright = await async_playwright().start()
    
    # Launch persistent Chrome without the automated test banner to evade Cloudflare Turnstile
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
    print("[+] ChatGPT Bridge ready! Connected to ChatGPT browser session.", flush=True)
    return chat_page

async def ask_chatgpt(prompt, delta_callback):
    """Sends prompt into ChatGPT and streams responses back via delta_callback in real-time."""
    page = await get_or_create_chat_page()
    state.is_generating = True

    try:
        if "chatgpt.com" not in page.url:
            await page.goto("https://chatgpt.com", wait_until="domcontentloaded")
            await asyncio.sleep(2)

        # 1. Stop any lingering generation
        try:
            stop_loc = page.locator('button[data-testid="stop-button"], button[aria-label*="Stop"]').first
            if await stop_loc.count() > 0 and await stop_loc.is_visible():
                await stop_loc.click(force=True)
                await asyncio.sleep(0.4)
        except Exception:
            pass

        # 2. Dismiss any survey / feedback / cookie overlays
        try:
            for dismiss_sel in ['button:has-text("Stay logged out")', 'button:has-text("Accept all")', 'button[aria-label="Close"]', 'button:has-text("Dismiss")']:
                btn = page.locator(dismiss_sel).first
                if await btn.count() > 0 and await btn.is_visible():
                    await btn.click(force=True)
                    await asyncio.sleep(0.1)
        except Exception:
            pass

        # Check for Cloudflare Turnstile challenge
        try:
            cf_present = await page.evaluate("""() => {
                return !!document.querySelector('input[name="cf-turnstile-response"], #challenge-stage');
            }""")
            if cf_present:
                try:
                    cf_frame = page.frame_locator('iframe[src*="cloudflare"], iframe[src*="turnstile"]').first
                    cf_box = cf_frame.locator('input[type="checkbox"], .ctp-checkbox-label, #challenge-stage').first
                    if await cf_box.count() > 0:
                        await cf_box.click(force=True)
                        await asyncio.sleep(2)
                except Exception:
                    pass

                still_blocked = await page.evaluate("""() => !!document.querySelector('input[name="cf-turnstile-response"], #challenge-stage')""")
                if still_blocked:
                    notice = (
                        "> 🛡️ **Cloudflare Verification Required on ChatGPT**\n>\n"
                        "> ChatGPT displayed a Cloudflare 'Verify you are human' challenge in your open Chrome window.\n"
                        "> Please switch to the open Chrome browser window and click the checkbox to complete verification, then try again!"
                    )
                    delta_callback(notice)
                    return
        except Exception:
            pass

        # 3. Snapshot initial assistant state
        init_state = await page.evaluate("""() => {
            const h4s = Array.from(document.querySelectorAll('h4')).filter(h => (h.textContent || '').includes('ChatGPT said'));
            let blocks = h4s.map(h => h.parentElement).filter(Boolean);

            if (blocks.length === 0) {
                blocks = Array.from(document.querySelectorAll('[data-message-author-role="assistant"], .agent-turn, main .markdown, article:not(:has([data-message-author-role="user"]))'))
                    .filter(el => !el.closest('.ProseMirror, [contenteditable="true"]'));
            }

            let lastText = '';
            if (blocks.length > 0) {
                const last = blocks[blocks.length - 1];
                const clone = last.cloneNode(true);
                clone.querySelectorAll('h4, button, svg, .sr-only').forEach(el => el.remove());
                lastText = (clone.textContent || '').trim();
            }

            return {
                count: blocks.length,
                lastText: lastText
            };
        }""")
        initial_count = init_state.get("count", 0)
        initial_last_text = init_state.get("lastText", "")

        # 4. Locate prompt editor
        editor_loc = page.locator('#prompt-textarea, div.ProseMirror, [contenteditable="true"]').first
        try:
            await editor_loc.wait_for(state="visible", timeout=8000)
        except Exception:
            await page.goto("https://chatgpt.com", wait_until="domcontentloaded")
            await asyncio.sleep(2)
            editor_loc = page.locator('#prompt-textarea, div.ProseMirror, [contenteditable="true"]').first
            await editor_loc.wait_for(state="visible", timeout=10000)

        # 5. Type prompt
        await editor_loc.click()
        await asyncio.sleep(0.15)
        await page.keyboard.press("Control+A")
        await page.keyboard.press("Backspace")
        await asyncio.sleep(0.1)
        await page.keyboard.type(prompt)
        await asyncio.sleep(0.3)

        # 6. Click send button or press Enter
        send_btn = page.locator('button[aria-label="Send"], button[aria-label="Send prompt"], button[data-testid="send-button"]').first
        if await send_btn.count() > 0 and await send_btn.is_enabled():
            try:
                await send_btn.click(force=True, timeout=2000)
            except Exception:
                await page.keyboard.press("Enter")
        else:
            await page.keyboard.press("Enter")

        print(f"[*] Prompt submitted to ChatGPT: {prompt[:40]}...", flush=True)

        # 7. Stream response in real-time
        last_length = 0
        idle_ticks = 0
        max_wait_ticks = 300  # ~45s
        saw_generation_start = False

        for tick in range(max_wait_ticks):
            await asyncio.sleep(0.15)

            # Re-press enter if editor still has text after 1.5s
            if tick == 10 and not saw_generation_start:
                has_text = await page.evaluate("""() => {
                    const el = document.querySelector('#prompt-textarea, div.ProseMirror');
                    return el ? (el.innerText || '').trim().length > 0 : false;
                }""")
                if has_text:
                    send_btn = page.locator('button[aria-label="Send"], button[aria-label="Send prompt"]').first
                    if await send_btn.count() > 0 and await send_btn.is_enabled():
                        await send_btn.click(force=True)
                    else:
                        await page.keyboard.press("Enter")

            try:
                res = await page.evaluate("""(args) => {
                    const initCount = args.initCount;
                    const initLastText = args.initLastText;
                    const stopBtn = !!document.querySelector('button[data-testid="stop-button"], button[aria-label*="Stop"]');
                    
                    const h4s = Array.from(document.querySelectorAll('h4')).filter(h => (h.textContent || '').includes('ChatGPT said'));
                    let blocks = h4s.map(h => h.parentElement).filter(Boolean);

                    if (blocks.length === 0) {
                        blocks = Array.from(document.querySelectorAll('[data-message-author-role="assistant"], .agent-turn, main .markdown, article:not(:has([data-message-author-role="user"]))'))
                            .filter(el => !el.closest('.ProseMirror, [contenteditable="true"]'));
                    }

                    let text = "";
                    const count = blocks.length;

                    if (count > 0) {
                        const lastBlock = blocks[blocks.length - 1];
                        const clone = lastBlock.cloneNode(true);
                        clone.querySelectorAll('h4, button, svg, .sr-only').forEach(el => el.remove());
                        const extracted = (clone.textContent || '').trim();
                        if (count > initCount || (extracted && extracted !== initLastText)) {
                            text = extracted;
                        }
                    } else if (count === 0) {
                        const ps = Array.from(document.querySelectorAll('main p, main pre')).filter(p => !p.closest('.ProseMirror, .placeholder'));
                        if (ps.length > initCount) {
                            text = ps.slice(initCount).map(p => (p.textContent || '').trim()).filter(Boolean).join('\\n\\n');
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

            if saw_generation_start and last_length > 0:
                if not has_stop_btn and idle_ticks > 8:
                    break
                if idle_ticks > 25:
                    break

        print(f"[+] Finished response stream from ChatGPT ({last_length} chars).", flush=True)

    except Exception as err:
        print(f"[!] Error during ChatGPT streaming: {err}", flush=True)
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
            body = json.dumps({
                "ok": True,
                "status": "ready" if state.is_ready else "initializing",
                "profile": str(PROFILE_DIR),
                "generating": state.is_generating
            }).encode("utf-8")
            
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif path == "/open":
            if state.loop and state.page:
                asyncio.run_coroutine_threadsafe(state.page.bring_to_front(), state.loop)
            body = b'{"status": "opened"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif path == "/debug":
            res = {}
            if state.loop and state.page:
                async def _dbg():
                    try:
                        await state.page.screenshot(path="chatgpt_debug.png")
                        dom_info = await state.page.evaluate("""() => {
                            const all = Array.from(document.querySelectorAll('main *')).filter(el => {
                                return el.children.length === 0 && (el.innerText || '').trim().length > 0;
                            }).slice(0, 20).map(el => ({
                                tag: el.tagName,
                                parent: el.parentElement ? el.parentElement.tagName + '.' + el.parentElement.className : '',
                                text: (el.innerText || '').trim().slice(0, 60)
                            }));
                            return { all };
                        }""")
                        return {
                            "url": state.page.url,
                            "title": await state.page.title(),
                            "dom": dom_info
                        }
                    except Exception as e:
                        return {"error": str(e)}
                try:
                    fut = asyncio.run_coroutine_threadsafe(_dbg(), state.loop)
                    res = fut.result(timeout=10)
                except Exception as e:
                    res = {"error": str(e)}
            else:
                res = {"error": "no page or loop"}
            body = json.dumps(res).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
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

            # Start SSE response
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache, no-transform")
            self.send_header("Connection", "close")
            self.send_header("X-Accel-Buffering", "no")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.end_headers()

            # Initial flush to establish SSE stream immediately
            try:
                self.wfile.write(b": ping\n\n")
                self.wfile.flush()
            except Exception:
                pass

            stream_id = f"chatcmpl-bridge-{int(time.time())}"

            def on_delta(chunk):
                payload = {
                    "id": stream_id,
                    "object": "chat.completion.chunk",
                    "created": int(time.time()),
                    "model": "chatgpt-classic",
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
                future = asyncio.run_coroutine_threadsafe(ask_chatgpt(prompt, on_delta), state.loop)
                try:
                    future.result(timeout=180)
                except Exception as e:
                    print(f"[!] Future error: {e}", flush=True)

            # Send done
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
    print("=" * 60, flush=True)
    print(" KODA CHATGPT LOCAL BROWSER BRIDGE", flush=True)
    print(f" Server Port: http://{HOST}:{PORT}", flush=True)
    print(f" Profile Dir: {PROFILE_DIR}", flush=True)
    print("=" * 60, flush=True)

    # Launch browser thread
    t = threading.Thread(target=run_browser_loop, daemon=True)
    t.start()

    # Launch Threading HTTP server
    server = ThreadingHTTPServer((HOST, PORT), HTTPHandler)
    print(f"[*] Bridge HTTP server listening on http://{HOST}:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[*] Stopping bridge...", flush=True)
        server.server_close()

if __name__ == "__main__":
    main()
