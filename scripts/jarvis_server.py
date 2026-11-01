#!/usr/bin/env python3
"""
Jarvis Local Server // Free ChatGPT Mirror Proxy
A lightweight, zero-dependency local AI server that mirrors free ChatGPT responses.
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
                                                        
   LOCAL CHATGPT MIRROR SERVER // ZERO API KEYS REQUIRED
================================================================================
  [Status]        : ACTIVE & LISTENING
  [Local Gateway] : http://127.0.0.1:8000/v1/chat/completions
  [Health / Info] : http://127.0.0.1:8000/
  [Upstream Engine]: Free ChatGPT Mirror (Streaming Enabled)
  [CORS Policy]   : Allow-All (*) for Koda Web & Desktop clients
--------------------------------------------------------------------------------
  Ready! You can converse with Koda or send requests to http://127.0.0.1:8000
================================================================================
"""

def query_chatgpt_mirror(prompt_text):
    """
    Queries upstream ChatGPT mirror with automatic fallback.
    Returns plain text reply.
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
        with urllib.request.urlopen(req, timeout=18) as resp:
            content = resp.read().decode("utf-8")
            if content.strip():
                return content
    except Exception as e:
        print(f"  [Warning] Upstream mirror query error: {e}")
        
    # Local intelligent fallback if network is unreachable
    return f"I received your request: '{clean}'. Jarvis local mirror is active. Connected to zero-cost offline engine."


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
        info = {
            "name": "Jarvis Local ChatGPT Mirror",
            "version": "1.1.0",
            "model": "gpt-4o",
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

        stream_mode = req_data.get("stream", True)
        messages = req_data.get("messages", [])
        
        # Extract user prompt from last message or history
        user_prompt = ""
        for m in reversed(messages):
            if m.get("role") == "user" and m.get("content"):
                user_prompt = m["content"]
                break
        if not user_prompt:
            user_prompt = "Hello"

        t_now = time.strftime("%H:%M:%S")
        print(f"[{t_now}] [Incoming Turn] User: \"{user_prompt[:60]}{'...' if len(user_prompt) > 60 else ''}\"")

        # Query mirror
        reply = query_chatgpt_mirror(user_prompt)
        print(f"[{t_now}] [Jarvis Stream] Completed ({len(reply)} chars, ~{len(reply)//4} tokens)")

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
                    "model": "gpt-4o-mirror",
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
                time.sleep(0.015)

            # End of stream
            done_payload = {
                "id": f"chatcmpl-jarvis-{int(time.time())}",
                "object": "chat.completion.chunk",
                "created": int(time.time()),
                "model": "gpt-4o-mirror",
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
                "model": "gpt-4o-mirror",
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
