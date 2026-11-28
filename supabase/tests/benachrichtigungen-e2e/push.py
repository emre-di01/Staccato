# Nachgebauter Web-Push-Dienst (HTTPS wie die echten): nimmt jede Meldung an (201) und zählt sie
import json, ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
N = {'n': 0}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        self.rfile.read(int(self.headers.get('Content-Length') or 0)); N['n'] += 1
        self.send_response(201); self.send_header('Content-Length', '0'); self.end_headers()
    def do_GET(self):
        b = json.dumps(N).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
srv = ThreadingHTTPServer(('', 8080), H)
k = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); k.load_cert_chain('/z/push.pem', '/z/push.key')
srv.socket = k.wrap_socket(srv.socket, server_side=True)
srv.serve_forever()
