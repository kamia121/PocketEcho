# PocketEcho view recognition experiment

This standalone browser demo suggests A4C, PLAX, LV short axis (PSAX), or subcostal four chamber (SC4) from a centered teaching loop. It can also return **Unknown**. Verify every suggestion manually. A2C, mixed views and unfamiliar images can receive incorrect labels. Research only. No clinical use.

## Run locally

With Python 3 and the locally trained `view-recognition/views.onnx` present, run the following from the repository or bundle root.

```sh
python3 view-recognition/serve.py
```

Open <http://127.0.0.1:43918/> in Chromium and select a short, deidentified video, for example an H.264 MP4. Use one view per file with the sector centered. Clear the clip when done. Stop the server with Ctrl+C. The demo reads the file locally and sends no video to the server. The server only serves the experiment and PocketEcho's existing ONNX Runtime Web files. No installation, app service worker or network connection is needed for the prepared bundle.

The repository excludes weights. Train locally with the instructions below if starting from a Git checkout. No changes to PocketEcho's view, framing, EF calculation, build, or MIMIC protocol are required. Keep this experiment off the measurement path.

## How it works

The browser takes the midpoint of each of six equal time bins, center-crops a square and scales grayscale pixels to 64 × 64 in [0,1]. The input check rejects any sampled frame with standard deviation below 10 gray levels or clips with fewer than three transitions where at least 2% of pixels change by six or more gray levels. This heuristic can miss noisy freezes or reject low-motion clips.

A compact CNN produces seven logits per frame. PLHLA maps to PLAX, PMVLSA/PPMLSA/PMASA to LV PSAX and SC4C to SC4. A4C retains its label. A5C, PASA and PMPALA are competing classes that map to Unknown. A suggestion needs the highest mean softmax score, at least 0.85 on average and at least five frame votes. Scores are uncalibrated. This is a closed set with optional rejection. It cannot reliably detect all unfamiliar views.

## Reproduce from source

Use Python 3.12 with PyTorch 2.8.0 CPU, NumPy 2.3.5, PyAV 16.1.0 and ONNX 1.18.0. Evaluation also needs Playwright for Python (tested with 1.62.0) and Chromium. Use a separate data directory outside the checkout. Download about 6.6 GB. Preparation verifies the archive and split files against pinned SHA-256 digests.

```sh
data=$(mktemp -d)
base=https://huggingface.co/datasets/bgx666/EV9V/resolve/0a6ae6dca43dbbfdd03fc2e24a59b2590c7a7eed
for name in Videos.tar train_labeled.txt validation_labeled.txt test_labeled.txt; do
  curl --retry 3 -fL "$base/$name" -o "$data/$name" || exit 1
done
python3 view-recognition/prepare.py "$data"
python3 view-recognition/train.py "$data" view-recognition/views.onnx
python3 view-recognition/evaluate.py "$data/test.npz"
node --test tests/views.test.mjs
```

Use only the published EV9V splits. No MIMIC clips, measurements, or phone recordings were used. Training sampled one of six frames per movie each epoch with scale, shift, intensity and noise augmentation. The checkpoint minimizes clip-level cross entropy on 567 validation clips across 32 epochs of training on 3,683 clips. Results can vary across systems. The evaluated ONNX file is 387,316 bytes with SHA-256 `cceb309c21a524fc8ba5f86515eb226803559efab9c57d34f5ea62f888277166`.

## Initial engineering test

The table counts clips by reference row and suggested column. Chromium ran the exported ONNX model with the same input and suggestion checks used by the demo on six PyAV-prepared frames per clip. These counts exclude browser video decoding and seeking differences.

| EV9V test label | A4C | PLAX | PSAX | SC4 | Unknown |
| --- | ---: | ---: | ---: | ---: | ---: |
| A4C | 191 | 0 | 0 | 0 | 40 |
| PLAX | 0 | 268 | 0 | 0 | 7 |
| LV PSAX | 0 | 0 | 99 | 0 | 79 |
| SC4 | 0 | 0 | 0 | 32 | 3 |
| A5C | 1 | 0 | 0 | 0 | 39 |
| PASA | 0 | 0 | 2 | 0 | 39 |
| PMPALA | 0 | 0 | 1 | 0 | 87 |

590 of 719 supported clips received the correct suggestion. Four of 169 explicitly unsupported clips received suggestions. Across all 888 clips there were 594 suggestions and 294 abstentions. LV PSAX coverage is particularly limited. This single-source test does not establish patient independence, performance on A2C, phone recordings, different equipment, or clinical accuracy. Separately, a browser file-input check with four transcoded test clips returned PLAX, PSAX and SC4 correctly and abstained on A4C. A synthetic black clip returned Unknown.

Before considering integration, evaluate independent camera recordings, A2C, off-axis and mixed views, measure per-class coverage and false suggestions, and test iPhone latency. Preserve manual selection and the fixed EF validation baseline.

## Sources

[EV9V](https://huggingface.co/datasets/bgx666/EV9V), Bo Gou et al., *Spatio-Temporal Fusion Model for Standard View Classification of Echocardiographic Videos*, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This experiment samples and rescales frames, groups labels and trains new weights. No original recordings are distributed. PocketEcho code and documentation follow the repository LICENSE. ONNX Runtime Web retains its MIT notice in public/LICENSE-ORT.txt.
