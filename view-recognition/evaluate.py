"""Run the ONNX model and the actual suggestion rules in Chromium on prepared frames."""
import base64
import gzip
import io
import shutil
import sys
from pathlib import Path
from threading import Thread

import av
import nibabel as nib
import numpy as np
from playwright.sync_api import sync_playwright

from prepare import NAMES, camus_archive, camus_images, camus_split
from serve import ThreadingHTTPServer, Handler

COLUMNS = ['A4C', 'PLAX', 'PSAX', 'SC4', 'A2C', 'unknown']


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
    report(path.stem, matrix)


def camus_video(payload):
    # Encode all frames at 15 fps to exercise real browser seeking and resizing.
    volume = np.asarray(nib.Nifti1Image.from_bytes(gzip.decompress(payload)).dataobj)
    w, h, _ = volume.shape
    buffer = io.BytesIO()
    with av.open(buffer, 'w', format='mp4') as movie:
        stream = movie.add_stream('libx264', rate=15, options={'preset': 'veryfast', 'crf': '20'})
        stream.width, stream.height = w - w % 2, h - h % 2
        stream.pix_fmt = 'yuv420p'
        for image in volume.T:
            gray = image[:stream.height, :stream.width].clip(0, 255).astype(np.uint8)
            movie.mux(stream.encode(av.VideoFrame.from_ndarray(gray, format='gray')))
        movie.mux(stream.encode())
    return buffer.getvalue()


def evaluate_video(page, path):
    matrix = np.zeros((len(NAMES), len(COLUMNS)), dtype=int)
    with camus_archive(path) as archive:
        for patient in range(1, 501):
            if camus_split(patient) != 'test':
                continue
            for label, payload in camus_images(archive, patient):
                page.set_input_files('#file', {'name': 'loop.mp4', 'mimeType': 'video/mp4',
                                               'buffer': camus_video(payload)})
                page.wait_for_selector('#clear:visible')
                result = page.locator('#result')
                prediction = result.get_attribute('data-view')
                if prediction not in COLUMNS:
                    raise RuntimeError(result.inner_text())
                matrix[label, COLUMNS.index(prediction)] += 1
                page.click('#clear')
    report('CAMUS browser MP4', matrix)


def report(title, matrix):
    print(title, COLUMNS)
    for name, row in zip(NAMES, matrix):
        print(name, row.tolist())
    correct = sum(matrix[NAMES.index(name), i] for i, name in enumerate(COLUMNS[:-1]))
    suggested = matrix[:, :-1].sum()
    print('correct', correct, 'suggested', suggested, 'wrong', suggested - correct,
          'unknown', matrix[:, -1].sum(), 'total', matrix.sum())


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        page = browser.new_page(viewport={'width': 390, 'height': 844})
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        for path in sys.argv[1:]:
            if Path(path).suffix == '.zip':
                evaluate_video(page, Path(path))
            else:
                evaluate(page, Path(path))
        browser.close()
        server.shutdown()
