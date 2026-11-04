#!/usr/bin/env python3
"""
Koda Google Gemini Browser Bridge Server
Bridges Koda directly to your active Google Gemini browser session using your local Chrome profile.
Exposes an OpenAI-compatible /v1/chat/completions endpoint with Server-Sent Events (SSE).
Supports Gemini 3.8 Flash, 3.5 Flash-Lite, 3.1 Pro, and 4 Argon.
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

PROFILE_DIR = Path.home() / ".koda" / "gemini_profile"
PROFILE_DIR.mkdir(parents=True, exist_ok=True)

HOST = "127.0.0.1"
PORT = 8422

# Verified Gemini web data-mode-id mappings (stable mode routing)
MODEL_MODE_MAP = {
    "flash-3.8": "8c46e95b1a07cecc",
    "3.8-flash": "8c46e95b1a07cecc",
    "3.5-flash-lite": "8c46e95b1a07cecc",
    "flash-lite": "8c46e95b1a07cecc",
    "3.1-pro": "e6fa609c3fa255c0",
    "pro-3.1": "e6fa609c3fa255c0",
    "argon-4": "95a4c0abcba24364",
    "4-argon": "95a4c0abcba24364"
}

class BridgeState:
    def __init__(self):
        self.playwright = None
        self.context = None
        self.page = None
        self.is_ready = False
        self.is_generating = False
        self.loop = None
        self.active_mode = None

state = BridgeState()

async def get_or_create_chat_page():
    """Finds the active Gemini tab or navigates to gemini.google.com/app."""
    if not state.context:
        await init_browser(headless=False)
        
    pages = [p for p in state.context.pages if not p.is_closed()]
    chat_page = None
    for p in pages:
        if "gemini.google.com" in p.url:
            chat_page = p
            break
            
    if not chat_page:
        chat_page = pages[0] if pages else await state.context.new_page()
        try:
            print("[*] Navigating to https://gemini.google.com/app ...", flush=True)
            await chat_page.goto("https://gemini.google.com/app", wait_until="domcontentloaded", timeout=30000)
        except Exception as e:
            print(f"[!] Warning during navigation: {e}", flush=True)
            
    state.page = chat_page
    return chat_page

async def init_browser(headless=False):
    """Initializes persistent Chrome browser context for Google Gemini with anti-bot evasion."""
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
    print("[+] Gemini Bridge ready! Connected to Google Gemini browser session.", flush=True)
    return chat_page

async def switch_model(page, model_id):
    """Switches Gemini Web to the requested model if needed without disrupting focus."""
    if not model_id:
        return
    req_lower = model_id.lower()
    want_pro = "pro" in req_lower
    want_flash = "flash" in req_lower or "argon" in req_lower or not want_pro

    try:
        picker = page.locator('button[aria-label^="Open mode picker"]').first
        if await picker.count() > 0 and await picker.is_visible():
            current_aria = (await picker.get_attribute("aria-label") or "").lower()
            current_text = (await picker.inner_text() or "").lower()
            combined = current_aria + " " + current_text
            if want_pro and "pro" in combined:
                return
            if want_flash and "flash" in combined:
                return

            await picker.click()
            await asyncio.sleep(0.5)
            target_str = "Pro" if want_pro else "Flash"
            opt = page.locator(f'[role="menuitem"]:has-text("{target_str}"), [role="option"]:has-text("{target_str}"), button:has-text("{target_str}")').first
            if await opt.count() > 0 and await opt.is_visible():
                await opt.click()
                print(f"[*] Switched Gemini model to [{target_str}]", flush=True)
                await asyncio.sleep(0.5)
            else:
                await page.keyboard.press("Escape")
    except Exception as e:
        print(f"[!] Note on mode picker: {e}", flush=True)

async def ask_gemini(prompt, model_id, is_new_chat, delta_callback):
    """Sends prompt into Gemini and streams responses back via delta_callback in real-time."""
    page = await get_or_create_chat_page()
    state.is_generating = True

    try:
        # Check login status
        if "accounts.google.com" in page.url:
            notice = (
                "> 🔑 **Google Gemini Login Required**\n>\n"
                "> Please sign into your Google account in the opened Chrome browser window.\n"
                "> Once logged in, Koda will automatically mirror and stream your live Gemini conversations with zero API keys required!"
            )
            delta_callback(notice)
            return

        if "gemini.google.com" not in page.url:
            await page.goto("https://gemini.google.com/app", wait_until="domcontentloaded")
            await asyncio.sleep(2)

        # 1. Cancel any active or stuck generation
        try:
            stop_btn = page.locator('button[aria-label*="Stop response"], button[aria-label*="Stop"]').first
            if await stop_btn.count() > 0 and await stop_btn.is_visible():
                await stop_btn.click(force=True)
                await asyncio.sleep(0.3)
        except Exception:
            pass

        # 2. Dismiss any popup/cookie overlay if present
        try:
            overlay_btn = page.locator('button:has-text("Accept all"), button:has-text("I agree"), button:has-text("Got it"), button:has-text("Dismiss")').first
            if await overlay_btn.count() > 0 and await overlay_btn.is_visible():
                await overlay_btn.click(force=True)
                await asyncio.sleep(0.1)
        except Exception:
            pass

        # 3. If new chat is requested and we are inside an old conversation thread, navigate to clean /app
        if is_new_chat and "/app/" in page.url:
            try:
                print("[*] Starting clean Gemini conversation...", flush=True)
                new_btn = page.locator('button[aria-label*="New chat"], a[href="/app"], a[href="/app/"]').first
                if await new_btn.count() > 0 and await new_btn.is_visible():
                    await new_btn.click()
                    await asyncio.sleep(0.6)
                else:
                    await page.goto("https://gemini.google.com/app", wait_until="domcontentloaded")
                    await asyncio.sleep(1.0)
            except Exception as e:
                print(f"[!] Warning on new chat: {e}", flush=True)

        # 4. Model switch if needed
        await switch_model(page, model_id)

        # 5. Record initial response count and clean last text
        init_state = await page.evaluate("""() => {
            function getCleanText(block) {
                if (!block) return "";
                const contentEl = block.tagName === 'MODEL-RESPONSE-CONTENT' ? block : (block.querySelector('model-response-content') || block);
                const clone = contentEl.cloneNode(true);
                clone.querySelectorAll('.model-response-label-announcer, thinking-overlay, h6, button, svg, mat-icon, .sr-only').forEach(el => el.remove());
                return (clone.textContent || clone.innerText || '').trim();
            }

            const blocks = Array.from(document.querySelectorAll('model-response-content, .response-content'))
                .filter(el => !el.closest('rich-textarea, .ql-editor, .query-text-line'));
            return {
                count: blocks.length,
                lastText: blocks.length ? getCleanText(blocks[blocks.length - 1]) : ''
            };
        }""")
        initial_count = init_state.get("count", 0)
        initial_last_text = init_state.get("lastText", "")

        # 6. Locate prompt editor
        editor_loc = page.locator('div.ql-editor[contenteditable="true"], rich-textarea [contenteditable="true"], div[role="textbox"]').first
        try:
            await editor_loc.wait_for(state="visible", timeout=8000)
        except Exception:
            await page.goto("https://gemini.google.com/app", wait_until="domcontentloaded")
            await asyncio.sleep(1.5)
            editor_loc = page.locator('div.ql-editor[contenteditable="true"]').first
            await editor_loc.wait_for(state="visible", timeout=10000)

        # 7. Focus editor and type prompt
        await editor_loc.click()
        await asyncio.sleep(0.1)
        await page.keyboard.press("Control+A")
        await page.keyboard.press("Backspace")
        await asyncio.sleep(0.1)
        await page.keyboard.type(prompt)
        await asyncio.sleep(0.4)

        # 8. Submit prompt using the real Send button (or Ctrl+Enter)
        submitted = False
        try:
            send_btn = page.locator('button[aria-label="Send message"]').first
            await send_btn.wait_for(state="visible", timeout=3000)
            await page.evaluate("""() => {
                const b = document.querySelector('button[aria-label="Send message"]');
                if (b) b.click();
            }""")
            submitted = True
        except Exception:
            pass

        if not submitted:
            await editor_loc.focus()
            await page.keyboard.press("Control+Enter")
            await asyncio.sleep(0.3)
            await page.evaluate("""() => {
                const b = document.querySelector('button[aria-label="Send message"]');
                if (b) b.click();
            }""")

        print(f"[*] Prompt submitted to Gemini [{model_id}]: {prompt[:40]}...", flush=True)

        # 9. Stream assistant response in real-time
        last_length = 0
        idle_ticks = 0
        max_wait_ticks = 360  # ~90s
        saw_generation_start = False

        for _ in range(max_wait_ticks):
            await asyncio.sleep(0.25)
            
            try:
                res = await page.evaluate("""(args) => {
                    const initCount = args.initCount;
                    const initLastText = args.initLastText;
                    const stopBtn = !!document.querySelector('button[aria-label*="Stop response"], button[aria-label*="Stop"], button.stop-button, thinking-dots-animation');
                    
                    const errorEl = document.querySelector('.error-message, [class*="error-message"], [class*="response-error"]');
                    let errText = errorEl ? (errorEl.innerText || errorEl.textContent || '').trim() : '';

                    function getCleanText(block) {
                        if (!block) return "";
                        const contentEl = block.tagName === 'MODEL-RESPONSE-CONTENT' ? block : (block.querySelector('model-response-content') || block);
                        const clone = contentEl.cloneNode(true);
                        clone.querySelectorAll('.model-response-label-announcer, thinking-overlay, h6, button, svg, mat-icon, .sr-only').forEach(el => el.remove());
                        return (clone.textContent || clone.innerText || '').trim();
                    }

                    const blocks = Array.from(document.querySelectorAll('model-response-content, .response-content'))
                        .filter(el => !el.closest('rich-textarea, .ql-editor, .query-text-line'));
                    
                    let text = "";
                    const count = blocks.length;
                    
                    if (count > initCount) {
                        // Extract ONLY from newly appended response block(s)
                        const newBlocks = blocks.slice(initCount);
                        const lastBlock = newBlocks[newBlocks.length - 1];
                        text = getCleanText(lastBlock);
                    } else if (count === initCount && count > 0 && stopBtn) {
                        const lastBlock = blocks[blocks.length - 1];
                        const cur = getCleanText(lastBlock);
                        if (cur && cur !== initLastText) {
                            text = cur;
                        }
                    }

                    if (!text && errText) text = errText;
                    
                    return { stopBtn, text: text.trim(), count };
                }""", {"initCount": initial_count, "initLastText": initial_last_text})
            except Exception:
                continue

            current_text = res.get("text", "")
            has_stop_btn = res.get("stopBtn", False)
            current_count = res.get("count", 0)

            if has_stop_btn or current_count > initial_count:
                saw_generation_start = True

            if len(current_text) > last_length:
                delta = current_text[last_length:]
                last_length = len(current_text)
                delta_callback(delta)
                idle_ticks = 0
            else:
                idle_ticks += 1

            # Complete when:
            # 1. Stop button is gone and idle for ~3s after generation started with delivered content
            # 2. OR extended idle
            if saw_generation_start and last_length > 0:
                if not has_stop_btn and idle_ticks > 12:
                    break
                if idle_ticks > 35:
                    break

        print(f"[+] Finished response stream from Gemini ({last_length} chars).", flush=True)

    except Exception as err:
        print(f"[!] Error during Gemini streaming: {err}", flush=True)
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
            is_auth = False
            curr_url = ""
            if state.page and not state.page.is_closed():
                curr_url = state.page.url
                is_auth = "accounts.google.com" not in curr_url
                
            body = json.dumps({
                "ok": True,
                "status": "ready" if state.is_ready else "initializing",
                "authenticated": is_auth,
                "models": ["flash-3.8", "3.5-flash-lite", "3.1-pro", "argon-4"],
                "url": curr_url,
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
        elif path == "/debug/eval":
            content_len = int(self.headers.get("Content-Length", 0))
            script = self.rfile.read(content_len).decode("utf-8")
            if state.loop and state.page:
                async def _run_eval():
                    return await state.page.evaluate(script)
                fut = asyncio.run_coroutine_threadsafe(_run_eval(), state.loop)
                res = fut.result(timeout=10)
                body = json.dumps(res).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
        elif path == "/debug/inspect":
            if state.loop and state.page:
                async def _inspect():
                    try:
                        shot_path = Path("C:/Users/Aaran The Cool Kid/.gemini/antigravity/brain/3748c002-f373-42da-bcfc-c2746c867eb1/gemini_debug.png")
                        await state.page.screenshot(path=str(shot_path))
                        dom_info = await state.page.evaluate("""() => {
                            const userQueries = Array.from(document.querySelectorAll('user-query, .user-query, .query-text, [data-test-id="user-query"]'))
                                .map(el => (el.innerText || '').trim()).filter(Boolean);
                            const responses = Array.from(document.querySelectorAll('model-response-content, .response-content'))
                                .map(el => (el.innerText || '').trim()).filter(Boolean);
                            const editor = document.querySelector('div.ql-editor, rich-textarea [contenteditable="true"]');
                            return {
                                url: window.location.href,
                                userQueries,
                                responses: responses.map(r => r.slice(0, 80) + '...'),
                                editorText: editor ? (editor.innerText || '').trim() : ''
                            };
                        }""")
                        return dom_info
                    except Exception as e:
                        return {"error": str(e)}
                fut = asyncio.run_coroutine_threadsafe(_inspect(), state.loop)
                res = fut.result(timeout=10)
                body = json.dumps(res).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            body = b'{"error": "no_page"}'
            self.send_response(500)
            self.end_headers()
            self.wfile.write(body)
        elif path == "/open" or path == "/login":
            if state.loop and state.page:
                async def _bring():
                    try:
                        await state.page.bring_to_front()
                    except Exception as e:
                        print(f"[!] Error in /open handler: {e}", flush=True)
                asyncio.run_coroutine_threadsafe(_bring(), state.loop)
            body = b'{"status": "opened"}'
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
                        await state.page.goto("https://gemini.google.com/app", wait_until="domcontentloaded")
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
        if path == "/debug/eval":
            content_len = int(self.headers.get("Content-Length", 0))
            script = self.rfile.read(content_len).decode("utf-8")
            if state.loop and state.page:
                async def _run_eval():
                    return await state.page.evaluate(script)
                fut = asyncio.run_coroutine_threadsafe(_run_eval(), state.loop)
                res = fut.result(timeout=10)
                body = json.dumps(res).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            body = b'{"error": "no_page"}'
            self.send_response(500)
            self.end_headers()
            self.wfile.write(body)
            return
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
            model_id = data.get("model", "3.5-flash-lite")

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

            stream_id = f"chatcmpl-gemini-bridge-{int(time.time())}"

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
                future = asyncio.run_coroutine_threadsafe(ask_gemini(prompt, model_id, is_new_chat, on_delta), state.loop)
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
    print("=" * 60, flush=True)
    print(" KODA GOOGLE GEMINI LOCAL BROWSER BRIDGE")
    print(f" Server Port: http://{HOST}:{PORT}")
    print(f" Profile Dir: {PROFILE_DIR}")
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
