"""Serve only the SaveFood design prototype on localhost."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent


class PrototypeHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = unquote(urlsplit(self.path).path).lstrip('/') or 'index.html'
        target = (ROOT / path).resolve()
        allowed = path in {'index.html', 'SaveFood.html', 'styles.css', 'app.js', 'export-design.js'} or path.startswith('assets/')
        if not allowed or not target.is_relative_to(ROOT) or not target.is_file():
            self.send_error(404)
            return
        super().do_GET()

    def do_HEAD(self):
        self.send_error(405)


if __name__ == '__main__':
    import os
    os.chdir(ROOT)
    print('SaveFood: http://127.0.0.1:4175', flush=True)
    ThreadingHTTPServer(('127.0.0.1', 4175), PrototypeHandler).serve_forever()
