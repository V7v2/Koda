import urllib.request
import json
import sys

port = sys.argv[1] if len(sys.argv) > 1 else "8420"
model = sys.argv[2] if len(sys.argv) > 2 else "auto"

req = urllib.request.Request(
    f"http://127.0.0.1:{port}/v1/chat/completions",
    data=json.dumps({"model": model, "messages": [{"role": "user", "content": "say hello world"}]}).encode("utf-8"),
    headers={"Content-Type": "application/json"}
)

print(f"Calling port {port}...")
try:
    with urllib.request.urlopen(req, timeout=90) as resp:
        for line in resp:
            text = line.decode("utf-8", errors="replace")
            print(text, end="")
except Exception as e:
    print(f"Error: {e}")
