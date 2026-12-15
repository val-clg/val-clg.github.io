"""Sert ce dossier sur le port 5189 et enregistre les images envoyées par POST /save/<dossier>/<nom>.png dans out/."""
import http.server, os, re
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "out")
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def translate_path(self, path):  # /assets/… : les images de l'appli (le K chrome du logo pour la bannière Officiel)
        if path.startswith("/assets/"): return os.path.join(ROOT, "..", "..", path.split("?")[0].lstrip("/"))
        return super().translate_path(path)
    def do_POST(self):
        m = re.fullmatch(r"/save/([a-z0-9_-]+)/([a-z0-9_-]+\.(?:png|webp))", self.path)
        if not m: self.send_response(404); self.end_headers(); return
        d = os.path.join(OUT, m.group(1)); os.makedirs(d, exist_ok=True)
        open(os.path.join(d, m.group(2)), "wb").write(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", 5189), H).serve_forever()
