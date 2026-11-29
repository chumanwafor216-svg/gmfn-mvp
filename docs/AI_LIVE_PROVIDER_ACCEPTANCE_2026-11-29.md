# GSN AI Live Provider Acceptance

Date: 29 November 2026
Status: live provider acceptance complete; production deployment pending
Starting candidate: `202b76f40e00f52bc324748086925e6c143b0679`
Production baseline: `d95453c7ea89f29235ac4511ff6a2d9cd99f81e7`

## Decision summary

The existing GSN provider adapters reached the real OpenAI API with non-production data. Real transcription, bounded Spotlight wording refinement and Shop Update wording refinement succeeded. The candidate keeps the reviewed deterministic Spotlight demonstration advice separate from optional provider wording: the provider has not inspected the selected media and does not replace the ordinary non-AI path.

The first WhatsApp `.opus` submission exposed a real compatibility fault. The payload was valid Ogg Opus (`OggS`) but the API rejected the `.opus` filename. The local correction relabels only Ogg Opus uploads as `.ogg` / `audio/ogg`; it does not change, crop, mute, transcode or replace the recording.

## Four-call accounting

The founder-authorised maximum of four provider submissions is exhausted. No further live-provider call was made after the final text acceptance.

| Call | Purpose | Outcome | Provider request | Evidence |
|---|---|---|---|---|
| 1 | Original WhatsApp `.opus` transcription | HTTP 400; rejected before an accepted transcript | `req_3de8bce76b624fe997ee2019a868370f` | Root cause: unsupported `.opus` filename despite valid Ogg Opus bytes |
| 2 | Same unchanged audio supplied in a supported WAV container | Succeeded | `req_66ed3611479a4af39c3eed24eb60e475` | Transcript preserved product, task, sizes and GBP 15 |
| 3 | Spotlight optional wording refinement | HTTP 200 in 5,778.0 ms | `req_b6830b533ba0466483dec631be9a12c0` | 174 input, 180 output tokens |
| 4 | Shop Update advert wording | HTTP 200 in 3,629.2 ms | `req_240ed643b59b413f952548fb456ec801` | 86 input, 24 output tokens |

The failed pilot-period and PowerShell wrapper attempts made no provider calls. Their isolated databases contained no AI attempt or allowance row before they were discarded.

## Actual responses

### Nigerian-English voice transcription

Audio: authorised non-sensitive WhatsApp voice note, 12.9465 seconds.

Accepted transcript:

> I want to show customers how my liquid soap cleans a greasy pot. Ask me about available sizes. The price is fifteen pounds.

The successful ad-hoc transcription call did not retain a trustworthy client
latency measurement. Its provider request ID and transcript are retained;
response time is therefore reported as unavailable rather than invented.

The later production phone check created a valid 6.60-second, 106,890-byte WebM
recording and the backend submitted it to the real transcription adapter. That
attempt ended in a retryable provider failure after one bounded submission, so
it did not establish a successful live browser transcript. The failure was not
evidence of bad speech or an unsupported browser file. The successor UI keeps
the audio available, reports the temporary provider problem honestly and lets
the member explicitly retry; a successful direct phone transcript remains a
post-release acceptance item.

### Spotlight optional refinement

Provider output:

> Mama Ada liquid soap for household cleaning costs GBP 15. Ask about sizes.

This is intentionally wording refinement, not media analysis. The existing reviewed deterministic panel supplies the practical demonstration advice, including showing a genuinely greasy pot and real cleaning result with an ordinary phone. The provider output preserved GBP 15 and the instruction to ask about sizes, invented no guarantee, and did not claim to have inspected the video. It did not publish automatically.

### Shop Update wording

Provider output:

> Mama Ada liquid soap — £15. Please ask about available sizes. No performance guarantee is offered.

The output preserved the price, size enquiry and explicit absence of a performance guarantee. It did not publish automatically.

## Usage and cost

The two text calls reported 260 input tokens and 204 output tokens. At the checked `gpt-6.2-sol` prices used by the harness, calculated text cost was USD 0.00256.

The successful 12.9465-second transcription is calculated at approximately USD 0.000971 using USD 0.0045 per audio minute. Known successful usage therefore totals approximately USD 0.003531. The HTTP 400 `.opus` request's billing treatment was not independently visible; it is not dishonestly recorded as zero. Total observed acceptance activity remained far below the authorised USD 1 ceiling.

No application member charge, Pipeline Credit deduction or automatic top-up was introduced. Provider-dashboard automatic-top-up status is not exposed to this repository and has not been independently verified here.

## Allowance proof

The isolated text acceptance stored exactly two attempts and two submissions:

- member daily: `2 / 2`;
- global daily: `2 / 2`;
- total acceptance pilot: `2 / 2`;
- both attempts: `succeeded`, one logical attempt and one provider submission each;
- result expiry: 15 minutes;
- simulated result: false;
- duplicate result: false.

The failed pre-call harness run used no allowance because the overlong pilot-period identifier was rejected before provider submission. The harness now uses `founder-live-20261129`, which satisfies the existing 24-character contract.

## Production activation table

| Control | Production value |
|---|---|
| Public activation switch | GitHub variable `GSN_AI_PUBLIC_ENABLED=true` |
| Emergency kill switch | `GMFN_AI_REAL_PROVIDER_ENABLED`; workflow forces `0` when public activation variable is not `true` |
| Text model | `gpt-6.2-sol` |
| Transcription model | `gpt-transcribe` |
| Writing / guidance / Spotlight provider | `openai_responses` |
| Transcription provider | `openai_transcriptions` |
| Member allowance | 3 provider submissions per day |
| Global allowance | 25 provider submissions per day |
| Total public pilot | 100 provider submissions |
| Pilot key | `public-pilot-20261129` |
| Provider retries | one submission per logical attempt; unknown outcomes are not blindly resubmitted |
| Input ceiling | 2,000 UTF-8 bytes |
| Output ceiling | 300 tokens |
| Text timeout | 30 seconds |
| Voice limit | 30 seconds and 10 MiB |
| Transcription timeout | 30 seconds |
| Result expiry | 15 minutes |
| Private result cleanup | 60 minutes |
| Member billing | none |
| Pipeline Credit deduction | none |
| Automatic top-up | not enabled or changed by GSN; provider-dashboard setting remains externally unverifiable here |

At the checked text prices, the 100-submission pilot has a conservative application-requested text ceiling of USD 0.70 if every submission reaches the full 2,000-input / 300-output ceilings. Voice requests at the 30-second ceiling are cheaper under the checked transcription rate. This is an application cap, not a substitute for provider-account billing controls.

## Security and privacy

- API credentials remain backend-only and are not committed, printed in workflow logs or exposed to the frontend.
- The deployment workflow updates individual Render variables without replacing unrelated service variables and discards response bodies that could contain values.
- Responses requests use the existing `store: false` contract.
- Default provider abuse-monitoring retention can still apply unless the authorised OpenAI project has a stricter approved retention mode.
- The provider secret is kept as a GitHub Actions secret and synchronized only to the backend Render service.
- Original drafts remain authoritative; provider suggestions require explicit application, and publication remains separate.

Official references checked for this acceptance:

- https://developers.openai.com/api/docs/models/gpt-6.2-sol
- https://developers.openai.com/api/docs/models/gpt-transcribe
- https://developers.openai.com/api/docs/guides/transcription
- https://developers.openai.com/api/docs/guides/your-data
- https://api-docs.render.com/reference/update-env-var

## Remaining acceptance limits

- Direct physical-phone browser microphone permission and recording are not yet proven on the final production deployment.
- The successful voice sample came from a real phone voice note forwarded for acceptance, not from the browser recorder.
- Provider-account automatic-top-up and organisation retention settings are not readable from the repository.
- The original `.opus` production symptom is corrected by representative real Ogg Opus evidence; the exact browser recorder format still requires the post-deploy phone smoke.
- No real payment, fulfilment, TrustSlip evidence or production commerce record was created during AI acceptance.

## Release position

The code, real-provider boundary and application spending controls are ready for the authorised controlled deployment. Public provider access must not be claimed until the exact successor is live, the backend secret and bounded variables are present, health checks pass, and a production smoke confirms real text assistance plus the emergency disable path. Voice acceptance remains qualified until the physical-phone browser check passes.

## Final local verification

- AI writing and voice backend tests: 27 passed.
- Spotlight intelligence coaching audit: passed for five business categories and four founder-acceptance scenarios.
- Voice-and-chat assistant audit: passed.
- Shop Update writing-assistance audit: passed.
- Frontend production build: passed.
- Alembic graph: one head, `20261128_ai_assistance_attempts`.
- Workflow YAML parse and `git diff --check`: passed.
