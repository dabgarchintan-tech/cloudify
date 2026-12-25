"""Local development entry point."""

from werkzeug.serving import WSGIRequestHandler

from app import create_app


class PrivateRequestHandler(WSGIRequestHandler):
    def log_request(self, code="-", size="-"):
        # Request targets may contain user-supplied secrets.
        self.log("info", "HTTP status %s", code)



app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False, request_handler=PrivateRequestHandler)
