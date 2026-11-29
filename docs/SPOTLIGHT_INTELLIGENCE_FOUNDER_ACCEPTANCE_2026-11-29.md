# GSN Spotlight Intelligence Founder Acceptance

Date: 29 November 2026  
Status: local acceptance candidate; not production-delivered  
Preserved implementation: `718e6368710fbd411e979620dedd3c06e2136cea`

## Reconciliation result

The Spotlight Priority 1 line already contains the voice/chat implementation as patch-equivalent commits:

- voice/chat implementation `0d706d6f4030379783282a71d2ae057bd34b63b9` is patch-equivalent to `68b5385e` in the Spotlight line;
- voice/chat completion record `7761b5e79dd04dfee98fa73aeb7b0ef45be108c4` is patch-equivalent to `c0270508` in the Spotlight line.

No merge or duplicate assistant was required. The acceptance candidate continues from `718e6368`, which preserves the later production-safe release ancestry and the Spotlight coaching implementation.

## Media-first founder demonstration

The existing journey remains:

1. Add a real picture or short video in the existing Free Spotlight composer.
2. Receive one visible reviewed suggestion based on the seller's product words and selected media type.
3. Optionally open the compact explanation for the problem, suitable proof, one improvement and short wording.
4. Continue with the seller's own short description, or explicitly apply reviewed wording.
5. Optionally request a bounded wording refinement. Fake output is labelled as a local test; disabled live AI fails closed.
6. Review through the existing preview and publish through the existing explicit publish action.

Nothing in the coaching action uploads media to a model, changes media, writes a purchase request, publishes an advert, allocates exposure or changes the Protected Sales journey.

## Ordinary-business scenarios

### Liquid soap, one smartphone photograph, no advertising experience

Input:

- product: `Mama Ada liquid soap`;
- description: blank;
- customer message: blank;
- selected media: one picture.

Reviewed coaching:

- `Photograph one genuinely cleaned greasy cooking pot beside the product in good daylight. Do not stage or exaggerate the result.`
- It explains that one clear result photograph can work and that a short steady video is better only when the cleaning action matters.
- The fallback wording uses the ordinary next step `Message the shop to ask about availability and terms.`
- It does not invent a price, availability, germ-killing claim, speed claim or guarantee.

This is a correction from the original implementation, which suggested a before-and-after pair even though this Spotlight path accepts one picture. The corrected advice is achievable with one phone photograph and no editing tool.

### Liquid soap, useful demonstration video

Input:

- product: `Mama Ada liquid soap`;
- description: `For washing greasy cooking pots`;
- customer message: `Message me to ask about sizes.`;
- selected media: video.

Reviewed coaching tells the seller to show the product on a genuinely greasy pot and the real result, keep the useful action inside the first ten seconds, use daylight and hold the phone steady. It does not claim the selected video actually contains that proof because GSN does not inspect the file.

### Incomplete description

Input:

- product: `Handmade beaded bag`;
- description: blank;
- customer message: `Ask me about colours.`;
- selected media: picture.

Reviewed coaching still gives a bounded made-product suggestion: show the real item in good light, include one useful detail and use a sharp photograph. It does not infer leather, stock, durability or a guarantee.

### Photograph and video suitability

The deterministic layer distinguishes when a photograph is enough from when motion demonstrates value. Food appearance, garment fit, hairstyle finish and made-product detail can be photograph-first. Cleaning action, running water and other working outcomes can be video-first. This is advice about media type, not computer vision.

## Acceptance findings

Completed locally:

- one compact panel inside the existing composer;
- one direct suggestion visible without opening a new form;
- reviewed no-AI fallback;
- optional explicit apply and restore;
- stale-result protection when the draft context changes;
- truthful `media not inspected` disclosure;
- simulated-output disclosure;
- existing Shop Analytics experiment with a non-causal boundary;
- preserved typed/voice guided setup, editable transcription and voice-to-typing continuity;
- shared provider-attempt and cumulative allowance infrastructure;
- unchanged review, publication, rotation, twelve-second schedule, exposure accounting and Protected Sales controls.

Not established:

- that a physical seller understands the advice without assistance;
- that a selected picture or video actually contains the recommended proof;
- real-provider fidelity, latency, availability, retention or billing;
- actual microphone/transcription quality across phones, browsers and accents;
- independent server-side verification of audio duration.

## Unified AI completion programme

### Gate 1 - physical phone, deterministic fallback

Use an authorised seller account and synthetic products. On at least one Android phone and one additional intended browser/device, test photo, video, blank description and novice journeys. Confirm that the first suggestion is visible, the details are optional, the seller can ignore all AI controls, the draft survives close/reopen and preview/publish remain separate. No live provider is needed.

### Gate 2 - isolated real-provider evaluation

Use only named pilot accounts and synthetic text/audio. Enable the provider only in the isolated environment. Evaluate faithful wording for liquid soap, tailoring, catering, hairdressing, plumbing and made products; invented-claim rejection; exact duplicate replay; timeout/unknown handling; transcript correction; and voice-to-typing continuity. Do not send private media, conversations, bank details, Trust records or real payment evidence.

### Gate 3 - cost and retention controls

Retain the proposed settings below, but recheck model availability and prices immediately before activation:

| Control | Proposed non-secret setting |
|---|---|
| Global assistance | `GMFN_AI_ASSISTANCE_ENABLED=true` only in the authorised isolated pilot |
| Live provider kill switch | `GMFN_AI_REAL_PROVIDER_ENABLED=false` until a separate activation decision |
| Text model | `GMFN_AI_OPENAI_MODEL=gpt-6.2-sol` |
| Speech model | `GMFN_AI_OPENAI_TRANSCRIPTION_MODEL=gpt-transcribe` |
| Input ceiling | `GMFN_AI_MAX_INPUT_TOKENS=2000` (implementation currently enforces 2,000 UTF-8 bytes) |
| Output ceiling | `GMFN_AI_MAX_OUTPUT_TOKENS=600` |
| Speech ceiling | 30 seconds and 10 MiB |
| Writing submissions | initial plus one explicit transient-status retry |
| Guidance/coaching submissions | one |
| Speech submissions | one; no blind retry |
| Text/speech timeouts | 15 seconds / 20 seconds; persist `unknown` |
| Member allowance | 3 provider submissions per UTC day |
| Shared allowance | 100 provider submissions per UTC day |
| Total pilot | 1,000 provider submissions under `pilot-v1` |
| Result/private content TTL | 15 minutes / 60 minutes |
| Member charge | none |
| Automatic top-up | disabled; no application mechanism |
| External project budget | USD 15 hard budget still requires provider-account verification |

The previously calculated application envelope was USD 10 at prices checked on 28 November 2026. That figure is not current-price evidence and excludes tax, regional pricing, future price changes and activity outside GSN. Activation requires a fresh primary-source price check and provider-project confirmation.

### Gate 4 - release review

Require all focused backend provider/allowance tests, Spotlight coaching audit, voice/chat audit, Spotlight controls/completion audits, protected-button baseline comparison and production build. Record physical-device observations separately from mocked/local evidence. Any live-provider activation, production migration, push or deployment needs its own decision.

## Release position

The next release candidate is the final commit on `codex/spotlight-intelligence-acceptance-20261129`. It is suitable for local founder acceptance preparation only. Production deployment and live-provider activation remain unauthorised.

Final no-help phone procedure, current provider facts, finished-work inventory and bounded live-test matrix continue in `docs/SPOTLIGHT_AI_FINAL_ACCEPTANCE_PREPARATION_2026-11-29.md`.

## Focused verification

- Backend provider, fidelity, permission, duplicate, unknown-outcome and cumulative-allowance tests: `24 passed`.
- Spotlight intelligence audit: passed five ordinary-business categories plus the four founder-acceptance scenarios.
- Voice/chat assistant, bounded integrations, Shop Update writing, Spotlight controls, Spotlight completion and Market Wisdom contract audits: passed.
- Frontend production build: passed with `344 modules transformed`.
- Protected-button freeze: browser presentation sub-audits passed; the overall command remains red on the same five Demand Box/Marketplace tap findings and four raw `VoiceNoteRecorder` button findings present at preserved commit `718e6368`.
- Exact comparison confirms `DemandResponsePanel.tsx`, `DemandBoxPage.tsx`, `MarketplacePage.tsx` and `VoiceNoteRecorder.tsx` are unchanged by this acceptance candidate. These are inherited baseline failures, not new regressions and not silently reclassified as passes.
- No physical phone, real provider, production data, push, merge, migration or deployment was used.
