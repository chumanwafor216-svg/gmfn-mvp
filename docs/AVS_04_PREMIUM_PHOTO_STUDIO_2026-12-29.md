# AVS-04 — Premium Product Photo Studio (non-AI)

Date: 2026-12-29  
Worktree: `codex/products-services-media-20261228`  
Baseline: `2669f2aa4fdcc06d3553cfc670c4c36bd0ff46d5`  
Status: **candidate prepared; founder visual approval required; not deployed**

## Scope and reuse

AVS-04 reuses the existing Pillow-based `normalize_marketplace_image` service,
the existing `original_file` upload and media lineage fields, the existing
`ShopAssetsPage` preview/approve/save/revert journey, and the existing
`ShopGalleryPage` product-card/fullscreen viewer. No AI model, paid provider,
new storage system, new route, or protected-video path was introduced.

The supplied Gate 1 originals were used unchanged. The archive's advertised
reference images were not substituted for the actual received-item photos.

## Non-AI finish

The existing `conservative` profile remains available and unchanged. The new
`studio` profile is deterministic Pillow processing only:

- EXIF orientation correction and the existing bounded resize remain intact.
- Mild luminance-aware exposure correction, bounded autocontrast, contrast,
  colour and sharpness adjustments are applied.
- No segmentation, background replacement, shape reconstruction, object removal,
  defect removal, text invention or product-feature generation is performed.
- Product dimensions and aspect ratio remain unchanged except for the existing
  long-edge limit.

New marketplace product uploads from `ShopAssetsPage` request `studio`; Vault
uploads continue to request `conservative`. The original file is still sent
separately and the existing revert endpoint remains unchanged.

## Presentation repair

Product images in the public Shop cards, the enlarged product viewer and the
owner preview/review now use `contain` rather than `cover`. This prevents a
real product edge, label or defect from being silently cropped. The existing
video presentation remains separate. The owner upload card also gives simple
capture guidance: daylight, clean background, level phone, full item in frame,
and a close-up where labels, texture or small detail matters.

## 390px visual evidence

Each board is three 390px product-card columns: original, current GSN
(`conservative`) and improved GSN (`studio`). Each keeps the full frame with no
crop or stretch.

- `tmp/avs-gate4-candidate/01-actual-blue-storage-bag.avs04-390-comparison.jpg`
- `tmp/avs-gate4-candidate/02-actual-packaged-self-adhesive-roll.avs04-390-comparison.jpg`
- `tmp/avs-gate4-candidate/03-actual-blue-storage-bag-second-view.avs04-390-comparison.jpg`

Visual finding: the packaged roll gains useful exposure, tonal separation and
edge clarity while retaining its label, shape and surface. The two bag photos
are brighter and clearer, but the dark cluttered capture and its viewpoint are
still obvious. Non-AI processing cannot honestly turn that source into a
studio photograph; the capture guidance is therefore part of the product.

## Measurements

Measured locally on Windows with the existing service, one image at a time in
one benchmark process. Peak working set is the process high-water mark across
the batch, not Render runtime telemetry.

| Source | Profile | Time | Output | Peak working set |
| --- | --- | ---: | --- | ---: |
| Blue storage bag | Current GSN / conservative | 299.28 ms | 1430×1907, 323,367 B | 79.69 MiB |
| Blue storage bag | Improved GSN / studio | 283.05 ms | 1430×1907, 354,102 B | 79.90 MiB |
| Packaged self-adhesive roll | Current GSN / conservative | 179.69 ms | 1467×1100, 320,135 B | 79.90 MiB |
| Packaged self-adhesive roll | Improved GSN / studio | 184.76 ms | 1467×1100, 348,714 B | 79.90 MiB |
| Blue storage bag second view | Current GSN / conservative | 332.82 ms | 1440×1920, 280,450 B | 80.91 MiB |
| Blue storage bag second view | Improved GSN / studio | 359.51 ms | 1440×1920, 337,746 B | 80.91 MiB |

The maximum measured local peak was 84,844,544 bytes (80.91 MiB). This is well
below the repository's documented production memory safeguards, but it is not a
claim about live Render headroom; production telemetry must still be checked
before activation.

## Verification

- `5 passed, 32 deselected` for the focused image-quality tests in
  `gmfn_backend/tests/test_marketplace_media_quality.py`.
- `1 passed, 12 deselected` for the existing marketplace image upload boundary
  test in `gmfn_backend/tests/test_marketplace_media_boundaries.py`.
- `git diff --check` passed.
- Original SHA-256 values from Gate 1 were reused; the benchmark did not modify
  the original files.
- Existing preview, approval, save and revert code paths remain in place; no
  deployment, database migration, payment, tariff or commercial activation was
  performed.

## Decision gate

AVS-04 implementation is **ready for visual review, not deployment**. The
founder should approve or reject the three boards, especially whether the
stronger studio finish remains colour-faithful enough for the blue bag and
white roll. If approved, the next step is a clean build and focused lineage
regression before any controlled deployment. If rejected, the safe alternative
is better capture guidance or a merchant retake—not stronger image synthesis.

## Card-layout refinement for review

The candidate now includes a presentation-only refinement in the existing
public Shop card path:

- the two-column shelf and existing product open/full-screen behavior remain;
- product media uses a larger neutral canvas with `contain`, preserving the
  complete source frame;
- card borders and nested visual framing are reduced while the product name,
  price, purchase action, Like and Share remain in one compact information
  hierarchy;
- the closed-card Like and Share controls reuse the existing handlers and
  share target; no new action, route or backend contract was introduced.

The four-way 390px review boards compare the current and improved photographs
in both the current and proposed card designs:

- `tmp/avs-gate4-candidate/01-blue-storage-bag.avs04-card-layout-comparison.jpg`
- `tmp/avs-gate4-candidate/02-packaged-adhesive-roll.avs04-card-layout-comparison.jpg`
- `tmp/avs-gate4-candidate/03-blue-storage-bag-second-view.avs04-card-layout-comparison.jpg`

These are visual review boards generated from the preserved candidate outputs,
not Chromium screenshots. No tests were repeated and no deployment occurred
after this refinement. Founder approval is still required before commit and
CI.

## Mobile gallery and opened-view refinement

The candidate now also presents the existing public product flow as follows:

- the mobile gallery remains a compact two-column shelf;
- Like and Share use transparent media overlays on the closed product image;
- the product name, bold price and one compact `Shop now` action sit directly
  below the media;
- opening a product keeps the entire media surface, existing swipe-through
  navigation and purchase dock, and adds bounded photo zoom from `1x` to `2.5x`
  with reset; closing resets the zoom and returns to the original gallery;
- the existing owner-only management link remains inside the opened controls
  and is not exposed to visitors.

The final four-way 390px gallery/opened-view boards are:

- `tmp/avs-gate4-candidate/01-blue-storage-bag.avs04-gallery-open-comparison.jpg`
- `tmp/avs-gate4-candidate/02-packaged-adhesive-roll.avs04-gallery-open-comparison.jpg`
- `tmp/avs-gate4-candidate/03-blue-storage-bag-second-view.avs04-gallery-open-comparison.jpg`

Each board compares current and proposed gallery layouts plus current and
proposed opened-product views using the preserved conservative and studio
photographs. The boards are generated visual evidence, not Chromium captures.
The focused frontend build passed after the change. No backend tests, commit,
push, deployment or activation occurred.

## AVS-04D product description and checkout boundary

The candidate now exposes the existing merchant-provided product description in
the opened product view through a compact `Read more` disclosure. It renders
only the supplied description; sizes, materials, condition and availability are
not invented when the product record does not provide them.

The existing purchase modal is labelled `Order summary` and keeps the exact
product, seller/shop identity, listed price, quantity and fulfilment choice
together before the existing protected seller conversation handoff. It remains
truthful that this action records a purchase intention and does not confirm an
order or payment.

The two requested payment journeys are **not yet implementable in this
candidate without creating a new, unsafe payment engine**:

- The repository has no merchant-specific Stripe connected-account binding or
  readiness check. Its existing Stripe adapter is for GSN Pipeline Credit
  collection and is not a merchant checkout rail.
- The current Shop path creates a protected purchase intention and private
  seller conversation; it does not create a merchant Checkout Session or a
  payment-bound Trade Record.
- The current bank path creates seller-direct payment instructions with an
  explicit non-confirmation boundary. It cannot be presented as verified
  payment without the existing reconciliation evidence.

This is a deliberate AVS-04D blocker, not a failed payment test. No Stripe
session, live charge, Pipeline Credit debit, payment success state, migration,
commit, push or deployment was created. Merchant-specific Stripe readiness,
connected-account binding, webhook reconciliation and Trade Record payment
binding must be approved and implemented before either immediate checkout or
conversation checkout can be sandbox-tested honestly.
