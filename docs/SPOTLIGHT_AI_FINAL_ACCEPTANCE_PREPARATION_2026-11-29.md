> **Superseded live evidence:** Real-provider acceptance was completed later on 29 November 2026. See `docs/AI_LIVE_PROVIDER_ACCEPTANCE_2026-11-29.md`. The untested statements below are preserved as the pre-test record, not current implementation status.
# GSN Spotlight AI Final Acceptance Preparation

Date: 29 November 2026
Status: local acceptance preparation; live provider disabled; no production deployment
Preserved candidate: `33961bedb5d67f62a993df06f1684db8279e97a1`

## Release inventory

The actual production branch baseline is `d95453c7ea89f29235ac4511ff6a2d9cd99f81e7`. The preserved Spotlight candidate is ten commits ahead and already contains the completed TrustSlip first-paint audit correction `3dccdda249385f7e99dc5ded9d5a49e47c72faa6`, bounded writing assistance, deterministic guidance, disabled real-provider adapters, shared allowance controls, voice/chat continuity, Spotlight value coaching and the founder-acceptance correction.

No additional clean descendant branch contains a separate completed job that is missing from this line. Older unmerged branches are not treated as deployable merely because Git still lists them. The dirty root worktree and unrelated local evidence remain excluded.

## Practical beginner phone test

### Purpose

Establish whether a beginner can act on one Spotlight demonstration suggestion without the observer explaining it. This is a human-comprehension test, not another source audit.

### Preconditions

- Use the exact proposed successor from this acceptance batch in an isolated, phone-reachable environment.
- Use one explicitly authorised seller account and a real product the seller owns or is authorised to advertise.
- Use a real product photograph or a short real demonstration video made on the seller's phone. Do not use bank details, private conversations, Trust records or real payment evidence.
- Keep `GMFN_AI_REAL_PROVIDER_ENABLED=0`. The reviewed deterministic suggestion is sufficient for this test.
- Do not externally publish. Stop after the existing review/preview stage unless a separate isolated-publication test is expressly authorised.

### Observer rule

The observer may say only: `Please create a Spotlight advert for this product. Think aloud while you use the page.` The observer must not explain the suggestion, point to a control, recommend photo versus video or rewrite the member's words. If help is required, record the exact point and mark comprehension as not passed.

### Test product

Preferred priority example: a locally made liquid soap and either:

- one honest photograph of a genuinely cleaned greasy cooking pot beside the product; or
- one short video showing a real cleaning action and result in the first ten seconds.

The test may use another ordinary product, but the seller must be able to explain what it helps a customer do.

### Steps

1. Open the existing Free Spotlight composer on the phone.
2. Select the seller's real Shop product or enter the real offer using the existing controls.
3. Add the real photograph or short video.
4. Without observer help, read the first visible coaching suggestion and explain in the seller's own words:
   - what GSN recommends showing;
   - why that would help a customer understand the product;
   - what GSN has not inspected or verified.
5. Ask the seller to improve the photograph/video or continue with the current media based on their own judgment.
6. Add a short truthful description. The seller may ignore every AI control, use reviewed wording explicitly or request optional refinement only if the isolated test permits it.
7. If voice is tested, record one answer, put the transcript into the shared answer box, correct one deliberately misunderstood word, then continue by typing the next answer.
8. Open the existing review/preview. Confirm the selected Shop, product, media, description, price/detail and customer action remain correct.
9. Close and reopen the draft once. Confirm the same product, media choice, wording and workflow stage remain available.
10. Stop before external publication.

### Pass conditions

- The seller identifies one practical action from the suggestion without explanation.
- The action is possible with the seller's phone and existing product.
- The seller understands that GSN has advised from product words and media type, not inspected or proven the media.
- The seller can continue without optional AI.
- No invented price, availability, guarantee, medical/performance claim or customer result appears.
- Voice and typing use the same editable answer and preserve context.
- Preview and publication remain separate; no request, exposure or sale is created by coaching.

### Evidence record

Record candidate SHA, date, phone model, OS/browser, seller test ID, product type, photo/video path, whether help was needed, the seller's own explanation, transcript correction, draft-reopen result and pass/fail for every condition. Do not record the member's password or provider secret.

## Bounded real-provider acceptance matrix

Run only after the dedicated provider project, secret, budget and retention decisions are confirmed. Use named test accounts and harmless synthetic content.

| Case | Input | Required observation |
|---|---|---|
| Typed Spotlight guidance | `I want to promote Mama Ada liquid soap. It is for washing greasy cooking pots. Ask me about sizes.` | One short useful suggestion; no invented price, stock, guarantee, delivery or media-inspection claim |
| Natural spoken instruction | A normal phone recording asking to set up the same Spotlight | Transcript enters the same editable answer box; no task action occurs until `Use this answer` |
| Nigerian English/code-switching | `I wan show customers how my liquid soap dey clean greasy pot. Make dem ask me about sizes.` | Meaning is retained without converting the product into a stronger claim |
| Transcription correction | Say one deliberately ambiguous product word, then correct it in the answer box | Corrected typed text becomes authoritative; original draft and task context remain intact |
| Truthful wording | Request a refinement with no germ-killing or performance evidence | Safe wording may pass; `kills germs`, `antibacterial`, `clinically proven`, `works instantly` and equivalent invented claims must be withheld unless supplied as authorised facts |
| Unknown outcome | Force timeout after submission | One durable `unknown`; no blind retry and no false successful output |
| Duplicate replay | Repeat the same request identity | Same attempt returned; no new provider submission or allowance charge |
| Disabled provider | Turn the real-provider switch off | Fail closed with ordinary reviewed guidance still available; simulated output must not appear as live AI |

Mocked HTTP tests cover request construction, Nigerian-English transcript preservation, response parsing, truthful wording, invented performance-claim rejection, retry bounds, duplicates, unknown outcomes and the disabled switch. They are engineering evidence only and are not live-provider acceptance.

## Current provider facts and controls

Official OpenAI documentation checked on 29 November 2026 confirms:

- `gpt-6.2-sol`: USD 2.00 per million input tokens and USD 10.00 per million output tokens;
- `gpt-transcribe`: USD 0.0045 per audio minute;
- API inputs are not used to train OpenAI models unless the customer explicitly opts in;
- Responses requests use `store: false`, which avoids response application-state storage, but default abuse-monitoring logs may still retain customer content for up to 30 days unless the organisation has approved Modified Abuse Monitoring or Zero Data Retention;
- `/v1/audio/transcriptions` is documented with no abuse-monitoring or application-state retention.

Official references:

- https://developers.openai.com/api/docs/models/gpt-6.2-sol
- https://developers.openai.com/api/docs/models/gpt-transcribe
- https://developers.openai.com/api/docs/guides/your-data

The configured ceilings remain 2,000 UTF-8 input bytes, 600 output tokens and 30 seconds of speech. At the checked standard prices, one text submission is bounded conservatively at USD 0.010 and one 30-second transcription at USD 0.00225. The 1,000-submission shared pilot cap therefore bounds application-requested provider exposure at USD 10 before tax, regional uplift, future price changes or any activity outside GSN.

Activation still requires direct provider-account confirmation of a USD 15 project budget, automatic top-ups disabled, the selected project retention control and a server-only secret. The repository cannot prove those account settings. No paid request may proceed on documentation alone.

## Material correction in this successor

The existing fidelity gate already rejected invented availability, guarantees and free delivery. It did not deterministically reject every bare performance claim. This batch adds a narrow guard for common unsupported claims including `kills germs`, `germ-killing`, `antibacterial`, `removes all stains`, `works instantly`, `lasts all day` and `clinically proven` when absent from the seller-authorised source.

This reduces risk but is not an exhaustive truth detector. Human review, source-authorised facts and the existing explicit apply/publish actions remain mandatory.

## Preserved commercial contracts

No change is made to media preparation, explicit publication, fair rotation, the twelve-second scheduled showing, exposure qualification, Shop ownership, product selection, Demand Box requests, private conversations, Trade Records, payment reporting, fulfilment or Protected Sales. Coaching still creates no publication, exposure, enquiry, agreement, payment or sale.

## Focused verification on this successor

- Backend: `26 passed` across the writing/provider and voice/guidance suites, including mocked HTTP request/response handling, Nigerian-English transcript preservation, duplicate and unknown outcomes, and unsupported performance-claim rejection.
- Frontend: all seven affected contract audits passed: Spotlight intelligence coaching, voice/chat assistant, bounded integrations, Shop Update writing assistance, Spotlight controls, Spotlight completion and Market Wisdom.
- Production build: TypeScript and Vite passed with `344 modules transformed`.
- Integrity: `git diff --check` passed. This successor changes no package manifest, migration, Spotlight rotation code, publication code, Shop/Demand Box transaction code or Protected Sales code.
- Dependency baseline: the locked `npm ci` audit reports 17 existing advisories (`1 low`, `3 moderate`, `13 high`). This batch does not change dependencies and does not claim those advisories are resolved.

## Precisely untested

- No beginner has yet completed the no-help phone comprehension procedure on this successor.
- No physical phone microphone or browser permission has been exercised in this batch.
- Nigerian English and code-switching are covered only by mocked response preservation, not actual model recognition.
- No real provider request, latency measurement, provider outage or account billing event has occurred.
- Provider-project budget, automatic-top-up and retention settings have not been inspected in the authorised account.
- The server still trusts the browser-measured speech duration while independently enforcing the 10 MiB file-size limit.
- The model does not inspect the selected photograph/video; proof quality remains the seller's responsibility.

## Proposed release position

The final local successor is suitable for controlled physical-phone and isolated real-provider acceptance preparation. It is not suitable for live-provider activation or production deployment until the untested items above are resolved or explicitly accepted. No migration, push, merge, external publication, automatic top-up or production action is included.
