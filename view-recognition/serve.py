"""Serve only the isolated experiment and the three pinned runtime files."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = {
    '/view-recognition/index.html': 'text/html',
    '/view-recognition/demo.mjs': 'text/javascript',
    '/view-recognition/view.mjs': 'text/javascript',
    '/view-recognition/views.onnx': 'application/octet-stream',
    '/public/ort.wasm.min.js': 'text/javascript',
    '/public/ort-wasm-simd-threaded.mjs': 'text/javascript',
    '/public/ort-wasm-simd-threaded.wasm': 'application/wasm',
}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/':
            self.send_response(302)
            self.send_header('Location', '/view-recognition/index.html')
            self.end_headers()
            return
        if self.path not in FILES:
            self.send_error(404)
            return
        file = ROOT / self.path[1:]
        if not file.is_file():
            self.send_error(404)
            return
        data = file.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', FILES[self.path])
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)


if __name__ == '__main__':
    if not (ROOT / 'view-recognition/views.onnx').is_file():
        raise SystemExit('Train or place the local views.onnx in view-recognition/ first.')
    with ThreadingHTTPServer(('127.0.0.1', 43918), Handler) as server:
        print('View recognition lab at http://127.0.0.1:43918/', flush=True)
        server.serve_forever()
