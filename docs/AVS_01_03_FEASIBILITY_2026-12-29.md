# Protocol 111 — AVS-01–AVS-03 feasibility evidence

Date: 2026-12-29  
Scope: baseline audit, competitive benchmark, free-AI feasibility only  
Worktree: `codex/products-services-media-20261228`  
Candidate: `2669f2aa4fdcc06d3553cfc670c4c36bd0ff46d5`  
Local `origin/main`: `15a26d07`  
Production changes: none

## Decision

The supplied originals now allow the mandated feasibility comparison. The
existing non-AI path is bounded and reversible, but it is not a studio result on
these difficult phone photos: it leaves the blue bag in the cupboard and the
roll on the bed. BiRefNet-lite segmentation materially improves presentation by
removing the surrounding clutter, but the CPU cost and mask artefacts mean this
candidate is **not approved for production integration**. No AI package, model
weight, upload route, queue, schema, tariff or production setting was added to
the repository.

## AVS-01 — Existing baseline

### Reused functionality

- `gmfn_backend/app/services/marketplace_media_quality_service.py:276` contains
  the existing Pillow image preparation: EXIF correction, bounded resize,
  brightness, contrast, colour and mild sharpness adjustments. It is
  conventional processing, not AI.
- The same service contains the existing FFmpeg video inspection and preparation
  path. The current lineage retains raw `qv0`, compatible unenhanced `qv0c`, and
  prepared `qv1` files.
- `gmfn_backend/app/api/routes/marketplace_media.py:814` is the existing
  authenticated image route; the video route begins at line 1132. Direct video
  bypasses remain rejected by the existing verified-media gate.
- `gmfn_backend/app/api/routes/marketplace.py:7467` validates approved image and
  video lineage, and the update path at line 8092 applies approval/revert to the
  existing product record rather than creating a second media system.
- `frontend/src/pages/ShopAssetsPage.tsx:2959` already presents the owner
  review/approval journey. The existing revert controls are at lines 3199 and
  3222, with image/video review surfaces around lines 5649 and 5726.
- `frontend/src/components/SpotlightMediaFrame.tsx` remains the existing public
  player and playback/fallback surface. Protected Recorded Product Inspection
  media was not read or sent to any experiment.

### Protection and tests

- Storage protection remains in place at
  `gmfn_backend/app/services/marketplace_media_quality_service.py:84-226`,
  including the 70% warning and 85% restriction thresholds.
- Focused baseline validation passed after moving only pytest's temporary
  directory to a disposable isolated location:
  `37 passed` across `tests/test_marketplace_media_quality.py` and
  `tests/test_marketplace_media_lineage.py`.
- The first attempt produced 5 passes and 32 setup errors because the default
  Windows pytest directory was access-denied. The rerun isolated that host ACL
  issue and passed; it was not reclassified as a product failure.

### AVS-01 status

**PASS — reuse confirmed.** No duplicate upload, player, lineage, approval,
revert or payment infrastructure is justified by AVS-01.

## AVS-02 — Competitive benchmark

### Authoritative references

- Amazon product-image requirements: https://sellercentral.amazon.com/gp/help/external/G1881?language=en_US
- TikTok Shop listing guidance: https://seller-us.tiktok.com/university/essay?from=policy&identity=1&knowledge_id=7073362639816491&role=1
- Whatnot listing guidelines: https://help.whatnot.com/hc/en-us/articles/360061195612-Whatnot-Listing-Guidelines
- Whatnot video guidance: https://help.whatnot.com/hc/en-us/articles/50561592971277/Create-and-manage-videos
- Temu comparable 180L listing:
  https://www.temu.com/uk/180-large-moving-bags-storage-bags-heavy-duty-thickened-waterproof-packing-bags-reusable-clothes-storage-quilt-storage-bedding-storage-luggage-organiser--carry-handles-505072cm-g-608847229991483.html

The references converge on the useful quality bar: show the real item, keep the
whole item and condition legible, avoid misleading props/text, provide multiple
angles where useful, and make product video native and easy to inspect. They do
not justify copying competitor layouts or artwork into GSN.

### 390px captures

Read-only captures are preserved outside the repository under
`C:\tmp\avs-benchmark-20261229`:

| Surface | Result | Evidence |
|---|---|---|
| Amazon UK search for 180L storage bag | Captured at 390×844; product photography and title/condition context visible | `amazon-390.png` |
| Temu UK comparable listing | Reachable, but the capture is blocked by security verification/cookie UI; not a fair product-view comparison | `temu-390.png` |
| TikTok Shop | Requested public shop root returned `404 Not Found`; no buyer listing was claimed | `tiktok-390.png` |
| Whatnot | Reachable, but the capture remains on bot/security verification; no listing was claimed | `whatnot-390.png` |

These screenshots are benchmark evidence only. No competitor media was copied to
GSN assets. The blocked surfaces need a permitted, stable public listing URL or a
human/browser session before a visual score can be assigned.

### AVS-02 status

**PARTIAL / BLOCKED for scoring.** One comparable mobile capture is usable;
three named surfaces did not expose a fair buyer-facing product view in this
environment. Documentation and URLs are recorded, but no universal parity claim
is made.

## AVS-03 — Free AI feasibility

### Existing AI boundary

The repository has Pillow and `imageio-ffmpeg` for media processing. No
BiRefNet, ONNX Runtime, PyTorch, TensorFlow, RMBG or other image-segmentation
dependency is installed in the candidate. Existing AI infrastructure is bounded
writing/voice assistance and does not inspect image/video bytes; it is not a
media-enhancement engine and was not repurposed.

### Candidate licence review

- BiRefNet's original publisher states the released code and weights may be used
  commercially under MIT, subject to the MIT terms:
  https://github.com/ZhengPeng7/BiRefNet
- The tested artifact was `onnx-community/BiRefNet_lite-ONNX`, whose model page
  declares MIT: https://huggingface.co/onnx-community/BiRefNet_lite-ONNX
- The downloaded artifact was pinned by content for this experiment:
  `onnx/model.onnx` (224,005,088 bytes,
  SHA-256 `5600024376F572A557870A5EB0AFB1E5961636BEF4E1E22132025467D0F03333`),
  `config.json` (SHA-256
  `50ACD2D700EE3D5FACDCF3AAB2312BB586372726DCE8BDD5741BDAE0CA6EB84F`) and
  `preprocessor_config.json` (SHA-256
  `447D9CCB2C4129AB0CA045FC293E7D79DBC45E293AC1E94818D865DB77F65A54`).
- The isolated runtime was `@huggingface/transformers@3.7.2`, Node `v20.20.2`,
  npm `10.8.2`, on an Intel i7-8650U with 8 logical processors. `npm audit`
  reported three high-severity vulnerabilities in this disposable runtime;
  this is another reason it was not copied into the repository.
- BRIA RMBG 2.0 was not used: its model card states that self-hosted weights are
  CC BY-NC 4.0/non-commercial and require a separate commercial agreement for
  production use:
  https://huggingface.co/briaai/RMBG-2.0

### Supplied-source comparison

- Input archive: `C:\Users\chukwuma pc\Downloads\GSN-AVS-Gate1-product-photos.zip`.
- Actual inputs were preserved under `C:\tmp\avs-gate1-input\actual`; the two
  advertising images were kept separately under `reference` and were never
  used as model inputs.
- The blue bag was tested from two original views; the self-adhesive roll was
  tested from its original packaged photo. The advertised references are not
  the same physical presentation and were not substituted into the output.
- Four-way evidence boards are at
  `C:\tmp\avs-gate1-evidence\blue-storage-bag-four-way.jpg` and
  `C:\tmp\avs-gate1-evidence\self-adhesive-roll-four-way.jpg`.
- Existing conventional output was generated by the current
  `normalize_marketplace_image` function. It preserved dimensions for the first
  two sources and bounded the third to 1440x1920. Wall time was 273.81 ms,
  170.30 ms and 318.36 ms respectively.
- The AI studio trial used the conventional outputs as inputs, generated a
  foreground mask, cropped to the detected product and composited onto a
  neutral studio background. Model load was 4.55 seconds. CPU inference was
  17.31 seconds for the first bag view, 31.79 seconds for the roll and 18.59
  seconds for the second bag view. The process reached approximately 7.04 GB
  resident memory during the run. These are local feasibility measurements, not
  production capacity or cost projections.
- The segmentation materially improved attention by removing the cupboard and
  bedding backgrounds. It did not invent the bag's missing upright form, straps
  or structure. The first bag mask retained small dark edge artefacts; the roll
  mask was cleaner but still showed the real package and label. The model cannot
  safely turn either supplied photo into the advertised product scene.
- There was no paid API call, egress charge, production upload or PC debit.
  Local inference cost is therefore not zero in a deployable sense: CPU/GPU,
  memory, queue time, storage and operational support remain unmeasured.

### AVS-03 status

**FEASIBILITY COMPLETE / INTEGRATION NOT APPROVED.** Free AI does visibly
improve staging on these supplied sources, so it is not rejected outright.
However, the measured CPU/RAM demand and the bag mask artefacts fail a safe
request-path standard. Any future implementation must be an isolated, queued or
merchant-preview workflow with mask-quality rejection, human approval, original
preservation and a lower-cost runtime benchmark. It must not reconstruct the
advertised reference or silently replace actual product evidence.

## Release decision

Keep the existing conventional media path working. Do not add an AI button,
model dependency, background worker, storage contract, merchant charge or
production flag yet. AVS-04 can proceed as a presentation-quality design
exercise, but AVS-03 does not authorize production AI integration. The current
best evidence-backed direction is: improve capture guidance and product framing
first, retain the conventional path as the default, and revisit AI only after a
safer runtime and acceptance gate are measured.
