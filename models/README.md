# PocketEcho research models

All inference runs locally. This is unvalidated research software. There is no automatic verification of view, orientation, anatomic landmarks, image quality or diagnostic accuracy. Use only deidentified teaching material. Do not use for patient care.

## A4C atrial model v1

[Checkpoint](https://github.com/kamia121/PocketEcho/releases/tag/atria-v1) · [Training code](atria.py) · [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)

A small encoder-decoder trained from scratch with four foreground classes and spatial coordinate channels. The app uses LV and RV locations as orientation checks and extracts LA and RA areas. Input is a centered 112 x 112 grayscale square with apex up and RV on the left. The orientation switch mirrors the input and maps the resulting contours back. The app takes the largest component per class, rejects clipped, fragmented and inconsistent atrial masks, and approximates the outside border with 18 editable points. Draft selection uses a separate local peak in area for each atrium over up to 3 seconds at 12 Hz. A peak may be a different beat for each chamber. This does not identify valve opening. Inspect the annular boundary, veins and appendage and replace the frame or adjust the polygon as necessary. Use the same calibrated scale only if zoom and framing remain fixed.

### Data and attribution

- Xiaowei Xu et al., [cardiacUDC_dataset](https://www.kaggle.com/datasets/xiaoweixumedicalai/cardiacudc-dataset). Jiewen Yang et al., [GraphEcho](https://arxiv.org/abs/2309.11145), ICCV 2023.
- [MedOtter conversion, pinned revision](https://huggingface.co/datasets/MedOtter/CardiacUDC/tree/62dc032ee1fc1b319d726ef485700d13773c15e7). The card describes the original data as [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) and tags the conversion CC BY-NC 4.0. This project restricts the model to noncommercial research. No dataset files are redistributed.
- Only sparse frames containing all four labels were used. All dense re-annotations were excluded. The held-out groups have SHA-256(group_id) modulo 5 equal to zero. Grouping protects against known duplicate recordings. Independent patient identity across folders is unconfirmed. Training used 1,152 frames from 231 groups. Testing used 260 frames from 52 other groups in the same source dataset. The split is internal and excludes partial labels.
- Center crop, downsample, per-image normalization, affine, gamma and noise augmentation. AdamW for 32 epochs with weighted cross-entropy and soft Dice loss. Exported as ONNX opset 17. No training is performed on the phone.

### Internal checks

| Chamber | Mean frame Dice (PyTorch masks) | Median absolute area error | 90th percentile absolute area error |
| --- | ---: | ---: | ---: |
| LA | 0.8785 | 11.9% | 37.9% |
| RA | 0.9053 | 7.2% | 27.4% |

The area test runs the exported model in ONNX Runtime Web WASM, including contour extraction and geometry checks. Both atria produced usable polygons on all 260 frames. Error is 100 times the absolute difference between polygon area and reference mask pixel count divided by reference pixel count on the 112 grid. The test script reports sorted values at zero-based indices floor(0.5 N) and floor(0.9 N). Results are frame-weighted and frames are correlated. This test does not evaluate phase selection, conversion to cm², camera motion, glare, screen recordings, independent sites or iPhone performance. No cutoffs have been clinically validated.

### Reproduce locally

With Python 3.12, torch 2.8.0, numpy 1.26.4, pyarrow 19.0.1, opencv-python-headless 4.10.0.84 and onnx 1.18.0, use a private working directory outside the repository. Training may differ by platform. The public build accepts only the released checkpoint digest.

```sh
work=$(mktemp -d)
curl -fLsS https://huggingface.co/datasets/MedOtter/CardiacUDC/resolve/62dc032ee1fc1b319d726ef485700d13773c15e7/annotated/train-00000-of-00001.parquet -o "$work/data.parquet"
python models/atria.py "$work/data.parquet" "$work/local.bin"
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH=models python -c 'from atria import load, Path, sys; load(Path(sys.argv[1]))[1].byte().numpy().tofile(sys.argv[2])' "$work/data.parquet" "$work/heldout.raw"
# After building dist with the released A4C model and PLAX as in the Pages workflow
HELDOUT="$work/heldout.raw" node --experimental-vm-modules tests/multiview.cjs
```

## PLAX video model

Zhiyuan Gao, Dominic Yurk and Yaser S. Abu-Mostafa, [Machine Learning with Scarce Data: Ejection Fraction Prediction Using PLAX View](https://proceedings.mlr.press/v301/gao26a.html) and Gao et al., Learning from Scarce Labels: Multi-View Echocardiography for Ejection Fraction Prediction. [Source model](https://huggingface.co/Jeff4899/202509_PLAX_EF) · [Author example](https://colab.research.google.com/drive/1E2IWrfpBIKI4cBoBTCn3OLwEK9o3GTMM) · [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).

PocketEcho converts only the authors' 0_2_r21d.pth checkpoint to ONNX with half-precision weight storage and float computation. The published ensemble's performance cannot be assigned to this version. The browser uses a square crop and samples at 15 Hz, equivalent to the example's every-other-frame policy for 30 fps clips. It requires at least 2 seconds, pads short inputs to 64 frames with black, and uses RGB normalization from the example. Longer clips are truncated. The optional model is cached in seven pieces. It produces a scalar without contours. The authors' 30 fps sample returned 55.23% in the local WASM test. The notebook shows 55.3%. Agreement on that clip checks conversion only. A cropped, oblique, off-axis or entirely unrelated video can generate plausible values.

## Guided SC4 and PSAX

These modes use a geometric model with an image-based contour fit. There are no trained view-specific networks for these two modes in this release. The user selects both phases and provides landmarks. The algorithm initializes SC4 LV from a half ellipse through the valve hinges and apex, or interpolates a longer trace. PSAX uses a closed spline. A constrained search along the normals favors dark-to-bright transitions with penalties for displacement and changes in offset. Landmarks remain fixed. A weak response or invalid contour can prevent a fit. Synthetic circle, half-ellipsoid and blank-image tests check the math only.

SC4 single-plane LV disc EF is an experimental geometric extrapolation. An incomplete apex or a foreshortened view invalidates the assumption. PSAX LV and RV FAC describe change in a single cross-section, affected by through-plane motion. Do not apply RV-focused apical FAC reference ranges or interpret PSAX FAC as EF. See [ASE chamber quantification guidance](https://www.asecho.org/wp-content/uploads/2025/04/2015_ChamberQuantificationREV.pdf) for standard methods.
