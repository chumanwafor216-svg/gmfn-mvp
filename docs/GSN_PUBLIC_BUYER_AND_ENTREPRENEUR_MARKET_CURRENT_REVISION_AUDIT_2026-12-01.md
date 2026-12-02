# GSN Public Buyer and Entrepreneur Market Current-Revision Audit — 2026-12-01

## Purpose

This document reconciles two founder directions against the current `gmfn_mvp` repository:

1. a new visitor must be able to discover a product or service, contact the right seller and continue into the existing protected transaction journey without first learning GSN terminology; and
2. an independent entrepreneur should eventually be able to organise a specialist market on GSN without GSN owning the entrepreneur's business or the listed institutions' records.

This is an evidence audit and implementation decision record. It is not authority for a broad refactor, a production migration, a new payment rail or a deployment.

## Executive verdict

The current repository contains a genuine shared commerce spine, but it does not yet contain a complete Entrepreneur Market system.

The strongest existing path is:

`public Shop/product link -> exact purchase draft preserved through sign-in -> one protected Demand Box request -> private buyer-seller conversation -> Protected Trade evidence lifecycle`

The main truths are:

- **Direct public Shop buying is existing but incomplete.** The exact product purchase can survive sign-in and create or reuse one private request. A complete physical signed-out-browser-to-seller test is still required.
- **Public product discovery exists but is bounded.** `/discover` searches only explicitly published eligible product projections. It is not a platform-wide search over Entrepreneur Markets, institutions and all Community Domains.
- **The public entrance does not expose product/service discovery clearly.** `/cover` and `/welcome` remain entry/onboarding surfaces. A visitor without a link is not presently shown an obvious ordinary-language product, service, Shop or market search action.
- **Signed-out service enquiry is weaker than signed-out purchase.** The purchase draft is preserved through authentication; a service enquiry currently falls back to external contact/copy behavior rather than preserving the exact unfinished GSN enquiry.
- **The authenticated Mentor is not a public live search agent.** It can resolve known GSN tasks from a bounded registry, but it does not query the public discovery endpoint for an unauthenticated visitor and must not invent results.
- **Community Domains are reusable operating infrastructure, not an existing institution directory.** Their governance, roles, reviews and public identity can support a future Entrepreneur Market, but the repository has no first-class directory entry, institution claim or institution-issued record verification model.
- **Institution-issued certificate verification is absent.** The existing community verification request-and-authority-response pattern is the correct interaction pattern to reuse, but the community member verification record itself is not the correct record type.
- **Commercial rails exist, but Entrepreneur Market earnings do not.** Pipeline Credits, paid Spotlight, external payment instructions, community advertising settlement and beneficiary records exist. The advertising revenue service currently limits community revenue to governed GSN house campaigns; no operator-specific directory service allocation is implemented.
- **Search-engine discoverability is not proven.** The SPA has generic Open Graph metadata, but no product or institution sitemap, per-record server-rendered metadata or indexing acceptance evidence was found.
- **Production state is unknown from source code alone.** Feature flags, deployed environment values, current database rows and physical-phone behavior must be checked separately.

## Architecture decision

### One infrastructure, three intentions

| Intention | Person wants | Minimum entry requirement | Must not be imposed |
|---|---|---|---|
| Buyer/requester | Find and obtain a product, service or verified answer | Public browse/search; identity only when protected conversation or record creation is required | Shop creation, market operation, Community Domain ownership |
| Seller/provider | Publish an offer and respond to buyers | GS ID, Shop and publication authority appropriate to the offer | Entrepreneur Market operation |
| Entrepreneur Market operator | Organise a sector/geographic information market and provide legitimate market services | A governed operating identity, directory rights, source accountability and commercial controls | Ownership of listed institutions or authority over their records |

All eligible sources should converge on the existing protected request, conversation and trade infrastructure. Source attribution must be retained; separate transaction engines must not be created.

### Institution-issued verification clarification

The founder has now clarified that institution-issued certificate verification should follow the same practical interaction pattern as community verification: a request is sent to a person who holds the relevant authority, and that person responds.

That clarification is architecturally sound if the following separation is preserved:

- reuse the **request -> authorised responder -> response -> timestamped audit** pattern;
- do not reuse a community membership verification row as the certificate result;
- bind the request to a specific institution, record type, subject, purpose and lawful authority/consent basis;
- bind the responder to an active institution delegation for that verification scope;
- permit outcomes such as `confirmed`, `cannot_confirm`, `rejected` and `more_information_required`;
- make the institution officer the evidence issuer, not the entrepreneur, GSN or the AI Mentor;
- keep student records and response evidence private and excluded from public search;
- preserve immutable response history, withdrawal/revocation history and retention controls;
- do not convert an institutional response into a TrustSlip endorsement automatically.

The existing community verification services prove that GSN already understands routed authority responses, notifications, expiry, decisions and audit events. They do not prove certificate authenticity support.

## A. Existing capability inventory

| Capability | Repository evidence | Classification | Boundary |
|---|---|---|---|
| Public Shop route | Frontend `/shop/:gmfnId`; backend `GET /marketplace/public/shop/{gmfn_id}` | Existing and validated | Only active, public-eligible Shop/product data is returned; Private Vault content is excluded. |
| Direct product purchase draft | `ShopGalleryPage.tsx` stores product, Shop, quantity, fulfilment and stable request identity in session storage | Existing but incomplete | Physical signed-out and low-end-phone proof is pending. |
| Auth return | `LoginPage.tsx` validates and honours `next` | Existing and validated in code | Exact purchase continuation depends on the saved Shop draft. |
| Product purchase intention | `POST /marketplace/requests/product-purchase-intentions` | Existing and validated | Creates/reuses one protected request; it is not payment or stock confirmation. |
| Product enquiry | `POST /marketplace/requests/product-enquiries` | Existing and validated for authenticated users | Signed-out exact enquiry preservation is missing. |
| Private conversation handoff | Demand Box focused conversation route | Existing and validated in code | Deployed two-phone notification proof remains necessary. |
| Protected Trade lifecycle | `/protected-trades` and `/protected-trades/{trade_id}/events` | Existing and validated in code | Evidence record only; not escrow, delivery guarantee or automatic bank verification. |
| Public product discovery | Frontend `/discover`; backend `GET /marketplace/public-discovery` | Existing but incomplete | Explicitly published product projections only; bounded scan; flags must be enabled. |
| Publication authority | Owner preview/update endpoints and explicit confirmation/version requirements | Existing and validated | Legacy products are not automatically made public. |
| Public Community Domain identity lookup | `GET /community-domains/lookup` | Existing but incomplete | Public-safe identity/entry information, not an institution directory or proof system. |
| Community Domain operating system | Draft, profile, roles, nodes, policies, reviews and dashboard routes | Existing and validated in parts | A domain does not automatically represent every third-party institution listed by an entrepreneur. |
| General institution directory | No first-class directory/institution entry model found | Absent | Product rows or Community Nodes must not be mislabelled as official institutional records. |
| Institution claim/correction | No claim and authorised representative maintenance journey found | Absent | Generic action reviews cannot apply this effect safely. |
| Community verification authority response | Community confirmation tasks, notifications, expiry and response endpoints | Existing and validated | Reusable interaction pattern, not reusable certificate truth. |
| Institution-issued certificate verification | Only an `institution_verification` permission/readiness label was found | Documented but not implemented | No scoped request, officer delegation, private response or certificate evidence model. |
| Spotlight advertising | Free/paid Spotlight, paid credits, publication and delivery records | Existing and validated in parts | Not an Entrepreneur Market advertising placement/order system. |
| Pipeline Credits | Accounts, allocation/debit, pricing, acquisition, quotes and service spend | Existing and validated in parts | No approved Entrepreneur Market service codes or operator allocation contract found. |
| Community advertising revenue | Settlement, beneficiary mandate, statement and payout preparation | Existing but incomplete | Service limits community advertising revenue to governed GSN house campaigns. |
| Entrepreneur earnings | No market-operator fee/allocation record tied to directory services | Absent | Must not be inferred from community beneficiary or Spotlight records. |
| Public AI Mentor discovery | Current Mentor is authenticated and registry-based | Absent | It does not perform grounded public search and must not invent offers. |
| Search indexing | Generic SPA metadata | Existing but incomplete | No product/institution sitemap, dynamic public metadata or indexing acceptance proof. |
| Public discovery analytics | Search event rows and coverage metadata | Existing and validated in code | This is platform discovery telemetry, not full operator business analytics. |

## B. Buyer-journey evidence table

| Entry point | Exact route | Authentication requirement | Discovery mechanism | Next user action | Backend and data dependency | Seller handoff | Transaction handoff | Existing test evidence | Current status | Necessary correction |
|---|---|---|---|---|---|---|---|---|---|---|
| Direct Shop link | `/shop/:gmfnId` | Public browse; sign-in for in-app request | Exact Shop ID, optional product query | Open product and request to buy/quote | Public Shop projection, Shop privacy, product eligibility | Purchase intention opens exact Demand Box conversation | Existing Protected Trade spine | Public Shop tests and purchase intention tests | Existing but incomplete | Run full signed-out/two-account/low-end-phone acceptance test. |
| Direct product purchase | `/shop/:gmfnId?product_id=...` | Sign-in at request point | Exact product in Shop | Confirm one saved purchase draft | Session draft plus `POST /marketplace/requests/product-purchase-intentions` | One seller notification and private thread | Same protected trade lifecycle | Idempotency and two-user request tests | Existing but incomplete | Preserve expired/withdrawn product failure and prove refresh/back/session expiry. |
| Direct service enquiry | Same public Shop/product route | Sign-in required for protected enquiry | Exact service/product | Ask seller | `POST /marketplace/requests/product-enquiries` | Private thread when authenticated | Can progress into existing trade flow | Authenticated enquiry idempotency test | Existing but incomplete | Add exact signed-out enquiry draft and auth return; do not silently substitute WhatsApp. |
| Public product search | `/discover` | None to search/open | Query, category, general service area over explicitly published projections | Open Shop | `GET /marketplace/public-discovery`; publication and privacy authority | Continues through public Shop | Same purchase/enquiry endpoints | Six public discovery tests | Existing but incomplete | Link from public entrance; add grounded no-result Demand Box handoff; prove production flags. |
| Public entrance without link | `/cover` then `/welcome` | None | No visible product/service/market search action found | Onboarding actions | Entry flow only | None | None | No buyer discovery acceptance evidence | Missing | Add one ordinary-language `Find a product or service` public action without changing seller onboarding. |
| Community Marketplace | `/app/marketplace` | Authenticated membership/context | Community-scoped listings | Open offer/request | Marketplace products and community policies | Demand Box | Protected Trade | Marketplace request/product tests | Existing and validated for authenticated scope | Keep as scoped source; do not call it platform-wide public discovery. |
| Community Domain market | Public lookup plus authenticated domain pages | Mixed | Public identity lookup; domain-owned operational pages | Enter domain or request membership | Community Domain models, roles and policies | Existing engines when configured | Existing commerce spine | Domain route coverage, not Entrepreneur Market E2E | Existing but incomplete | Add a distinct entrepreneur-market profile and directory rights rather than treating nodes as institutions. |
| Entrepreneur Market | No exact route | Not defined | No directory/search projection exists | None | No directory, claim or source-history models | None | Underlying spine is reusable only | None | Absent | Build bounded directory projection and enquiry bridge after founder/legal decisions. |
| Spotlight | Public Shop/Spotlight surface | Public view; sign-in for in-app action | Campaign/broadcast attribution | Enquire or request purchase | Spotlight campaign plus product/Shop | Demand Box with Spotlight source | Protected Trade | Spotlight purchase acceptance tests | Existing but incomplete | Preserve exact signed-out Spotlight action, not only return to the Shop page. |
| Demand Box | `/app/demand-box` | Authenticated and community-scoped | User posts need or responds to offer | Continue private conversation | MarketplaceRequest, response and participant rules | Same conversation | Protected Trade | Extensive request, privacy and completion tests | Existing and validated in code | Public no-result handoff needs minimal identity/community selection, not an unsafe blind redirect. |
| AI Mentor navigation | Authenticated assistant on app surfaces | Authenticated | Deterministic registry/task resolution | Open supported route | Frontend Mentor registry | Opens existing route only | Existing route takes over | Registry tests, not public discovery E2E | Existing but incomplete | Add a public grounded search adapter only after public discovery contracts are approved. |

## Buyer journey minimum steps

These counts describe visible decisions before the protected trade lifecycle. They do not remove legally or evidentially necessary confirmations.

| Journey | Current minimum | Safe target | Eliminable friction |
|---|---:|---:|---|
| Signed-in direct product link to private conversation | 3: open product, request, confirm | 2 where quantity/default fulfilment needs no change | Separate confirmation can be collapsed only when the request terms are already explicit. |
| Signed-out direct product link to private conversation | 5: open, request, sign in/create identity, return, confirm | 4 | Keep the draft; avoid asking the user to find the product again. |
| Public search to private conversation | 6: open search, search, open result, request, sign in, confirm | 5 | Public entrance should open search directly; retain result and request through auth. |
| Signed-out service enquiry | Not complete in GSN | 4-5 | Add enquiry draft/auth return; remove accidental external fallback as the only continuation. |
| Public no-result to Demand Box | Not connected | 3 after identity: keep search wording, choose community/recipient scope, post | Do not make the user rewrite the need; do not skip required privacy/scope choice. |
| Entrepreneur Market parent enquiry | Not implemented | 4: search, open institution, enquire, continue conversation | Directory facts and official status must be visible before contact. |
| Institution verification | Not implemented | 6 core decisions: choose institution, choose record, supply minimum details/authority, submit, officer responds, requester views limited outcome | Evidence and authority checks cannot be removed; long internal administration should stay behind the main journey. |

## Public buyer acceptance tests

| Test | Status | Evidence and gap |
|---|---|---|
| 1. New visitor with Shop link reaches seller | Partially working | Code preserves product purchase through auth and creates one request; full deployed two-account proof is pending. |
| 2. New visitor without link discovers product | Partially working | `/discover` works directly, but public entrance does not expose it clearly and production flags are unverified. |
| 3. New visitor finds service and communicates | Partially working | Services can be published as offers, but signed-out exact enquiry continuation is missing. |
| 4. Visitor discovers entrepreneur school market | Missing | No first-class market directory or public institution search. |
| 5. Mid-purchase sign-in returns to same product | Existing but incomplete | Implemented for purchase draft; physical refresh/session-expiry proof pending. |
| 6. Private listing cannot be bypassed | Existing and validated in code | Public Shop/privacy and protected target tests fail closed; production configuration still requires checking. |
| 7. No result gives truthful next action | Partially working | No-result wording is truthful and coverage-aware, but there is no Demand Box continuation. |
| 8. Seller gets one request and progresses to Protected Sales | Existing and validated in code | Idempotency and private-thread tests exist; deployed notification/two-phone proof pending. |
| 9. Buyer receives truthful completion record | Existing but incomplete | Protected Trade evidence distinguishes reports from bank proof; physical completion/share proof pending. |
| 10. Inexperienced visitor uses ordinary English with Mentor | Missing for public visitor | Authenticated Mentor can route known tasks, but public grounded search is not connected. |

## C. Entrepreneur Market end-to-end journey matrix

| Journey | Current frontend/route | Backend/data | Permission state | Current behavior | Expected behavior | Classification | Minimal safe extension |
|---|---|---|---|---|---|---|---|
| A. Market creation | Community Domain setup pages | `CommunityDomain`, roles, policies, templates | Domain owner/delegated operators | Creates governed Community Domain | Create an entrepreneur-operated specialist market identity | Existing but incomplete | Add explicit Entrepreneur Market profile/type and public discovery eligibility without forking Community Domain. |
| B. Directory building | None | No directory entry/source history model | None | Cannot create independent institution directory | Draft/publish entries with source and effective date, updates and history | Absent | Add directory entry, source fact, publication and history records owned by the market operator but not treated as institution-issued. |
| C. Institution claiming | None | No institution claim/delegation record | None | Cannot claim or maintain official entry | Representative claims entry, proves authority, maintains official fields | Absent | Add institution identity, claim request, scoped delegation and dispute/withdrawal history. |
| D. Parent discovery | `/discover` only for product projections | Public discovery projection | Public, explicit publication | Finds products, not schools/institutions | Search/filter school entries and contact school | Existing but incomplete | Extend public discovery with a typed institution projection after privacy/publication rules are approved. |
| E. Advertising | Spotlight and payment/credit surfaces | Spotlight, subscription credits, advertising settlement | Shop/campaign and admin authorities | Runs Shop/GSN advertising | Market-specific sponsored placement and delivery evidence | Existing but incomplete | Add clearly labelled placement inventory/order tied to market and institution; never alter verification outcomes. |
| F. Institutional verification | No usable route | Community verification pattern only | Institution verification label without workflow | Cannot verify a certificate | Scoped request to authorised institution officer with private result | Documented but not implemented | Reuse authority-response interaction pattern with dedicated institution/record models and strict access. |
| G. Entrepreneur earnings | No market operator statement | Pipeline Credits and house-campaign community revenue | Platform/community beneficiary authorities | No operator-specific allocation | Record approved market service fee and external payout/reconciliation | Existing but incomplete | Define approved service codes, allocation basis, beneficiary authority and non-custodial reconciliation before coding. |
| H. Trust and identity | TrustSlip, Trust Passport, community/merchant verification | Existing evidence models | Purpose-specific | Handles current evidence types | Integrate only constitutionally justified institution outcomes | Existing but incomplete | Add an explicit projection rule; no automatic endorsement, score or TrustSlip. |
| I. Market continuity | Domain roles/reviews and generic status controls | Domain membership, nodes, reviews | Domain governance | Can change some operating roles | Preserve entries, official claims, verification evidence, billing and history through operator change/closure | Existing but incomplete | Add succession/closure rules for directory ownership and immutable institution-issued evidence. |
| J. Mobile and Mentor | Authenticated Mentor | Static/registry task resolution | Authenticated user | Opens known GSN tasks | Understand ordinary-language market/search/verification request and open real supported path | Existing but incomplete | Connect Mentor to grounded capability/result adapters; state unavailable/planned truthfully. |

## D. Architectural fit assessment

### What fits

The existing architecture can support Entrepreneur Markets without creating a second GSN platform:

- Community Domain can hold the market operating identity, owner/delegated roles, geography, sector policy and governance history.
- Marketplace/public discovery can provide a shared typed search projection.
- Demand Box can provide the private enquiry/request conversation.
- Protected Trade can provide transaction evidence for eligible commercial services.
- Spotlight can provide advertising delivery infrastructure.
- Pipeline Credits can price approved GSN services after a service code and pricing authority are approved.
- Notifications, action reviews and Trust events can supply workflow and audit patterns.

### What does not fit without extension

- A `CommunityNode` should not be used as a substitute for a listed school. A node is part of domain governance; a directory entry may be an unrelated third party that the entrepreneur does not govern.
- A Marketplace product should not be used as the only school record. Product publication does not express institution identity, source provenance, official claim status, accreditation distinction or historical fee facts safely.
- A generic Community Domain action review can record a decision but currently has no apply handler for institution claims or certificate verification. Recording approval text is not the same as applying authorised state.
- A community member verification cannot be renamed into certificate verification. Membership standing and record authenticity are different claims, subjects and authorities.
- A community advertising beneficiary is not automatically the Entrepreneur Market operator and does not establish an agreed operator revenue allocation.

### Minimum model boundary for later approval

No migration is authorised by this audit. The smallest coherent future boundary would need concepts equivalent to:

1. Entrepreneur Market profile linked to one Community Domain operating identity.
2. Directory entry linked to that market, with entry type and public status.
3. Source facts/history recording value, source, observed/effective date and who supplied it.
4. Institution identity and claim/delegation history separate from the market operator.
5. Scoped institutional verification request, authorised responder assignment, response and evidence reference.
6. Market service order/allocation record that reuses existing payment, Pipeline Credit and payout infrastructure.

## E. Verification gap analysis

### Existing reusable pattern

Current community verification already provides:

- a request record or trust event;
- a routed task and notification;
- a named recipient with permission checks;
- expiry and duplicate protection;
- a response/decision;
- audit events and public-safe projections where appropriate.

### Missing institution-specific authority

Institution-issued verification additionally requires:

1. A recognised institution identity that is not created merely by an entrepreneur listing it.
2. An authorised officer delegation with scope, effective dates, revocation and evidence.
3. A requester purpose and lawful basis/subject authorisation appropriate to the jurisdiction.
4. A minimum-data request envelope; no public student record exposure.
5. A record type, issuing period and institution reference sufficient for the officer to search records.
6. Private document/evidence storage with retention and deletion controls.
7. Officer outcomes that do not force a false yes/no where records are unavailable.
8. Immutable response history and a controlled correction/revocation process.
9. A limited result view that proves who responded, scope and time without exposing unnecessary records.
10. A commercial record separated from the verification decision.

### Required truth labels

The UI and Mentor must keep these separate:

- listed by an entrepreneur;
- claimed by an institution representative;
- participating institution;
- regulator/accreditor status, if separately evidenced;
- authorised officer identity;
- specific record confirmed by that officer;
- TrustSlip evidence, only if a separate constitutional rule creates it.

## F. Commercial gap analysis

### Existing commercial infrastructure

- Pipeline Credit accounts, allocations, debits, pricing policies, service versions, quotes and spends.
- Pipeline Credit acquisition and refund control plane.
- paid Spotlight credits and campaign rules.
- advertising settlement calculations and delivery finalisation.
- community advertising beneficiary mandate, statement and payout preparation.
- external payment instruction/reference recording.
- non-custodial boundaries that distinguish a report from bank confirmation.

### Missing Entrepreneur Market commercial contract

No current code establishes:

- which market services the entrepreneur may charge for;
- whether the customer pays GSN, the entrepreneur or the institution;
- which portion is a GSN infrastructure charge;
- which portion belongs to the entrepreneur;
- whether an institution verification fee belongs to the institution, entrepreneur and/or GSN;
- the approved Pipeline Credit service codes and amounts;
- tax, refund, cancellation, failed-delivery and dispute rules;
- an operator payout beneficiary and succession rule;
- a market-specific statement reconciling order, delivery, allocation and external payout.

The present advertising revenue service explicitly restricts community advertising revenue to governed GSN house campaigns. It cannot be presented as an already working Entrepreneur Market earnings engine.

Advertising payment or sponsorship must never influence listing accuracy, search truth, certificate outcomes or TrustSlip evidence.

## G. Minimal implementation sequence

The sequence below is designed to reuse existing engines and avoid parallel processes.

### Phase 0 — physical proof of what already exists

1. Run the ten public buyer acceptance tests with two accounts, a signed-out browser and a low-end Android phone.
2. Record production flags for public Shop and public discovery separately from local code.
3. Prove one direct purchase, one service enquiry, one no-result case and one private-listing denial.

### Phase 1 — close the public buyer entrance gaps

1. Add one public `Find a product or service` action to the approved pre-auth entrance.
2. Preserve exact signed-out service enquiry and Spotlight intent through authentication, using the purchase draft pattern.
3. On no result, preserve the ordinary-language need and offer a guided authenticated Demand Box continuation with explicit community/privacy scope.
4. Do not expose seller or operator onboarding in the buyer path.

### Phase 2 — approve Entrepreneur Market constitutional data boundaries

1. Approve market ownership, listing rights, source standards, institution claim evidence, disputes and operator succession.
2. Approve the distinction between independent listing, sponsored listing, claimed listing and institution-issued information.
3. Approve public indexing rules by entry type and field.

### Phase 3 — one synthetic school directory slice

1. Add one market profile attached to a Community Domain.
2. Add two synthetic school entries with source/date history.
3. Publish a typed public projection and connect an enquiry to Demand Box.
4. Add one claim/delegation workflow for a synthetic school officer.

### Phase 4 — institution-issued verification slice

1. Reuse the community verification task/notification/response interaction pattern.
2. Add institution-specific request, delegation, response and private result records.
3. Add a fabricated certificate test only; no real student data.
4. Keep the entrepreneur outside the issuer decision.

### Phase 5 — commercial slice

1. Approve one service and allocation contract, such as a clearly labelled school admission announcement or verification facilitation service.
2. Reuse Pipeline Credit quote/spend or existing external payment instructions as approved.
3. Record service delivery and operator/GSN/institution allocation separately.
4. Reconcile to an authorised external payout; do not claim GSN holds funds unless a real integration proves it.

### Phase 6 — grounded Mentor and scale test

1. Add typed public result retrieval to the Mentor adapter.
2. Make the Mentor distinguish current, unavailable and planned capabilities.
3. Repeat with a second unrelated market, such as German-car mechanics, without adding a second engine.

## H. Synthetic School Market acceptance scenario

Use fabricated people, institutions and certificates only.

### Actors

- Market operator: `Ada Market Services`.
- Market: `Enugu Secondary Schools Market`.
- School A: `Hillview Secondary School`.
- School B: `Unity Gate College`.
- Parent: `Chinedu Parent`.
- Employer/requester: `Example Manufacturing Ltd`.
- Authorised officer: `Grace Officer`, delegated by Hillview for certificate responses only.

### Scenario

1. Ada creates the market operating identity inside an approved Community Domain.
2. Ada drafts School A and School B from legitimate public/source information, recording source and observation date.
3. Ada publishes both as independent directory entries. Neither is labelled verified, accredited or endorsed.
4. The parent searches by area/type, compares the two entries and sends an enquiry to School B.
5. The enquiry creates one protected Demand Box conversation with source `entrepreneur_market` and the exact market/entry attribution.
6. Hillview's representative claims School A through authority review and receives a scoped official-profile maintenance delegation.
7. Hillview purchases a clearly labelled sponsored admission announcement. Search still distinguishes sponsored placement from ordinary results.
8. The employer selects Hillview's certificate verification service, supplies a fabricated certificate reference and appropriate fabricated authority.
9. The request is routed only to Grace Officer. Ada can see service workflow status permitted to the operator but cannot view the student's private evidence or answer the request.
10. Grace records `confirmed`, `cannot_confirm`, `rejected` or `more_information_required` with a private evidence reference.
11. The employer receives a limited authenticatable result showing institution, authorised responder scope, request scope and timestamp.
12. The commercial record separately shows service charge, GSN infrastructure charge and any approved operator/institution allocation.
13. Operator closure or transfer preserves school claims, verification evidence, commercial records and access rights according to the approved succession rule.

### Pass conditions

- Ada can operate the market without owning either school.
- A parent can discover and contact a school.
- A school can buy legitimate promotion without buying verification influence.
- Only Grace can issue the certificate response for Hillview.
- GSN records the infrastructure/commercial event without claiming to own the school record or hold external funds.
- A second market type can reuse the same models, discovery, conversation, advertising and verification patterns.

## I. Five decisive founder questions

| Question | Current answer | Reason |
|---|---|---|
| Can an entrepreneur build a market without owning listed businesses? | No, not end to end | Community Domain exists, but no independent directory-entry/claim model exists. |
| Can buyers find and contact institutions through that market? | No | Public discovery currently projects eligible products, not Entrepreneur Market institutions. |
| Can businesses buy legitimate promotion while GSN records charges correctly? | Partially | Spotlight and settlement rails exist, but not market-specific placement and operator allocation. |
| Can an authorised institution verify a document without surrendering authority? | No, but the interaction pattern exists | Community authority-response workflow is reusable; institution/record-specific models and privacy controls are absent. |
| Can a second entrepreneur create another market with the same infrastructure? | Not proven | The shared-engine direction is sound, but no first complete Entrepreneur Market slice exists. |

## J. Founder decision register

### Confirmed existing GSN principles

- GSN owns and operates shared infrastructure; it does not own independent entrepreneur businesses.
- Buyers, sellers and market operators are distinct intentions.
- Community Domains configure shared engines; they do not fork Marketplace, identity, TrustSlip, payment or billing engines.
- One protected request/conversation/trade spine should serve all eligible commerce sources.
- GSN records evidence and participant statements; it does not call an external transfer bank-confirmed without authorised provider evidence.
- Public discovery must be explicit, privacy-aware and honest about incomplete coverage.
- The Mentor must not invent providers, products, prices, stock, qualifications or verification outcomes.

### Newly clarified founder direction recorded by this audit

- Entrepreneurs may create specialist market businesses using GSN infrastructure without owning the businesses they list.
- Public buyers should be able to find products, services, Shops and markets before registration.
- Institution-issued certificate verification should use the community verification interaction pattern in which an authorised person receives and responds to a request.
- That pattern reuse does not transfer issuing authority to the entrepreneur, GSN or the Mentor.

### Unresolved founder/legal/commercial decisions

- Evidence required before an entrepreneur may list an institution.
- Evidence and approver required for institution claim and officer delegation.
- Which school facts may be public, who may correct them and how disputes are handled.
- Lawful basis, consent, safeguarding, retention and subject-access rules for student records, especially minors.
- Whether and when verification outcomes may feed TrustSlip or Trust Passport.
- Sponsored ranking rules and separation from ordinary search.
- Service prices, taxes, refunds, chargebacks and allocation percentages.
- Operator succession, suspension, closure and export rights.
- Public indexing fields and removal/de-indexing process.

### Implementation actions requiring separate approval

- New database models/migrations for markets, entries, claims, delegations and institutional verification.
- Public route and approved UX changes to pre-auth entry.
- Public discovery projection extension beyond Shop products.
- Public Mentor integration with live grounded results.
- New Pipeline Credit service codes, prices or commercial allocation rules.
- Production flags, data migrations and deployment.

## Risks and devil's-advocate findings

1. A directory can become legally and reputationally dangerous faster than it becomes commercially useful if stale fees, accreditation claims or unauthorised contacts are published without provenance.
2. Calling a listing `verified` because its operator checked a website would wrongly collapse listing accuracy, institution identity, regulatory status and certificate authenticity.
3. Reusing Community Nodes for schools would save coding time but create the false impression that the entrepreneur governs those schools.
4. Allowing the market operator to answer certificate requests would make the system commercially attractive but evidentially worthless.
5. Adding public AI search before a grounded result adapter exists would make hallucinated providers and qualifications more likely.
6. A large public index without explicit publication authority would violate the privacy model that the current product discovery route correctly enforces.
7. Revenue sharing cannot safely be inferred from community ownership, Spotlight purchase or Pipeline Credit spend; a service-specific allocation contract is required.
8. The largest current risk is not lack of screens. It is presenting reusable infrastructure as a completed Entrepreneur Market before one full synthetic market, claim, enquiry, advertisement, verification and reconciliation journey passes.

## Current-revision conclusion

GSN already has much of the highway: identity, Community Domains, public Shops, bounded discovery, private conversations, protected trades, Spotlight, Pipeline Credits, notifications and evidence records.

It does not yet have the Entrepreneur Market businesses that can safely operate along that highway. The missing centre is a truthful independent-directory and institution-authority layer, plus a commercial allocation contract.

The next engineering move should not be a broad platform rewrite. It should be:

1. physically prove the existing public Shop buyer journey;
2. close the public entrance and signed-out enquiry gaps;
3. approve the directory/claim/authority data boundary;
4. build one synthetic school-market vertical slice using the existing shared engines;
5. reuse the community verification request-response interaction for institution officers while keeping a separate institution-issued evidence record.
