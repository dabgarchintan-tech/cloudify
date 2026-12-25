"""HTTP policy for the public dashboard and same-origin API."""

from threading import Lock
from time import monotonic

from flask import Flask, abort, request


class Cloudify(Flask):
    def log_exception(self, exc_info):
        # Avoid recording exception values, request targets or database URLs.
        self.logger.error("Unhandled request failure (%s)", exc_info[0].__name__)


def configure_security(app):
    counts = {}
    window = 0
    lock = Lock()

    @app.before_request
    def restrict_requests():
        nonlocal window
        if request.endpoint == "static":
            name = request.view_args["filename"].replace("\\", "/")
            if any(part.startswith(".") for part in name.split("/")) or not name.endswith(
                (".js", ".css", ".svg", ".jpg")
            ):
                abort(404)
        if not request.path.startswith("/api/"):
            return

        # Bounded per-worker fixed window. Never trust forwarded IP headers here.
        client = request.remote_addr
        with lock:
            now = int(monotonic())
            if now >= window:
                counts.clear()
                window = now + 60
            if counts.get(client, 0) >= 120 or (client not in counts and len(counts) >= 10000):
                return {"error": "Too many requests"}, 429, {"Retry-After": str(window - now)}
            counts[client] = counts.get(client, 0) + 1

        # No CORS grants. Reject cross-site browser requests as well.
        if request.headers.get("Sec-Fetch-Site") in {"cross-site", "same-site"}:
            return {"error": "Forbidden"}, 403
        if request.query_string or request.content_length or request.headers.get("Transfer-Encoding"):
            return {"error": "Unexpected request parameters"}, 400

    @app.after_request
    def set_headers(response):
        response.headers.update({
            "Content-Security-Policy": (
                "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
                "form-action 'self'; script-src 'self'; img-src 'self' data:; "
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                "font-src https://fonts.gstatic.com; connect-src 'self' "
                "https://api.open-meteo.com https://geocoding-api.open-meteo.com "
                "https://air-quality-api.open-meteo.com https://api.bigdatacloud.net"
            ),
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Permissions-Policy": "geolocation=(self), camera=(), microphone=()",
        })
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response
