"""Sample the pinned EV9V archive without unpacking filenames to disk."""
import hashlib
import io
import sys
import tarfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import av
import numpy as np

HASHES = {
    'train_labeled.txt': '9a4c84182af991f64466083d47b274ec4c482853ab004ce9b8d83a950f9b131a',
    'validation_labeled.txt': '35fc28697b0849bc3851df59a8acb6f81762bc5891a9e2279648abc0f8937824',
    'test_labeled.txt': 'ac9e7304fae8c08d94547c4e6a2816de6866b438ed551752c569b0d9291c9f72',
    'Videos.tar': '1d991e766949e35bc88b9fb07ff2485acffaa98ee7f956c10935c3a1765593ef',
}
# Keep the last three out of PocketEcho's measurement views.
GROUPS = [('A4C',), ('PLHLA',), ('PMVLSA', 'PPMLSA', 'PMASA'), ('SC4C',),
          ('A5C',), ('PASA',), ('PMPALA',)]
N = 6


def sample(movie):
    with av.open(io.BytesIO(movie)) as container:
        stream = container.streams.video[0]
        stream.thread_count = 1
        targets = ((np.arange(N) + .5) * stream.frames / N).astype(int)
        frames = []
        for i, frame in enumerate(container.decode(video=0)):
            if i == targets[len(frames)]:
                # EV9V movies are 4:3. Use the central square.
                if (frame.width, frame.height) != (320, 240):
                    raise ValueError('Unexpected geometry')
                gray = frame.to_ndarray(format='gray')
                crop = av.VideoFrame.from_ndarray(gray[:, 40:280].copy(), format='gray')
                frames.append(crop.reformat(width=64, height=64, interpolation='AREA').to_ndarray())
                if len(frames) == N:
                    return np.stack(frames)
    raise ValueError('Incomplete clip')


def prepare(root):
    labels = {}
    for name, expected in HASHES.items():
        with (root / name).open('rb') as file:
            if hashlib.file_digest(file, 'sha256').hexdigest() != expected:
                raise ValueError('Unexpected digest for ' + name)
        if name.endswith('.txt'):
            for row in (root / name).read_text().splitlines():
                key, view = row.split()
                if key in labels:
                    raise ValueError('Duplicate clip')
                labels[key] = (name.split('_')[0], next(i for i, g in enumerate(GROUPS) if view in g))

    records = []
    with tarfile.open(root / 'Videos.tar', 'r:') as archive, ThreadPoolExecutor(4) as pool:
        for member in archive:
            if not member.isfile() or not member.name.endswith('.mp4'):
                continue
            split, label = labels.pop(Path(member.name).stem)
            # Bound outstanding movie buffers while decoding.
            if len(records) >= 12:
                records[-12][2].result()
            records.append((split, label, pool.submit(sample, archive.extractfile(member).read())))
            if len(records) % 500 == 0:
                print(len(records), flush=True)
    if labels:
        raise ValueError('Missing labeled movies')
    for split in ('train', 'validation', 'test'):
        rows = [(y, job.result()) for s, y, job in records if s == split]
        np.savez(root / (split + '.npz'), x=np.stack([x for _, x in rows]), y=[y for y, _ in rows])
        print(split, len(rows))


if __name__ == '__main__':
    prepare(Path(sys.argv[1]))
