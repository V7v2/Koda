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

        # Count existing assistant response elements before typing
        initial_count = await page.evaluate("""
            () => {
                const ps = Array.from(document.querySelectorAll('main p, main pre')).filter(p => !p.closest('.ProseMirror, .placeholder'));
                return ps.length;
            }
        """)

        # Locate prompt editor (ProseMirror)
        editor_loc = page.locator('div.ProseMirror, [contenteditable="true"]').first
        try:
            await editor_loc.wait_for(state="visible", timeout=8000)
        except Exception:
            await page.goto("https://chatgpt.com", wait_until="domcontentloaded")
            await asyncio.sleep(2)
            editor_loc = page.locator('div.ProseMirror, [contenteditable="true"]').first
            await editor_loc.wait_for(state="visible", timeout=10000)

        # Focus editor and type prompt
        await editor_loc.click()
        await asyncio.sleep(0.15)
        await page.keyboard.type(prompt)
        await asyncio.sleep(0.2)

        # Click send or press Enter
        send_btn = page.locator('button[aria-label="Send prompt"], button[aria-label="Send"], button[data-testid="send-button"]').first
        if await send_btn.count() > 0 and await send_btn.is_enabled():
            await send_btn.click()
        else:
            await page.keyboard.press("Enter")

        print(f"[*] Prompt submitted to ChatGPT: {prompt[:40]}...", flush=True)

        # Allow URL transition / navigation to settle
        await asyncio.sleep(0.6)

        # Stream assistant response in real-time
        last_length = 0
        idle_ticks = 0
        max_wait_ticks = 300  # ~45 seconds max
        saw_generation_start = False

        for _ in range(max_wait_ticks):
            await asyncio.sleep(0.15)
            
            try:
                res = await page.evaluate("""
                    (initCount) => {
                        const stopBtn = !!document.querySelector('button[data-testid="stop-button"], button[aria-label*="Stop"]');
                        const ps = Array.from(document.querySelectorAll('main p, main pre')).filter(p => !p.closest('.ProseMirror, .placeholder'));
                        const count = ps.length;
                        
                        let text = "";
                        if (count > initCount) {
                            const newPs = ps.slice(initCount);
                            text = newPs.map(p => p.innerText.trim()).filter(Boolean).join("\\n\\n");
                        }
                        return { stopBtn, text: text.trim(), count };
                    }
                """, initial_count)
            except Exception:
                # Execution context may temporarily be recycling during navigation
                continue

            current_text = res.get("text", "")
            has_stop_btn = res.get("stopBtn", False)
            current_count = res.get("count", 0)

            if has_stop_btn or current_count > initial_count or len(current_text) > 0:
                saw_generation_start = True

            if len(current_text) > last_length:
                delta = current_text[last_length:]
                last_length = len(current_text)
                delta_callback(delta)
                idle_ticks = 0
            else:
                idle_ticks += 1

            # Once generation started, stop button is gone, and no new characters for ~0.9s -> done
            if saw_generation_start and not has_stop_btn and last_length > 0 and idle_ticks > 6:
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
