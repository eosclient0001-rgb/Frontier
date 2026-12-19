#====================================================================================================================================
#                                                       SERVELAUNCHER.PY
#====================================================================================================================================
# 🧩 Minimal local static server for the Frontier Launchbay prototype bound to 0.0.0.0

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import mimetypes
import os

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("font/otf", ".otf")


def ParseArguments():
    Parser = argparse.ArgumentParser(description="Serve Frontier Launchbay locally.")
    Parser.add_argument("--port", type=int, default=8780, help="TCP port to bind (default: 8780)")
    Parser.add_argument("--host", default="0.0.0.0", help="Bind address (default: 0.0.0.0)")
    return Parser.parse_args()


class NoCacheStaticRequest(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


def RunServer():
    Options = ParseArguments()
    Directory = Path(__file__).resolve().parent
    os.chdir(Directory)
    StaticRequest = partial(NoCacheStaticRequest, directory=str(Directory))
    Server = ThreadingHTTPServer((Options.host, Options.port), StaticRequest)
    print(f"Frontier Launchbay serving {Directory} at http://{Options.host}:{Options.port}/")
    try:
        Server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        Server.server_close()


if __name__ == "__main__":
    RunServer()
