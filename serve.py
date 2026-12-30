#!/usr/bin/env python3
"""Local test server: serves this folder on this computer only, always fresh,
and saves the page's run logs in logs/. Those are words and numbers only, unless
the page is opened as http://localhost:8000/?pictures, which also saves camera
pictures in logs/ to find out why a cube was missed.

python3 serve.py --phone does the same for a phone on the same Wi-Fi. Phones only
allow the camera over https, so it makes its own certificate, which the phone
warns about once. Only a link with the secret code in it works, and only the
page's own files are served. The code and certificate are kept in .phone/."""
import http.server
import os
import re
import secrets
import ssl
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
LOGS = os.path.join(ROOT, "logs")
PORT = 8000
HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
PHONE = os.path.join(ROOT, ".phone")
PHONE_PORT = 8443
PAGE = re.compile(r"/(?:|index\.html|style\.css|icon\.svg|(?:js|voice|fonts)/[0-9A-Za-z_-]+\.[0-9a-z]+)")


class Handler(http.server.SimpleHTTPRequestHandler):
    hosts = HOSTS
    scheme = "http://"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        run = re.fullmatch(r"/log/([0-9A-Za-z-]{1,40})(?:/([0-9a-z-]{1,40})\.jpg)?", self.path)
        size = int(self.headers.get("Content-Length") or 0)
        origin = (self.headers.get("Origin") or "").removeprefix(self.scheme)
        if not run or not 0 < size < 1_000_000 or self.headers.get("Host") not in self.hosts or origin not in self.hosts:
            self.send_error(400)
            return
        os.makedirs(LOGS, exist_ok=True)
        body = self.rfile.read(size)
        if run[2]:
            os.makedirs(os.path.join(LOGS, run[1]), exist_ok=True)
            with open(os.path.join(LOGS, run[1], run[2] + ".jpg"), "wb") as f:
                f.write(body)
        else:
            with open(os.path.join(LOGS, run[1] + ".jsonl"), "ab") as f:
                f.write(body.rstrip(b"\n") + b"\n")
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass


class PhoneHandler(Handler):
    scheme = "https://"
    code = ""
    timeout = 20

    def parse_request(self):
        """Take the code off the front of the address; without it nothing is there."""
        if not super().parse_request():
            return False
        start, path = f"/{self.code}/", self.path.partition("?")[0]
        if path.startswith(start) and self.headers.get("Host") in self.hosts:
            self.path = path[len(start) - 1:]
            if self.command == "POST" or (self.command in ("GET", "HEAD") and PAGE.fullmatch(self.path)):
                return True
        self.send_error(404)
        return False


class PhoneServer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        pass  # phones drop the connection while they show the certificate warning


def wifi_address():
    for port in ("en0", "en1"):
        found = subprocess.run(["ipconfig", "getifaddr", port], capture_output=True, text=True).stdout.strip()
        if found:
            return found
    sys.exit("This Mac is not on Wi-Fi.")


def serve_phone():
    address = wifi_address()
    os.makedirs(PHONE, mode=0o700, exist_ok=True)
    os.umask(0o077)
    code_file, cert, key = (os.path.join(PHONE, n) for n in ("code", f"{address}.crt", f"{address}.key"))
    if not os.path.exists(code_file):
        with open(code_file, "w") as f:
            f.write("".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(10)))
    if not os.path.exists(cert):
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "90", "-subj", "/CN=Cube test page",
                        "-addext", f"subjectAltName=IP:{address}", "-keyout", key, "-out", cert], check=True, capture_output=True)
    with open(code_file) as f:
        PhoneHandler.code = f.read().strip()
    PhoneHandler.hosts = {f"{address}:{PHONE_PORT}"}
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    server = PhoneServer((address, PHONE_PORT), PhoneHandler)
    # The handshake waits for the request's own thread, so a slow phone can't hold up the rest.
    server.socket = context.wrap_socket(server.socket, server_side=True, do_handshake_on_connect=False)
    print(f"On the phone, open https://{address}:{PHONE_PORT}/{PhoneHandler.code}/", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    if "--phone" in sys.argv:
        serve_phone()
    print(f"Open http://localhost:{PORT}")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
