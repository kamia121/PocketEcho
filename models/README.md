# PocketEcho research models

All inference runs locally. This is unvalidated research software. There is no automatic verification of view, orientation, anatomic landmarks, image quality or diagnostic accuracy. Use only deidentified teaching material. Do not use for patient care.

## A4C atrial models v1 and v2

[Original checkpoint](https://github.com/kamia121/PocketEcho/releases/tag/atria-v1) · [Fine-tuned checkpoint](https://github.com/kamia121/PocketEcho/releases/tag/atria-v2) · [Training code](atria.py) · [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)

A small encoder-decoder trained from scratch with four foreground classes and spatial coordinate channels. The app uses LV and RV locations as orientation checks and extracts LA and RA areas. Input is a centered 112 x 112 grayscale square with apex up and RV on the left. The orientation switch mirrors the input and maps the resulting contours back. The app takes the largest component per class, rejects clipped, fragmented and inconsistent atrial masks, and approximates the outside border with 18 editable points. The app samples at 24 Hz. It fits a short bright ridge in the overlap between each atrial and ventricular mask. A supported fit replaces the valve-facing arc with a straight segment. Each endpoint is an estimated hinge, derived from the mask overlap and ridge orientation. A local gradient can shift a wall point by up to one model pixel. If the ridge is indistinct, the app retains the original arc.

Adjacent samples contribute only where reversible 7 by 7 patch matches agree with nearby borders. Each sample starts from a new segmentation. The tracker skips duplicate pairs and never links different crops. A median length check omits a sample when its roof-to-valve span exceeds 124% of the scan median with at least eight distinct samples. This heuristic may remove real changes and may miss persistent errors. The relative area curve uses native pixels and leaves gaps. Local peaks need a rise and a fall, with a minimum separation of 0.32 seconds. Rankings favor large areas with image support. Each atrium independently prefers a peak with a fitted valve line, edge support and adjacent-frame matches. Otherwise it uses its highest ranked peak or its own fallback frame when no peak is available. A paired score can still help choose a crop, but never overrides a chamber time. The single-frame option omits tracking.

These engineering checks do not validate timing or accuracy. No new model weights or hinge annotations were used. The default window covers the final 1.8 seconds. Long scan uses the first 3 seconds. Automatic framing uses image texture, portrait padding and visible depth markings. If the crop is wrong, use Adjust framing to choose a centered square. This does not identify valve opening. Inspect the annular boundary, veins and appendage and replace the frame or adjust the polygon as necessary. Use the same calibrated scale only if zoom and framing remain fixed.

### Saved A4C atrial and RV outlines

The original 18 anchors still drive the scan. Four intervening samples per anchor interval come from the same connected component. The saved draft transfers the tracking displacements onto this perimeter, retains a straight segment between fitted atrial hinges and samples the remaining wall by arc length. A closed RV or unanchored atrial contour uses the entire perimeter. Two short smoothing passes suppress grid steps. A 72-vertex draft must pass the existing geometry checks and stay within 9% of the prior draft area.

Only the saved samples use a native pixel crop. The search compares intensities on either side of the wall normal, favors the cavity side of a rising transition and requires agreement from nearby samples. A displacement is limited to six native pixels. Weak points and fitted hinges stay fixed. Fewer than 12 supported samples, an invalid outline, a change above 8% from the dense area or above 12% from the previous draft leaves the adjustment unused. A missing frame or unavailable canvas also skips the edge search. These are engineering limits without clinical validation. They cannot recover a missing wall or prove a hinge is anatomically correct.

The RV phase pair is still selected from the mask curve. Both saved areas use the editable outlines. An invalid phase order or nondecreasing area withholds the FAC result. No changes to trained weights or LV inference are required. The historical development results below predate these changes and do not measure the accuracy of this method.

### Compact RV

Compact RV runs the existing SHA-256 checked v1 A4C weights alone in ONNX Runtime Web WASM. Each raw 112 x 112 grayscale input goes through the same RV crop, mirror and corner mask as EchoNet-RV. A pixel belongs to the RV only if its class 4 logit exceeds all four other logits. A flat-field check ignores masked corners. The original connected-component, position, motion, pair selection and saved draft checks still apply. The dedicated model remains selectable. The two models can produce different outlines on the same frames and can select different beats on a full scan. A same-frame comparison reuses the stored ED and ES times and input geometry and bypasses peak selection.

This repurposes a chamber label learned on sparse A4C annotations. The dedicated RV crop can differ from the square used for atrial training. Neither the atrial development metrics nor any upstream FAC regression results establish the accuracy of this workflow. An off-center RV can be rejected by the position check, and an incorrectly mirrored view can yield plausible contours. Inspect the apex, annular plane, free wall, septum and phase selection. Keep the view and zoom fixed.

### Training on Apple silicon

The browser uses the bundled ONNX runtime. A change of training framework alone does not accelerate browser inference. For offline training, benchmark [MLX](https://github.com/ml-explore/mlx) against [PyTorch MPS](https://developer.apple.com/metal/pytorch/) on the same Mac. Compare matched shapes, FP32 losses and optimizer steps after warm-up and device synchronization. A possible next experiment is a higher-resolution decoder for selected frames, with depthwise separable convolution as a smaller candidate. Before replacing weights, verify exported logits, masks and ED/ES area change against the original framework, validate on independent labeled recordings, and measure latency and memory on a phone. This switch changes no checkpoints.

### Data and attribution

- Xiaowei Xu et al., [cardiacUDC_dataset](https://www.kaggle.com/datasets/xiaoweixumedicalai/cardiacudc-dataset). Jiewen Yang et al., [GraphEcho](https://arxiv.org/abs/2309.11145), ICCV 2023.
- [MedOtter conversion, pinned revision](https://huggingface.co/datasets/MedOtter/CardiacUDC/tree/62dc032ee1fc1b319d726ef485700d13773c15e7). The card describes the original data as [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) and tags the conversion CC BY-NC 4.0. This project restricts the model to noncommercial research. No dataset files are redistributed.
- Only sparse frames containing all four labels were used. All dense re-annotations were excluded. The held-out groups have SHA-256(group_id) modulo 5 equal to zero. Grouping protects against known duplicate recordings. Independent patient identity across folders is unconfirmed. Training used 1,152 frames from 231 groups. Testing used 260 frames from 52 other groups in the same source dataset. The split is internal and excludes partial labels.
- Center crop, downsample, per-image normalization, affine, gamma and noise augmentation. AdamW for 32 epochs with weighted cross-entropy and soft Dice loss. Exported as ONNX opset 17. No training is performed on the phone.

### Phone adaptation

The second checkpoint starts from v1 and runs another 20 epochs on the same training groups, with simulated exposure gradients, veiling reflections, blur and an area loss. No camera recordings were used to update weights. Both networks operate on individual frames. The worker averages logits for the LA while preserving the original right-sided classifications. It checks for a supporting RV component if the ventricular mask fragments. This is a development comparison on a reused internal holdout, not an independent external evaluation.

The vertical ruler detector scans both outer strips for 16 regularly spaced tick positions with major marks and nearby label-like components. It can miss faint ticks or mistake another scale for 0 to 15 cm. It does not read digits, units or image metadata. Each selected area uses its own detected scale and assumes isotropic pixels. Check the yellow overlay against the original. If both phases have scale information, area change uses calibrated values. Otherwise it assumes fixed zoom in pixel coordinates. Unstable camera framing remains a source of error.

When the vertical check fails, the app looks for a diagonal line of at least ten bright dots near the sector boundary. A linear fit estimates pixels per interval. A separate search checks the outer arc for a radius of either the last tick position or one interval farther. This layout assumes an apex at zero and 1 cm intervals. The operator must confirm the proposed depth against the displayed label. Conversion requires the same depth and less than 4% spacing change from the confirmed frame. The vertical crop and the alternative center crop remain independent of diagonal calibration. The manual two-point scale takes priority.

### Internal checks

| Chamber | Mean frame Dice (PyTorch masks) | Median absolute area error | 90th percentile absolute area error |
| --- | ---: | ---: | ---: |
| LA | 0.8785 | 11.9% | 37.9% |
| RA | 0.9053 | 7.2% | 27.4% |

The table above is the original v1 baseline. On the same 260 frames, the combined worker produced median absolute area errors of 10.5% for LA and 7.2% for RA, with 90th percentiles of 32.9% and 27.4%. The model change alone did not improve the RA error. A separate timing and framing change affects which contours are presented in clips.

In 0.14.0, the single-frame hinge and edge adjustment produced the following results on the same 260 labeled development frames. Tests disable temporal matching across unrelated images. These numbers cover all 260 frames, including the unadjusted fallback when a fit failed.

| Chamber | Frames with hinge fit | Original median / p90 error | Adjusted median / p90 error |
| --- | ---: | ---: | ---: |
| LA | 211 | 10.5% / 32.9% | 10.2% / 31.5% |
| RA | 145 | 7.2% / 27.4% | 8.2% / 26.5% |

Median RA error increased. The original outline remains selectable on the saved frame. These results address area alone. No reference hinge positions, peak timings or tracked trajectories were evaluated. Camera recordings and external studies could differ substantially.

The area test runs the exported model in ONNX Runtime Web WASM, including contour extraction and geometry checks. Both atria produced usable polygons on all 260 frames. Error is 100 times the absolute difference between polygon area and reference mask pixel count divided by reference pixel count on the 112 grid. The test script reports sorted values at zero-based indices floor(0.5 N) and floor(0.9 N). Results are frame-weighted and frames are correlated. This test does not evaluate phase selection, conversion to cm², camera motion, glare, screen recordings, independent sites or iPhone performance. No cutoffs have been clinically validated.

### Reproduce locally

With Python 3.12, torch 2.8.0, numpy 1.26.4, pyarrow 19.0.1, opencv-python-headless 4.10.0.84 and onnx 1.18.0, use a private working directory outside the repository. Training may differ by platform. The public build accepts only the released checkpoint digest.

```sh
work=$(mktemp -d)
curl -fLsS https://huggingface.co/datasets/MedOtter/CardiacUDC/resolve/62dc032ee1fc1b319d726ef485700d13773c15e7/annotated/train-00000-of-00001.parquet -o "$work/data.parquet"
python models/atria.py "$work/data.parquet" "$work/local.bin"
python models/atria.py "$work/data.parquet" "$work/local2.bin" "$work/local.bin.pt"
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
