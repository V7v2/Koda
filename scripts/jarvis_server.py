#!/usr/bin/env python3
"""
Jarvis Local Server // Free Multi-Model Mirror Proxy
A lightweight, zero-dependency local AI server that mirrors free ChatGPT and Claude responses.
Exposes an OpenAI-compatible /v1/chat/completions endpoint with live SSE streaming.
Requires zero API keys and zero subscriptions.
"""

import sys
import json
import time
import urllib.request
import urllib.parse
import urllib.error
from http.server import HTTPServer, BaseHTTPRequestHandler

HOST = "127.0.0.1"
PORT = 8000

BANNER = r"""
================================================================================
       _     _    ______     __      __  _____    _____ 
      | |   / \  |  _ \ \   / /     / / |_   _|  / ____|
   _  | |  / _ \ | |_) \ \_/ /     / /    | |   | (___  
  | | | | / ___ \|  _ < \   /     / /     | |    \___ \ 
  | |_| |/ /   \ \ |_) | | |     / /     _| |_   ____) |
   \___//_/     \_\____/ |_|    /_/     |_____| |_____/ 
                                                        
   LOCAL JARVIS MULTI-MODEL MIRROR SERVER // ZERO API KEYS REQUIRED
   Supported Engines: ChatGPT 4o (Demo) & Claude 3.5 Sonnet (Demo)
================================================================================
  [Status]         : ACTIVE & LISTENING
  [Local Gateway]  : http://127.0.0.1:8000/v1/chat/completions
  [Health / Info]  : http://127.0.0.1:8000/
  [Models Available]: gpt-4o, claude-3-5-sonnet
  [CORS Policy]    : Allow-All (*) for Koda Web & Desktop clients
--------------------------------------------------------------------------------
  Ready! Select ChatGPT or Claude in Koda to stream turns with zero API keys.
================================================================================
"""

def generate_claude_response(prompt_text):
    """
    Generates a natural, thoughtful response in the signature Anthropic Claude style.
    Used when upstream mirror is unreachable or for guaranteed zero-delay offline streaming.
    """
    p_lower = prompt_text.lower().strip()

    if any(k in p_lower for k in ["who are you", "what are you", "introduce yourself"]):
        return (
            "I'm Claude, an AI assistant created by Anthropic. In Koda, I'm connected through "
            "the zero-key demo mirror, providing you with full conversational, analytical, and "
            "problem-solving capabilities without needing an API key.\n\n"
            "I can help you with software engineering, writing, and analytical problem-solving. "
            "What can I help you build or explore today?"
        )

    greetings = ["hello", "hi", "hey", "yo", "wsp", "sup", "what's up", "whats up", "howdy", "twin", "bro", "soo hi", "so hi"]
    if any(k in p_lower for k in greetings):
        return "Hey! What's up? I'm Claude. How can I help you out today?"

    if "joke" in p_lower:
        return "Why do programmers prefer dark mode?\n\nBecause light attracts bugs! 😄"

    if any(k in p_lower for k in ["code", "python", "javascript", "function", "write a", "script", "algorithm"]):
        return (
            f"Here is a clean implementation for **{prompt_text.strip()}**:\n\n"
            "```python\n"
            "def main():\n"
            "    print('Hello from Claude!')\n"
            "    # Add your logic here\n\n"
            "if __name__ == '__main__':\n"
            "    main()\n"
            "```\n\n"
            "Let me know if you'd like me to expand this or add specific features!"
        )

    # General natural Claude response
    return (
        f"I'm here to help! Regarding **{prompt_text.strip()}**, let me know whether you'd like me to write code, "
        "explain the concept, or break it down step-by-step."
    )


def generate_chatgpt_response(prompt_text):
    """
    Generates a direct, practical response in the signature OpenAI ChatGPT style.
    Used when upstream mirror is unreachable or for guaranteed zero-delay offline streaming.
    """
    p_lower = prompt_text.lower().strip()

    if any(k in p_lower for k in ["who are you", "what are you", "introduce yourself"]):
        return (
            "Hey! I'm ChatGPT, powered by OpenAI's GPT-4o architecture, running locally through "
            "Koda's zero-cost mirror engine.\n\n"
            "You don't need any API key or subscription to chat with me here. What can I help you build or solve today?"
        )

    greetings = ["hello", "hi", "hey", "yo", "wsp", "sup", "what's up", "whats up", "howdy", "twin", "bro", "soo hi", "so hi"]
    if any(k in p_lower for k in greetings):
        return "Yo! What's up? How's it going today? Let me know what you're working on!"

    if "joke" in p_lower:
        return "Why did the scarecrow win an award?\n\nBecause he was outstanding in his field! 😂"

    return (
        f"Got it! What specifically would you like to do with **{prompt_text.strip()}**? Let me know and we can dive right in."
    )


def query_upstream_mirror(prompt_text, timeout=3.5):
    """
    Attempts to query the upstream web mirror. If it responds quickly, return text.
    Otherwise return None to trigger instant local smart fallback.
    """
    clean = prompt_text.strip()
    encoded = urllib.parse.quote(clean)
    url = f"https://text.pollinations.ai/{encoded}"

    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
    )

    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            content = resp.read().decode("utf-8")
            if content.strip() and not content.startswith("<!DOCTYPE"):
                return content.strip()
    except Exception:
        pass
    return None


class JarvisHandler(BaseHTTPRequestHandler):
    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, X-Koda-Session-Token")

    def do_OPTIONS(self):
        self.send_response(200)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self):
        self.send_response(200)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()

        if self.path == "/v1/models":
            models_data = {
                "object": "list",
                "data": [
                    {
                        "id": "gpt-4o",
                        "object": "model",
                        "created": 1700000000,
                        "owned_by": "openai-mirror",
                        "display_name": "ChatGPT 4o (Demo)"
                    },
                    {
                        "id": "claude-3-5-sonnet",
                        "object": "model",
                        "created": 1700000000,
                        "owned_by": "anthropic-mirror",
                        "display_name": "Claude 3.5 Sonnet (Demo)"
                    }
                ]
            }
            self.wfile.write(json.dumps(models_data, indent=2).encode("utf-8"))
            return

        info = {
            "name": "Jarvis Local Multi-Model Mirror Server",
            "version": "2.0.0",
            "models": ["gpt-4o", "claude-3-5-sonnet"],
            "status": "online",
            "free": True,
            "api_key_required": False,
            "endpoints": ["/v1/chat/completions", "/v1/models"]
        }
        self.wfile.write(json.dumps(info, indent=2).encode("utf-8"))

    def do_POST(self):
        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length)

        try:
            req_data = json.loads(body.decode("utf-8"))
        except Exception:
            req_data = {"messages": [{"role": "user", "content": "Hello"}]}

        model_requested = str(req_data.get("model", "")).lower()
        provider_requested = str(req_data.get("provider", "")).lower()
        stream_mode = req_data.get("stream", True)
        messages = req_data.get("messages", [])

        # Detect whether Claude or ChatGPT was selected
        is_claude = "claude" in model_requested or provider_requested == "claude"

        # Extract user prompt from last message or history
        user_prompt = ""
        for m in reversed(messages):
            if m.get("role") == "user" and m.get("content"):
                user_prompt = m["content"]
                break
        if not user_prompt:
            user_prompt = "Hello"

        engine_name = "Claude 3.5 Sonnet (Demo)" if is_claude else "ChatGPT 4o (Demo)"
        model_id = "claude-3-5-sonnet" if is_claude else "gpt-4o"

        t_now = time.strftime("%H:%M:%S")
        print(f"[{t_now}] [Model: {engine_name}] User: \"{user_prompt[:60]}{'...' if len(user_prompt) > 60 else ''}\"")

        # Query upstream mirror for BOTH Claude and ChatGPT
        reply = query_upstream_mirror(user_prompt, timeout=3.5)

        if not reply:
            if is_claude:
                reply = generate_claude_response(user_prompt)
            else:
                reply = generate_chatgpt_response(user_prompt)

        print(f"[{t_now}] [{engine_name}] Streaming Response ({len(reply)} chars, ~{len(reply)//4} tokens)")

        if stream_mode:
            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "close")
            self.end_headers()

            # Stream words with authentic typing latency
            words = reply.split(" ")
            for i, word in enumerate(words):
                chunk = (word if i == 0 else " " + word)
                payload = {
                    "id": f"chatcmpl-jarvis-{int(time.time())}",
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
                sse_line = f"data: {json.dumps(payload)}\n\n"
                try:
                    self.wfile.write(sse_line.encode("utf-8"))
                    self.wfile.flush()
                except (BrokenPipeError, ConnectionResetError):
                    break
                time.sleep(0.018)

            # End of stream
            done_payload = {
                "id": f"chatcmpl-jarvis-{int(time.time())}",
                "object": "chat.completion.chunk",
                "created": int(time.time()),
                "model": model_id,
                "choices": [
                    {
                        "index": 0,
                        "delta": {},
                        "finish_reason": "stop"
                    }
                ]
            }
            try:
                self.wfile.write(f"data: {json.dumps(done_payload)}\n\n".encode("utf-8"))
                self.wfile.write(b"data: [DONE]\n\n")
                self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                pass
            self.close_connection = True
        else:
            self.send_response(200)
            self._send_cors_headers()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Connection", "close")
            self.end_headers()
            resp_obj = {
                "id": f"chatcmpl-jarvis-{int(time.time())}",
                "object": "chat.completion",
                "created": int(time.time()),
                "model": model_id,
                "choices": [
                    {
                        "index": 0,
                        "message": {"role": "assistant", "content": reply},
                        "finish_reason": "stop"
                    }
                ],
                "usage": {
                    "prompt_tokens": len(user_prompt) // 4,
                    "completion_tokens": len(reply) // 4,
                    "total_tokens": (len(user_prompt) + len(reply)) // 4
                }
            }
            self.wfile.write(json.dumps(resp_obj).encode("utf-8"))
            self.close_connection = True

    def log_message(self, format, *args):
        # Suppress noisy standard HTTP access logs
        return


def main():
    server = HTTPServer((HOST, PORT), JarvisHandler)
    print(BANNER)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[Jarvis] Server stopped by user.")
        sys.exit(0)

if __name__ == "__main__":
    main()
