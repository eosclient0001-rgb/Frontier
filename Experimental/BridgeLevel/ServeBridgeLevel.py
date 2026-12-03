# SERVEBRIDGELEVEL.PY
# 🌉 Static server for the Level 1 bridge prototype: serves the repository root (the level imports shared math and
#    renders everything procedurally) and sends "/" straight to the level page.
# 📝 Usage: python3 Experimental/BridgeLevel/ServeBridgeLevel.py [port]   (default 8120, binds 0.0.0.0)

import http.server
import os
import sys

RepositoryRoot = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LevelPage      = '/Experimental/BridgeLevel/'


class BridgeRequest(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *Arguments, **Options):
        super().__init__(*Arguments, directory=RepositoryRoot, **Options)

    def do_GET(self):
        if self.path in ('/', '/index.html'):
            self.send_response(302)
            self.send_header('Location', LevelPage)
            self.end_headers()
            return
        super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()

    def log_message(self, *Arguments):
        pass


if __name__ == '__main__':
    Port = int(sys.argv[1]) if len(sys.argv) > 1 else 8120
    Server = http.server.ThreadingHTTPServer(('0.0.0.0', Port), BridgeRequest)
    print(f'Bridge level serving {RepositoryRoot} on http://0.0.0.0:{Port}/', flush=True)
    Server.serve_forever()
