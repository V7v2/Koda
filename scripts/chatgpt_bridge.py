#!/usr/bin/env python3
"""
Koda ChatGPT Browser Bridge Server
Bridges Koda directly to your active ChatGPT browser session using your local Chrome profile.
Exposes an OpenAI-compatible /v1/chat/completions endpoint with Server-Sent Events (SSE).
"""

import os
import sys
import json
import time
import asyncio
from pathlib import Path
from http.server import HTTPServer, BaseHTTPRequestHandler
import threading
from urllib.parse import urlparse

# Ensure playwright is available
try:
    from playwright.async_api import async_playwright
except ImportError:
    print("Playwright is required. Run: python -m pip install playwright")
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

async def init_browser(headless=False):
    """Initializes persistent Chrome browser context for ChatGPT."""
    if state.page and not state.page.is_closed():
        return state.page

    print(f"[*] Launching Chrome with profile at: {PROFILE_DIR}")
    state.playwright = await async_playwright().start()
    state.context = await state.playwright.chromium.launch_persistent_context(
        user_data_dir=str(PROFILE_DIR),
        channel="chrome",
        headless=headless,
        args=[
            "--disable-blink-features=AutomationControlled",
            "--no-first-run",
            "--no-default-browser-check",
        ]
    )
    
    pages = state.context.pages
    page = pages[0] if pages else await state.context.new_page()
    state.page = page

    # Navigate to ChatGPT
    print("[*] Opening https://chatgpt.com ...")
    try:
        await page.goto("https://chatgpt.com", wait_until="domcontentloaded", timeout=30000)
    except Exception as e:
        print(f"[!] Warning during navigation: {e}")

    state.is_ready = True
    print("[+] ChatGPT Bridge ready! Log in if needed in the opened window.")
    return page

async def ask_chatgpt(prompt, delta_callback):
    """Sends prompt into ChatGPT and streams responses back via delta_callback."""
    if not state.page or state.page.is_closed():
        await init_browser(headless=False)

    page = state.page
    state.is_generating = True

    try:
        # Check if on chatgpt.com
        if "chatgpt.com" not in page.url:
            await page.goto("https://chatgpt.com", wait_until="domcontentloaded")
            await asyncio.sleep(2)

        # Locate prompt textarea
        # ChatGPT uses #prompt-textarea (contenteditable div or textarea)
        input_selector = '#prompt-textarea, textarea[placeholder*="Message"], div[contenteditable="true"]'
        try:
            await page.wait_for_selector(input_selector, timeout=8000)
        except Exception:
            # Fallback retry navigation
            await page.goto("https://chatgpt.com", wait_until="domcontentloaded")
            await page.wait_for_selector(input_selector, timeout=10000)

        # Fill prompt
        elem = await page.query_selector(input_selector)
        if not elem:
            raise RuntimeError("Could not find ChatGPT input box.")

        await elem.click()
        # Set text cleanly
        await page.evaluate(f"""
            const el = document.querySelector('{input_selector}');
            if (el) {{
                if (el.tagName.toLowerCase() === 'textarea') {{
                    el.value = {json.dumps(prompt)};
                }} else {{
                    el.innerText = {json.dumps(prompt)};
                }}
                el.dispatchEvent(new Event('input', {{ bubbles: true }}));
            }}
        """)
        await asyncio.sleep(0.3)

        # Send message (click send button or press Enter)
        send_btn_selector = 'button[data-testid="send-button"], button[aria-label="Send prompt"]'
        send_btn = await page.query_selector(send_btn_selector)
        if send_btn and await send_btn.is_enabled():
            await send_btn.click()
        else:
            await elem.press("Enter")

        print(f"[*] Prompt submitted to ChatGPT: {prompt[:40]}...")

        # Wait for assistant response to begin streaming
        await asyncio.sleep(1.0)
        
        last_length = 0
        idle_ticks = 0
        max_wait = 180  # 3 minutes max

        for _ in range(max_wait * 5):
            # Check if still generating (stop button exists)
            stop_btn = await page.query_selector('button[data-testid="stop-button"], button[aria-label="Stop streaming"]')
            
            # Extract latest assistant turn text
            current_text = await page.evaluate("""
                () => {
                    const turns = document.querySelectorAll('[data-message-author-role="assistant"], article:has([data-message-author-role="assistant"])');
                    if (turns.length > 0) {
                        const last = turns[turns.length - 1];
                        const content = last.querySelector('.markdown') || last;
                        return content.innerText || '';
                    }
                    const articles = document.querySelectorAll('article');
                    if (articles.length > 0) {
                        const last = articles[articles.length - 1];
                        return last.innerText || '';
                    }
                    return '';
                }
            """)

            if len(current_text) > last_length:
                delta = current_text[last_length:]
                last_length = len(current_text)
                delta_callback(delta)
                idle_ticks = 0
            else:
                idle_ticks += 1

            # If stop button is gone and we have content and idle for > 1.5s, generation is complete
            if not stop_btn and last_length > 0 and idle_ticks > 8:
                break

            await asyncio.sleep(0.2)

        print("[+] Finished response stream from ChatGPT.")

    except Exception as err:
        print(f"[!] Error during ChatGPT streaming: {err}")
        delta_callback(f"\n[Bridge Notice: {str(err)}]")
    finally:
        state.is_generating = False

class HTTPHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Concise logging
        if "OPTIONS" not in args[0]:
            print(f"[{time.strftime('%H:%M:%S')}] {args[0]}")

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/" or path == "/health":
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            resp = {
                "ok": True,
                "status": "ready" if state.is_ready else "initializing",
                "profile": str(PROFILE_DIR),
                "generating": state.is_generating
            }
            self.wfile.write(json.dumps(resp).encode())
        elif path == "/open":
            # Bring window to front
            if state.loop and state.page:
                asyncio.run_coroutine_threadsafe(state.page.bring_to_front(), state.loop)
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(b'{"status": "opened"}')
        else:
            self.send_response(404)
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
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "keep-alive")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()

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
                # Wait for completion
                try:
                    future.result(timeout=180)
                except Exception as e:
                    print(f"[!] Future error: {e}")

            # Send done
            try:
                self.wfile.write(b"data: [DONE]\n\n")
                self.wfile.flush()
            except Exception:
                pass
        else:
            self.send_response(404)
            self.end_headers()

def run_browser_loop():
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    state.loop = loop
    loop.run_until_complete(init_browser(headless=False))
    loop.run_forever()

def main():
    print("=" * 60)
    print(" KODA CHATGPT LOCAL BROWSER BRIDGE")
    print(f" Server Port: http://{HOST}:{PORT}")
    print(f" Profile Dir: {PROFILE_DIR}")
    print("=" * 60)

    # Launch browser thread
    t = threading.Thread(target=run_browser_loop, daemon=True)
    t.start()

    # Launch HTTP server
    server = HTTPServer((HOST, PORT), HTTPHandler)
    print(f"[*] Bridge HTTP server listening on http://{HOST}:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[*] Stopping bridge...")
        server.server_close()

if __name__ == "__main__":
    main()
