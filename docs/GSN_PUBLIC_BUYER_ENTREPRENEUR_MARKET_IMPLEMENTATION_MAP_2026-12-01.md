# GSN Public Buyer and Entrepreneur Market Implementation Map

**Date:** 1 December 2026  
**Status:** active implementation map. The first frontend continuity slice is implemented locally but is not deployed. Institution, directory, claim, officer, certificate-verification, ranking, fee, settlement, and allocation work remains unimplemented.  
**Source audit:** `docs/GSN_PUBLIC_BUYER_AND_ENTREPRENEUR_MARKET_CURRENT_REVISION_AUDIT_2026-12-01.md`

## Current implementation checkpoint

Implemented in the local working branch:

- Public discovery zero results now offer one `Ask your community for this` action.
- The public search words are stored for 30 minutes in session storage, restored into a reviewable Demand Box draft after sign-in, and never auto-posted.
- Signed-out Shop and Spotlight seller enquiries preserve the exact product, Shop, community, note, and stable request identity without placing private free text in the URL.
- After sign-in, the exact product reopens with an explicit `Continue seller enquiry` confirmation. Authentication alone never sends the enquiry.
- A resumed in-app enquiry failure remains in the app and does not silently fall through to WhatsApp or copied contact details.
- Cover and Welcome remain unchanged because their current three-choice entry contract is protected. WP2 therefore remains blocked on explicit owner approval rather than being silently implemented.

Still outstanding:

- physical two-phone and low-end Android proof;
- the purchase-intent half of WP3 beyond the existing purchase flow;
- all institution and Entrepreneur Market records, permissions, workflows, screens, policies, ranking, revenue, settlement, and public-directory work;
- deployment.

## 1. Truth-first position

GSN already has useful commerce, trust, community, Spotlight, Demand Box, protected-trade, Pipeline Credit, and advertising-settlement components. It does **not** yet have a complete Entrepreneur Market, institution directory, institution claim system, institution officer delegation system, or institution-issued certificate verification system.

The safest route is not to build a second marketplace or a second trust engine. The implementation should add a public discovery and institution layer above the systems that already work.

The institution verification instruction is accepted with one important boundary:

- it should use the same practical interaction pattern as community verification: **request → authorised person receives it → authorised person responds → result is recorded and shown**;
- it must not reuse a community-member confirmation as if that were an institution certificate verification;
- it must not treat a school, training provider, company, or certificate as a community member;
- it needs its own institution, officer-authority, certificate-claim, request, response, expiry, revocation, and public-result records.

This distinction prevents a convenient implementation from becoming a false verification system.

## 2. Product objective

Create one connected path in which a person can:

1. find a product, service, entrepreneur, or institution without already knowing a GSN member;
2. preserve what they wanted through sign-in when authentication is necessary;
3. ask for an unavailable product or service through Demand Box without retyping the request;
4. contact, enquire, buy, or start a protected conversation through the existing commerce path;
5. find a recognised institution or entrepreneur profile;
6. request verification of an institution-issued certificate;
7. allow a currently authorised institution officer to respond;
8. receive a truthful, privacy-safe result with an audit trail;
9. let GSN record the resulting commercial and trust activity without inventing a second payment or trust system.

## 3. Architecture invariants

These rules apply to every work package.

### 3.1 One infrastructure, three intentions

The public surface may present three intentions, but they must converge on existing infrastructure:

- **Buy or enquire** → Shop / Marketplace request / protected conversation.
- **Find an entrepreneur or institution** → Entrepreneur Market directory projection.
- **Ask for something not found** → Demand Box request.

### 3.2 Existing engines remain authoritative

- Marketplace products remain the source for products and services.
- Marketplace requests remain the source for buyer intent and Demand Box needs.
- Protected Trade remains the source for protected completion evidence.
- TrustSlip and related trust evidence remain the source for contextual trust evidence.
- Pipeline Credits remain the existing governed internal credit mechanism.
- Existing advertising settlement remains the advertising accounting mechanism until an approved contract extends it.
- Community Domain remains governance infrastructure; it must not be relabelled as a public institution directory.

### 3.3 Verification claims must remain narrow

An institution response may establish only what the authorised institution confirms, for example:

> “The institution confirmed that this certificate reference was issued to this named holder on this date.”

It must not automatically mean:

- the holder is honest;
- the holder is currently competent;
- the institution endorses a transaction;
- GSN guarantees the certificate;
- the certificate grants employment, credit, finance, immigration, or regulatory approval.

### 3.4 No unapproved UX invention

Every new public or authenticated screen must first be registered in `docs/SCREEN_REGISTRY.md`, specified in `docs/SCREEN_SPECS.md`, and compared with an approved reference mockup. Existing reusable GSN components and design tokens should be used.

## 4. Dependency map

```text
Current phone-flow proof
        ↓
Founder/legal decisions and screen contracts
        ↓
Public buyer entrance + intent preservation + no-result handoff
        ↓
Entrepreneur/institution identity and publication records
        ↓
Institution claim + authorised officer delegation
        ↓
Institution-issued certificate verification workflow
        ↓
Public directory/search projection
        ↓
Commerce allocation and grounded Mentor integration
        ↓
Low-end Android, two-account and production rollout proof
```

No package below should silently skip a dependency above it.

## 5. Approval gates

| Gate | Decision required | Why it blocks later work |
|---|---|---|
| G0 | Confirm the current production phone journeys and flags | Prevents implementing against stale local behaviour. |
| G1 | Approve public buyer entrance wording and intended public audience | Required before changing `/cover` or `/welcome`. |
| G2 | Approve who may create and publish entrepreneur/institution profiles | Prevents impersonation and directory spam. |
| G3 | Approve institution claim evidence and officer-authority rules | Required before an institution can answer certificate requests. |
| G4 | Approve certificate response wording, retention, expiry, correction, and revocation policy | Verification is a legal/trust claim, not only a UI feature. |
| G5 | Approve minors, education-record privacy, and sensitive-document handling | Required before school or student records are processed. |
| G6 | Approve ranking, sponsored placement, fees, commissions, beneficiary allocation, and refund rules | Required before Entrepreneur Market revenue is activated. |
| G7 | Approve succession rules when an institution officer leaves | Prevents former staff retaining verification authority. |

## 6. Work packages

## WP0 — Establish the production proof baseline

**Goal:** record what works on Render and on low-end Android before changing contracts.

**Actions**

1. Run the current public-shop purchase path on two real accounts.
2. Run signed-out product enquiry and purchase-intent paths separately.
3. Run `/discover` with matching and zero-result searches.
4. Run Demand Box request creation and private follow-up.
5. Run community verification request and authorised response.
6. Record feature flags, production commit, browser/PWA mode, device model, network quality, and result.

**Files**

- Add a dated evidence report under `docs/`.
- Update `docs/HANDOFF_NOTES.md`.
- No runtime file should change in this package.

**Exit test**

- Each baseline has a reproducible step list and a confirmed production commit.

**Rollback:** not applicable; documentation only.

## WP1 — Lock product contracts and screen specifications

**Goal:** define the public entrance, directory, profile, claim, officer, verification-request, response, and public-result screens before implementation.

**Documentation touchpoints**

- `docs/SCREEN_REGISTRY.md`
- `docs/SCREEN_SPECS.md`
- `docs/UX_ACCEPTANCE_CHECKLIST.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/reference-mockups/`
- a new Entrepreneur Market policy/contract document

**Required contracts**

- directory publication eligibility;
- institution claim evidence;
- officer invitation, acceptance, scope, expiry, suspension, and revocation;
- certificate request data minimisation;
- accepted response types;
- public-result wording;
- correction and dispute process;
- privacy and retention;
- ranking and sponsorship disclosure;
- fees, refunds, settlement, and allocation.

**Exit test**

- G1–G7 decisions are either approved or explicitly marked “not yet approved”.
- No unresolved decision is hidden as a technical default.

## WP2 — Add one obvious public buyer entrance

**Goal:** make existing public product discovery visible without exposing authenticated navigation.

**Frontend touchpoints**

- `frontend/src/pages/CoverPage.tsx`
- `frontend/src/pages/WelcomePage.tsx`
- `frontend/src/App.tsx`
- `frontend/src/lib/appRoutes.ts`
- `frontend/src/pages/PublicMerchantDiscoveryPage.tsx`

**Behaviour**

- Add one concise public action such as “Find products and services”.
- Route to existing `/discover`.
- Do not add bottom navigation before sign-in.
- Do not present `/discover` as a full Entrepreneur Market until WP5–WP7 exist.

**Tests**

- public route opens signed out;
- back navigation returns to the entry flow;
- no authenticated controls leak onto the public screen;
- 320–360 px width remains usable.

**Rollback**

- Remove only the entry action; existing `/discover` remains unchanged.

## WP3 — Preserve signed-out enquiry and Spotlight intent

**Goal:** stop users losing the exact item and action they chose when sign-in is required.

**Frontend touchpoints**

- `frontend/src/pages/ShopGalleryPage.tsx`
- `frontend/src/pages/ShopAccessPage.tsx`
- `frontend/src/pages/LoginPage.tsx`
- `frontend/src/lib/api.ts`
- the existing pending-intent/session storage helper after its exact owner is confirmed

**Backend touchpoints**

- `gmfn_backend/app/api/routes/marketplace_requests.py`
- existing request schemas used by product enquiry and purchase intention
- `gmfn_backend/tests/test_marketplace_requests.py`

**Behaviour**

- Preserve `product_id`, `shop_id`, source, requested action, and safe return route.
- Restore the pending action after successful sign-in.
- Use the same mechanism for public discovery and Spotlight-originated product intent.
- Do not preserve private free text in a URL.
- Expire abandoned intent safely.

**Acceptance tests**

1. Signed-out buyer taps **Buy**, signs in, and returns to the same item and buy action.
2. Signed-out buyer taps **Ask seller**, signs in, and returns to the same item and enquiry action.
3. A stale or malformed intent cannot open another user’s private request.

## WP4 — Add a truthful zero-result handoff to Demand Box

**Goal:** turn “not found” into one useful next step without creating a dead end or a second request system.

**Frontend touchpoints**

- `frontend/src/pages/PublicMerchantDiscoveryPage.tsx`
- `frontend/src/pages/DemandBoxPage.tsx`
- `frontend/src/lib/api.ts`
- `frontend/src/App.tsx`

**Backend touchpoints**

- `gmfn_backend/app/api/routes/marketplace_public_discovery.py`
- `gmfn_backend/app/services/marketplace_public_discovery_service.py`
- `gmfn_backend/app/api/routes/marketplace_requests.py`
- `gmfn_backend/tests/test_marketplace_public_discovery.py`
- `gmfn_backend/tests/test_marketplace_requests.py`

**Behaviour**

- When no eligible publication matches, offer “Ask the community for this”.
- Carry the search phrase into a Demand Box draft.
- Require the user to review before posting.
- Make clear that posting is not a guarantee of supply.

**Rollback**

- Remove the handoff action; search remains operational.

## WP5 — Introduce Entrepreneur Market identity records

**Goal:** create explicit entrepreneur and institution records instead of forcing public identities into Shop, Community, or Community Domain models.

**Proposed backend files**

- `gmfn_backend/app/db/entrepreneur_market_models.py` — new isolated model module
- `gmfn_backend/app/schemas/entrepreneur_market.py`
- `gmfn_backend/app/services/entrepreneur_market_service.py`
- `gmfn_backend/app/api/routes/entrepreneur_market.py`
- `gmfn_backend/app/api/router.py`
- `gmfn_backend/app/main.py`
- one Alembic migration created only after G2 is approved
- `gmfn_backend/tests/test_entrepreneur_market.py`

**Proposed records**

| Record | Purpose |
|---|---|
| `EntrepreneurMarketEntry` | Stable directory identity for a person-led venture or institution. |
| `EntrepreneurMarketPublication` | Controls public visibility, status, expiry, category, geography precision, and disclosure. |
| `EntrepreneurMarketLink` | Connects the entry to an existing Shop, service, product, community, or public evidence route without copying those records. |
| `InstitutionProfile` | Institution-specific legal/display identity and approved public details. |
| `InstitutionClaim` | Records who claimed the institution, supplied evidence, reviewed it, and the outcome. |
| `InstitutionOfficerAuthority` | Records the user allowed to answer defined institution requests, with scope and validity dates. |

**Non-negotiable constraints**

- Exact private addresses must not become public by default.
- Publication must be explicit and reversible.
- A Shop owner does not automatically become an institution officer.
- A Community owner does not automatically own an institution profile.
- A claimed institution is not automatically “verified” for every purpose.

**Exit test**

- An unpublished entry cannot appear publicly.
- A suspended claim cannot add officers or answer new requests.
- Every public projection identifies its authority source and freshness.

## WP6 — Implement institution claim and officer delegation

**Goal:** establish who has current authority to answer for an institution.

**Backend touchpoints**

- new WP5 model/schema/service/route files
- notification/event infrastructure already used by community confirmation tasks
- audit logging mechanism already used by protected workflows

**Frontend touchpoints**

- new registered institution-claim screen
- new registered officer-management screen
- `frontend/src/lib/api.ts`
- `frontend/src/App.tsx`
- `frontend/src/lib/appRoutes.ts`

**Minimum officer lifecycle**

1. Approved institution claimant invites an officer.
2. Officer signs in and accepts.
3. Authority scope is explicit, such as `certificate_verification`.
4. Start date and optional end date are stored.
5. Claimant or authorised reviewer can suspend/revoke authority.
6. Every answer records the authority version that was valid at response time.

**Acceptance tests**

- invited but unaccepted officer cannot answer;
- expired, suspended, or revoked officer cannot answer;
- officer cannot answer outside assigned scope;
- previous responses remain auditable after authority ends;
- institution can replace an officer without rewriting historical evidence.

## WP7 — Implement institution-issued certificate verification

**Goal:** give a requester a simple authority-response workflow that behaves like community verification while preserving institution-specific truth.

### 7.1 Reuse boundary

Reuse from community verification:

- task/inbox interaction pattern;
- authorised-responder checks;
- request expiry;
- one-response-per-authority rule;
- notification pattern;
- response audit trail;
- privacy-safe public outcome projection;
- review/escalation concepts where applicable.

Do not reuse as the certificate source of truth:

- `CommunityConfirmationRequest`;
- `CommunityConfirmationResponse`;
- community contact eligibility;
- community vote/aggregate semantics;
- `subject_user_id` and `community_id` assumptions.

Those existing tables require a community and a member subject and therefore encode the wrong entity and truth claim.

### 7.2 Proposed records

| Record | Key fields |
|---|---|
| `InstitutionCertificateClaim` | institution, claimant, holder-entered name, certificate/reference hash, award/program label, issue date if known, private evidence pointer, status |
| `InstitutionVerificationRequest` | public token, certificate claim, requester, institution, purpose, status, expiry, selected authority version |
| `InstitutionVerificationResponse` | request, officer, authority version, response type, safe reason code, private note, response time |
| `InstitutionVerificationOutcome` | request, visible status, safe summary, source institution, response time, expiry/recheck date |
| `InstitutionVerificationReview` | dispute/review status, assigned reviewer, evidence references, resolution |

**Response types**

- `confirmed_issued`
- `not_confirmed`
- `unable_to_verify`
- `record_needs_correction`

Silence must remain `pending` or `expired`; silence must never become confirmation.

### 7.3 Proposed backend files and routes

**Files**

- `gmfn_backend/app/db/institution_verification_models.py`
- `gmfn_backend/app/schemas/institution_verification.py`
- `gmfn_backend/app/services/institution_verification_service.py`
- `gmfn_backend/app/api/routes/institution_verifications.py`
- `gmfn_backend/app/api/router.py`
- `gmfn_backend/app/main.py`
- one Alembic migration after G3–G5 approval
- `gmfn_backend/tests/test_institution_verifications.py`

**Authenticated routes**

- `POST /institution-verifications/requests`
- `GET /institution-verifications/my-requests`
- `GET /institution-verifications/tasks`
- `POST /institution-verifications/tasks/{request_id}/respond`
- `POST /institution-verifications/{request_id}/review`

**Public route**

- `GET /verify/institution-certificate/{public_token}`

The public response must expose only the approved outcome, institution display identity, verified reference fragment, response date, expiry/recheck status, and disclaimer. It must not expose private documents, student records, officer contact details, private notes, or internal evidence.

### 7.4 Proposed frontend files

- new registered `InstitutionCertificateVerificationRequestPage.tsx`
- new registered `InstitutionVerificationTaskPage.tsx`
- new registered `InstitutionVerificationOutcomePage.tsx`
- a small shared authority-response component extracted from the interaction concepts in `CommunityConfirmationInboxPage.tsx`
- `frontend/src/lib/api.ts`
- `frontend/src/App.tsx`
- `frontend/src/lib/appRoutes.ts`

The existing `CommunityConfirmationInboxPage.tsx` is large. Do not add institution conditionals throughout it. Extract only genuinely shared presentational primitives; keep domain decisions in separate pages and services.

### 7.5 Acceptance tests

1. Request reaches only an active officer with `certificate_verification` scope.
2. Officer sees the minimum facts required to answer.
3. Officer can confirm, not confirm, report inability, or request correction.
4. A second response from the same authority is rejected or versioned through an explicit correction flow.
5. Expired authority cannot answer.
6. Expired request cannot be silently reopened.
7. Public token reveals no private student document or officer identity.
8. Revocation/correction changes the public outcome without deleting history.
9. Unknown institution remains “not connected”, not “failed verification”.
10. No-response remains pending/expired, not negative proof.

## WP8 — Publish the Entrepreneur Market directory and search projection

**Goal:** extend public discovery from eligible products to explicit entrepreneur and institution publications.

**Backend touchpoints**

- `gmfn_backend/app/api/routes/marketplace_public_discovery.py`
- `gmfn_backend/app/services/marketplace_public_discovery_service.py`
- WP5 Entrepreneur Market service and models
- `gmfn_backend/tests/test_marketplace_public_discovery.py`
- new directory-search tests

**Frontend touchpoints**

- evolve `frontend/src/pages/PublicMerchantDiscoveryPage.tsx` only after the approved screen spec
- or add one registered public directory page if the approved UX requires separate intent tabs
- `frontend/src/lib/api.ts`
- `frontend/src/App.tsx`

**Search result types**

- product/service publication;
- entrepreneur/venture publication;
- institution publication.

**Search rules**

- type and verification status must be visible;
- sponsored results must be labelled;
- no result must offer the WP4 Demand Box handoff;
- suspended or expired publications must disappear promptly;
- ranking must not imply institutional quality or GSN endorsement.

## WP9 — Connect commercial service, order, allocation, and Pipeline Credits

**Goal:** use existing commercial systems rather than creating a parallel wallet or settlement engine.

**Backend touchpoints**

- `gmfn_backend/app/api/routes/protected_trades.py`
- `gmfn_backend/app/services/protected_trade_service.py`
- `gmfn_backend/app/api/routes/pipeline_credits.py`
- `gmfn_backend/app/services/pipeline_credit_service.py`
- `gmfn_backend/app/services/pipeline_credit_commerce_service.py`
- `gmfn_backend/app/api/routes/advertising_revenue.py`
- `gmfn_backend/app/services/advertising_revenue_service.py`
- `gmfn_backend/app/services/spotlight_commercial_service.py`
- `gmfn_backend/app/db/advertising_revenue_models.py`
- existing protected-trade, Pipeline Credit, and advertising tests

**Required sequence**

1. Define which directory actions are free, credit-funded, or money-funded.
2. Define the actual service/order record being purchased.
3. Define settlement authority, refund, reversal, and dispute behaviour.
4. Define operator/community/beneficiary allocation.
5. Add ledger entries only after the contract is approved.

**Devil’s-advocate constraint**

Existing advertising revenue code is currently scoped to governed GSN house campaigns. It must not be presented as an Entrepreneur Market commission engine until an approved extension is implemented and tested.

## WP10 — Ground the GSN Mentor in live public capability

**Goal:** let the Mentor explain and route users through available functions without pretending it performs live search when it does not.

**Frontend touchpoints**

- `frontend/src/components/GsnPersonalAssistant.tsx`
- `frontend/src/components/GsnMentorKnowledge.ts`
- `frontend/src/components/GsnMentorPublicRegistry.ts`
- `frontend/tools/smoke-gsn-mentor-intent-knowledge.mjs`

**Behaviour**

- Static registry explains what GSN and each feature do.
- Live search intent calls the approved public discovery endpoint.
- Institution verification intent routes to the correct request screen.
- Mentor states when a feature is planned, unavailable, or requires sign-in.
- Mentor never converts “no result” into “GSN has no such provider anywhere”.

**Acceptance tests**

- “Find a caterer” returns live eligible results or a truthful zero-result handoff.
- “Verify my school certificate” explains required information and opens the request path.
- “Can GSN guarantee this certificate?” receives a clear no-guarantee explanation.

## WP11 — End-to-end proof and controlled rollout

**Goal:** prove the complete journey on the devices and conditions the product is intended to support.

**Required scenarios**

1. Signed-out buyer discovers, signs in, and completes the intended enquiry/purchase continuation.
2. Zero-result buyer posts a prefilled Demand Box request.
3. Two accounts complete buyer/seller conversation and protected completion.
4. Institution claimant adds and later revokes an officer.
5. Certificate requester sends a request; officer responds; requester opens public result.
6. Expired officer is blocked.
7. Low-end Android browser/PWA completes each primary path without horizontal clipping or hidden actions.
8. Slow/intermittent network produces retryable states without duplicate requests.
9. Public search excludes suspended/expired entries.
10. Mentor routes to live functions without overstating capability.

**Rollout order**

- internal fixtures;
- synthetic institution;
- one consenting pilot institution;
- limited public projection;
- wider rollout only after privacy, correction, revocation, abuse, and support evidence is reviewed.

## 7. Exact implementation sequence

The recommended sequence is:

1. WP0 — production proof baseline.
2. WP1 — founder/legal/product contracts.
3. WP2 — public buyer entrance.
4. WP3 — signed-out intent preservation.
5. WP4 — zero-result Demand Box handoff.
6. WP5 — Entrepreneur Market identity/publication foundation.
7. WP6 — institution claim and officer authority.
8. WP7 — institution certificate verification.
9. WP8 — broader public directory/search projection.
10. WP9 — commercial allocation only after financial approval.
11. WP10 — live-grounded Mentor routing.
12. WP11 — controlled production proof and rollout.

WP2–WP4 can improve the current buyer journey before the full Entrepreneur Market exists. WP5–WP8 must not be compressed into one migration or one giant page.

## 8. Test ownership map

| Concern | Existing or proposed test owner |
|---|---|
| Public eligible product discovery | `gmfn_backend/tests/test_marketplace_public_discovery.py` |
| Public shop projection | `gmfn_backend/tests/test_marketplace_public_shop.py` |
| Enquiry and purchase intent | `gmfn_backend/tests/test_marketplace_requests.py` |
| Protected completion | `gmfn_backend/tests/test_protected_trades.py` |
| Community authority-response pattern | `gmfn_backend/tests/test_community_confirmation_relay.py` |
| Community/domain boundaries | `gmfn_backend/tests/test_community_domains.py` and related domain tests |
| Pipeline Credit accounting | existing `test_pipeline_credit_*` suite |
| Advertising settlement | `gmfn_backend/tests/test_advertising_revenue_share.py` |
| Entrepreneur Market identity/publication | proposed `test_entrepreneur_market.py` |
| Institution certificate verification | proposed `test_institution_verifications.py` |
| Mentor intent routing | `frontend/tools/smoke-gsn-mentor-intent-knowledge.mjs` plus new live-search cases |
| Low-end Android/mobile UX | dated physical-device evidence plus route-specific frontend audits |

## 9. Delivery rules for each package

Every work package must report:

- route and user affected;
- files changed;
- migration or no migration;
- phone-parity risk;
- privacy/trust implication;
- targeted tests run;
- broader build result;
- rollback method;
- whether any founder approval remains open;
- exact commit promoted to `main` only when the product owner requests deployment.

## 10. First executable slice

The smallest practical first slice is **WP0 + WP2 + WP3 + WP4**, provided WP0 confirms the current routes and G1 approves the entry wording.

It improves public discovery and preserves buyer intent without pretending that the institution directory or certificate verification already exists. It also avoids schema expansion while the institution, legal, privacy, commercial, and authority rules are still being approved.

The first institution slice should then be **WP5 + WP6 + a synthetic-only WP7**, with no public institution claim until the approval gates are closed.

### 10.1 WP3 checkpoint - 2026-12-02

The current frontend now closes the bounded signed-out intent-preservation slice for:

- ordinary Public Shop purchase/quote actions;
- product-linked Spotlight purchase/quote actions;
- the seller-enquiry continuation completed in the preceding slice.

Purchase continuations are stored only in tab-session storage, expire after 30 minutes, retain one retry identity and reopen the existing write-free confirmation after sign-in. Spotlight restoration requires the exact product, Shop, campaign/broadcast and commercial intent. Authentication does not submit. A stale, malformed, inactive or mismatched continuation opens no substitute action.

No backend route, schema, permission, payment, Spotlight-serving or commerce-engine change was required. This checkpoint does not prove physical-phone behavior and does not complete WP5-WP11, the Entrepreneur Market, institution directory or certificate verification.

### 10.2 WP5 checkpoint - 2026-12-02

The private Entrepreneur Market identity/publication foundation is now implemented behind `GSN_ENTREPRENEUR_MARKET_FOUNDATION_V1_ENABLED` and is disabled by default.

The bounded package adds:

- stable venture and institution identity records;
- versioned draft/published/suspended/withdrawn/expired publication decisions;
- explicit source authority, source observation time, geography precision, expiry and revocation behavior;
- typed references to existing Shop, product/service, community, Community Domain and internal public-evidence records without copying commercial truth;
- a draft Institution Profile that stores a server-keyed registration-reference digest (never the raw reference), fails closed without its protection secret, and makes no verification claim;
- admin-only management routes and an internal future-directory projection with no anonymous route.

This checkpoint does **not** implement institution claims, officer authority, certificate verification, anonymous directory/search, commercial allocation, public UI, or Mentor routing. Temporary publication authority is limited to `platform_admin`; later authority types remain blocked until WP6 supplies durable claim and officer-authority evidence.

Validation covers fail-closed feature gating, admin authorization, raw-reference non-disclosure, explicit publication, expiry replacement, suspension/history preservation, typed-link reuse, institution-only profile scope, absence of an anonymous route, the adjacent public-discovery suite, and a clean Alembic upgrade/downgrade/upgrade cycle.

### 10.3 WP8 checkpoint - 2026-12-02

A bounded backend directory projection is now implemented behind the separate, default-off `GSN_ENTREPRENEUR_MARKET_PUBLIC_DIRECTORY_V1_ENABLED` gate. It also requires the WP5 foundation gate.

The anonymous `GET /marketplace/public-discovery/directory` route searches only explicit, current WP5 publications. Results show entrepreneur/institution type, factual verification scope, public geography, authority label and freshness, publication dates, non-sponsored status, and approved internal public-evidence paths. Suspended, withdrawn, expired, draft, and inactive-entry records do not appear. Private authority references are not exposed.

Existing product discovery keeps its current route and pagination contract and now adds truthful result-type, owner-publication, non-endorsement, and non-sponsored fields. Directory ordering is publication-time ordering, not quality ranking. The directory response offers no Demand Box handoff.

No frontend directory screen, search-engine indexing, Shop/product directory link projection, sponsored placement, fee, commission, settlement, allocation, or Mentor live search is claimed. Those remain subject to approved UX and later work packages.

### 10.4 WP9 bounded commercial-boundary checkpoint - 2026-12-02

Approval gate G6 remains open. No approved Entrepreneur Market fee, commission, sponsored-placement, settlement, beneficiary-allocation, refund, reversal, or dispute contract was found.

The public directory now returns an explicit non-financial commercial boundary: directory search, result reading, and approved public-evidence-path reading are free; no purchasable service, Pipeline Credit service code, service order, settlement authority, commission, allocation, sponsored placement, or financial effect exists. Existing advertising revenue remains scoped to governed GSN house campaigns.

No migration, frontend action, quote, spend, debit, settlement, payout, or protected-trade change was added. Focused tests prove that a directory GET creates no Pipeline Credit quote, spend order, ledger entry, or advertising settlement. Revenue activation remains blocked until G6 is approved.

### 10.5 WP10 bounded Mentor-grounding checkpoint - 2026-12-02

The authenticated GSN Personal Assistant now recognises a bounded live entrepreneur/institution directory-search intent and calls the existing anonymous `GET /marketplace/public-discovery/directory` endpoint without authentication or community headers. It shows at most three current publication summaries and repeats the endpoint's core ordering and no-endorsement boundary.

Zero results mean only that the current directory search found no published match; they do not become a claim that no provider exists anywhere. Zero, disabled and failed searches offer the existing Demand Box route only after confirmation. Generic product/seller discovery keeps its existing Marketplace-versus-Demand Box clarification.

Institution-certificate questions identify the connected institution officer as the response authority, explain the required request information and state that GSN does not guarantee a certificate, accredit an institution or certify character. The approved compact member request screen now exists at `/app/institution-certificate-verification`. A directory result exposes that path only when the backend confirms a current institution profile, approved claim, effective scoped officer authority and enabled verification gates; the Mentor may then preselect the institution.

No migration, general directory screen, officer-task UI, public/requester outcome UI, private authority exposure, commercial action or deployment was added in this requester slice. Focused 390x844 Mentor/request-page smoke, the public-directory capability tests and the production frontend build pass. The overall WP11 end-to-end scenario remains incomplete until an officer can answer through approved UI and the requester can open the resulting outcome on a physical low-end device.
## 11. Final implementation verdict

The direction is practical if it is delivered as connected, reversible packages. It becomes unsafe if the team:

- calls product search an Entrepreneur Market before institution and entrepreneur records exist;
- uses Community Domain as a directory;
- uses community-member confirmation as certificate verification;
- lets an institution officer answer without recorded current authority;
- treats silence as confirmation;
- exposes student documents or private officer details publicly;
- activates fees or allocation without an approved commercial contract;
- teaches the Mentor capabilities that the live system cannot perform.

The implementation should therefore begin with proof and buyer continuity, then add explicit identity and authority, then verification, then directory scale and commercial allocation.
