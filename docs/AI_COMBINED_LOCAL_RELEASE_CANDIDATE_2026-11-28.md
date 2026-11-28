# GSN Combined Local AI Release Candidate

Date: 28 November 2026

Branch: `codex/ai-assistance-20261128`

Preserved latest authorised base: `582cb645bd1cab0e0037ccdbed09179a1d06f757`

Voice, guidance and shared-budget implementation: `0d706d6f4030379783282a71d2ae057bd34b63b9`

Status: Local candidate only. Live provider calls, external publication, production migration, push, merge and deployment remain disabled and unauthorised.

## Exact included behaviour

- Preserves completed Spotlight, Public Shop, products/services, community Demand Box and Vault commerce continuations without changing their routes, permissions, transaction states or confirmations.
- Preserves deterministic Market Wisdom Part A and optional Shop Update writing assistance Part B.
- Adds one optional Spotlight setup guide that uses the existing product selector, Spotlight draft setters, preview and publish workflow rather than creating another task or advertising engine.
- Lets a member type or record an answer into the same editable answer field, correct transcription before applying it, and switch modes without losing the selected community, Shop, product, draft, message, media or workflow stage.
- Adds backend-only transcription through the existing attempt and allowance infrastructure. Fake is the default; real execution fails closed behind the real-provider kill switch.
- Adds optional plain-language Shop Analytics assistance using the already-displayed authorised facts, explicit uncertainty and one achievable next action. The deterministic reading remains authoritative.
- Makes simulated output visibly local-test output and reports logical attempts separately from provider submissions.
- Shares member/day, global/day and total-pilot submission limits across writing, analytics guidance and speech. No migration or second allowance engine is added.

## Focused verification

- Backend writing, mocked HTTP, speech, guidance, shared allowance, duplicate, expiry, unknown-outcome and non-owner permission suite: `22 passed`.
- Voice/chat assistant static contract audit: passed.
- Shop Update writing-assistance audit: passed.
- Bounded assistant integrations audit: passed.
- Spotlight controls audit: passed.
- Spotlight completion audit: passed, 10 checks.
- TypeScript/Vite production build: passed, 342 modules transformed.
- Python syntax compilation and `git diff --check`: passed.

## Priced application envelope

At official standard prices checked on 28 November 2026, the hard text ceilings produce at most USD 0.010 per submission and the hard 30-second speech ceiling produces at most USD 0.00225. The shared 1,000-submission pilot cap therefore bounds application-requested exposure at USD 10.00 under those prices. Every retry and unknown outcome consumes the same shared allowance.

This is not a provider billing guarantee. Tax, regional uplift, future price changes and requests outside this application are not controlled by the submission ledger. The proposed USD 15 external project budget and disabled automatic top-up remain activation blockers.

## Remaining limitations

- No live provider request or real-model fidelity evaluation has occurred.
- Mocked speech is engineering evidence, not actual microphone acceptance.
- Mobile browser permissions, accent handling, network interruption and physical-device voice-to-type switching remain unverified.
- The server enforces the browser-declared duration and file-size limit but does not independently decode audio duration.
- Analytics assistance explains only supplied authorised facts; it does not retrieve current external facts.
- External provider retention, budget and automatic-top-up controls remain unverified.
- Existing unrelated baseline debt and release conditions remain unchanged.

## Rollback

Operational rollback is feature-flag first: disable the real-provider gate, then the affected writing, guidance or transcription gate, then the global assistance gate if necessary. Revoke the server secret if live access was ever activated.

Code rollback may revert `0d706d6f4030379783282a71d2ae057bd34b63b9` while preserving `582cb645bd1cab0e0037ccdbed09179a1d06f757`. No database rollback is required because this successor adds no migration.

Production remains unchanged.
