"""Serve o build web do app (pasta dada no 1º argumento) com fallback de SPA, na porta dada no 2º argumento (padrão 8765)."""
import http.server, os, sys
R = os.path.abspath(sys.argv[1])
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=R, **k)
    def send_head(s):
        p = s.translate_path(s.path)
        if not os.path.exists(p):
            alt = p.rstrip('/') + '.html'
            s.path = s.path.split('?')[0].rstrip('/') + '.html' if os.path.exists(alt) else '/index.html'
        return super().send_head()
    def log_message(s, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[2]) if len(sys.argv) > 2 else 8765), H).serve_forever()
