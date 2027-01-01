"""Private local server. The public GitHub Pages site only uses exported files."""
from datetime import datetime
from functools import lru_cache
import gzip
import hashlib
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import mimetypes
import os
from threading import Thread, Lock
from time import sleep
import traceback
from urllib.parse import urlsplit

import watch
import web

refreshing = Lock()


def worker():
    while True:
        try:
            with refreshing:
                state = watch.update()
            now = datetime.now(watch.ET)
            times = [datetime.fromisoformat(r["at"]) for key in ("apiCalendar", "eiaCalendar")
                     for r in state[key]]
            upcoming = [(t-now).total_seconds() for t in times if t > now]
            recent = any(0 <= (now-t).total_seconds() < 1800 for t in times)
            degraded = state["eiaIssues"] or state["apiIssues"] or any(
                not f["ok"] for f in state["marketFeeds"].values())
            delay = 60 if recent else 300 if degraded else 1800
            sleep(min([delay] + [s+2 for s in upcoming]))
        except Exception:
            traceback.print_exc()
            sleep(120)


@lru_cache(maxsize=2)
def snapshot_bytes(modified):
    return web.encode(web.snapshot(watch.read()))


class Handler(BaseHTTPRequestHandler):
    server_version = "BarrelMatters"
    sys_version = ""
    timeout = 55

    def reply(self, content, mime):
        compressed = ("gzip" in self.headers.get("Accept-Encoding", "")
                      and len(content) > 1500 and (mime.startswith("text/") or mime in
                          ("application/json", "application/javascript")))
        etag = '"' + hashlib.sha256(content).hexdigest()[:24] + ('-gz"' if compressed else '"')
        cached = self.command in ("GET", "HEAD") and self.headers.get("If-None-Match") == etag
        self.send_response(304 if cached else 200)
        self.send_header("Cache-Control", "no-cache" if self.command != "POST" else "no-store")
        self.send_header("ETag", etag)
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
                         "object-src 'none'; base-uri 'none'; form-action 'none'")
        if cached:
            self.end_headers()
            return
        if compressed:
            content = gzip.compress(content, compresslevel=5, mtime=0)
            self.send_header("Content-Encoding", "gzip")
        textual = mime.startswith("text/") or mime in ("application/json", "application/javascript")
        self.send_header("Content-Type", mime + ("; charset=utf-8" if textual else ""))
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(content)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def send_state(self):
        try:
            modified = watch.STATE.stat().st_mtime_ns if watch.STATE.exists() else 0
            data = snapshot_bytes(modified)
        except (ValueError, OSError, KeyError, TypeError):
            self.send_error(503, "Waiting for verified data")
            return
        self.reply(data, "application/json")

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/data":
            return self.send_state()
        asset = path.removeprefix("/") or "index.html"
        if asset not in web.ASSETS:
            return self.send_error(404)
        file = web.PUBLIC / asset
        if not file.is_file():
            return self.send_error(404)
        mime = mimetypes.guess_type(file)[0] or "application/octet-stream"
        self.reply(file.read_bytes(), mime)

    def do_POST(self):
        if (self.path != "/refresh" or self.headers.get("X-Watch") != "refresh"
                or self.headers.get("Sec-Fetch-Site") == "cross-site"):
            return self.send_error(403)
        if refreshing.acquire(blocking=False):
            try:
                watch.update(True)
            except Exception:
                traceback.print_exc()
                return self.send_error(503)
            finally:
                refreshing.release()
        # Concurrent readers can still use the last complete snapshot.
        self.send_state()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", 3000))), Handler)
    Thread(target=worker, daemon=True).start()
    server.serve_forever()
