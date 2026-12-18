"""Run the ONNX model and the actual suggestion rules in Chromium on EV9V frames."""
import base64
import shutil
import sys
from pathlib import Path
from threading import Thread

import numpy as np
from playwright.sync_api import sync_playwright

from serve import ThreadingHTTPServer, Handler

NAMES = ['A4C', 'PLAX', 'PSAX', 'SC4', 'A5C', 'PASA', 'PMPALA']
COLUMNS = NAMES[:4] + ['unknown']


def evaluate(page, path):
    with np.load(path) as data:
        x, y = data['x'], data['y']
    matrix = np.zeros((len(NAMES), len(COLUMNS)), dtype=int)
    for i in range(0, len(y), 32):
        batch = x[i:i+32]
        predictions = page.evaluate("""async encoded => {
          const {recognize, frames, side} = await import('./view.mjs')
          const {infer} = await import('./demo.mjs')
          const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
          const stride = frames * side * side, views = []
          for (let i = 0; i < bytes.length; i += stride) {
            views.push((await recognize(bytes.subarray(i, i+stride), infer)).view)
          }
          return views
        }""", base64.b64encode(batch.tobytes()).decode())
        for label, prediction in zip(y[i:i+len(batch)], predictions, strict=True):
            matrix[label, COLUMNS.index(prediction)] += 1
    print(path.stem, COLUMNS)
    for name, row in zip(NAMES, matrix):
        print(name, row.tolist())
    print('correct', matrix[:4, :4].trace(), 'suggested', matrix[:, :4].sum(),
          'total', matrix.sum(), 'unsupported accepted', matrix[4:, :4].sum())


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        page = browser.new_page()
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        evaluate(page, Path(sys.argv[1]))
        browser.close()
        server.shutdown()
