# Licenses and third-party notices

PocketEcho is licensed for noncommercial use only. Its own source code and documentation are under the [PolyForm Noncommercial License 1.0.0](LICENSE). Research, teaching, personal study and use by universities, public health organizations and other noncommercial organizations are allowed. Selling the software, building it into a paid product or service, or other use for commercial advantage needs separate written permission from the copyright holder.

PocketEcho is research and teaching software. It is not a medical device, has not been cleared by any regulator, and must not be used for diagnosis or treatment decisions.

Some parts of the app come from other projects and keep their own terms. Each one's license text is in this repository and is served with the app.

| Component | Used for | Code terms | Weight or data terms |
| --- | --- | --- | --- |
| [SimpsonEF](https://github.com/gowthamaanp/simpsonef) by Gowthamaan Palani and Ganapathy Krishnamurthi | LV tracing and Simpson's EF pipeline adapted in `public/worker.js` | MIT ([public/LICENSE-SimpsonEF.txt](public/LICENSE-SimpsonEF.txt)) | CC BY-NC 4.0 and the EchoNet-Dynamic Research Use Agreement ([public/MODEL_LICENSE.md](public/MODEL_LICENSE.md)) |
| [EchoNet-RV](https://github.com/echonet/RV) by Tokodi et al. | Optional RV segmentation, converted by `models/export.py` | GPL v3 ([public/LICENSE-RV.md](public/LICENSE-RV.md)) | GPL v3, as distributed upstream |
| [PLAX EF model](https://huggingface.co/Jeff4899/202509_PLAX_EF) by Gao, Yurk and Abu-Mostafa | Optional PLAX video model, converted by `models/plax.py` | Not applicable | CC BY-NC 4.0; labels derived from MIMIC-IV-ECHO |
| PocketEcho atrial models v1 and v2 | LA and RA segmentation, trained by `models/atria.py` | PolyForm Noncommercial 1.0.0 | CC BY-NC 4.0; trained on CardiacUDC ([models/README.md](models/README.md)) |
| [ONNX Runtime Web 1.20.1](https://github.com/microsoft/onnxruntime) | Local model execution | MIT ([public/LICENSE-ORT.txt](public/LICENSE-ORT.txt)) | Not applicable |

The MIT-licensed code is reused here under its MIT terms, and its copyright notices must be kept. The MIT license does not restrict PocketEcho from adding the noncommercial condition to PocketEcho's own work.

The EchoNet-RV component stays under GPL v3. The RV model files are built separately and downloaded only on request, and PocketEcho's noncommercial license does not apply to them or to any GPL v3 code. Anyone who redistributes the RV files must follow GPL v3.

No recordings, DICOMs, MIMIC files or trained weights are committed to this repository. Datasets used for training or testing, including EchoNet-Dynamic, CardiacUDC and MIMIC-IV-ECHO, are governed by their providers' agreements, which you must accept yourself before using them.

This file is a summary, not legal advice. Where it differs from a license text, the license text controls.
