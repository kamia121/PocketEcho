# MIMIC A4C validation

This folder runs PocketEcho's recorded LV EF analysis on the [MIMIC-IV-ECHO-Ext LV volumes A4C](https://physionet.org/content/mimic-iv-echo-ext-lvvol-a4c/1.0.0/) clips and compares it with the dataset's single-plane A4C EF. It has two arms. The native arm analyses each DICOM clip as a video file. The camera arm analyses an iPhone recording of the same clip playing on a monitor, which is how the app is meant to be used. Together they separate the algorithm's error from the error added by filming a screen.

The dataset is credentialed. Run everything on your own computer, keep the converted videos, recordings and clip-level outputs outside this repository, and share only aggregate results. Do not let the phone sync the recordings to a cloud photo library.

## Requirements

Node 22 or later, ffmpeg, Google Chrome, R 4.3 or later, and Playwright installed outside the repository (`npm install -g playwright`, then `export NODE_PATH="$(npm root -g)"`). On macOS, pass `--channel chrome` so Chrome decodes H.264. Bundled Chromium cannot.

## Native arm

```sh
node build.mjs
DATA=~/Downloads/physionet.org/files/mimic-iv-echo-ext-lvvol-a4c/1.0.0
WORK=~/pe-validation-output
node validation/dicom-video.mjs "$DATA/dicom" "$WORK/native-clips" --sums "$DATA/SHA256SUMS.txt"
node validation/run-app.mjs --clips "$WORK/native-clips" --out "$WORK/native.jsonl" --channel chrome --jobs 3
```

`dicom-video.mjs` reads the JPEG frames straight from each DICOM and writes an H.264 MP4 at the DICOM frame time (CRF 12, full frame, BT.601). Its `manifest.jsonl` also records the ultrasound region and cm per pixel from the DICOM header. `run-app.mjs` serves the built app unmodified on localhost, opens each clip in a fresh page, presses **Suggest crop** and **Analyze LV EF** with default settings (last 2 s), and records the same result object the Analyze button receives, plus the grade shown on the page. Both scripts resume where they stopped. With `--sums`, the converter skips a DICOM until its checksum matches, so a file still downloading is converted on a later run. A clip that failed to convert is retried each run. A clip that fails stays in the output as a harness error so it counts in the denominator.

`--crop full` analyses the whole frame and `--crop sector` uses the DICOM ultrasound region. Decide the primary crop mode before looking at results. The default, Suggest crop, is the closest to what a user would do.

## Camera arm

1. Pick the clips from labels alone, before any app result is seen: `PE_FILELIST="$DATA/FileList.csv" PE_OUTPUT="$WORK" PE_MANIFEST="$WORK/native-clips/manifest.jsonl" Rscript validation/R/run_all.R --steps 0`. This takes one clip per patient and up to 200 clips, spread across EF below 40, 40 to 49 and 50 or more, and writes `camera_subset.txt`.
2. Start `node validation/playback.mjs --clips "$WORK/native-clips" --list "$WORK/camera_subset.txt"` and open the printed address in Chrome on the monitor. Press F for full screen.
3. Put the iPhone on a tripod facing the monitor, with the clip area filling most of the frame. Lock focus and exposure, turn off HDR and Night mode, and set 1080p at 30 fps. Start recording, then press Start. Each clip follows a white slate showing its number. A 200-clip run takes about 20 minutes. The page downloads `playback-log.json` at the end.
4. Copy the recording to the computer and split it: `node validation/split-recording.mjs --recording phone.mov --log playback-log.json --out "$WORK/camera-clips"`. It finds the slates, checks their timing against the log, and cuts each clip to its DICOM duration.
5. Run `run-app.mjs` on `$WORK/camera-clips` with the same settings, writing `$WORK/camera.jsonl`.

The iPhone Camera app records at a higher quality than PocketEcho's own 4-second in-app recorder. To check that difference, record about 20 of the same clips with the in-app recorder and analyse them by hand.

## Analysis

`PE_FILELIST="$DATA/FileList.csv" PE_OUTPUT="$WORK" Rscript validation/R/run_all.R` writes metrics to `$WORK/models`, figures to `$WORK/figures` and a Word file of tables to `$WORK/tables`.

The primary analysis uses one randomly chosen clip per patient (fixed seed). It reports app minus reference bias, 95% limits of agreement, MAE, RMSE, Pearson r and Lin's CCC, each with a patient-cluster bootstrap CI. Sensitivity analyses use all clips, with the same bootstrap and with random-intercept limits of agreement, and the biplane EF as an alternative reference. Reduced EF is scored at 40% and 50% with sensitivity, specificity, predictive values and AUC. The yield table keeps clips without an EF in the denominator. An EF outside 0 to 100% counts as no EF. This rule was added after the 40-clip pilot returned one such value, and the methods should say so. The grade analysis tests whether a red grade picks out errors above 10 EF points. The camera arm reports camera against native on the same clips, and both against the reference.

## Limits

All clips come from GE Vivid scanners at one center, and the reference is a clinical single-plane measurement, not a core-lab tracing. Filming a monitor in one room with one phone does not cover other screens, glare or handheld use. The app analyses a 2-second window, and some clips are under 2 seconds, so few beats are available per clip.
