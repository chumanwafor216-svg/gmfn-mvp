# AVS Gate 2 — lighter inference and sustainable capacity

Date: 2026-12-29  
Worktree: `codex/products-services-media-20261228`  
Baseline: `2669f2aa4fdcc06d3553cfc670c4c36bd0ff46d5`  
Status: **COMPLETE — AI integration rejected; conventional fallback preserved**

## Scope

This gate reused the three actual photographs and Gate 1 outputs. The Gate 1
audit, competitor research and model/licence investigation were not repeated.
No production code, dependency, feature flag, upload, payment, AI charge or
deployment changed.

## Actual declared hosting capacity

The committed `render.yaml` declares:

- `gmfn-api`: Render `1c-2g` — one CPU and 2 GB RAM.
- `gmfn-postgres`: Render `basic-1gb`.
- Persistent upload disk: 10 GB at `/var/data/gmfn-uploads`.
- No AI worker, GPU, queue or separate media-processing service is declared.

This is the repository's declared capacity, not a claim that live Render
telemetry was independently inspected. No production memory profile was
available for this isolated experiment.

## Lighter trials

Runtime: Node `v20.20.2`, Windows x64, Transformers.js `3.7.2`, ONNX Runtime
CPU, the already cached `onnx-community/BiRefNet_lite-ONNX` fp32 artifact.

| Variant | Model load | Bag 01 | Roll 02 | Bag 03 | Three-image total | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| fp32, max side 768 | 4.51 s | 18.19 s | 30.25 s | 27.18 s | 80.39 s | 6,816,473,088 bytes / 6.35 GiB |
| fp32, max side 512 | 5.19 s | 21.40 s | 33.81 s | 22.04 s | 82.72 s | 7,164,194,816 bytes / 6.67 GiB |

The 768 trial used about **317%** of the declared 2 GiB API memory. The 512
trial used about **334%**. Neither setting is compatible with the current API
instance, and the smaller input did not improve total time or memory.

The attempted `q8` trial did not produce an image: Transformers.js rejected the
model as `Unsupported model type: swin` before inference. This is recorded as a
runtime/model compatibility failure, not counted as a performance pass.

## Comparison with the existing non-AI path

The preserved Gate 1 conventional enhancement processed the same three images
in 273.81 ms, 170.30 ms and 318.36 ms respectively — 762.47 ms total. It leaves
the background intact, but it is fast, fits the current architecture and is the
safe fallback.

Current Render pricing lists the `1c-2g` web-service plan at $25/month and
separately lists active CPU and provisioned-memory rates. A purely illustrative
100%-CPU lower bound for the measured three-image runs is approximately
$0.0027–$0.0028 of active CPU time, but this is **not an actual per-image cost**:
the measured process cannot fit in the provisioned memory, the local CPU is not
Render hardware, and the fixed service cost, retries, queueing and operational
support are excluded. The sustainable cost conclusion is therefore capacity
failure, not a claim of cheap production inference.

## Fidelity decision

The results were inspected at 390px-wide product-card panels. Evidence boards
are preserved at:

- `C:\tmp\avs-gate2-evidence\01-actual-blue-storage-bag-gate2-mobile-card-board.png`
- `C:\tmp\avs-gate2-evidence\02-actual-packaged-self-adhesive-roll-gate2-mobile-card-board.png`
- `C:\tmp\avs-gate2-evidence\03-actual-blue-storage-bag-second-view-gate2-mobile-card-board.png`

Each board contains four 390px panels: original, best non-AI, fp32/768 and
fp32/512. The source photographs remain unchanged with the Gate 1 SHA-256
identities:

- Bag 01: `389983A989EC51446ADE3C694A6F4813E25A6DCD9D0C96EB776F80F031C8FD61`
- Roll 02: `56AA5DA0C13B5B821321ACED0BB0E7F18FA15AFA7C11E8AE9CFBE42CB9E95BC6`
- Bag 03: `815FE2A57F65F326912674F5FAE5C99747F1EB2C1A594D182CB826FCD03B9AC8`

Observed decisions:

- Bag 01: background removal is attractive, but both settings leave visible
  edge/halo artefacts and do not change the actual collapsed bag into the
  advertised upright reference. **Reject.**
- Roll 02: both settings preserve the wrapped roll, label and colour and give a
  cleaner card. This is a visual pass for this one source, but not enough to
  justify an AI dependency when the overall model fails capacity and the other
  actual source fails fidelity.
- Bag 03: both settings visibly remove or fragment parts of the real bag and
  leave detached remnants. The 512 result is especially poor. **Reject.**

No output was allowed to replace the original. The existing conventional
enhancement remains the best deployable fallback; the protected original and
existing approval/revert lineage remain untouched.

## Gate decision

**AVS Gate 2: FAIL for AI integration / PASS for evidence generation.**

The lighter settings do not produce a sustainable, faithful AI workflow on the
actual GSN hosting capacity. Do not add an AI model, paid provider, queue,
worker, dependency, merchant-facing control or production flag. Continue the
premium-presentation work with capture guidance, conventional correction,
consistent framing and the existing original/preview/approval/revert journey.
Revisit AI only after a separately approved runtime that stays within capacity
and a mask-quality gate that rejects the observed failures.
