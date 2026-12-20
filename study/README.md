# PocketEcho · POCUS practice and paired rehearsal

[Open POCUS practice](https://kamia121.github.io/PocketEcho/study/) · [Blinded rehearsal](https://kamia121.github.io/PocketEcho/study/paired.html)

Use only authorized public or synthetic deidentified teaching examples. Do not enter patient information or use for clinical care. This is a rehearsal site. It is not a clinical data repository.

### Practice

Open the page online once and wait for offline verification. The study scope is independent of the homepage. Test offline reload on the device before use. Record up to four seconds of a centered, label-free display or open a compatible teaching loop. Review filling and contraction from the same beat. Toggle the outlines and use playback to check the source. Matched chord indices 5, 10 and 15 describe cavity narrowing in model-grid pixels and percent. These are not anatomical landmark tracking, strain, calibrated physical distances, wall-motion scoring or EF. The optional single-plane EF uses SimpsonEF's volume ratio. A failed or red-grade clip has no numeric result. The operator must verify the view and contours.

### Paired study rehearsal

Use a separate operator and a different set of public clips from practice. Keep the practice screen closed during blinded collection. The operator selects the coordinator's local setup file at the start of each tab. Research coefficients, keys used for decryption, records and clinical material are not distributed in this repository. The setup file is matched by its fingerprint and processed in memory. Collect the prepared digital arm and the display camera arm under one code. Neither arm asks the operator to estimate EF. Keep failed attempts and do not substitute another clip. Export both devices and verify receipt before clearing storage. Acquisition does not start until explicitly requested. The four-second collector is separate from the long-form monitor validation in issue #10.

### Data boundary

GitHub Pages serves software. Initial setup also contacts the pinned public SimpsonEF repository on raw.githubusercontent.com for three verified LV assets. As with any hosted page, online requests expose connection and request metadata to the host. No recordings, case codes, study outcomes, or setup files are submitted by the application. Practice frames are transient. The paired page stores coded metadata and encrypted results in IndexedDB, and exports files to the device's selected download destination. A code and record state remain readable. Browser storage can be evicted. Avoid cloud sync. Separate camera recordings are outside the web app. This public origin is unsuitable for PHI. Institutional review, access-controlled deployment and real hardware testing are separate requirements.

### Maintenance

Build with Node 24 and run the normal project tests plus tests/study.test.mjs. The study is built after the original shell manifest. Only the explicit public allowlist can enter dist/study. Do not put model exports, setup files, credentials, recordings or study data here. This release uses the existing V2 LV worker and an operator-selected research configuration for the blinded workflow. No treatment outputs. Keep previous builds and analyst keys available for existing records. For rollback, revert the study integration in a reviewed PR. Preserve local records before retiring any service worker.

### Change record

* Initial Pages rehearsal adds matched ED and ES views, optional width markers, loop playback, an explicit EF reveal and an isolated paired collection page.
* Fixed-frame digital inputs and a playback repetition indicator support paired QA. Conventional videos are for practice or playback checks only. Protected model settings are loaded locally.
* Known limitations include automatic frame selection, center cropping, timing variation across devices and the absence of a physical iPhone-to-monitor acceptance result.
