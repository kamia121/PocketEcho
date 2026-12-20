# PocketEcho RC 1 | Fellows’ usability preview

[Open the candidate](https://kamia121.github.io/PocketEcho/rc/) · [Separate blinded rehearsal](https://kamia121.github.io/PocketEcho/study/paired.html)

The candidate is for supervised usability feedback with public or synthetic teaching videos only. No patient data or clinical use. The camera films a display. It does not acquire ultrasound. The separate paired rehearsal keeps its four-second protocol and its own settings. Keep the cases and operators separate from unblinded practice.

## First use

1. Load online. In **Offline models**, tap **Verify LV**. On iPhone open any added home-screen icon online once as well. Reopen offline before use. Other views retain the optional model downloads from the original viewer.
2. Use **Camera** on the phone. Record a display for up to 4, 12 or 20 seconds, or finish early. The default is 12 seconds. On a computer, open or drop an exported H.264 MP4 into the app. MOV and WebM support depends on the browser. Raw DICOM import is outside this preview.
3. In supported browsers **Capture a window** previews a single tab or window. Use a separate public teaching player without notifications, identifiers or audio. Keep PocketEcho visible. The browser may need screen recording permission. Check the preview and press Record. An entire monitor or an unrecognized source is rejected. If unavailable, use a local video.
4. Confirm the view before tracing. For A4C LV, **Choose interval** opens automatically on longer clips. Drag the center to move the interval, or either edge to trim it. Preview with **Loop range**. Check the visible apex and valve plane over complete beats. Use **Trace LV** to analyze just the selection. A change to the interval clears previous automatic measurements. Manual work follows the full viewer's original rules.
5. Play the border overlay, toggle its visibility and try full screen. Use **Compare phases** to check both outlines at a shared scale. The three colored chords compare widths on the model grid. Probe angle and frame selection can change them. They cannot establish tissue motion, strain, EF or a diagnosis. When the model returns a valid EF, the LV tab and phase panel automatically show **EF** as a percentage. The automated value is the single-plane Simpson median across the analyzed beats. It can be wrong. The LV tab gives a complete manual tracing priority. **Hide EF** hides the estimate inside the phase panel only. Failed quality checks label the raw EF **Unreliable**. Missing measurements and blank or frozen input have no estimate. Stroke volume and width checks remain separate. Other viewer modes, including the explicitly started live EF mode, have separate checks and limitations.
6. Select **Feedback** to indicate what worked, what got in the way and whether help was needed. Save the optional plain text file and provide it to the instructor through an approved channel. Use **Clear** before changing testers. Choose **Clip → Discard** after each task.

The app processes video locally. The initial install requests software and public model assets from GitHub Pages and raw.githubusercontent.com. The browser caches these files and can store an interrupted processing stage. The app does not send recordings, measurements or feedback to a server. Original files and feedback downloads may persist or sync through the device. Do not use real cases on this public site.

## Manual depth and edge check

Set framing first. For wide recordings, **Center 4:3** is an optional crop. Mark the vertical depth or a known ruler span under **Depth & scale**. Explicit calibration supports LA and RA area and eligible A4C stroke volume estimates by beat. The experimental edge dots are visual checks only. See [scale assumptions and limits](../README.md). The [paired study](../study/README.md) uses the same model and holds results until both arms are saved.

## Full-screen review

Use **Depth** to place, magnify or fine-tune both scale lines. The original marks remain available when you reopen the editor. **Beats** shows the selected beat with its moving trace and inclusion control. **Trace full clip** creates a visual preview beyond the analyzed range without extending the EF measurement. Save separate non-overlapping intervals under **Choose beats & intervals**. See [the phone controls and limits](../README.md).

## Comfort and confidence

Review now starts at half speed. The loop includes refilling, and a partial trailing contraction contributes nothing to the median. Use **Compare phases → Set depth for estimated SV** when a supported beat is available. A magnifier follows the active line. **Quick RV draft** uses the local four-chamber model and is always labeled low confidence. See [the viewer guide](../README.md) for exclusions and optional filtering.

## How the time window works

The LV model samples up to four seconds at 50 samples per second. One second is the technical lower bound for processing and does not guarantee a usable result. For clips longer than four seconds the default is the first four seconds. The rest remains available for review. Selecting a later range changes the input. A longer recording does not increase the model's frame budget.

**Find steady range** is optional. It uses existing motion, framing and artifact cues and may suggest a shorter interval. It never selects on EF. These cues cannot confirm the correct view, border or best clinical measurement. A human selects the segment before analysis. This is an acquisition review, not independent verification of EF.

## Planned evaluation

- Compare the first four seconds, a clinician-selected window and an automatically suggested window on the same longer recordings. Choose all intervals before showing EF. Separate actual independent beats from repeated playback. Keep every failure. Compare paired absolute error and bias against independent reference EF, agreement limits, usable fraction, manual review, detection of low EF and time to selection. Measure agreement between selectors. Hold out patients and predefine timing and criteria before examining results.
- Future experiment only: continuously rate overlapping four-second windows for framing, visible apex and base, motion artifacts and complete beats. Freeze the rating method independently of EF. Suggest the best eligible interval with a reason, allow rejection and manual adjustment and abstain if no window qualifies. Test delayed response, battery and heat on the actual phones. No rolling score or automatic best-window claim in RC 1.
- For usability sessions, give each fellow the same public task, observe unassisted completion, record time and gather fixed-choice feedback. Keep diagnostic performance studies separate.

## Release record

RC 1 adds a standalone phone and desktop workflow based on viewer 0.17.1. The scope, offline inventory, interval defaults, local feedback and matched phase review are specific to this candidate. It reuses the LV worker unchanged. There is no new clinical validation or training. Changes to shared integration points fail the build if the expected source no longer matches. Roll back through a reviewed revert. The homepage and study assets are independent.
