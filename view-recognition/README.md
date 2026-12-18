# PocketEcho view recognition experiment V2

This standalone browser demo suggests A2C, A4C, PLAX, LV short axis (PSAX), or subcostal four chamber (SC4) from a centered teaching loop. It can also return **Unknown**. Verify every suggestion manually. The A2C training examples come from one source. Mixed and unfamiliar views can receive incorrect labels. Research only. No clinical use.

## Run locally

With Python 3 and the locally trained `view-recognition/views.onnx` present, run the following from the repository or bundle root.

```sh
python3 view-recognition/serve.py
```

Open <http://127.0.0.1:43918/> in Chromium and select a short, deidentified video, for example an H.264 MP4. Use one view per file with the sector centered. Clear the clip when done. Stop the server with Ctrl+C. The demo reads the file locally and sends no video to the server. The server only serves the experiment and PocketEcho's existing ONNX Runtime Web files. No installation, app service worker or network connection is needed for the prepared bundle.

The repository excludes weights. Train locally with the instructions below if starting from a Git checkout. No changes to PocketEcho's view, framing, EF calculation, build, or MIMIC protocol are required. Keep this experiment off the measurement path.

## How it works

The browser takes the midpoint of each of six equal time bins, center-crops a square and scales grayscale pixels to 64 × 64 in [0,1]. The input check rejects any sampled frame with standard deviation below 10 gray levels or clips with fewer than three transitions where at least 2% of pixels change by six or more gray levels. This heuristic can miss noisy freezes or reject low-motion clips.

A compact CNN produces eight logits per frame. PLHLA maps to PLAX, PMVLSA/PPMLSA/PMASA to LV PSAX and SC4C to SC4. CAMUS 2CH maps to A2C and 4CH maps to A4C. EV9V A4C retains its label. A5C, PASA and PMPALA are competing classes that map to Unknown. A suggestion needs the highest mean softmax score, at least 0.85 on average and at least five frame votes. Scores are uncalibrated. This is a closed set with optional rejection. It cannot reliably detect all unfamiliar views.

## Reproduce from source

Use Python 3.12 with PyTorch 2.8.0 CPU, NumPy 2.3.5, PyAV 16.1.0, NiBabel 5.3.2 and ONNX 1.18.0. Evaluation also needs Playwright for Python (tested with 1.62.0) and Chromium with H.264 support for the video test. Use a separate data directory outside the checkout. Download about 10 GB. Preparation verifies the archive and split files against pinned SHA-256 digests.

```sh
data=$(mktemp -d)
base=https://huggingface.co/datasets/bgx666/EV9V/resolve/0a6ae6dca43dbbfdd03fc2e24a59b2590c7a7eed
for name in Videos.tar train_labeled.txt validation_labeled.txt test_labeled.txt; do
  curl --retry 3 -fL "$base/$name" -o "$data/$name" || exit 1
done
curl --retry 3 -fL "https://huggingface.co/datasets/miyuki17/camus_niigz_20250706/resolve/a9ca08bef715a4f91f671e0461adbf9eb80db641/camus_niigz_20250706.zip" -o "$data/camus.zip" || exit 1
python3 view-recognition/prepare.py "$data"
python3 view-recognition/train.py "$data" view-recognition/views.onnx
python3 view-recognition/evaluate.py "$data/test.npz" "$data/camus-test.npz" "$data/camus.zip"
node --test tests/views.test.mjs
```

## Training and evaluation design

The original EV9V split contains 3,683 training, 567 validation and 888 test clips. CAMUS contributes one 2CH and one 4CH half-cycle per patient. Both sequences stay together. We used the patient ranges documented by [the zea conversion](https://huggingface.co/datasets/zeahub/camus) on the pinned NIfTI archive below. Patients 1–400 train the model, 401–450 select the checkpoint and 451–500 are held out for testing. No segmentation masks or EF labels enter the network. No MIMIC data, EchoNet downloads or phone recordings were used.

V2 trains from scratch for 40 epochs. Each epoch draws one of six sampled frames per EV9V clip and two independent draws per CAMUS sequence. Augmentation varies scale, translation, brightness, gain and noise. The selection score averages the two datasets' validation cross entropies equally after averaging frame probabilities within each clip. The original 0.85 and five-vote cutoffs are unchanged. Training can vary across systems.

Chromium evaluates the exported ONNX model through the same suggestion rules as the demo. The prepared-frame tests use six grayscale frames per sequence. The separate CAMUS file-picker check encodes the same held-out sequences in memory as H.264 at 15 fps, dropping an odd final row or column for encoding, then exercises browser decoding, seeking, scaling and clearing. These are two evaluations of the same 50 patients. Do not pool the counts. A browser with a missing codec will fail the file-picker test.

## Results

The selected checkpoint was epoch 39. The evaluated ONNX file is 388,344 bytes with SHA-256 `b30886ae5cbdff7e952a24a8c4d486fe69646a34b43f8899cca53d6cfcc110ad`.

Both prepared CAMUS frames and the Chromium file-picker test returned the following counts for V2. V1 results use prepared frames only.

| Reference | Clips | V1 correct | V2 correct | V2 incorrect | V2 unknown |
| --- | ---: | ---: | ---: | ---: | ---: |
| CAMUS A2C | 50 | unsupported | 48 | 0 | 2 |
| CAMUS A4C | 50 | 23 | 50 | 0 | 0 |

V1 labeled one A2C clip as A4C and abstained on 49. V2 made 98 correct suggestions on 100 clips from the 50 held-out CAMUS patients. These results do not demonstrate generalization to another site.

On EV9V prepared frames, A4C coverage fell by 22 clips while LV PSAX coverage increased by seven. All named errors came from unsupported views. V2 made five incorrect suggestions on those clips, up from four in V1. Investigate the A4C coverage drop on independent data before any rollout.

| EV9V reference | Clips | V1 correct suggestions | V2 correct suggestions | V2 wrong suggestions | V2 unknown |
| --- | ---: | ---: | ---: | ---: | ---: |
| A4C | 231 | 191 | 169 | 0 | 62 |
| PLAX | 275 | 268 | 267 | 0 | 8 |
| LV PSAX | 178 | 99 | 106 | 0 | 72 |
| SC4 | 35 | 32 | 32 | 0 | 3 |
| A5C | 40 | — | — | 1 A4C | 39 |
| PASA | 41 | — | — | 2 PSAX | 39 |
| PMPALA | 88 | — | — | 2 PSAX | 86 |
| Total | 888 | 590 | 574 | 5 | 309 |

CAMUS supplies all A2C training examples, so the network could rely on scanner or preprocessing differences. Confirm on independent A2C clips and camera recordings before considering any integration. Measure wrong suggestions and abstentions separately. Patient independence across EV9V clips has not been verified. These tests do not establish clinical accuracy or iPhone performance.

## Sources and terms

[CAMUS](https://www.creatis.insa-lyon.fr/Challenge/camus/) via the [NIfTI-GZ conversion](https://huggingface.co/datasets/miyuki17/camus_niigz_20250706/tree/a9ca08bef715a4f91f671e0461adbf9eb80db641), for noncommercial scientific research under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). S. Leclerc, E. Smistad, J. Pedrosa, A. Ostvik, et al., “Deep Learning for Segmentation using an Open Large-Scale Dataset in 2D Echocardiography,” IEEE Transactions on Medical Imaging, vol. 38, no. 9, pp. 2198–2210, Sept. 2019. [DOI 10.1109/TMI.2019.2900516](https://doi.org/10.1109/TMI.2019.2900516).

[EV9V](https://huggingface.co/datasets/bgx666/EV9V), Bo Gou et al., *Spatio-Temporal Fusion Model for Standard View Classification of Echocardiographic Videos*, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This experiment samples and rescales frames, groups labels and trains new weights. The V2 weights in the research bundle carry CC BY-NC-SA 4.0 with the attribution above. No original recordings are distributed. PocketEcho code and documentation follow the repository LICENSE. ONNX Runtime Web retains its MIT notice in public/LICENSE-ORT.txt.
