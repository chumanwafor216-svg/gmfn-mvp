# GSN AI Live-Provider Activation Package

Date: 28 November 2026

Status: Backend text and transcription adapters, shared application allowances, and local fake-provider surfaces are implemented. Live execution remains disabled and is not authorised.

Implementation successor: `0d706d6f4030379783282a71d2ae057bd34b63b9`

Preserved authorised base: `582cb645bd1cab0e0037ccdbed09179a1d06f757`

## Unabated truth

Mocked HTTP tests prove GSN's request construction, response parsing, duplicate handling, bounded retry, durable unknown outcome, fidelity, permission, expiry, cleanup and allowance boundaries. They do not prove external account configuration, model quality, accent recognition, mobile microphone compatibility, provider availability or actual voice acceptance.

The application has a provable submission-count cost envelope under the selected ceilings. The external provider budget and automatic-top-up settings remain activation blockers until inspected in the provider account.

## Actual non-secret activation settings

| Control | Actual setting | Current state |
|---|---|---|
| Global assistance gate | `GMFN_AI_ASSISTANCE_ENABLED=0` for live environments | Live disabled |
| Real-provider kill switch | `GMFN_AI_REAL_PROVIDER_ENABLED=0` | Live disabled and fails closed |
| Writing feature gate | `GMFN_AI_SHOP_UPDATE_ENABLED` | Local fake-provider pilot available |
| Analytics guidance gate | `GMFN_AI_GUIDANCE_ENABLED` | Local fake-provider pilot available |
| Spotlight value-coaching gate | `GMFN_AI_SPOTLIGHT_COACHING_ENABLED` | Local reviewed fallback and fake-provider pilot available |
| Spotlight transcription gate | `GMFN_AI_TRANSCRIPTION_ENABLED` | Local fake-provider pilot available |
| Writing provider | `GMFN_AI_WRITING_PROVIDER=fake`; live candidate `openai_responses` | Fake default |
| Guidance provider | `GMFN_AI_GUIDANCE_PROVIDER=fake`; live candidate `openai_responses` | Fake default |
| Spotlight coaching provider | `GMFN_AI_SPOTLIGHT_COACHING_PROVIDER=fake`; live candidate `openai_responses` | Fake default; real media is not sent or inspected |
| Transcription provider | `GMFN_AI_TRANSCRIPTION_PROVIDER=fake`; live candidate `openai_transcriptions` | Fake default |
| Text model | `GMFN_AI_OPENAI_MODEL=gpt-6.2-sol` | Official model confirmed; live use not tested |
| Transcription model | `GMFN_AI_OPENAI_TRANSCRIPTION_MODEL=gpt-transcribe` | Official model confirmed; live use not tested |
| Text input ceiling | `GMFN_AI_MAX_INPUT_TOKENS=2000` | Legacy variable name; implementation enforces 2,000 UTF-8 bytes, conservatively no more than 2,000 tokens |
| Text output ceiling | `GMFN_AI_MAX_OUTPUT_TOKENS=600` | Sent to Responses API |
| Speech ceiling | `GMFN_AI_TRANSCRIPTION_MAX_SECONDS=30`; `GMFN_AI_TRANSCRIPTION_MAX_BYTES=10485760` | Enforced before provider submission; server does not independently decode audio duration |
| Writing submissions | `GMFN_AI_PROVIDER_MAX_SUBMISSIONS=2` | Initial plus one explicit transient-status retry |
| Guidance and Spotlight-coaching submissions | `GMFN_AI_GUIDANCE_MAX_SUBMISSIONS=1` | No retry by default |
| Speech submissions | `GMFN_AI_TRANSCRIPTION_MAX_SUBMISSIONS=1` | No blind retry |
| Text timeout | `GMFN_AI_PROVIDER_TIMEOUT_SECONDS=15` | Timeout becomes durable `unknown` |
| Speech timeout | `GMFN_AI_TRANSCRIPTION_TIMEOUT_SECONDS=20` | Timeout becomes durable `unknown` |
| Member allowance | `GMFN_AI_MEMBER_DAILY_LIMIT=3` provider submissions per UTC day | Atomically enforced |
| Shared daily allowance | `GMFN_AI_GLOBAL_DAILY_LIMIT=100` provider submissions per UTC day | Atomically enforced |
| Total pilot allowance | `GMFN_AI_TOTAL_PILOT_LIMIT=1000`, keyed by `GMFN_AI_PILOT_PERIOD_KEY=pilot-v1` | Atomically enforced across writing, guidance, Spotlight coaching and speech |
| Result availability | `GMFN_AI_RESULT_TTL_MINUTES=15` | Enforced |
| Private content retention | `GMFN_AI_PRIVATE_CONTENT_TTL_MINUTES=60` | Original, suggestion or transcript is cleared after the bounded window |
| Member billing | None | No Pipeline Credit or member charge |
| Automatic top-up | No application mechanism | Provider-account automatic top-up must be confirmed off |

## Priced cumulative envelope

Official pricing rechecked on 29 November 2026:

- `gpt-6.2-sol`: USD 2.00 per million input tokens and USD 10.00 per million output tokens.
- `gpt-transcribe`: USD 0.0045 per audio minute.

The maximum standard-priced text submission is `(2,000 / 1,000,000 * 2) + (600 / 1,000,000 * 10) = USD 0.010`.

The maximum 30-second transcription submission is `0.5 * 0.0045 = USD 0.00225`.

The conservative shared maximum is therefore USD 0.010 for any counted provider submission. Every real provider submission, including a retry and an uncertain outcome, reserves the same member, global and pilot scopes before the HTTP call. The 1,000-submission total-pilot cap therefore bounds application-requested model exposure at USD 10.00 at these standard prices, excluding tax, regional uplift, future price changes and any activity outside this application.

An external provider-project hard budget of USD 15 remains required as a second control. It is not verified by this local candidate. Price and model availability must be rechecked immediately before activation.

Official references:

- https://developers.openai.com/api/docs/models/gpt-6.2-sol
- https://developers.openai.com/api/docs/models/gpt-transcribe
- https://developers.openai.com/api/docs/guides/your-data

## Provider privacy and retention boundary

Official OpenAI documentation states that API inputs are not used to train OpenAI models unless the customer explicitly opts in. GSN Responses requests set `store: false`, so response application state is not retained for later retrieval. That setting does not by itself remove default abuse-monitoring retention: customer content may remain in those logs for up to 30 days unless the organisation has approved Modified Abuse Monitoring or Zero Data Retention. The `/v1/audio/transcriptions` endpoint is documented with no abuse-monitoring retention and no application-state retention.

The selected provider project's actual retention control has not been inspected. Activation therefore requires account-level confirmation; repository code and `store: false` are not sufficient evidence of Zero Data Retention.

## Logical attempts and provider submissions

A logical attempt is one member intention identified by member, feature and `client_request_id`. Exact replay returns that durable attempt and consumes no new allowance.

A provider submission is one outbound HTTP request. It consumes one member/day, global/day and pilot-period unit before leaving GSN. A writing logical attempt can contain two provider submissions only when the first response is an explicit retryable HTTP status. Guidance and transcription default to one submission. Timeout, connection loss, unreadable success or missing output becomes `unknown`; GSN does not call again automatically.

The frontend reports both values so a simulated or retried result is not disguised as a single external operation.

## Provider request boundaries

Writing, analytics guidance and optional Spotlight wording refinement use backend-only `POST /v1/responses`. Requests include the configured model, output ceiling, a server-only bearer token, `store: false`, and the durable request identity. The browser never receives the provider key. Spotlight refinement receives product text, current seller wording, selected media type and reviewed wording only; it receives no picture/video bytes and cannot truthfully claim to have inspected the advert.

Transcription uses backend-only multipart `POST /v1/audio/transcriptions`. Audio bytes are not written to the attempt record. The record retains only bounded metadata, status, transcript/result during its retention window and non-content evidence required for duplicate and incident handling.

Writing fidelity checks reject removed prices, quantities, dates or conditions and invented availability, guarantees or delivery claims. Spotlight coaching also rejects removal of the current/reviewed wording and invented product claims; the separate saved product and price fields remain authoritative. Analytics assistance receives the already-authorised deterministic observation, uncertainty, possible explanations, next action and review point. It does not retrieve new facts or change the authoritative reading.

## Permitted activation test data

Only named pilot accounts and synthetic or explicitly authorised isolated data may be used. Exclude production private conversations, bank details, Trust records, contact lists, membership lists and real payment evidence. Spotlight coaching evaluation should use synthetic ordinary-business product wording and media types; actual private media is unnecessary because the adapter does not inspect media. Speech tests should use harmless synthetic Spotlight setup phrases and must not contain sensitive personal information.

## Activation blockers

1. Inspect the dedicated provider project and confirm its server-only secret, retention controls, USD 15 hard budget and disabled automatic top-ups.
2. Recheck current official model availability and prices.
3. Complete the planned synthetic fidelity evaluation for writing, analytics guidance and Spotlight wording refinement.
4. Run authorised physical-device voice acceptance across intended browsers, accents, corrections and voice-to-typing switches.
5. Independently verify actual audio duration or accept and document the current browser-measured duration boundary before live speech activation.
6. Complete physical composer acceptance for post-media coaching, explicit apply/restore and the no-AI fallback.
7. Approve named pilot accounts and live activation separately.

## Kill and rollback procedure

1. Set `GMFN_AI_REAL_PROVIDER_ENABLED=false` for the narrowest immediate stop.
2. Set the affected feature flag false to stop writing, guidance, Spotlight coaching or transcription independently.
3. Set `GMFN_AI_ASSISTANCE_ENABLED=false` for the global stop.
4. Revoke the provider secret and disable the provider project if external access was ever activated.
5. Preserve member drafts and required non-content attempt evidence; no database rollback is required.

Live calls, external publication, production migration and deployment remain unauthorised.
