# GSN Evidence Live Verification Gap Log

Date: 2026-07-05
Status: Local verification boundary log

## Purpose

This log records the truth boundary after the evidence-display local verifier
was added.

GSN now has useful local evidence checks:

- static source audits for evidence-boundary language, route ownership, and
  public/private separation;
- mocked browser smoke checks for route states, visible boundary language, and
  auth/no-auth request behavior;
- one local wrapper that runs both layers;
- local publish-readiness guards that preview future republish or follow-up
  scope without staging, committing, pushing, or deploying.

Those checks are valuable. They are not the same as proving production evidence
behavior.

## Latest Publish Fact

The evidence-boundary readiness batch was published to `main` at commit
`044ddf4bf48c7e7065942aa1d7657a06a75b7bfb` (`044ddf4b`). The manual Render
workflow run `28752245335` completed successfully and the frontend Render deploy
hook returned deploy id `dep-d95b0tnaqgkc73etv5s0`. Backend/API deploy was
skipped with `deploy_api=false`.

This proves only that the target commit was pushed and the frontend deploy
request was accepted. It does not prove Render deployment completion, live app
availability, live API authorization, production payload shape, production
build health, or visual QA.

## What Local Verification Proves

The local verifier currently proves:

- evidence-boundary source audits are registered and runnable together;
- mocked browser route-state smokes are registered and runnable together;
- public TrustSlip Verify states stay bounded in mocked browser checks;
- signed-in holder/private TrustSlip evidence stays gated in mocked browser
  checks;
- public community verification and confirmation routes do not inherit signed-in
  local state in mocked browser checks;
- signed-in Trust Passport, holder TrustSlip, Trust Timeline, PDF, and ZIP reads
  carry auth in mocked browser checks;
- visible boundary language for bank approval, payment movement, auto-debit,
  payout, goods release, private Passport, private contacts, and unreleased
  evidence is present in the covered mocked route states.
- future republish or follow-up scope for the evidence-boundary batch can be
  printed and audited without performing Git or deployment actions.

## What Local Verification Does Not Prove

The local verifier does not prove:

- live backend authorization;
- production payload shape;
- production database records contain the same fields as the mocks;
- real public TrustSlip codes are current, expired, revoked, frozen, or
  visibility-filtered correctly;
- real public community records and member credentials are complete;
- real confirmation outcome payloads hide every private contact or review note;
- real Trust Timeline PDFs or evidence ZIPs contain only the intended redacted
  data;
- Render deployment completion or live availability;
- full mobile/desktop visual quality;
- complete app accessibility;
- legal, bank, government, regulatory, escrow, delivery, payout, or credit
  approval.

## Before Claiming Live Evidence Proof

Before any route-family evidence work is described as live-production verified,
run or create checks that prove the relevant layer:

| Layer | Required Proof Before Stronger Claim |
| --- | --- |
| Frontend source contract | `npm --prefix frontend run audit:evidence-display-boundary-batch` passes. |
| Mocked browser route states | `npm --prefix frontend run smoke:evidence-display-boundary-batch` passes. |
| Combined local proof | `npm --prefix frontend run verify:evidence-display-boundary-local` passes. |
| Live-readiness local preflight | `npm --prefix frontend run verify:evidence-live-readiness-local` passes, proving only no-secret runbook, dry-run, and fail-closed local harness behavior. |
| All-local evidence boundary preflight | `npm --prefix frontend run verify:evidence-boundary-local-all` passes, proving only the combined static, mocked browser, no-secret, dry-run, and fail-closed local checks. |
| Republish/follow-up scope preview | `npm --prefix frontend run print:evidence-local-batch-stage-plan` and `npm --prefix frontend run audit:evidence-local-batch-stage-plan` pass, proving only that the future scope list is printable, aligned with the manifest, and non-mutating. |
| Local publish-readiness preflight | `npm --prefix frontend run verify:evidence-publish-readiness-local` passes, proving only the manifest, suite, stage-plan, status-scope, all-local, and whitespace checks. |
| Production build | `npm --prefix frontend run build` passes. |
| Live public API boundary | Live public routes are called without bearer auth or selected-community headers, and responses contain only public-safe fields. |
| Live signed-in API boundary | Live private routes reject anonymous users and carry bearer auth for allowed users. |
| Live data shape | Representative production or staging payloads contain the expected source, state, visibility, confirms, and excluded-claims fields. |
| Render deployment | GitHub workflow or Render returns a deploy id for the target commit, and deployment completion is verified if the claim is "live now". |
| Visual QA | Browser screenshots or manual QA confirm the page is readable, not crowded, and boundary text is visible in the target viewport. |

## Live Harness

`npm --prefix frontend run audit:live-evidence-boundaries` is an opt-in live
or staging harness.

It refuses to make live requests unless `GSN_LIVE_EVIDENCE_BASE_URL` is set.
It also needs explicit fixture inputs before it can prove anything useful:

- `GSN_LIVE_TRUSTSLIP_CODE` for public TrustSlip Verify;
- `GSN_LIVE_COMMUNITY_KEY` for public Community Verify;
- `GSN_LIVE_COMMUNITY_MEMBER_KEY` with `GSN_LIVE_COMMUNITY_KEY` for public
  Community Member Credential;
- `GSN_LIVE_CONFIRMATION_TOKEN` for public Community Confirmation Outcome;
- `GSN_LIVE_AUTH_TOKEN` for signed-in Trust Timeline and evidence reads.

The harness deliberately checks only the supplied fixtures. A pass means those
specific public/private route boundaries passed on the configured base URL. It
does not prove every TrustSlip, every community, every confirmation outcome, or
every production payload shape.

Use `npm --prefix frontend run audit:live-evidence-boundaries -- --dry-run` to
print the required inputs without making network requests.

`npm --prefix frontend run audit:live-evidence-boundary-refusals` is the local
fail-closed audit for this harness. It verifies:

- `--dry-run` prints usage and exits successfully;
- missing `GSN_LIVE_EVIDENCE_BASE_URL` refuses live requests;
- a base URL without any fixture input refuses to claim live evidence proof.

The refusal audit deliberately uses no real live fixture and must not be treated
as API verification.

Use `docs/GSN_EVIDENCE_LIVE_FIXTURE_RUNBOOK.md` as the template-only fixture
runbook before any real live or staging run. That file explains how to pass
fixture values through temporary shell environment variables without recording
tokens, private codes, production URLs, deploy hooks, or raw payloads in the
repository.

## Next Live-Verification Candidates

The next useful live checks should be narrow and explicit:

1. Public TrustSlip Verify no-auth live route check.
2. Public Community Verify no-auth live route check.
3. Community Confirmation Outcome public payload privacy check.
4. Signed-in Trust Timeline auth-required live check.
5. Evidence ZIP/PDF redaction check against a controlled test account.

## Unabated Truth

The current local verifier is a strong local regression guard.

It is not a production proof system. Treating mocked payloads as production
evidence would be exactly the kind of polished overclaim this evidence-boundary
work is meant to prevent.

## Vault Integration Correction Batch — 2026-12-17

| ID | Evidence | Correction / current status |
|---|---|---|
| VAULT-CORR-001 | `VaultControlPage` had protected voice publication but no owner-facing written Vault-welcome editor; `MarketplaceShop.description` is the persistent Shop description. | Corrected with the minimal nullable `marketplace_shops.vault_welcome_message` field, an owner-only Vault route, and separate owner/visitor payloads. Shop description is not reused. |
| VAULT-CORR-002 | `vault_access_service` returned protected `vault_welcome` metadata but no written Vault message. | Corrected: an active Vault access view returns the independent written message and protected audio metadata; no public Shop payload or unauthorised route exposes the Vault message/audio. |
| VAULT-CORR-003 | Premium practice gating was also applied to `record_free_reaction`. | Removed only that gate; premium emblems and reconciliation remain practice-gated, non-cashable and idempotent. |
| VAULT-CORR-004 | Active Vault owner copy still instructed owners to choose one or two blocks despite the five-position candidate. | Active labels now use positions; historical backend block identifiers and entitlements remain unchanged. |
| VAULT-CORR-005 | The existing pilot quote contract requires an operator-configured `vault.slot` service version before issuing a zero-charge pilot quote. | Preserved as an auditable operational prerequisite; the customer-facing pilot path no longer blocks on a displayed price, while the server still fails closed if the operator quote configuration is absent. |
| VAULT-CORR-006 | The frontend build initially timed out in the restricted Windows execution context; the broad protected-button freeze audit completes but fails on pre-existing Dashboard, Community Home, raw-action and browser-timeout findings outside this Vault batch. | Frontend TypeScript/Vite build now passes (`377` modules). The Vault-specific inventory was updated for the approved written-message control and passes; the broad audit remains an unrelated repository-level outstanding gate and was not weakened. |
| VAULT-CORR-007 | Focused R2 tests use controlled storage-client fixtures and fail-closed configuration checks; no live provider credentials or production object were accessed. | Protected upload, private reference generation, access denial, cleanup and provider-spend behavior are locally verified. Live R2 upload/playback remains outstanding and requires the authorized non-production/provider test path. |
| VAULT-CORR-008 | Physical owner and independent visitor acceptance has not been performed against this un-deployed candidate. | Local owner/visitor contracts are covered by tests and static audits; physical acceptance remains deliberately deferred until founder release approval. |
| VAULT-CORR-009 | Free reactions were previously coupled to the premium practice flag. | Corrected: free reactions are independently available and create no credit debit; premium gifting/reconciliation remain practice-gated and non-cashable. |
| VAULT-CORR-010 | The existing one-position pilot route is connected to the Pipeline Credit quote/spend infrastructure, but the client still required a displayed price and the server did not explicitly lock pilot quantity above one. | Corrected in code and verified by tests: the pilot path presents no customer payment step, charges `0.00`, creates no debit, and rejects pilot quantity above the released position. Operator service-version configuration remains required; no price or global activation was invented. |

Engine reconciliation: no new engine added; existing Shop description, shop-voice, Vault access, Pipeline Credit, media and appreciation services were reused without conflating their content. A minimal nullable field and owner-scoped route were added to the existing Shop model because the approved written Vault message had no persisted contract; no parallel messaging engine was introduced. No engine was retired in code; obsolete two-block concepts were retired from active presentation only, with historical records and rights preserved. Classification: corrected = VAULT-CORR-001/002/003/004/009/010; verified = protected voice isolation, local media/access safeguards and focused audits; outstanding = live R2/provider evidence, operator pilot configuration, broad unrelated audit failures and physical acceptance; deliberately deferred = production deployment, charging, settlement and real-money gifting.

## Vault live-teaching and attachment integration audit — 2026-12-17

This section records investigation evidence only. It does not activate a provider,
change commercial policy, or extend the current release candidate.

| ID | Finding | Classification | Evidence / required decision |
|---|---|---|---|
| VAULT-LIVE-001 | The existing Community Meeting Pack is operational for community-admin meeting reminders, responses, attendance sessions, summaries, notifications and TrustEvent follow-up. It consumes `community_meeting_pack` entitlement units and sends WhatsApp as an external handoff. | Outstanding contextual connection | `community_meeting_service.py` and `community_meetings.py` require community membership/admin authority. No Vault-creator context, provider selector, Zoom integration, Microsoft Teams integration, or synchronized live-call engine was found. A contextual permission/entitlement adaptation is required before `Plus → Arrange live teaching` can be approved. |
| VAULT-LIVE-002 | Existing meeting records do not represent a native or synchronized live video session. | Verified boundary | Current evidence explicitly records `whatsapp_linked_out` and `whatsapp_not_built_in`. Do not describe an external meeting link as embedded teaching infrastructure. |
| VAULT-LIVE-003 | Free reactions and practice-only premium appreciation are connected to Vault access-token ownership; Gift Account and practice reconciliation endpoints exist. | Verified | `digital_appreciation.py` resolves the creator from the protected Vault token, keeps free reactions separate, and keeps cash redemption disabled. No live-money activation is authorised. |
| VAULT-LIVE-004 | Shop following and owner sharing exist, but Vault-context Follow, Comment and Ask Creator are not surfaced as one connected visitor journey. Public guest messages and Marketplace enquiry/DemandBox routes exist independently. | Outstanding contextual connection | Reuse shop-follow, public guest-message, Marketplace enquiry and DemandBox routes only after defining the Vault access boundary and creator target. Do not accept arbitrary client-supplied recipients or expose protected content. |
| VAULT-LIVE-005 | Attachments exist in separate contexts: DemandBox media/audio, Community Notice document/video/link/voice, Support Case attachments, and Shop voice attachments. | Partially implemented; not Vault-connected | No generic Vault supplementary-material attachment contract currently connects documents, spreadsheets, templates, links or paid delivery to Vault sessions. Reuse the existing protected media/access, Protected Sales, agreement, entitlement and delivery infrastructure; do not create a second attachment marketplace. |
| VAULT-LIVE-006 | Purchased-right preservation is implemented for current Vault media/access paths, but supplementary attachment purchase/download rights are not yet represented in a Vault context. | Outstanding commercial-rights connection | Any future attachment connection must preserve purchased access after hosting expiry or replacement and must enforce creator distribution responsibility. This requires a scoped design and tests before implementation. |
| VAULT-LIVE-007 | No duplicate Vault, meeting, attachment, payment or streaming engine was added or found necessary by this audit. | Verified architecture direction | Retain the existing Vault, Community Meeting Pack, DemandBox, Shop Voice, Protected Sales, entitlement and Digital Appreciation engines. Consolidate through contextual adapters only after approval. |

### Release consequence

The validated Vault candidate remains unchanged at its prior SHA. These findings do
not authorise promotion or deployment. Physical owner/visitor acceptance of the
existing Vault remains possible only after the previously identified R2 and pilot
configuration gates pass; live teaching, Vault attachments, provider selection and
Vault-context comments/following/Ask Creator remain outstanding rather than being
silently represented as complete.

## Vault contextual integration package - 2026-12-17

| ID | Evidence | Classification | Current result |
|---|---|---|---|
| VAULT-CONTEXT-001 | `ShopAccessPage` receives an active protected Vault token and scoped shop/product identifiers. | Corrected, locally verified | Added `VaultEngagementBar`: Like reuses the Vault free-reaction endpoint with `0.00` credit cost and a session idempotency guard; Follow reuses the existing authenticated Shop follower API; Share is shown only when the returned access policy allows reshare. |
| VAULT-CONTEXT-002 | Existing public guest messaging requires a `MarketplacePublicDiscoveryPublication`; existing product likes reject `vault_private`; no Vault comment or creator-target contract exists. | Outstanding | Comment and Ask Creator remain unsurfaced rather than being miswired to a public enquiry or protected purchase request. A Vault-context adapter requires an approved target and permission contract. |
| VAULT-CONTEXT-003 | Community Meeting Pack routes require community membership and admin authority; service records external WhatsApp handoff and explicitly does not provide built-in video. | Outstanding | No individual Vault-creator meeting path or verified Zoom/Teams integration was added. No community-admin privilege is granted to creators. |
| VAULT-CONTEXT-004 | Attachments exist in DemandBox, Community Notice, Support Case and Shop Voice contexts, but no generic Vault supplementary-material contract exists. | Outstanding | No duplicate attachment or digital-products engine was added. Paid/free Vault resource delivery remains deferred pending contextual permission, entitlement and rights-preservation design. |
| VAULT-CONTEXT-005 | Frontend TypeScript/Vite build, Vault access integrity audit and whitespace check pass on the corrected worktree. | Verified locally | Build transformed `378` modules. This does not prove live R2, Render deployment, physical-phone acceptance or production provider configuration. |

Engine reconciliation: one existing Vault engine, one existing Shop-follow engine,
one existing free-reaction engine, one existing Community Meeting Pack and the
existing attachment contexts were retained. No new backend engine, provider,
charging path or settlement path was introduced.

### Contextual integration correction - 2026-12-17

The preceding `VAULT-CONTEXT-002` through `VAULT-CONTEXT-004` entries describe the
pre-implementation state. Comment and Ask Creator are now locally connected through
owner-derived protected Direct Chat records; Vault-owner meetings adapt the existing
Meeting Pack/TrustEvent service for validated external links; and free/protected
resources use the existing protected R2 and signed delivery path. Native streaming,
provider synchronisation, automatic follower discovery and paid Protected Sales linkage
remain absent or deliberately disabled. `VAULT-CONTEXT-005` is locally verified by
focused backend/frontend checks, while live provider and physical acceptance remain
outstanding. No duplicate messaging, attachment, meeting, payment, streaming or
settlement engine was introduced.
