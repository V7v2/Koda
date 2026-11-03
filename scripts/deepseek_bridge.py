#!/usr/bin/env python3
"""
Koda DeepSeek AI Browser Bridge Server
Bridges Koda directly to your active DeepSeek chat session using your local Chrome profile.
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

PROFILE_DIR = Path.home() / ".koda" / "deepseek_profile"
PROFILE_DIR.mkdir(parents=True, exist_ok=True)

HOST = "127.0.0.1"
PORT = 8424

class BridgeState:
    def __init__(self):
        self.playwright = None
        self.context = None
        self.page = None
        self.is_ready = False
        self.is_generating = False
        self.loop = None
        self.active_model = "deepseek-chat"

state = BridgeState()

async def get_or_create_chat_page():
    """Finds the active DeepSeek tab or navigates to chat.deepseek.com."""
    if not state.context:
        await init_browser(headless=False)
        
    pages = [p for p in state.context.pages if not p.is_closed()]
    chat_page = None
    for p in pages:
        if "deepseek.com" in p.url:
            chat_page = p
            break
            
    if not chat_page:
        chat_page = pages[0] if pages else await state.context.new_page()
        try:
            print("[*] Navigating to https://chat.deepseek.com ...", flush=True)
            await chat_page.goto("https://chat.deepseek.com", wait_until="domcontentloaded", timeout=30000)
        except Exception as e:
            print(f"[!] Warning during navigation: {e}", flush=True)
            
    state.page = chat_page
    return chat_page

async def init_browser(headless=False):
    """Initializes persistent Chrome browser context for DeepSeek with anti-bot evasion."""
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
    print("[+] DeepSeek Bridge ready! Connected to DeepSeek AI browser session.", flush=True)
    return chat_page

async def set_deepseek_model(page, model_id):
    """Toggles DeepThink (R1) based on requested model."""
    try:
        # Check if R1 / Reasoner is requested
        wants_r1 = any(kw in (model_id or "").lower() for kw in ["reasoner", "r1", "think", "deepthink"])
        
        # Look for DeepThink button
        # DeepSeek UI has buttons below input: "DeepThink (R1)" / "深度思考"
        toggle_info = await page.evaluate("""() => {
            const buttons = Array.from(document.querySelectorAll('div[role="button"], button'));
            for (const b of buttons) {
                const text = (b.innerText || b.textContent || '').trim();
                if (text.includes('DeepThink') || text.includes('深度思考')) {
                    const isActive = b.getAttribute('aria-checked') === 'true' || 
                                     b.className.includes('active') || 
                                     b.className.includes('selected') ||
                                     b.querySelector('[class*="active"], [class*="checked"]') !== null;
                    return { found: true, isActive, text };
                }
            }
            return { found: false };
        }""")

        if toggle_info.get("found"):
            is_active = toggle_info.get("isActive", False)
            if wants_r1 and not is_active:
                print("[*] Activating DeepThink (R1) mode...", flush=True)
                btn = page.locator('div[role="button"]:has-text("DeepThink"), button:has-text("DeepThink"), div[role="button"]:has-text("深度思考")').first
                if await btn.count() > 0:
                    await btn.click()
                    await asyncio.sleep(0.3)
            elif not wants_r1 and is_active:
                print("[*] Deactivating DeepThink (R1) -> using DeepSeek-V3...", flush=True)
                btn = page.locator('div[role="button"]:has-text("DeepThink"), button:has-text("DeepThink"), div[role="button"]:has-text("深度思考")').first
                if await btn.count() > 0:
                    await btn.click()
                    await asyncio.sleep(0.3)
    except Exception as e:
        print(f"[!] Note on DeepSeek model switch: {e}", flush=True)

async def ask_deepseek(prompt, model_id, is_new_chat, delta_callback):
    """Sends prompt into DeepSeek and streams responses back via delta_callback in real-time."""
    page = await get_or_create_chat_page()
    state.is_generating = True

    try:
        # Check login status
        if "sign_in" in page.url or "login" in page.url:
            notice = (
                "> 🔑 **DeepSeek Login Required**\n>\n"
                "> Please sign into your DeepSeek account in the opened Chrome browser window.\n"
                "> Once logged in, Koda will automatically mirror and stream your live DeepSeek conversations with zero API keys required!"
            )
            delta_callback(notice)
            return

        if "chat.deepseek.com" not in page.url:
            await page.goto("https://chat.deepseek.com", wait_until="domcontentloaded")
            await asyncio.sleep(2)

        # 1. Stop any lingering generation
        try:
            stop_btn = page.locator('div[role="button"][aria-label*="Stop" i], button[aria-label*="Stop" i], div[class*="stop-button"], .ds-icon-button[aria-label*="Stop" i]').first
            if await stop_btn.count() > 0 and await stop_btn.is_visible():
                await stop_btn.click(force=True)
                await asyncio.sleep(0.4)
        except Exception:
            pass

        # 2. Dismiss any modal/dialog overlays
        try:
            for dismiss_sel in ['button:has-text("Accept")', 'button:has-text("Got it")', 'button:has-text("Dismiss")', 'div[role="button"][aria-label="Close"]']:
                btn = page.locator(dismiss_sel).first
                if await btn.count() > 0 and await btn.is_visible():
                    await btn.click(force=True)
                    await asyncio.sleep(0.1)
        except Exception:
            pass

        # 3. Model selector (DeepThink R1 vs DeepSeek V3)
        await set_deepseek_model(page, model_id)

        # 4. Snapshot initial assistant state
        init_state = await page.evaluate("""() => {
            const blocks = Array.from(document.querySelectorAll('.ds-markdown, [class*="ds-markdown"], div.markdown'))
                .filter(el => !el.closest('textarea, [contenteditable="true"]'));
            
            let lastText = '';
            if (blocks.length > 0) {
                const last = blocks[blocks.length - 1];
                const clone = last.cloneNode(true);
                clone.querySelectorAll('button, svg').forEach(b => b.remove());
                lastText = (clone.textContent || '').trim();
            }

            return {
                count: blocks.length,
                lastText: lastText
            };
        }""")
        initial_count = init_state.get("count", 0)
        initial_last_text = init_state.get("lastText", "")

        # 5. Locate prompt editor (DeepSeek uses textarea#chat-input or textarea)
        editor_loc = page.locator('textarea#chat-input, textarea.chat-input, textarea[placeholder*="DeepSeek"], textarea').first
        try:
            await editor_loc.wait_for(state="visible", timeout=8000)
        except Exception:
            await page.goto("https://chat.deepseek.com", wait_until="domcontentloaded")
            await asyncio.sleep(2)
            editor_loc = page.locator('textarea#chat-input, textarea.chat-input, textarea[placeholder*="DeepSeek"], textarea').first
            await editor_loc.wait_for(state="visible", timeout=10000)

        # 6. Type prompt cleanly
        await editor_loc.click()
        await asyncio.sleep(0.15)
        await page.keyboard.press("Control+A")
        await page.keyboard.press("Backspace")
        await asyncio.sleep(0.1)
        await page.keyboard.type(prompt)
        await asyncio.sleep(0.3)

        # 7. Click Send button or press Enter
        send_btn = page.locator('div[role="button"][aria-label*="Send" i], button[aria-label*="Send" i], div[class*="send-button"], button[type="submit"]').first
        if await send_btn.count() > 0 and await send_btn.is_visible():
            try:
                await send_btn.click(force=True, timeout=2000)
            except Exception:
                await page.keyboard.press("Enter")
        else:
            await page.keyboard.press("Enter")

        print(f"[*] Prompt submitted to DeepSeek ({model_id}): {prompt[:40]}...", flush=True)

        # 8. Stream response in real-time
        last_length = 0
        idle_ticks = 0
        max_wait_ticks = 300  # ~60s
        saw_generation_start = False

        for tick in range(max_wait_ticks):
            await asyncio.sleep(0.2)

            # Re-press submit if editor still has text after 2s
            if tick == 10 and not saw_generation_start:
                has_text = await page.evaluate("""() => {
                    const el = document.querySelector('textarea#chat-input, textarea');
                    return el ? (el.value || '').trim().length > 0 : false;
                }""")
                if has_text:
                    sub = page.locator('div[role="button"][aria-label*="Send" i], button[aria-label*="Send" i], div[class*="send-button"]').first
                    if await sub.count() > 0 and await sub.is_visible():
                        await sub.click(force=True)
                    else:
                        await page.keyboard.press("Enter")

            try:
                res = await page.evaluate("""(args) => {
                    const initCount = args.initCount;
                    const initLastText = args.initLastText;
                    
                    let stopBtn = !!document.querySelector('div[role="button"][aria-label*="Stop" i], button[aria-label*="Stop" i], div[class*="stop-button"], .ds-icon-button[aria-label*="Stop" i]');
                    if (!stopBtn) {
                        const allBtns = Array.from(document.querySelectorAll('div[role="button"], button'));
                        stopBtn = allBtns.some(b => {
                            const aria = (b.getAttribute('aria-label') || '').toLowerCase();
                            const txt = (b.innerText || '').toLowerCase();
                            return aria.includes('stop') || txt.includes('stop') || txt.includes('停止');
                        });
                    }
                    
                    // Look for thinking content
                    let thinkText = "";
                    const thinkBlocks = Array.from(document.querySelectorAll('.ds-think, [class*="think"]'));
                    if (thinkBlocks.length > 0) {
                        const lastThink = thinkBlocks[thinkBlocks.length - 1];
                        thinkText = (lastThink.textContent || lastThink.innerText || '').trim();
                    }

                    // Look for assistant markdown content
                    const proseBlocks = Array.from(document.querySelectorAll('.ds-markdown, [class*="ds-markdown"], div.markdown'))
                        .filter(el => !el.closest('textarea, [contenteditable="true"]'));
                    
                    let text = "";
                    const count = proseBlocks.length;

                    if (count > 0) {
                        const lastBlock = proseBlocks[proseBlocks.length - 1];
                        const clone = lastBlock.cloneNode(true);
                        clone.querySelectorAll('button, svg').forEach(el => el.remove());
                        const extracted = (clone.textContent || clone.innerText || '').trim();
                        
                        if (count > initCount || (extracted && extracted !== initLastText)) {
                            text = extracted;
                        }
                    }

                    // If we have thinkText but no final markdown yet, provide thinking indicator
                    let fullText = text;
                    if (!fullText && thinkText) {
                        fullText = "> *Thinking...*\\n> " + thinkText.replace(/\\n/g, "\\n> ");
                    }

                    return { stopBtn, text: fullText.trim(), count };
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
            # 1. Stop button is gone and idle for ~1.5s after generation started
            # 2. OR idle for ~6s
            if saw_generation_start and last_length > 0:
                if not has_stop_btn and idle_ticks > 7:
                    break
                if idle_ticks > 25:
                    break

        print(f"[+] Finished response stream from DeepSeek ({last_length} chars).", flush=True)

    except Exception as err:
        print(f"[!] Error during DeepSeek streaming: {err}", flush=True)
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
                "provider": "deepseek",
                "models": ["deepseek-chat", "deepseek-reasoner"],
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
        else:
            self.send_error(404)

    def do_POST(self):
        path = urlparse(self.path).path

        if path == "/new":
            if state.loop and state.page:
                asyncio.run_coroutine_threadsafe(state.page.goto("https://chat.deepseek.com"), state.loop)
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            body = b'{"ok": true, "reset": true}'
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if path == "/v1/chat/completions":
            content_length = int(self.headers.get("Content-Length", 0))
            post_data = self.rfile.read(content_length)
            
            try:
                payload = json.loads(post_data.decode("utf-8"))
            except Exception:
                payload = {}

            messages = payload.get("messages", [])
            last_user_prompt = ""
            for m in reversed(messages):
                if m.get("role") == "user":
                    last_user_prompt = m.get("content", "")
                    break

            if not last_user_prompt and isinstance(payload.get("prompt"), str):
                last_user_prompt = payload["prompt"]

            requested_model = payload.get("model", "deepseek-chat")
            is_new = bool(payload.get("new_chat", False))

            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "keep-alive")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.end_headers()

            self.wfile.write(b": ping\n\n")
            self.wfile.flush()

            stream_id = f"chatcmpl-ds-bridge-{int(time.time())}"

            def emit_delta(chunk_text):
                chunk = {
                    "id": stream_id,
                    "object": "chat.completion.chunk",
                    "created": int(time.time()),
                    "model": requested_model,
                    "choices": [{
                        "index": 0,
                        "delta": {"content": chunk_text},
                        "finish_reason": None
                    }]
                }
                event_bytes = f"data: {json.dumps(chunk, ensure_ascii=False)}\n\n".encode("utf-8")
                try:
                    self.wfile.write(event_bytes)
                    self.wfile.flush()
                except Exception:
                    pass

            if state.loop and not state.loop.is_closed():
                future = asyncio.run_coroutine_threadsafe(
                    ask_deepseek(last_user_prompt, requested_model, is_new, emit_delta),
                    state.loop
                )
                try:
                    future.result(timeout=180)
                except Exception as e:
                    print(f"[!] Bridge error during wait: {e}", flush=True)

            try:
                self.wfile.write(b"data: [DONE]\n\n")
                self.wfile.flush()
            except Exception:
                pass
            return

        self.send_error(404)

def run_loop(loop):
    asyncio.set_event_loop(loop)
    loop.run_until_complete(init_browser(headless=False))
    loop.run_forever()

def main():
    print("=" * 60)
    print(" KODA DEEPSEEK AI LOCAL BROWSER BRIDGE")
    print(f" Server Port: http://{HOST}:{PORT}")
    print(f" Profile Dir: {PROFILE_DIR}")
    print("=" * 60, flush=True)

    loop = asyncio.new_event_loop()
    state.loop = loop
    t = threading.Thread(target=run_loop, args=(loop,), daemon=True)
    t.start()

    server = ThreadingHTTPServer((HOST, PORT), HTTPHandler)
    print(f"[*] Bridge HTTP server listening on http://{HOST}:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down bridge...", flush=True)
        server.server_close()

if __name__ == "__main__":
    main()
