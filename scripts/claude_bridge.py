#!/usr/bin/env python3
"""
Koda Claude Browser Bridge Server
Bridges Koda directly to your active Anthropic Claude browser session using your local Chrome profile.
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

PROFILE_DIR = Path.home() / ".koda" / "claude_profile"
PROFILE_DIR.mkdir(parents=True, exist_ok=True)

HOST = "127.0.0.1"
PORT = 8421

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
    """Finds the active Claude tab or navigates to claude.ai."""
    if not state.context:
        await init_browser(headless=False)
        
    pages = [p for p in state.context.pages if not p.is_closed()]
    chat_page = None
    for p in pages:
        if "claude.ai" in p.url:
            chat_page = p
            break
            
    if not chat_page:
        chat_page = pages[0] if pages else await state.context.new_page()
        try:
            print("[*] Navigating to https://claude.ai/login ...", flush=True)
            await chat_page.goto("https://claude.ai/login", wait_until="domcontentloaded", timeout=30000)
        except Exception as e:
            print(f"[!] Warning during navigation: {e}", flush=True)
            
    state.page = chat_page

    # If currently on login page, automatically launch Google sign-in
    try:
        if "login" in chat_page.url:
            await chat_page.bring_to_front()
            google_btn = chat_page.locator('button:has-text("Continue with Google")').first
            if await google_btn.count() > 0 and await google_btn.is_visible():
                print("[*] Automatically triggering 'Continue with Google' sign-in tab...", flush=True)
                await google_btn.click()
    except Exception as e:
        print(f"[!] Note on Google sign-in trigger: {e}", flush=True)

    return chat_page

async def init_browser(headless=False):
    """Initializes persistent Chrome browser context for Claude with anti-bot evasion."""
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

    # When a new popup/tab opens (e.g. Google Sign-In), bring it to front
    def handle_new_page(new_p):
        print(f"[*] Opened tab/popup: {new_p.url}", flush=True)
        if state.loop:
            asyncio.run_coroutine_threadsafe(new_p.bring_to_front(), state.loop)

    state.context.on("page", handle_new_page)
    
    chat_page = await get_or_create_chat_page()
    state.is_ready = True
    print("[+] Claude Bridge ready! Connected to Claude browser session.", flush=True)
    return chat_page

async def ask_claude(prompt, delta_callback):
    """Sends prompt into Claude and streams responses back via delta_callback in real-time."""
    page = await get_or_create_chat_page()
    state.is_generating = True

    try:
        # Check login status
        if "/login" in page.url:
            notice = (
                "> 🔑 **Claude Login Required**\n>\n"
                "> Please log into your Claude account in the opened Chrome browser window.\n"
                "> Once logged in, Koda will automatically mirror and stream your live Claude conversations with zero API keys required!"
            )
            delta_callback(notice)
            return

        # Check Claude 5-hour message limit / rate limit
        limit_info = await page.evaluate("""() => {
            const portal = document.querySelector('#portal-root');
            if (portal && (portal.innerText.includes('message limit') || portal.innerText.includes('resets at'))) {
                return portal.innerText.trim();
            }
            return null;
        }""")
        if limit_info:
            lines = [l.strip() for l in limit_info.split('\n') if l.strip()]
            reset_line = next((l for l in lines if 'resets at' in l.lower()), "Resets soon")
            notice = (
                f"> ⏳ **Claude Message Limit Reached**\n>\n"
                f"> {reset_line}.\n"
                f"> (Koda will seamlessly fall back to ChatGPT or Gemini for visual design tasks while Claude is cooling down)."
            )
            print(f"[!] Claude rate limit detected: {reset_line}", flush=True)
            delta_callback(notice)
            return

        # Ensure fresh chat so old responses don't interfere with new generation
        try:
            if not page.url.endswith("/new"):
                new_btn = page.locator('a[href="/new"], button[aria-label*="new chat" i], button[aria-label*="New chat"]').first
                if await new_btn.count() > 0 and await new_btn.is_visible():
                    await new_btn.click(force=True, timeout=1500)
                    await asyncio.sleep(0.6)
                else:
                    await page.goto("https://claude.ai/new", wait_until="domcontentloaded")
                    await asyncio.sleep(1)
        except Exception as e:
            await page.goto("https://claude.ai/new", wait_until="domcontentloaded")
            await asyncio.sleep(1)

        # Count existing assistant elements before typing
        initial_count = await page.evaluate("""
            () => {
                const elements = Array.from(document.querySelectorAll('div.font-claude-message, [data-is-streaming], div.standard-markdown, main p, main pre'))
                    .filter(el => !el.closest('.ProseMirror, [contenteditable="true"]'));
                return elements.length;
            }
        """)

        # Locate prompt editor (Claude uses ProseMirror / contenteditable)
        editor_loc = page.locator('div.ProseMirror, [contenteditable="true"], fieldset [contenteditable="true"], div[role="textbox"]').first
        try:
            await editor_loc.wait_for(state="visible", timeout=8000)
        except Exception:
            await page.goto("https://claude.ai/new", wait_until="domcontentloaded")
            await asyncio.sleep(2)
            editor_loc = page.locator('div.ProseMirror, [contenteditable="true"]').first
            await editor_loc.wait_for(state="visible", timeout=10000)

        # Dismiss any Claude Code nudge, announcement modal, or #portal-root overlays
        try:
            await page.keyboard.press("Escape")
            await page.evaluate("""() => {
                const portal = document.getElementById('portal-root');
                if (portal) {
                    portal.style.pointerEvents = 'none';
                    const btns = Array.from(portal.querySelectorAll('button'));
                    btns.forEach(b => { try { b.click(); } catch(e){} });
                }
            }""")
            await asyncio.sleep(0.1)
        except Exception:
            pass

        # Focus editor and type prompt
        try:
            await editor_loc.click(force=True)
            await editor_loc.fill(prompt)
        except Exception:
            await editor_loc.click(force=True)
            await asyncio.sleep(0.1)
            await page.keyboard.press("Control+A")
            await page.keyboard.type(prompt)
        await asyncio.sleep(0.2)

        # Submit prompt using send button or Enter
        send_btn = page.locator('button[data-testid="chat-input-send"], button[aria-label*="Send message"], button[aria-label*="Send"], button[aria-label*="send"]').first
        if await send_btn.count() > 0:
            try:
                await send_btn.click(force=True, timeout=2000)
            except Exception:
                await page.keyboard.press("Enter")
        else:
            await page.keyboard.press("Enter")

        print(f"[*] Prompt submitted to Claude: {prompt[:40]}...", flush=True)

        # Allow URL / state to settle
        await asyncio.sleep(0.8)

        # Stream assistant response in real-time
        last_length = 0
        idle_ticks = 0
        max_wait_ticks = 400  # ~60 seconds max
        saw_generation_start = False

        for _ in range(max_wait_ticks):
            await asyncio.sleep(0.15)
            
            try:
                res = await page.evaluate("""
                    (initCount) => {
                        const stopBtn = !!document.querySelector('button[aria-label*="Stop"], button[aria-label*="stop"], [data-is-streaming="true"]');
                        
                        // Look for Claude assistant message blocks (ignore top disclaimers / incognito banners)
                        const claudeBlocks = Array.from(document.querySelectorAll('div.font-claude-message, [data-is-streaming="true"], div.standard-markdown'))
                            .filter(el => {
                                if (el.closest('.ProseMirror, [contenteditable="true"]')) return false;
                                const t = el.innerText || '';
                                if (t.includes('stay out of your history') || t.includes('aren’t used to train Claude') || t.includes("aren't used to train Claude")) return false;
                                return true;
                            });
                        
                        let text = "";
                        if (claudeBlocks.length > initCount) {
                            const newBlocks = claudeBlocks.slice(initCount);
                            const lastBlock = newBlocks[newBlocks.length - 1];
                            const clone = lastBlock.cloneNode(true);
                            clone.querySelectorAll('button, svg, .sr-only').forEach(el => el.remove());
                            text = clone.innerText || "";

                            // Extract artifact or code content if Claude placed output into an artifact canvas
                            const artifactEl = document.querySelector('[data-testid*="artifact"], .artifact-content, [class*="artifact_"], .react-renderer, div.code-block__code, pre');
                            if (artifactEl) {
                                const artText = (artifactEl.innerText || "").trim();
                                if (artText.length > 50 && !text.includes(artText.slice(0, 30))) {
                                    text = (text ? text + "\\n\\n" : "") + artText;
                                }
                            }
                        } else if (claudeBlocks.length > 0) {
                            const lastBlock = claudeBlocks[claudeBlocks.length - 1];
                            const clone = lastBlock.cloneNode(true);
                            clone.querySelectorAll('button, svg, .sr-only').forEach(el => el.remove());
                            text = clone.innerText || "";
                        } else {
                            // Fallback to non-editor paragraphs in main
                            const ps = Array.from(document.querySelectorAll('main p, main pre'))
                                .filter(p => !p.closest('.ProseMirror, [contenteditable="true"]'));
                            if (ps.length > initCount) {
                                const newPs = ps.slice(initCount);
                                text = newPs.map(p => p.innerText.trim()).filter(Boolean).join("\\n\\n");
                            }
                        }
                        return { stopBtn, text: text.trim(), count: claudeBlocks.length };
                    }
                """, initial_count)
            except Exception as e:
                continue
                continue

            current_text = res.get("text", "")
            has_stop_btn = res.get("stopBtn", False)
            current_count = res.get("count", 0)

            if has_stop_btn or current_count > 0 or len(current_text) > 0:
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

        print(f"[+] Finished response stream from Claude ({last_length} chars).", flush=True)

    except Exception as err:
        print(f"[!] Error during Claude streaming: {err}", flush=True)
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
                is_auth = "/login" not in curr_url
                
            body = json.dumps({
                "ok": True,
                "status": "ready" if state.is_ready else "initializing",
                "authenticated": is_auth,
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
        elif path == "/debug/screenshot":
            if state.page and not state.page.is_closed():
                async def take_shot():
                    return await state.page.screenshot(type="png")
                fut = asyncio.run_coroutine_threadsafe(take_shot(), state.loop)
                img_bytes = fut.result(timeout=10)
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Content-Length", str(len(img_bytes)))
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(img_bytes)
        elif path == "/debug/dom":
            if state.page and not state.page.is_closed():
                async def get_dom():
                    return await state.page.evaluate("""() => {
                        return {
                            url: window.location.href,
                            messages: Array.from(document.querySelectorAll('div.font-claude-message, [data-is-streaming], div.standard-markdown')).map(el => el.innerText),
                            editorText: document.querySelector('div.ProseMirror')?.innerText || '',
                            portalText: document.querySelector('#portal-root')?.innerText || '',
                            buttons: Array.from(document.querySelectorAll('button')).map(b => b.getAttribute('aria-label') || b.innerText).filter(Boolean)
                        };
                    }""")
                fut = asyncio.run_coroutine_threadsafe(get_dom(), state.loop)
                info = json.dumps(fut.result(timeout=10), indent=2).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Content-Length", str(len(info)))
                self.end_headers()
                self.wfile.write(info)
        elif path == "/open" or path == "/login":
            if state.loop and state.page:
                async def _bring():
                    try:
                        await state.page.bring_to_front()
                        if "login" in state.page.url:
                            g_btn = state.page.locator('button:has-text("Continue with Google")').first
                            if await g_btn.count() > 0:
                                await g_btn.click()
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

            # Initial flush to establish SSE
            try:
                self.wfile.write(b": ping\n\n")
                self.wfile.flush()
            except Exception:
                pass

            stream_id = f"chatcmpl-claude-bridge-{int(time.time())}"

            def on_delta(chunk):
                payload = {
                    "id": stream_id,
                    "object": "chat.completion.chunk",
                    "created": int(time.time()),
                    "model": "claude-3-5-sonnet",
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
                future = asyncio.run_coroutine_threadsafe(ask_claude(prompt, on_delta), state.loop)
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
    print(" KODA CLAUDE LOCAL BROWSER BRIDGE")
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
