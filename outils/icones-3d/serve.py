"""Sert ce dossier sur le port 5188 et enregistre les images envoyées par POST /save/<nom>.png dans out/."""
import http.server, os, re
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "out"); os.makedirs(OUT, exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def do_POST(self):
        m = re.fullmatch(r"/save/([a-z0-9_-]+\.png)", self.path)
        if not m: self.send_response(404); self.end_headers(); return
        data = self.rfile.read(int(self.headers["Content-Length"]))
        open(os.path.join(OUT, m.group(1)), "wb").write(data)
        self.send_response(200); self.send_header("Access-Control-Allow-Origin", "*"); self.end_headers(); self.wfile.write(b"ok")
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", 5188), H).serve_forever()
