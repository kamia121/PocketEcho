# PocketEcho

[Open PocketEcho](https://kamia121.github.io/PocketEcho/) in Safari. Use only deidentified teaching loops for noncommercial research. This prototype is unvalidated and must not be used for diagnosis or treatment.

## iPhone setup

1. Let the app finish saving, then tap Share and Add to Home Screen.
2. Open the new icon online once and select Verify models. Check that all three load. Reopen in airplane mode to confirm offline use.
3. Record a centered A4C view or open a short loop. Review the phase pairs and contours. Discard before applying a downloaded update.

A and B comparisons use the original full frame and the selected corrections. The camera records a display. It does not acquire ultrasound. Single-plane raw median EF includes flagged estimates. A blank clip can yield a plausible number. The colors indicate heuristic checks of tracing geometry and agreement, never clinical accuracy. Repeated loops can falsely agree. RV FAC is manual.

## Privacy and distribution

No recording upload endpoint, analytics, or saved case history. The phone requests static software from GitHub Pages and three pinned model files from the upstream GitHub project. Those hosts receive ordinary request metadata. Verification uses SHA-256. The app caches software and models locally and can retain the interrupted processing stage. Browser storage can be evicted. A public installation is not a controlled clinical environment.

[SimpsonEF](https://github.com/gowthamaanp/simpsonef) by Gowthamaan Palani and Ganapathy Krishnamurthi. The browser pipeline has been adapted for worker execution and quality review. See the [source license](public/LICENSE-SimpsonEF.txt), [model terms](public/MODEL_LICENSE.md), [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), and [EchoNet-Dynamic](https://echonet.github.io/dynamic/). No weights or recordings are distributed in this repository. [ONNX Runtime Web 1.20.1](public/LICENSE-ORT.txt) runs locally.

## Development

Use Node 24. Run `node build.mjs && node tests/check.mjs`, then serve dist over HTTPS or localhost. A push to main builds and deploys GitHub Pages. The service worker stages a hash-verified copy in a new cache. Reload with the update button when finished with the current clip. Roll back by reverting the offending commit on main.

The separate inference job uses ffmpeg, curl and `node --experimental-vm-modules tests/model.cjs`. It downloads a checksum-pinned [educational clip from Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Cardiogenic-shock-following-administration-of-propofol-and-fentanyl-in-a-healthy-woman-a-case-report-1752-1947-5-382-S3.ogv) and tests it alongside a blank negative control. This is software regression testing only.

## Pair review (0.6.1)

The raw EF includes all finite pairs. The first review shows the unflagged pair closest to the unflagged median when one is available. If all fail, inspect the red warning and retake the clip. An optional screened median appears for partially flagged recordings when at least two pairs pass, a majority pass, their range is at most 10 percentage points, and there is no detected glare or stabilization failure. Including or excluding a pair changes only the separate selection median. The raw EF and quality warning stay visible.

The worker compares each ED and ES trace to the coordinate-wise median of up to five FrameTracer predictions centered on that phase. It flags a displacement above 32% of the reference long axis at one point or above 18% at five or more points. These are experimental heuristics. Both tracers can fail together. Variation across beats can be real, and removing beats can bias the result. There is no clinical validation or change to trained weights.
