"""로컬 서버. 실행: python server.py [포트]  (기본 8080, 이 PC에서만 접속)"""
import http.server, socketserver, sys, os, functools

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
ROOT = os.path.dirname(os.path.abspath(__file__))

class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8',
                      '.css': 'text/css; charset=utf-8'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('127.0.0.1', PORT), functools.partial(H, directory=ROOT)) as s:
    print(f'http://localhost:{PORT}  (종료: Ctrl+C)')
    s.serve_forever()
