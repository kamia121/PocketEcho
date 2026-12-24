# PocketEcho 0.17.1

[Open PocketEcho](https://kamia121.github.io/PocketEcho/) in Safari. Use only deidentified teaching loops for noncommercial research. This prototype is unvalidated and must not be used for diagnosis or treatment.

[Help improve PocketEcho](CONTRIBUTING.md) with reproducible feedback and code. Do not submit patient data.

## Adjust depth and traces on the phone

Open a recorded clip, tap **Full screen → Depth**, enter the known distance and place the top and bottom lines. Drag either line, pinch or use + and −, and pan on empty space while zoomed. Tap **Top** or **Bottom** to select a line. The arrow buttons shift only that line by one source pixel (one quarter of a grid pixel on small study frames). **Fit** shows the whole frame. **Reset** restores the editor's starting values and **Cancel** leaves the previous calibration unchanged. **Apply** updates calibrated measurements. Open **Depth** again to refine the same marks. Changing source geometry, clearing the scale or loading another clip invalidates them.

Use the full-screen ED or ES button to return to a manual ventricular phase. Use **Redo LA** or **Redo RA** to replace an atrial trace with a manual outline after confirmation. To edit an existing outline, drag a point on a paused trace or use Add and Undo. Turn off Stats if the labels get in the way.

The atrial draft checks inspect unannotated source texture on both sides of each boundary and the lower wall for both crop choices and both atria. A confirmed full vertical depth provides an additional bound. Dark panel margins and screen text can look like a cavity. When the image evidence fails, reframe or trace manually. The checks can reject genuinely low-contrast atria and cannot prove the view or anatomic location.

## Complete beats and steadier review

Automatic LV analysis requires a detected filling peak (ED), a single interior contraction peak (ES) and the next filling peak, all inside the recording. Edge peaks, ambiguous pairs and the final unconfirmed contraction are excluded before calculating EF or stroke volume and cannot be added through the beat picker. An interval with no complete beat needs repositioning or a longer source. Timing is model-estimated and can still be wrong. A cycle can end well before the four-second limit and still count. Changing the starting frame can alter predictions because the model uses neighboring frames.

Recorded LV review defaults to ½ speed and plays through refilling before looping. Tap the speed control to cycle through ¼, 1 and ½. Playback never changes the sampling clock. The depth editor adds a 3× loupe over the source pixels opposite the selected mark. For an estimated SV in mL, confirm a known scale first. Individual geometrically supported beats can have volumes with a low-confidence warning even when the interval grade is red. Missing scale, a clipped phase, a failed contour or a nonpositive volume difference cannot supply SV. These estimates are not forward-flow measurements.

**Auto denoise** in the recorded viewer applies the existing edge-preserving filter to the model input only when fine-scale noise is widespread. Disable it under **Crop and image corrections** to compare with the source. No EF-based filter selection. The unfiltered source video stays visible. The study collector retains its original input processing.

**Live wall** can display a dashed amber outline with low confidence when edge support is weak but bilateral. A momentary dropout can hold the exact last paired frame for up to 280 ms with a label. Blank, frozen, unstable or unsupported input clears the trace. This visual preview cannot calculate calibrated stroke volume.

## Quick RV draft

In A4C RV, tap **Quick RV draft** for a local, explicitly low-confidence estimate using the built-in four-chamber segmentation. It also serves as a fallback when the dedicated RV model cannot be downloaded or returns no usable pair. The draft uses the right-ventricular mask with chamber-orientation and image-support checks. No language model is involved. The chosen end-diastolic and end-systolic polygons remain editable. Review each one before interpreting the displayed calculation. When no supported pair exists, use the ED and ES buttons to mark two frames of the same beat. Use Suggest border or trace manually. Missing boundaries, motion, severe clipping and incorrect timing can prevent a numerical result. Research and teaching only.

## Review one longer recording

After tracing A4C LV, choose **Trace full clip** to fill a separate wall preview outside the measured interval. This runs locally at a target spacing of 80 ms, with limited memory and an independent decoder. The trace may take time to appear. For clips over 120 seconds it follows the playhead. Blue is preview only. A missing or unreliable preview can leave a gap. This pass never adds EF, volume, or segment measurements. Perspective correction and stabilization must be off. During a gap, the last supported statistics are labeled with their original time, or the selected beat's ES is identified. The overlay itself never borrows a contour from a different time.

Open **Choose beats & intervals** or tap **Beats** in full screen. Tap a beat or use the arrows to review its actual recorded tracing, then include or exclude it. The active beat is looped from ED through ES. Curves and contours can be absent on unsupported frames. The interval's raw EF stays separate. **Keep interval** records only the selected values for this video. To add another interval, move the range, analyze and keep it. Overlaps are rejected. Review a saved interval to rerun it and replay a matching beat. Check for changes in detected timing before updating. Uncheck an interval to leave it out of the pooled median or remove it entirely. The selected Simpson EF is the median of individual included beat estimates, with no averaging of interval medians. Repeated content may still duplicate underlying beats. Selections are local, disappear on discard or opening another clip and never change the paired protocol.

## Full-screen measurement review

Open a recorded loop, analyze it and choose **Full screen**. The EF number carries the original quality flag. Green means consistency, yellow means limited agreement and red means unreliable. This does not establish clinical accuracy. Manual measurements have no automatic reliability grade. Use **Stats** to hide the readouts. Use **Hide** for the original image.

Available calibrated LV volumes are shown for the current beat or the labeled selected beat. Recorded EF is the interval median unless manually traced. RV FAC and atrial areas appear when available. Segment identifiers follow the moving contour during supported contraction intervals. The legend reports displacement relative to the end-diastolic long axis (A4C) or equivalent diameter (SAX). A dash indicates a gap. The asterisk marks partial basal support. Turn off the separate edge check for the segment display. No wall-motion diagnosis, strain measurement or clinical recommendation is provided.

## One address for all versions

Bookmark [the PocketEcho homepage](https://kamia121.github.io/PocketEcho/). Choose **Fellows · RC 1** for the full candidate, **Teaching** for POCUS practice, or **Blinded study** for paired rehearsal. The original camera and clip controls remain below. Close the camera or discard the clip to see the shortcuts again. Open each viewer online once and check it offline before use. If an older installation still shows the original home screen, finish any active review and tap **Update available · Reload**.

## Teaching candidate and study

[Open RC 1 for fellows](https://kamia121.github.io/PocketEcho/rc/) for the full phone camera workflow, local cine import, adjustable LV interval, phase review and feedback. Use public or synthetic teaching examples only. [Read the guide and evaluation plan](rc/README.md). The [blinded paired rehearsal](https://kamia121.github.io/PocketEcho/study/paired.html) remains separate and requires local setup.

## Earlier interface comparison

[Open the phone comparison](https://kamia121.github.io/PocketEcho/compare/) to try [Test 1, the full viewer](https://kamia121.github.io/PocketEcho/) and [Test 2, the study preview](https://kamia121.github.io/PocketEcho/study/). Both open without a study code. For a fair interface comparison, use the same public or synthetic A4C MP4, device and analysis interval. Alternate which interface goes first across testers. Compare usability separately from EF differences. Keep blinded collection and its cases separate.

Load each page online in the same browser before testing offline. The comparison page has its own offline cache. Its optional four-question scorecard uses tab session storage and can save a text file locally. No clips or study records enter the scorecard. Clear the ratings between testers. The viewer links follow the published versions.

## iPhone setup

1. Let the app finish saving, then tap Share and Add to Home Screen.
2. Open the new icon online once and select **Verify LV**. The atrial models are included. Expand **Offline models** and select **Save RV offline** (~79 MB) or **Save PLAX offline** (~63 MB) for those optional models. Reopen in airplane mode to confirm offline use.
3. Record a centered view or open a short loop. Choose the matching view after recording. Live EF remains A4C only. Review the phase pairs and contours. Discard before applying a downloaded update.

A and B comparisons use the original full frame and the selected corrections. The camera records a display. It does not acquire ultrasound. The reported single-plane EF is the median of beats that pass the tracing checks. If none pass, the raw median of every beat is shown in red. A blank clip can yield a plausible number. The colors indicate heuristic checks of tracing geometry and agreement, never clinical accuracy. Repeated loops can falsely agree. RV FAC has an automated draft and a manual option.

## Phone viewer

Open a clip and choose the view and chamber. Under **Analysis range**, drag the middle to move the selection or tap the track to center it. Drag either handle to trim. For fine control, pause on a frame with the video scrubber or step buttons and tap **Start here** or **End here**. Tap **Loop range** to preview the selection. Tap the analysis button to sample that interval. Looping the range takes priority over looping an LV pair. **Reset** returns to the current scan preset. The original clip stays intact.

The maximum is 4 seconds for LV, 2 seconds for RV, 3 seconds for LA and RA together, and 64 frames at 15 fps for PLAX. Each remembers its own range for the current clip. Changing the range clears prior automatic drafts for that scan and keeps manually edited outlines. **Playback range** in manual views controls looping only. Single-frame tools still use the current frame.

After analysis, PocketEcho frames the selected chamber using the available contours. Recorded LV motion uses one framing box across the scan, including estimated hinges when present. RV and atrial drafts also support automatic focus. Live wall uses the current LV region and returns to the camera view when the border is withheld. Without an outline, the player starts at the full frame.

Tap **Full frame** to see the original field, or **Focus LV** to center the chamber again. **Full screen** fills the browser viewport. Pinch or use the side buttons to zoom, then drag to pan. Tap **Hide** for an unobstructed comparison. Use the bottom row to play, pause, scrub or step 20 ms. Close with the top corner button or Escape. Editing is available in the regular player. Crop, perspective corners and ruler placement use the full field.

Video, overlay and touch coordinates share the same native image rectangle. Viewer zoom never changes model inputs, scale calibration or EF. Focusing on a misplaced prediction can obscure context. Verify each contour in the full frame.

## Depth, contours and beat review

For a wide monitor recording, try **Crop and image corrections → Center 4:3** before tracing. This keeps the vertical field and trims side margins on wider sources. Check that the entire LV fits. Use Full frame to undo. The option changes framing only and must not be chosen based on which EF looks preferable.

After opening a loop, expand **Depth & scale → Set vertical depth**. Enter the actual displayed depth in cm and tap the zero-depth origin and the full-depth bottom of the ultrasound sector, in order. Check both yellow lines and tap **Apply scale**. If the sector is clipped, use **Two ruler marks** with a known separation. Do not assume the video height equals ultrasound depth. The calibration is shared across the clip and is invalidated when source geometry changes.

LA and RA outlines use the squared native scale for area in cm². With an explicit scale, eligible automated A4C LV beats show estimated EDV, ESV and stroke volume in mL. This uses single-plane disk summation and the cube of the model-to-cm scale. It assumes a straight-on, undistorted image, constant zoom, equal pixel spacing and adequate borders. Perspective correction, unreliable traces and missing calibration preclude these automatic volumes. Reproduction of the same beat is not an independent measurement. Stroke volume here means total EDV minus ESV, not a forward-flow measurement. See [ASE chamber imaging](https://www.asecho.org/wp-content/uploads/2019/01/2019_Comprehensive-TTE.pdf) and [ASE stroke volume guidance](https://www.asecho.org/wp-content/uploads/2013/05/Use-of-Echo-in-New-TC-Inter-for-Valv-Heart-Dis.pdf).

**Check LV edges** overlays an experimental local comparison of a two-level intensity step with a flat patch on the unzoomed model image. Teal circles indicate a consistent outward brightness step. Orange squares indicate weak or conflicting evidence. Reflections, valve tissue and noise may mislead the check. It neither changes the trace nor verifies anatomy.

## Optional model recovery

RV and PLAX downloads show progress per part, reject mismatched files and retry interrupted transfers. If a transfer still fails, reconnect, check free storage and tap **Resume** in the same browser. Keep the tab visible until verification finishes. Previously verified parts can be reused while present in the browser cache.

## LV contour checks

The inference worker checks both sides of each end-diastolic and end-systolic contour before display. It walks from the apex toward the base, looking for abrupt jumps, reversals, crossed sides and folds. When the base fails, the overlay stops at the last continuous level shared by both sides. If fewer than 13 of the 20 levels remain, the image is shown without the phase outline. Omitted points cannot produce edge markers or change the review zoom. These are geometric checks and cannot identify all anatomical errors.

The basal guide connects the last two accepted endpoints. It is solid teal on complete phase contours and dashed amber when the guard stops early. It does not extend rejected wall points or identify the mitral insertions. An omitted contour gets no line. For area comparisons the line follows the same paired levels used in the area calculation.

The original raw EF can still be shown in red for teaching. A clipped arc is never closed to compute a replacement EF. Flagged pairs are excluded from the automatic passing set. A rejected phase prevents automatic width and stroke-volume reporting for that scan. Inspect the source loop and try another beat or recapture. No changes to network weights.

## EF after tracing

The LV tab shows **EF** and the percentage after analysis. A complete valid manual ED/ES tracing takes precedence. RC 1 shows the raw EF percentage even when checks fail. **Unreliable** flags a value for teaching review. This does not relax the checks for stroke volume. Blank, frozen or unusable inputs with no valid result remain unavailable. The candidate phase panel also displays the automatic estimate, with a hide option. The blinded collector remains separate.

The result starts with a teaching group: **Severe** below 30%, **Moderate** from 30 to 49% and **Normal** from 50%. **Can't tell** means that no beat could be trusted, and the raw number stays beside it. Weak hearts tend to read too high, so 30 to 39% adds **Could be severe** and 50 to 54% adds **Could be reduced**.

In an internal check on 283 MIMIC patients, 30 and 50 found 32 of 63 hearts with an EF below 50% and kept 207 of 220 normal hearts as Normal. Those patients had been used before in development, and the clips came straight from the scanner, not from a phone. The two prompts were not tested as a rule of their own.

A shadow or haze can still hide one wall, and the tracer draws a border through it. That makes the EF too high. Comparing the sharpness of the two walls did not find these beats reliably, so check both walls by eye.

## Anatomical M-mode

**M-mode across a wall** works on any recorded view. Pause, tap both sides of a wall and drag the line until it is square to the wall. The app shows that line over up to four seconds and follows movement of the whole picture. Tap both borders in diastole, then in systole, to see the change in thickness. You choose both moments and all borders. No tracing model is used. Short axis and parasternal long axis suit it best. In A4C the walls run along the beam, so thickness is unreliable. A sudden vertical break usually means that the filmed loop restarted. Do not measure across it.

## Live A4C EF

In the original viewer or RC 1, choose **Camera → Live A4C EF**. After the first complete three-second window is processed, the camera shows the raw estimate and time since that window ended, including in full screen. **Updating** means a new window is processing. **Reacquiring** means the frame stream was interrupted and the buffer restarted. Neither resets the age of the displayed result. **Limited** indicates limited agreement. **Unreliable · Raw** accompanies a flagged estimate. It cannot carry over beyond the live expiry. Inspect the detailed warnings below the camera.

The live estimate expires 15 seconds after the end of its source window. If processing is slow, a previously displayed green or yellow result can remain labeled **Previous · Not live** during the immediately following analysis, for at most 15 seconds from receipt. Its age always refers to the original camera window. A delayed result arriving over 15 seconds after its own window is rejected. Changing scenes or camera dimensions, a pause over half a second, failed processing or stopping Live EF clears the camera estimate. The readout is for teaching only. It does not calculate EF from individual camera frames. No changes to recorded analysis, models or study capture.

## Fast LV area preview

**Camera → Live wall** uses the existing FrameTracer preview. A teal line closes the supported arc. Amber dashes indicate a partial arc. The number compares the current two-dimensional area to the largest recent matched area, using up to 1.5 seconds of accepted frames. The same depth indices are used for every outline in the comparison. Tracking loss or an interruption clears the reference. The first values use a shorter history and can miss true maximal filling. The bar follows each supported sample. The headline updates at most twice a second during continuous tracking, showing the largest area change observed since the previous update. The midpoint is a visual guide only, without a diagnostic cutoff.

In full-screen recorded playback, the area change is relative to the identified end-diastolic frame during each supported contraction. Both area displays depend on the available wall arc and on camera position. Neither is a volume measurement or a replacement for EF. Use **Live A4C EF** or the recorded trace for the separate single-plane Simpson estimate.

## Live A4C wall preview

Tap **Camera**, center the entire A4C sector and tap **Live wall**. A separate worker loads only FrameTracer. Once about 350 ms of moving video is available, it uses a rolling history (six past samples at 80 ms intervals and the current sample). Future positions are padded with the latest frame, as at a recorded clip boundary. This may increase errors during rapid changes. No recording or EF calculation is required. Stop wall returns to the camera. Live EF and recording are separate modes.

Live wall first watches about two seconds of the whole picture to find the LV, in landscape or portrait, and frames it for the tracer. It searches again after three seconds without a border. If the LV is not located, it uses the full frame, or the detected sector in portrait.

Six segments are then colored by inward movement between the largest and smallest cavity of the last 2.5 seconds, as a percentage of LV length on one fixed scale from 0 to 10. A globally weak LV therefore shows little movement in every segment. Movement of the whole picture is estimated from the image outside the LV and removed. A gap means that the wall is not clear enough to measure, for example behind a shadow, not that it is still. A separate color marks outward movement, only when both mid walls are clear. The scale has no normal cutoff. This is border displacement, not thickening or strain, and no RWMA is diagnosed. Apical values are the least stable. Tilt, zoom and swinging of the heart are not corrected. The clarity limits were set on one clip and need testing on others.

The overlay shows the exact submitted frame with a short delay. The reported time is from sampling to drawing, excluding the camera's own delay. Only one request can be in flight. Results older than 400 ms are rejected and displayed frames expire after 450 ms. Amber means a partial contour. Glare, a scene change, stale frames or weak image support can suppress the preview. The checks cannot verify view or anatomy. Stop and restart after reframing a portrait view to reset its automatic crop.

## Review the LV border

Open or record an A4C clip, select **LV**, and tap **Analyze EF**. Press **Play** to follow the estimated endocardial border through a complete detected beat. Review starts at half speed. Tap the speed button for quarter speed, then normal speed. Collapse **LV segment motion** to loop the full scan. Toggle looping off to review the entire clip. **Hide border** restores normal playback. The timeline steps by 20 ms. Several samples may show the same camera frame.

With the segment panel closed, the trace follows both visible LV walls and a separate guide joins the supported ends. Amber indicates a partial trace or a red analysis warning. A partial trace may stop early on either side of the base. A gap means a border was withheld or the frame is outside the scan. Check the apex and both ends against the image even when the line is continuous. The color does not measure accuracy.

The A4C motion trace stops at least 10% of the estimated long-axis length short of the estimated base and skips the last two chord levels. Abrupt inward turns or a bright transverse line near the base can shorten either side further. The same exclusions apply to displacement. This is a geometric and image-based buffer. It can miss valve tissue when the estimated axis is wrong or an open leaflet extends into the cavity. Inspect both endpoints.

Use **Show hinges** to inspect the estimated mitral attachments. Each side uses a separate corner search near the predicted base. The preceding landmark guides the search in axis-relative coordinates, but each new frame needs a local brightness transition against the cavity and tissue below it. The dots may disappear or drift. They can shorten the motion arc and never extend it across the valve. They do not measure annular excursion.

Recorded playback uses FrameTracer and bidirectional patch matching between adjacent images. The worker groups identical consecutive images, checks contour shape and continuity, and blends consistent local displacements with the current prediction. It hides flagged ED and ES samples and their repeats. The ED and ES review images and EF still use the original BeatTracer estimates, which may differ from the playback overlay. The playback path does not follow individual myocardial tissue points, calculate strain, or classify regional wall motion. It runs locally after recorded analysis and needs no extra model.

## Compare A4C beats

Tap **Compare beats** under **LV segment motion** when the selected pair and at least one other included pair have overlapping segment coverage. The selected beat appears in color and others in gray. Each curve spans its own ED to ES interval. The range gives the lowest and highest measurable ES displacement for each segment, with a count of usable pairs. Excluding a pair removes it from the comparison. Flagged pairs and overlapping time intervals are skipped. A repeated video loop may show the same heartbeat several times. Agreement does not establish accuracy.

## LV segment map

The bull's-eye uses the [ASE 17-segment layout](https://www.asecho.org/wp-content/uploads/2018/08/WFTF-Chamber-Quantification-Summary-Doc-Final-July-18.pdf#page=5). The apical cap is displayed for orientation and excluded from motion, leaving 16 measurable segments. Tap a sector for the selected pair's ES displacement. Colors indicate source views only. A4C and PSAX retain separate denominators. No missing segments are interpolated.

To review multiple views, verify orientation and select **Add clip from same study** within the map. This keeps numerical values for the current view in memory and replaces the video. Only add clips from the same exam. The map cannot verify that two clips belong together. A new result at the same view and level takes precedence. Clear earlier views removes previous snapshots. Discard, Open clip, Camera or leaving the page clears the map.

## Named LV segments

Pause to see segment numbers beside the outline. Tap a name to isolate its arc, or tap again to see all arcs. Color identifies the region. The white dot follows the displayed sample along the ED to ES curve. The value beside the curve is the signed change at ES. Positive means inward. Use **ED** and **ES** to inspect the endpoints. The colors and numbers carry no normal or abnormal cutoffs.

| Recorded view | Orientation and sampling | AHA segment numbers |
| --- | --- | --- |
| A4C | After LV analysis, check the RV side and tap **Pair** to switch beats. The RV switch swaps the labels only. | 3 and 9 inferoseptal, 6 and 12 anterolateral, 14 apical septal and 16 apical lateral |
| Basal or mid PSAX | Trace both phases. Mark the anterior RV insertion, then the middle of the septum. | Basal 1 to 6 or mid 7 to 12, in order from anterior through anteroseptal, inferoseptal, inferior, inferolateral and anterolateral |
| Apical PSAX | Trace both phases. Mark the middle of the anterior wall, then the middle of the septum. | 13 anterior, 14 septal, 15 inferior and 16 lateral |

For PSAX select **LV**, choose ED and ES on the same beat and at a fixed slice level, then fit or draw both borders. Select the level below the tracing controls, press **Orient & track** and tap the two landmarks on the ED image. The second tap establishes which way to count around the cavity. Review the orientation even if all curves look smooth. Editing a phase or changing the level clears the previous tracking results.

These are experimental geometric estimates. The names and numbering follow [AHA nomenclature](https://www.ahajournals.org/doi/pdf/10.1161/hc0402.102975) and [ASE/EACVI view conventions](https://asecho.org/wp-content/uploads/2016/02/2015_ChamberQuantificationREV.pdf). The measurement algorithm has no clinical validation.

- **A4C** compares perpendicular distances to each frame's apex-to-base axis at corresponding chord levels. Apical, mid and basal regions use levels 1 to 7, 8 to 13 and 14 to 17. If level 17 is missing at ED or ES or in more than one quarter of samples, the curve uses levels 14 through 16 throughout that beat. An asterisk marks this partial measurement. Fewer than three matched levels gives no sample. Level 18 may appear on the overlay when clear. The display uses median inward displacement as a percentage of ED long-axis length. Flagged phase pairs are withheld. A glare warning can remain on an otherwise measurable pair.
- **PSAX** uses 48 rays and a search center interpolated between the two manually traced centroids. A temporal edge search favors visible dark-to-bright transitions near the expected radius. The endpoint value comes from the two input traces, scaled by the ED equivalent diameter (twice the radius of a circle of equal area). Intermediate samples require image support. The angles stay fixed after orientation. Keep the view square, stable and at fixed zoom.
- **Gaps** indicate missing support. A region needs both endpoints and at least 75% sample coverage, with no jump over 12 percentage points between adjacent valid samples. These are prototype checks. In SAX, dashed arcs on the endpoints show your traces for unsupported regions. Do not infer absent movement from a gap.
- **Limitations** include off-axis views, changing depth, angle, rotation, papillary muscle interference, glare and uncertainty in the reference axis or center. The two views use different denominators. These values do not measure myocardial deformation or wall thickening. No RWMA diagnosis or wall motion score is produced. Existing EF and FAC calculations are unchanged.

## Quick A4C review

On landscape A4C clips with automatic framing and no detected vertical ruler, the atrial scan also tests a full-height center square. It keeps the original crop when both atria have a supported shared frame. Otherwise it can switch the whole scan to the center crop for a shared frame or more usable chambers. This doubles model passes on eligible clips. Manual framing bypasses the comparison. Check the valve planes and poorly visible walls before using a draft for research.

After recording, choose A4C and select LA or RA. Tap **Analyze LA + RA** once. Review the outlines on both tabs. The default analyzes the last 1.8 seconds for atria, last 4 seconds for LV and last 2 seconds for RV. **Long scan** uses the first 3 seconds for atria, first 4 seconds for LV and first 2 seconds for RV. Analysis windows are capped at the clip duration.

Keep the full sector and the entire depth ladder in view. For a vertical ladder, verify that the yellow overlay spans 0 to 15 cm. For diagonal dots along the sector, the app fits the dot spacing and checks the radius against the far arc. Tap the saved frame and confirm the proposed full depth only when it matches the printed depth and each interval represents 1 cm. The app uses the dot spacing for scale, even if the last visible dot falls short of the arc. It does not read the digits or units. Confirmation applies to matching frames in the current clip only. Incorrect spacing, tilt and non-square pixels bias areas. Unrecognized rulers leave results in pixels. Use **Scale and calibration** to disable automatic scaling or set a known distance manually. Manual calibration overrides all frames, so it requires fixed zoom.

## Choose the view

- **PLAX** uses a separate optional video model. Center the entire sector, select PLAX and analyze a 2 to 4 second clip. This single-model research output has no contour or calibrated confidence.
- **SC4** supports guided LV disc EF. Set ED, tap one mitral hinge, the apex and the other hinge, then choose **Fit border to image**. Repeat at ES. Check each point. RV area change is exploratory.
- **PSAX** supports both LV and RV slice FAC. Select a chamber and mark at least four points in order around each phase, including the RV tips and septal curve for RV. Fit and review the border. Keep the level and beat fixed. Each chamber stores its own ED and ES. No global EF or standard RV FAC is inferred.
- SC4 and PSAX use guided image processing. Both also accept manual traces of six or more points. No clinical validation was performed. See [model details, training data and test results](models/README.md).

## A4C review

Choose a chamber after loading a clip. The four tabs keep separate measurements until you discard or replace the clip. The displayed values stay in memory for this study only.

- **LV** runs the original single-plane SimpsonEF analysis. Review the selected phase pair, change included beats, or trace manually. Live EF operates on LV only. Corrections in the LV panel apply to the LV model only.
- **RV** analyzes up to two seconds of a centered, standard or RV-focused B-mode apical view. Prefer an RV-focused acquisition. Put the whole RV in the square. If the RV appears on the right, enable the orientation switch. Review the draft ED and ES by tapping the phase buttons. Drag the points to correct them. For a different frame clear the phase, scrub, set it again and tap **Suggest border** or trace manually. Subcostal area change is manual and exploratory.
- **LA and RA** run on device. Select either atrium and tap **Analyze LA + RA**. Tap **Play** to loop the analyzed window with the selected border. White dots mark estimated valve hinges. The app keeps the model outline without dots if the hinge search fails. It favors a supported frame near a peak for both atria and can suggest different times. Tap the area curve or the peak button to inspect alternatives. **Use frame** takes the paused sample for this chamber only. Tap the saved time to return to your draft. **Model only** switches that unedited frame to its original segmentation. **Use refined** restores the adjusted outline. The curve always shows the automated scan. Drag points to edit. The curve shows automated areas in pixels on a relative scale. Dots indicate candidate peaks in order of preference. Gaps indicate missing or rejected outlines. Peak count does not establish the number of beats. Edits affect only the saved outline and block replacement until undone or cleared. Existing traces are kept. Clear a trace and use **This frame** to suggest a border at a specific time, or trace manually. Pause at maximal atrial size before the respective AV valve opens. You can start at the reviewed LV ES time and then adjust it. Tap **Trace** and outline the inner border with at least six points. Close across the annulus, excluding venous entries and the appendage. These measurements do not estimate atrial volumes.
- **Manual scale** is shared by the atria and RV. Select **Scale and calibration**, then **Set scale**. Enter the actual separation of two depth marks in cm, tap both marks and finish. Until calibrated, areas are in pixels squared. Use a straight-on view with fixed distance, zoom and square pixels. Camera tilt, zoom and aspect ratio errors bias the result. FAC is 100 times the difference between ED and ES areas divided by ED area.

See the [ASE chamber quantification guidance](https://www.asecho.org/wp-content/uploads/2025/04/2015_ChamberQuantificationREV.pdf) for acquisition and measurement conventions.

### RV draft method and limits

The [EchoNet-RV segmentation module](https://github.com/echonet/RV/tree/e3773acd16d404534f5aeeafe5e04c8e6cb7648f) by Tokodi et al. is used for frame masks only. PocketEcho independently selects phases and calculates area change from editable polygons. Published results for the separate EchoNet-RV video regression model do not apply. The app samples 12 frames/s, normalizes a square grayscale crop and uses the largest component from channel 0. An 18-point polygon approximates the exterior boundary. Local maxima and subsequent minima of smoothed mask area suggest ED/ES pairs. The selected pair is closest to the median mask-based area change, with a preference for the middle of the clip in a tie. The final displayed result uses the editable polygons. Low frame rate, masking artifacts, foreshortening, rhythm variation or poor borders can produce large errors. Check timing and redraw if needed. There is no automatic view verification. A short clip can contain too few usable phases.

## Privacy and distribution

No recording upload endpoint, analytics, or saved case history. The phone requests static software from GitHub Pages and three pinned model files from the upstream GitHub project. Those hosts receive ordinary request metadata. Verification uses SHA-256. The app caches software and models locally and can retain the interrupted processing stage. Browser storage can be evicted. A public installation is not a controlled clinical environment.

[SimpsonEF](https://github.com/gowthamaanp/simpsonef) by Gowthamaan Palani and Ganapathy Krishnamurthi. The browser pipeline has been adapted for worker execution and quality review. See the [source license](public/LICENSE-SimpsonEF.txt), [model terms](public/MODEL_LICENSE.md), [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), and [EchoNet-Dynamic](https://echonet.github.io/dynamic/). No recordings or trained weights are committed. The Pages build generates optional RV model files from the [original checkpoint](https://github.com/echonet/RV/releases/tag/v1). See [conversion source](models/export.py), [build steps](.github/workflows/pages.yml), [upstream source](https://github.com/echonet/RV), and [GPL v3](public/LICENSE-RV.md). The modified export (December 2026) uses a single grayscale input, channel 0 output, and reduced precision weight storage. The RV files are served from Pages in eight checksum-verified pieces only on request. [ONNX Runtime Web 1.20.1](public/LICENSE-ORT.txt) runs locally.

## License

PocketEcho is for noncommercial use only. Its own code and documentation are under the [PolyForm Noncommercial License 1.0.0](LICENSE): research, teaching, personal study and noncommercial organizations may use, change and share it, and commercial use needs written permission. Trained weights keep their own terms: the SimpsonEF LV, atrial and PLAX models are CC BY-NC 4.0 (the LV models also fall under the EchoNet-Dynamic Research Use Agreement), and the optional RV model and its upstream code are GPL v3. See [licenses and third-party notices](THIRD_PARTY_NOTICES.md) and [model terms](public/MODEL_LICENSE.md).

## Development

[Task map](ROADMAP.md) · [Agent instructions](AGENTS.md) · [Open issues](https://github.com/kamia121/PocketEcho/issues)

Use a separate worktree for every task. PRs run the app and model tests before merge. Only main publishes to Pages.

Use Node 24. For a base build without the RV, PLAX and atrial models, run `node build.mjs && node tests/check.mjs && node tests/review.cjs`, then serve dist over HTTPS or localhost. A push to main builds and deploys GitHub Pages. The service worker stages a hash-verified copy in a new cache. Reload with the update button when finished with the current clip. Roll back through a revert PR.

For RV, use the Python 3.12 dependencies pinned in the Pages workflow, then run the following from the repository root.

```sh
tmp=$(mktemp -d)
curl -fLsS https://github.com/echonet/RV/releases/download/v1/segmentation.pt -o "$tmp/rv.pt"
python models/export.py "$tmp/rv.pt" "$tmp/rv"
RV_DIR="$tmp/rv" node build.mjs
node --experimental-vm-modules tests/rv.cjs
```

The separate inference job uses ffmpeg, curl and `node --experimental-vm-modules tests/model.cjs`. It downloads a checksum-pinned [educational clip from Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Cardiogenic-shock-following-administration-of-propofol-and-fentanyl-in-a-healthy-woman-a-case-report-1752-1947-5-382-S3.ogv) and tests it alongside a blank negative control. This is software regression testing only.

## Pair review (0.6.1)

The reported EF is the median of unflagged pairs. If every pair is flagged, the app shows the raw median of all finite pairs in red. The first review shows the unflagged pair closest to the unflagged median when one is available. If all fail, inspect the red warning and retake the clip. An optional screened median appears for partially flagged recordings when at least two pairs pass, a majority pass, their range is at most 10 percentage points, and there is no detected glare or stabilization failure. Including or excluding a pair changes only the separate selection median. The reported EF and quality warning stay visible.

With no manual crop, **Analyze EF** first finds the LV. FrameTracer reads four short bursts through several views of the whole frame, in landscape or portrait. If at least three traces agree on one location, the app builds a square around the LV with its long axis at 52 of 112 model pixels, checks it twice, and analyzes that square. Otherwise it uses the earlier sector crop in portrait or the full frame in landscape, and says so under the EF. Agreement does not prove that the structure is the LV, so check the outlines. **Frame the LV automatically** under Crop and image corrections turns this off. Live EF does not use it.

The app then retraces each beat with the picture shifted 4 model pixels in each direction and keeps the median outline. A beat is flagged if the five EFs span more than 10 points. If no beat in the preset interval passes, the app tries one other part of a longer clip. It never moves an interval you chose. The 52-pixel size and the 10-point limit are engineering choices made on one filmed clip. They have not been validated, and a stable outline can still be wrong, for example when the lateral wall drops out.

The worker compares each ED and ES trace to the coordinate-wise median of up to five FrameTracer predictions centered on that phase. It flags a displacement above 32% of the reference long axis at one point or above 18% at five or more points. These are experimental heuristics. Both tracers can fail together. Variation across beats can be real, and removing beats can bias the result. There is no clinical validation or change to trained weights.
