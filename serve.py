#!/usr/bin/env python3
"""Local test server: serves this folder on this computer only, always fresh,
and saves the page's run logs (words and numbers, no pictures) in logs/."""
import http.server
import os
import re

ROOT = os.path.dirname(os.path.abspath(__file__))
LOGS = os.path.join(ROOT, "logs")
PORT = 8000
HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        run = re.fullmatch(r"/log/([0-9A-Za-z-]{1,40})", self.path)
        size = int(self.headers.get("Content-Length") or 0)
        origin = (self.headers.get("Origin") or "").removeprefix("http://")
        if not run or not 0 < size < 1_000_000 or self.headers.get("Host") not in HOSTS or origin not in HOSTS:
            self.send_error(400)
            return
        os.makedirs(LOGS, exist_ok=True)
        with open(os.path.join(LOGS, run[1] + ".jsonl"), "ab") as f:
            f.write(self.rfile.read(size).rstrip(b"\n") + b"\n")
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"Open http://localhost:{PORT}")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
