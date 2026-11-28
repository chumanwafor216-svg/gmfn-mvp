# GSN AI Live-Provider Activation Package

Date: 28 November 2026

Status: Local provider adapter and application budget controls implemented. Live execution remains disabled and is not authorised.

Implementation checkpoint: `2a6eea2882f9144aca9087d03954612967d02f2f`

## Decision summary

The backend now has a real Responses API adapter behind a separate kill switch, but no live provider call was made. Mocked HTTP tests prove the application request, response, retry, fidelity, expiry, duplicate and unknown-outcome boundaries; they do not prove model quality, provider availability, current pricing or external account controls.

The only current provider-wired user surface is optional Shop Update writing assistance in the existing Shop Assets composer. Market Wisdom remains deterministic and reviewed. Shop Analytics, navigation guidance, Focus Commitments, Community Domain guidance and sharing do not call this adapter.

## Actual activation table

| Control | Current local implementation | Activation status |
|---|---|---|
| Provider adapter | Backend-only `POST /v1/responses`; browser receives no key or direct provider access | Implemented, live disabled |
| Provider selector | `GMFN_AI_WRITING_PROVIDER=openai_responses`; default remains `fake` | Real selection disabled by default |
| Model | `GMFN_AI_OPENAI_MODEL`, default `gpt-6.2-sol` | Must be reverified as available before activation |
| Input ceiling | `GMFN_AI_MAX_INPUT_TOKENS=2000`; application applies a conservative 2,000 UTF-8-byte ceiling to instruction plus draft before reserving budget | Implemented; may reject below the provider's true token capacity rather than exceed the stated ceiling |
| Output ceiling | `GMFN_AI_MAX_OUTPUT_TOKENS=600` sent to the provider | Implemented |
| Maximum model exposure per submission | Approximately USD 0.010 using the proposal's USD 2/M input and USD 10/M output assumptions | Cost assumption only; reverify current official pricing |
| Maximum model exposure per attempt | Approximately USD 0.020 when both permitted submissions are used | Cost assumption only; the second submission is allowed only for an explicit transient HTTP outcome |
| Member allowance | `GMFN_AI_MEMBER_DAILY_LIMIT=3` provider submissions per UTC day | Atomically enforced |
| Shared/global allowance | `GMFN_AI_GLOBAL_DAILY_LIMIT=100` provider submissions per UTC day | Atomically enforced |
| Total pilot allowance | `GMFN_AI_TOTAL_PILOT_LIMIT=1000`, scoped by `GMFN_AI_PILOT_PERIOD_KEY=pilot-v1` | Atomically enforced through the existing allowance table |
| Application pilot exposure | 1,000 submissions, approximately USD 10 under the stated price assumptions | Enforced by submission count, not by provider billing data |
| Provider project budget | Proposed USD 15 hard external backstop | Not verified; activation blocker |
| Provider retries | `GMFN_AI_PROVIDER_MAX_SUBMISSIONS=2`: initial submission plus one retry only for HTTP 429, 500, 502, 503 or 504 | Implemented; each submission consumes all three allowances |
| Timeout | `GMFN_AI_PROVIDER_TIMEOUT_SECONDS=15` | Implemented |
| Unknown outcome | Timeout, transport loss, unreadable success or missing output text becomes durable `unknown`; no blind retry | Implemented |
| Duplicate handling | Same member, feature and client request identity returns the persisted attempt | Implemented |
| Permitted provider test data | Synthetic Shop Update drafts only; no production data, private conversation, bank detail, Trust record, contact list or membership list | Required for pre-activation evaluation |
| Provider retention request | `store: false` | Implemented in request body; external provider retention controls still require verification |
| Application content retention | Usable result 15 minutes; private original/suggestion content 60 minutes by default | Implemented |
| Kill switches | `GMFN_AI_ASSISTANCE_ENABLED`, `GMFN_AI_SHOP_UPDATE_ENABLED`, and `GMFN_AI_REAL_PROVIDER_ENABLED` must all permit execution | Implemented; real-provider switch defaults off |
| Automatic top-up | No application top-up mechanism exists | External provider-account setting remains unverified and must be disabled before activation |

## Atomic budget behaviour

The existing `ai_assistance_allowances` table now carries three scopes for every actual provider submission: member/day, global/day and pilot-period. All three conditional increments occur in one database transaction. If any scope is exhausted, all increments roll back.

The durable attempt is marked `unknown` and the submission count is committed before the HTTP request leaves the application. This means a timeout or process interruption cannot be misreported as free or safely retryable. Explicit transient retries reserve all three scopes again. If the retry cannot reserve allowance, the attempt finishes as `provider_retry_allowance_exhausted` and no second HTTP call is made.

Exact replay does not consume another allowance. A new client request identity is a new operation and is subject to all current limits.

## Provider request and fidelity contract

The provider receives only:

- the current Shop Update draft
- the approved faithful-rewrite instruction
- the selected model and output ceiling
- the server-generated client request identity in a request header

The request sends `store: false`. The response may use top-level `output_text` or a Responses API output-content block. A successful provider response is still rejected locally when the existing fidelity checker detects removed prices, quantities, dates or conditions, or invented availability, guarantees or delivery claims.

Applying a suggestion changes only the local draft. Publishing remains a separate explicit action. A delayed suggestion cannot overwrite newer edits, and the exact original remains restorable during the bounded private-content window.

## Actual surface wiring

| Surface | Current capability | Provider relationship |
|---|---|---|
| Shop Assets: Shop Update composer | Optional `Make this clearer`, explicit apply and restore | Wired to the adapter through `/shop-diaries/writing-assistance` |
| Market Wisdom | Reviewed teaching plus authorised commerce signals, exact exposure feedback and deterministic selection | Not wired to the adapter |
| Shop Analytics | Deterministic observation, possible explanations and existing-route next actions | Not wired to the adapter |
| Navigation/personal guidance | Existing route explanation and handoff | Not wired to the adapter |
| Focus Commitments | Existing member-entered obstacle note and replanning control | Not wired to the adapter |
| Community Domain guidance | Read-only comparison of intention and current settings | Not wired to the adapter |
| Sharing | Native share sheet with truthful prepared/opened/submitted distinctions | Not wired to the adapter; external publication is deferred |
| Voice transcription | Not implemented | Deferred separate capability |
| Current-fact retrieval | Not implemented | Deferred separate capability |

## Focused mocked-boundary evidence

The focused backend suite proves:

- exact request URL, server-only bearer header, request identity, selected model, `store: false`, output ceiling and draft payload
- top-level and nested Responses API text handling
- local rejection of a mocked response that invents free delivery
- one bounded retry for explicit transient HTTP status
- no blind retry after timeout
- durable duplicate, expiry and private cleanup behaviour
- member, global and pilot counters charged once per provider submission, including retries and unknown outcomes
- rollback of all scope increments and the new attempt when the pilot limit is exhausted before first submission
- no second HTTP call when pilot budget blocks a retry
- no attempt or allowance when the conservative input ceiling rejects the draft
- live-provider construction fails closed while `GMFN_AI_REAL_PROVIDER_ENABLED` is off

## Remaining activation blockers

Live activation remains blocked until all of the following are concrete and verified:

1. Confirm the selected model exists for the provider project and recheck official model pricing.
2. Configure a dedicated provider project, server-only secret, retention controls, USD 15 hard budget and disabled automatic top-ups.
3. Run the planned synthetic 30-case fidelity evaluation with no production data.
4. Record exact model version, latency, accepted/rejected cases and calculated exposure.
5. Confirm zero invented protected facts, zero automatic publication, zero overwrite of newer edits and exact original restoration.
6. Approve named pilot accounts and a production rollout separately.

Mocked HTTP success is not evidence that these external conditions are satisfied.

## Rollback and kill procedure

1. Set `GMFN_AI_REAL_PROVIDER_ENABLED=false` for the narrowest stop.
2. Set `GMFN_AI_SHOP_UPDATE_ENABLED=false` to remove Shop Update assistance while preserving other bounded local work.
3. Set `GMFN_AI_ASSISTANCE_ENABLED=false` for the global assistance stop.
4. Revoke the provider project secret and disable its project if external access was ever activated.
5. Preserve member drafts and non-content attempt evidence required for duplicate handling or incident review.

Ordinary Shop Update editing, publication and all commerce journeys continue without the provider. No live activation, external publication or production action is authorised by this document.
