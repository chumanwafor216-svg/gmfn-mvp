# GSN Combined Local AI Release Candidate

Date: 28 November 2026

Branch: `codex/ai-assistance-20261128`

Preserved commerce base: `8d3a4f7894a82c3986025113b4c84b4d468f41bf`

Preserved prior AI candidate: `2a443de9344738628af0bc79aca297c9e7af89ae`

Provider-preparation successor: `2a6eea2882f9144aca9087d03954612967d02f2f`

Status: Local combined candidate only. Live provider calls, external publication, production migration, push, merge and deployment remain disabled and unauthorised.

## Preserved commerce foundation

The candidate retains the completed Spotlight, Public Shop, products/services, community Demand Box and Vault continuations. They continue to use the existing protected request, private conversation, prepared Trade Record, direct-seller payment reporting and fulfilment lifecycle. This AI successor changes no commerce route, permission, transaction identity or database schema.

## Included assistance capabilities

### Part A: deterministic Market Wisdom

- one coherent observation, reviewed lesson, reflection and practical action
- exact exposure and reviewed-content feedback binding
- reversible replacement, bounded suppression and reviewed fallback
- existing five readings, permissions and analytics handoff preserved

Market Wisdom does not call the writing provider.

### Part B: optional Shop Update writing assistance

- existing Shop Assets composer is the only provider-wired user surface
- exact original preservation, explicit apply/restore and newer-edit protection
- publication remains a separate action
- owner and Community Domain permissions remain in the existing route
- durable request identity, result expiry and private-content cleanup
- fake provider remains the default
- real Responses API adapter is implemented backend-only behind a separate disabled kill switch
- no member charge or Pipeline Credit deduction

### Existing-system bounded integrations

- navigation explanation, guidance and existing-route handoff remain separate
- Shop Analytics remains deterministic and uses current authorised summaries
- Focus uses the existing optional obstacle note and replanning control
- Community Domain guidance remains read-only
- sharing uses the native share sheet and does not claim external publication

None of these integrations call the writing provider.

## Provider and pilot-budget successor

The successor adds no engine or migration. It reuses the existing AI attempt and allowance records.

- `openai_responses` sends `store: false`, the configured model, a conservative input ceiling and a 600-token output ceiling.
- Real execution requires the global assistance flag, Shop Update flag, real-provider flag, provider selector and server-only secret.
- Member/day, global/day and total-pilot scopes are conditionally incremented in one transaction for every actual provider submission.
- Explicit transient retry submissions consume all three scopes again.
- Timeout and transport ambiguity remain durable `unknown` and are not blindly retried.
- Exact replay returns the persisted attempt without another allowance.
- Fidelity checks still reject provider text that removes protected facts or invents claims.

## Exact provider-preparation delta

- `gmfn_backend/app/services/ai_writing_assistance_service.py`
- `gmfn_backend/requirements.txt`
- `gmfn_backend/tests/test_ai_writing_assistance.py`
- `frontend/tools/audit-shop-update-writing-assistance.mjs`
- `frontend/tools/audit-community-domain-product-contracts.mjs`
- `docs/AI_LIVE_PROVIDER_ACTIVATION_PACKAGE_2026-11-28.md`
- `docs/AI_COMBINED_LOCAL_RELEASE_CANDIDATE_2026-11-28.md`
- `docs/GSN_PHILOSOPHY_AND_DECISION_REGISTER_CURRENT.md`
- `docs/HANDOFF_NOTES.md`

## Focused verification

Passed in this successor:

- 55 backend tests across writing assistance, mocked HTTP provider handling, Shop Diary preservation, Market Wisdom and Market Wisdom privacy
- mocked real-provider success, nested response parsing, invented-claim rejection, transient retry, timeout/unknown, duplicate replay, expiry and private cleanup
- atomic member, global and pilot allowance enforcement, including retries and uncertain outcomes
- Shop Update writing-assistance audit
- bounded-assistant integration audit
- Market Wisdom contract audit
- Python syntax compilation and `git diff --check`

Retained settled evidence from the preserved candidate:

- isolated migration upgrade and rollback
- TypeScript/Vite production build with 340 transformed modules
- share-tag and Dashboard inventory audits
- no runtime frontend source changed in this successor, so settled build evidence was not rerun merely to substitute for missing external activation evidence

## Community Domain audit reconciliation

The broad Community Domain contract audit previously took approximately 112 seconds and exceeded the normal 30-second audit window. Profiling found pathological backtracking in long ordered multi-line contract expressions, not a runtime Community Domain product defect.

The audit now caches source reads and evaluates those same ordered fragments sequentially. Runtime is approximately 0.5 seconds. All assertions remain present.

The faster audit still reports one presentation-contract failure:

`Active Community Domains must keep settings-summary facts and live-lane/edit callbacks wired through the lazy OperatingSummaryPanel.`

The relevant Dashboard and `OperatingSummaryPanel` product sources are unchanged from `2a443de9344738628af0bc79aca297c9e7af89ae`. The same failure was observed before the audit correction, so it is retained as baseline debt, not represented as a new regression or a pass.

The previously recorded protected-button baseline failures and environment-blocked visual checks also remain unmet release conditions. This successor does not claim to resolve them.

## Remaining limitations and activation blockers

- No live provider call or real-model fidelity evaluation has occurred.
- The configured default model and price assumptions require official re-verification before activation.
- The external provider project budget, retention controls and automatic-top-up setting are not verified.
- The planned synthetic 30-case evaluation is not complete.
- Voice transcription, current-fact retrieval and direct social publication remain absent.
- Market Wisdom and Shop Analytics remain deterministic; neither is provider-backed.
- Physical-device acceptance for the assistance additions is not complete.
- The broad Community Domain audit remains red on the one baseline presentation contract above.

## Rollback

Operational rollback, in order:

1. Set `GMFN_AI_REAL_PROVIDER_ENABLED=false`.
2. Set `GMFN_AI_SHOP_UPDATE_ENABLED=false` if the writing surface itself must stop.
3. Set `GMFN_AI_ASSISTANCE_ENABLED=false` for the global stop.
4. Revoke the provider secret if one was ever configured.

Code rollback:

- revert `2a6eea2882f9144aca9087d03954612967d02f2f` to return to the preserved fake-provider candidate
- retain `2a443de9344738628af0bc79aca297c9e7af89ae` and all newer authorised commerce work

Database rollback is unnecessary for this successor because it adds no migration. Do not delete member drafts or retained non-content attempt evidence merely to disable the feature.

Production remains unchanged.
