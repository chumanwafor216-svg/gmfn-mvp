## 2026-12-14 - Founder-authorized controlled discovery pilot safeguard

- The isolated recovery branch remains based on production `2face105eaae2134c7863b662809e095eb664526`; the primary dirty worktree remains untouched. No production migration, deployment, Public Discovery activation, ASP-01 publication or external social publication occurred during this correction.
- Existing Public Discovery and direct public-shop routes were globally authoritative but had no enforceable merchant/listing cohort restriction. The existing backend now fails closed unless the discovery authority, shop-privacy authority and an explicitly enabled valid pilot scope are all present. The scope uses existing `MarketplaceProduct.id` listing identifiers plus existing merchant `User.id` identifiers through `GSN_PUBLIC_DISCOVERY_PILOT_MERCHANT_IDS` and `GSN_PUBLIC_DISCOVERY_PILOT_LISTING_IDS`.
- Search, Public General Demand, merchant-specific guest enquiry, owner publication controls, direct public-shop product responses and public Spotlight responses now respect the active allowlist. Authenticated owners retain existing management access; unapproved external shops, listings and Spotlight authors are not exposed. Existing guest conversation continuity remains unchanged after an enquiry is created.
- Render blueprint defaults keep `GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED`, `GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED`, `GSN_PUBLIC_DISCOVERY_PILOT_RESTRICTION_ENABLED` and guest retention disabled. Pilot activation requires explicit operator configuration of the 3-5 consenting merchant IDs and 6-10 listing IDs; no global authority is enabled by this branch.
- Focused validation passes: public discovery `18 passed`; affected public-shop regression set `4 passed`; Python compilation and diff checks pass. Production backup entitlement, restricted migration credentials, masked VAPID compatibility, actual Web Push delivery and physical two-device acceptance remain operational evidence items, not claims from local tests. The original 220-item register remains an unresolved historical evidence gap.

## 2026-12-14 - Founder policy correction and candidate CI validation

- Founder policy is now explicit: guest access links live for 14 days, unclaimed guest messages are retained for 90 days before redaction/deletion, claim requires a verified phone matching the submitted contact, and application installation is never compulsory. The earlier seven-day/30-day values were provisional candidate recommendations and are superseded, not evidence of production policy.
- The isolated candidate remains based on accepted production reference `2face105eaae2134c7863b662809e095eb664526` and is committed as `088e5da461d475f45338a7ab6eec188820e9283b` on `recovery/asp01-recovery-20261214`. That branch was pushed for CI only. No merge, production migration, Render deployment, public-discovery activation, ASP-01 publication, or external social publication was performed. The dirty primary worktree remains untouched.
- Guest continuity now includes scoped browser Web Push opt-in using the existing VAPID/Web Push sender and service worker. Guest subscriptions are bound to the enquiry and current token digest, generic reply notifications contain no bearer token or enquiry text, renewal/claim/purge revoke access, and delivery failures deactivate stale subscriptions. WhatsApp, SMS, email and other paid providers remain disabled; real provider configuration and phone delivery are not evidenced.
- Migration `20261214_public_guest_continuity` and the notification migration now grant the configured application role explicit CRUD/sequence access to their new tables on PostgreSQL. GitHub Actions run `49390554938` passed the PostgreSQL 18 role-separated rehearsal, including migration head `20261214_public_guest_notifications`, ownership/grants, repeat-run checks and the twelve concurrency tests. The local machine still has no usable Docker/psql rehearsal path.
- Focused backend tests pass (`34 passed`), Python compilation passes, the frontend TypeScript/Vite build passes, repository preflight passes, and the Spotlight/public-continuity audits pass. GitHub Actions run `49392109285` passed the full backend suite and PostgreSQL job; preflight run `49392111863` also passed. Production release remains blocked at the founder release-approval boundary.
- Controlled pilot prerequisites remain 3-5 consenting merchants, 6-10 explicitly approved public listings and 8-10 independent external buyers. The original 220-item Master Reconciliation Register remains an unresolved evidence gap and is not represented as recovered or complete.

## 2026-12-14 - Public commercial continuity completion candidate

- Candidate remains isolated from the dirty primary worktree and starts at accepted production reference `2face105eaae2134c7863b662809e095eb664526`. No commit, push, production migration, Render deployment, public-discovery activation, ASP-01 publication, or external social publication was performed.
- Guest access now has a seven-day candidate lifetime, single-token rotation, authenticated recovery for a verified phone matching the original enquiry contact, revocation on claim, and bounded text-only messaging. Recovery does not disclose whether an unrelated account owns an enquiry and does not bypass claim permissions.
- Unclaimed enquiries older than 30 days are handled by the existing retention scheduler when `GSN_PUBLIC_GUEST_CONTINUITY_RETENTION_ENABLED=1`: guest messages are deleted, buyer contact/name/area and initial message are redacted, the token is revoked, and a minimal closed enquiry record remains. Claimed conversations are excluded and retain the existing authenticated retention policy.
- The browser guest page polls the existing scoped guest endpoint while open and displays merchant responses. No new paid notification provider or anonymous push identity was introduced. Proactive SMS/WhatsApp/email notification remains disabled pending a founder-approved consent, provider, cost, privacy and delivery policy; merchant in-app/web-push/opt-in WhatsApp notifications continue through existing infrastructure.
- Focused public-discovery tests pass (`15 passed`). PostgreSQL 18 role-separated rehearsal could not be run from this workstation because Docker, `psql`, and a local PostgreSQL service are unavailable; SQLite and static/Alembic checks must not be represented as PostgreSQL evidence.
- Physical acceptance remains outstanding. The controlled pilot still requires 3-5 consenting merchants, 6-10 explicitly approved public listings, and 8-10 independent external buyers. Production authorities, migration, runtime retention flag, deployment and rollback require release authorization. The original 220-item register remains an unresolved evidence gap.

## 2026-12-14 - Public buyer continuity bridge implemented locally

- The previously recorded guest-continuity gap is now repaired in the isolated recovery worktree, not in production. Existing `/marketplace/public-discovery` enquiries remain the source record; a new bounded guest bridge adds a hashed bearer token, 72-hour expiry, revocation on claim, text-only messages and IP/enquiry rate limiting. The raw token is delivered only in a browser URL fragment, not a query string or database field.
- Guest routes are `/marketplace/public-discovery/guest/{enquiry_id}` for read/send and `/marketplace/public-discovery/guest/{enquiry_id}/claim` for authenticated claim. The merchant route is `/marketplace/public-discovery/owner/enquiries/{enquiry_id}/messages`. A merchant reply is explicit communication consent; after claim, guest and merchant messages are copied into the existing `general_chat` `MarketplaceRequest` / `MarketplaceRequestResponse` tables and the guest token is revoked. Anonymous callers never receive access to DemandBox or Protected Sales APIs.
- Claim requires an authenticated GSN account with a verified phone matching the enquiry contact. Protected Sales remains downstream of the existing authenticated conversation and its existing permissions; no trade record is created by discovery, enquiry, reply or claim alone.
- Frontend routes `/discover`, `/guest-enquiry/{enquiry_id}#token=...`, `/login?next=...` and `/app/chat?chat_id=...` now form the browser continuity path. Shop Control now offers a bounded in-GSN merchant reply in addition to existing external phone/WhatsApp actions. The browser build passes; physical two-device acceptance is not yet performed.
- Migration `20261214_public_guest_continuity` is local candidate work after `20261214_asp01_sources`. It was executed by the SQLite test harness and the focused public-discovery suite passes (`13 passed`). It has not been applied to production, pushed, or deployed.
- Current approval decisions required before production release: accept the 72-hour guest-link lifetime; accept verified-phone matching as the claim control (or specify a different contact-verification provider); approve the retention/deletion schedule for expired guest rows/messages; approve the initial consenting merchant/listing pilot and its rate-limit/abuse thresholds. These are explicit operational decisions, not silently assumed production approvals.

## 2026-12-14 - Operational acceptance preparation after `2face105`

- Public General Demand and Route 3 are implemented through the existing `/discover` frontend and `/marketplace/public-discovery` backend. Search, explicitly published-offer projection, guest selected-offer enquiry, unmatched-demand routing to up to five eligible published shops, owner inbox notification and seller phone/WhatsApp reply actions are present.
- Production public discovery remains intentionally unavailable until both `GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED` and `GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED` are deliberately configured and authorised test data exists. The current Render configuration does not declare either flag; no production activation was performed.
- The hard gap remains guest-to-protected conversation continuity. A guest enquiry is saved and routed to the merchant, but GSN does not yet provide a public buyer response thread or an anonymous-to-authenticated claim/continuation route. The local Route 3 demo simulates that journey and is not production evidence. Implementing it would require an approved guest identity, token, retention, abuse, notification and account-claim contract; no replacement route was invented here.
- Invitation generation, `/start/join/{code}`, `/share/join/{code}` HTML preview, card preview and native/browser share helpers are implemented. Focused invitation, route-fallthrough, share and backend preview tests pass. Actual WhatsApp/social scraper presentation and two-device acceptance remain unverified.
- Current `main` contains the approved three-environment Shop/Spotlight/Vault presentation and horizontal navigation. Focused Shop Diary, Spotlight, Vault and production-build checks pass. The approximately 72% main-content allocation is not represented as an explicit source or automated contract, and no matching visual mockup is present beyond the reference-mockups README; it remains a physical visual-acceptance criterion rather than an invented CSS change.
- The local-only acceptance harness now pins to `2face105`, enables public discovery and shop privacy only inside its synthetic environment, seeds three accounts plus one published synthetic seller offer, and explicitly disables the social publication loop. It does not connect to production, providers, WhatsApp, payments or ASP publication.
- No production migration, account, flag, provider, external publication, commit, push or deployment was performed. The original 220-item register remains unavailable; the canonical register records that evidence gap separately.

## 2026-12-14 - Repository reconciliation after ASP-01 and protected-trade releases

- The authoritative release baseline is GitHub `main` at `2face105eaae2134c7863b662809e095eb664526` (`Release Shop Diary and protected trade updates`). The matching Render workflow `49281900463` succeeded for the exact SHA and recorded live frontend deploy `dep-dcftkql6e07s73e11b60` and API deploy `dep-dcftmprl550s73acl6bg`. This is deployment evidence, not physical-phone acceptance.
- ASP-01 is merged through PR #39 (`864e69be`), PR #40 (`9bac4f2b`) and the subsequent protected-trade releases. `20261214_asp01_sources` is the current migration head after `20261213_social_publication`; it separates migration ownership, runtime grants and owner-controlled marketplace-column preparation. No production migration was rerun during this reconciliation.
- The role-separated validation contract is merged and the focused current-main backend set passed (`15 passed` across ASP publication, protected-trade corrections and recorded inspections). A disposable PostgreSQL 18 role rehearsal was not independently rerun from this workstation, so that distinction remains explicit.
- PR #41 merged as `ccec3664`; despite the shorthand â€œbackend commitâ€, its direct changes expose Recorded Product Inspection in the frontend. PR #42 merged as `9ecefd41` and the current `DemandResponsePanel` preserves the recipient fallback order `target.recipientUserId`, active peer, selected participant, preferred recipient. The focused backend correction tests pass.
- Shop Diary horizontal navigation, three-page Shop/Spotlight/Vault presentation, Spotlight controls/completion, Vault visual language/access integrity and public-shop protected actions are present on current `main`; their structural audits and the clean-main frontend build pass. Physical artwork, route continuity and two-phone behavior remain unaccepted.
- ASP provider configuration and publication safeguards remain fail-closed: the publication loop is not enabled, automatic publication defaults to false, explicit user authorization and eligibility checks remain required, and no external post/read-back or genuine provider connection was evidenced. No social publication was enabled during this assignment.
- Tasks 14, 13 and 12 are merged and deployed through the existing release chain; their source audits pass where present. Physical acceptance remains outstanding.
- Repository search and Git history did not recover a separate original 220-item Master Reconciliation Register. The repository-declared canonical register remains `docs/GSN_PHILOSOPHY_AND_DECISION_REGISTER_CURRENT.md`; this entry records the limitation rather than creating a competing ledger.
- The primary worktree was intentionally not changed because it contains unrelated dirty work. This reconciliation used the clean recovery worktree at `2face105`; no commit, push or deployment was performed.

## 2026-12-14 - Vault and recorded-stream protected conversation review

- The requested Spotlight-style protected conversation behavior is already present for Vault: the exact opened Vault offer uses `Request to buy` or `Request quote`, preserves the signed-link continuation, revalidates the buyer-bound proof immediately before `Confirm request`, reuses the existing protected Demand Box request/thread, and attributes the request to `vault`.
- Recorded product streams are already restricted to the existing protected Demand Box conversation. The backend permits only the buyer and seller to request, submit, decide, play, or download an inspection recording; the frontend exposes the panel only inside that conversation. No public or duplicate stream/chat entry point was added.
- Renaming the approved Vault actions to a generic `Shop now` would hide the required priced/unpriced distinction and risk implying an immediate purchase, so the existing truthful labels and confirmation gate were preserved.
- Focused Vault integrity and private-vault visual-language audits passed. No deployment performed.

## 2026-12-14 - Spotlight Shop now protected conversation handoff
- Replaced the non-product/GSN House Spotlight `Contact advertiser` WhatsApp action with `Shop now`.
- The action validates the exact displayed Spotlight broadcast server-side, resolves its actual media author, creates an idempotent protected Demand Box request, adds the opening buyer message, notifies the owner, and opens the focused conversation.
- Linked product Spotlight purchase/request actions remain on their existing protected commercial paths; no agreement, payment, or Protected Trade Record is created merely by opening Shop now.
- No deployment performed.

## 2026-12-14 - Matched Spotlight and Vault to the cleaned Shop presentation
- Removed inherited neon outlines and pseudo-rings from Spotlight and Vault panels and their action controls.
- Preserved existing Spotlight media controls, commercial actions, Vault protection, request/copy actions, routes and permissions.
- No deployment performed.

## 2026-12-14 - Removed shared neon action outline from Shop Diary tabs
- Disabled the shared `data-gmfn-action-root` outline and pseudo-ring only for the Shop, Spotlight and Vault tabs.
- Removed the responsive active-tab shadow while preserving tab backgrounds, active state, swiping and direct navigation.
- No deployment performed.

## 2026-12-14 - Shop Diary horizontal environment navigation recovery

- Recovered the preserved uncommitted candidate from `codex/asp-release-candidate-20261213-r1`: the existing Public Shop now uses one shared Shop Diary environment selector for Shop, Spotlight, and Vault. Products & Services remains the default environment; the existing signboard stays outside the environment panels and therefore remains shared; direct tab selection, hash deep links, horizontal touch swipes, vertical-scroll stability, and no viewport overflow are covered.
- The implementation is presentation-only. Products, Spotlight commercial actions, Vault request/access behavior, owner controls, and protected Vault content remain mounted and are only hidden or shown by the selected environment. No backend route, schema, permission, payment, media, or publication engine changed.
- Focused validation passed: frontend TypeScript/Vite build (`373` transformed modules), horizontal navigation static audit, dedicated 390px phone smoke (`Shop -> Spotlight -> Vault`), Shop Diary Phase 1/2, Shop Assets slots, Public Shop Spotlight actions, Spotlight controls, Vault access integrity, Vault visual-language, and Vault Control button inventory. Generated phone capture was visually reviewed.
- Current remote `main` is `9ecefd413867838526fc1496490ebf1f0b39909d`; the latest verified Render deployment is still exact commit `9bac4f2bdc4be11a89579800caabecbbabc8b2f5`, frontend deploy `dep-dcfoi9c0916s73bpmk7g`, backend deploy `dep-dcfoln0m7kps73f4cfm0`, both live through workflow `49226217616`. This navigation candidate is not deployed yet.
- Pristine `origin/main` already has inherited failures in the broad Public Shop button, Universal Shop Hero, and Community/Shop action audits. The navigation adds no new functional failures; its intentional disclosure/display changes do not match three legacy static regex assertions. Those inherited findings remain separate and were not weakened.
- ASP-01 provider publication remains separate and disabled. No provider OAuth, external post, publication credential, or automatic publication setting was changed.

## 2026-12-13 - Recorded Product Inspection retention-domain decoupling

- Reproduced and corrected the remaining retention blocker in the existing scheduler. The scheduler now remains one worker, but it independently selects the existing Spotlight/marketplace cleanup path and the Recorded Product Inspection warning/deletion path. Inspection retention can therefore run with `GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED=true` while `GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP=0`; unrelated cleanup is not invoked in that mode.
- The reverse compatibility case remains covered: enabling the existing Spotlight flag with inspection disabled still invokes the original marketplace deletion retry and Spotlight com…252008 tokens truncated… database, feature flags, provider accounts, merge, push, deployment, or external publication was performed. Automatic publication remains disabled. External DemandBox visitor response/commercial participation remains read-only at the public preview boundary and must not be widened without a separate protected-flow decision.
## 2026-12-14 - Shop Diary three-page presentation correction

- Clarified the approved presentation: Shop, Spotlight, and Vault remain three separate selectable pages; they are not combined into one compressed surface. The correction is presentation-only and preserves the shared signboard, Products & Services default, commercial actions, Spotlight controls, and protected Vault.
- Compact phone presentation now uses a short shared signboard with GSN ID metadata, secondary actions behind `More`/`Connect` disclosures, a single selected page surface, and a bottom Shop / Spotlight / Vault selector with shared iconography. Environment hash entry no longer scrolls past the shared signboard; product deep links retain their existing reveal behavior.
- Reused the existing build, visual fixture, Playwright smoke harness, and node_modules junction. No new dependency installation or parallel navigation system was introduced.
- Validation in the isolated recovery worktree: frontend production build passed; horizontal navigation smoke passed with direct hash entry, signboard visibility, page isolation, swipe navigation, vertical-scroll stability, and no horizontal overflow; horizontal navigation audit passed; `git diff --check` passed.
- Generated Shop, Spotlight, and Vault captures are under `frontend/screenshots/`. The local Spotlight fixture does not provide a valid live media asset, so the capture validates layout and fallback behavior only; physical/live Spotlight artwork remains unverified.
- This presentation correction is isolated and not yet deployed. ASP-01 provider authorisation/publication remains separate and automatic publication remains disabled.

## 2026-12-14 - Bank Details attachment isolation and ASP-01 release gate

- Corrected the protected-trade Bank Details attachment in the isolated recovery worktree. It now opens as an independent compact GSN Bank Details card rather than the general attachment/action tray, so Invoice, Agreement, Loans, and Support content remain separate services and are not rendered in this attachment surface.
- Reused `/app/payout-details`, `/withdrawal-destinations/me`, and the existing protected-trade payment-reference/snapshot flow. Existing saved account details are used without re-entry; Send Bank Details and Edit Bank Details are available before transmission; the edit action returns to the authoritative payout-details page. Country, routing number, IBAN, and SWIFT/BIC are preserved through the existing destination note compatibility path, and historical transaction snapshots remain immutable.
- Preserved accepted-agreement gating, seller/buyer roles, private delivery, copy actions, non-custodial behavior, Vault protection, and the existing Shop Diary release. No second banking store or payment engine was introduced.
- Validation for this batch: frontend production build passed; focused backend withdrawal/protected-trade/ASP-01 tests passed (`21 passed`); targeted backend compile passed; `git diff --check` passed. Direct Node audit/lint execution remains blocked by the Windows sandbox `EPERM` realpath restriction, not by a reported source failure.
- ASP-01 implementation remains present and structurally validated: OAuth/token protection, Facebook Page and LinkedIn Organization paths, per-destination attempts, idempotency, readback, schedules, pause/revoke, and default-disabled automation are reused. No genuine provider connection, post ID, permalink, independent confirmation, or production automation enablement has been established.
- GitHub authentication is not currently usable despite the earlier reported authorization: `gh auth status` reports the stored token invalid, refresh requires browser device approval, and secret access returns HTTP 401. Therefore this batch has not been pushed, merged, dispatched to Render, or externally published. The deployed Shop Diary presentation remains the previously verified frontend release at `1764c58`; this Bank Details correction is not deployed.

## 2026-12-14 - Local Shop Diary owner overflow presentation correction

- Moved owner-only `Shop analytics`, `Edit shop`, and `Shop settings` controls out of the public Shop Diary signboard action row and into a compact three-dot overflow menu. Visitors retain the customer-facing shop surface without those controls; the owner menu is rendered only when the signed-in identity owns the shop.
- Preserved the existing analytics and edit destinations. Preserved the existing `showShopPublic` visibility setting and API update path by moving its toggle into the owner-only `Shop settings` menu action rather than deleting or duplicating the setting.
- Corrected the signboard layout so the GSN mark and brand label remain grouped while the owner menu is aligned independently. No Shop, Spotlight, Vault, commercial, or protected-content behavior was rebuilt.
- Local validation: frontend production build passed twice; local/LAN preview route returned HTTP 200; `git diff --check` passed. The existing source-inventory audit still reports expected baseline mismatches because it encodes the previous owner-control placement and must be re-baselined only after visual acceptance.
- This correction remains uncommitted, unpushed, unmerged, and undeployed by explicit instruction. Local preview routes: `http://localhost:5173/shop/GMFN-U-63655DE6` and `http://192.168.1.11:5173/shop/GMFN-U-63655DE6`.

## 2026-12-14 - Local preview data parity correction

- The laptop and Render appeared different because the local Vite preview was sending browser requests directly to `https://gmfn-api.onrender.com`; the API correctly rejected the local origin through CORS, so the laptop was rendering the disconnected/fallback state rather than the live shop record.
- Added the minimal development-only `GSN_VITE_DEV_PROXY_TARGET` override in `frontend/vite.config.ts`. The default remains the existing local backend `http://127.0.0.1:8012`; the override lets the local Vite proxy target the read-only Render API while the browser calls same-origin `/api`.
- Restarted the local preview with the override and verified a 390px phone viewport renders `GMFN-U-63655DE6`, the shop name, Products & Services, Spotlight, and Vault with no browser console errors. This changes local development transport only and does not deploy or alter Render.

## 2026-12-14 - Billboard identity presentation correction

- Removed the visible legacy Public Shop identity strip that showed `Homeland` / `Marketplace` and a separate GSN ID card. The old markup remains non-rendering for compatibility with the existing layout contract; it has zero layout bounds and is not available to visitors.
- The authoritative GSN ID now appears on the blue Billboard hero for both compact phone and wider laptop layouts. The hero no longer presents the unrelated Homeland/community metadata in that identity line.
- Local 390px DOM acceptance confirms `GSN ID: GMFN-U-63655DE6` is visible on the Billboard, the legacy identity grid is `display: none`, no visible Homeland identity row remains, and there are no browser console errors. Final frontend build passed.
- No commit, push, merge, Render deployment, or production data change was performed.
## 2026-12-14 - Billboard owner menu and visitor actions

- Updated the local Shop Diary Billboard to keep the shared GSN hero and GSN ID while removing the visible legacy identity/category presentation from the public surface.
- Replaced the yellow `General merchandise` pill with the existing transparent `shop-storefront` 3D icon.
- The Billboard overflow menu now exposes owner actions in the requested order: `Shop analytics`, `Follow shop`, `Edit shop`, and `Shop settings`; visitors receive `Follow shop` without owner-only controls.
- Kept visitor actions visible outside the menu: `Share`, `Copy link`, `Verify`, and `WhatsApp`. Existing handlers, Vault protection, and commercial routes remain reused.
- Local 390px phone check passed with live shop data, GSN ID, visible visitor action row, no legacy `General merchandise`/`Homeland` text, hidden disclosure summary, and no browser errors.
- `npm.cmd run build` passed. Changes remain local in the isolated recovery worktree; no commit, push, merge, Render deployment, or external publication was performed.
## 2026-12-14 - Compact Billboard Connect control

- Replaced the four visible Billboard actions with one compact, right-aligned `Connect` button.
- The existing `Share`, `Copy link`, `Verify`, and `WhatsApp` handlers remain inside the Connect panel and open only after the visitor selects Connect.
- Kept the GSN logo and Billboard GSN ID; removed the small storefront/category icon from the Billboard as requested.
- Local-only change; no deployment or external publication.
## 2026-12-14 - Billboard clarity and interior crop

- Removed the explicit 16px blur from the approved Billboard poster fallback and applied a restrained contrast/saturation lift to the poster/video layers.
- Shifted the approved entrance artwork toward the upper signage/interior area so the compact hero reads less like a door/frontage view.
- The repository has no approved interior-shop artwork beyond the existing entrance poster/video; an exact interior replacement still requires a new approved image asset.
- TypeScript validation and `git diff --check` passed after the correction. No deployment was performed.
## 2026-12-14 - Poster-only local clarity pass

- The local Billboard now holds the approved still poster over the moving MP4 so the soft video frame cannot make the shop surface look cloudy during review.
- The MP4 remains preserved and can be restored when a genuinely sharp interior-shop asset is approved.
- The current repository artwork is still an entrance image; this improves clarity but does not create the exact no-door interior reference.
- TypeScript validation passed. No deployment was performed.
## 2026-12-14 - Transparent Billboard identity overlay

- Removed the dark background band behind the community name and GSN ID on the Billboard.
- Reduced the remaining hero bottom shading so the shop artwork remains visible and less clouded behind the identity text.
- TypeScript and diff validation passed. No deployment was performed.
## 2026-12-14 - Simplified Shop Diary tab rings

- Reduced the neon treatment around Shop, Spotlight, and Vault navigation buttons to one ring per button.
- Disabled the shared action pseudo-rings only for this tab group; navigation, active state, and swipe behavior are unchanged.
- No deployment was performed.
## 2026-12-14 - Removed Shop Diary tab rings

- Removed the neon borders and glow shadows from the Shop, Spotlight, and Vault navigation buttons.
- Removed the surrounding neon border/shadow from their navigation container.
- Preserved tab selection, labels, spacing, swipe behavior, and navigation.
- No deployment was performed.
## 2026-12-14 - Removed responsive tab container ring

- Removed the remaining mobile responsive border and shadow around the Shop Diary tab container.
- Shop, Spotlight, and Vault now have no neon rings in either desktop or compact layouts.
- No deployment was performed.

## 2026-12-14 - Local Public Shop Vault standard screen

- Replaced the public Shop Diary Vault presentation with the supplied standard screen direction: a clean light Vault panel, existing 3D safe visual, `Private Vault` identity, controlled-access explanation, one clear `Open Vault` action, secondary `Copy access request`, and compact `Secure`, `Organised`, and `Traceable` trust tiles.
- Reused the existing public owner-invitation/copy handlers and preserved the separate owner `Open Vault Control` shortcut. The public `Open Vault` action still requests an owner-issued private invitation; it does not expose Vault content or bypass the protected private access flow.
- Updated the Public Shop Vault screen specification and its focused visual-language audit. Vault Control's existing everyday-item management workflow remains unchanged.
- Validation passed in the isolated worktree: Vault access-integrity audit, Private Vault visual-language audit, targeted backend compilation, frontend TypeScript/Vite production build, and `git diff --check`.
- No commit, push, merge, Render deployment, or external publication was performed. Local preview remains `http://localhost:5173/shop/GMFN-U-63655DE6`.

## 2026-12-15 - Public Commercial Continuity controlled-release candidate

- Candidate branch `codex/public-commercial-continuity-ci-20261215` contains the approved continuity implementation from `326db409`; the follow-up guard commit is `be7a15a35981e33ea22c41bab5a0762746d88c96`.
- The Render deployment workflow now fails closed unless dispatched from `refs/heads/main`; Render read-only status confirmed the frontend and API services target `main` with auto-deploy disabled.
- Exact candidate frontend dependency installation and `npm run build` passed in the isolated worktree. GitHub repository preflight passed for the guard commit.
- The production `public.alembic_version` remains unverified because the existing authorised Render status channel exposes service/deploy metadata only. No production migration, deployment, permission change, retention activation, or external publication occurred.
- Founder/operator action required before release: use the authorised Render PostgreSQL console or secure administrative session, execute `SELECT version_num FROM public.alembic_version;`, and return only the revision string. Do not share connection strings or credentials.

## 2026-12-15 - Production revision evidence and controlled deployment approval package

- Direct authorised production SQL evidence confirms `public.alembic_version = 20261214_asp01_sources` on the active `gmfn-postgres` database. This is production database evidence, not an inference from Render deployment metadata.
- The exact pending candidate migrations are `20261214_public_guest_continuity` followed by `20261214_public_guest_notifications`; the candidate chain is additive and the PostgreSQL 18 role-separated rehearsal already passed.
- Final candidate for founder approval is `d5c8293ab053fa3545c70b89f56789abea0213fb`. Its production deploy workflow is fail-closed to `refs/heads/main`; no merge, migration, deployment, permission change, retention activation, or external publication has occurred.
- The existing protected Render recovery workflow remains the required backup gate. It can create a 7-day logical export, verify PITR availability, create a protected recovery database, verify critical identity/community tables, clear external access, and suspend the recovery database. It was not dispatched in this cycle, so fresh export/PITR evidence remains a pre-deployment condition.
- Controlled pilot configuration requires real provider-backed phone verification, existing Web Push VAPID configuration, discovery and privacy authorities enabled together, pilot restriction enabled, explicit 3-5 consenting merchant IDs and 6-10 approved listing IDs, while guest retention and external social publication remain disabled.

## 2026-12-15 - Controlled release security and recovery gate closed

- Founder confirmed that the previously exposed Render API deploy hook was regenerated and that the replacement was stored in the existing GitHub Actions secret `RENDER_API_DEPLOY_HOOK_URL`. No credential value is recorded or reproduced. The ordinary repository variable remains absent.
- Protected recovery workflow `49482383530` completed successfully: export `dpg-d7h15li8qa3s73crpcr0-a/2026-12-15T06:48Z`, PITR recovery database `dpg-dcge5stbedkc73b42umg-a`, external access cleared before validation, all required identity/community tables present, and recovery database suspension completed.
- Read-only production checks returned HTTP 200 for the existing frontend and API. Production remains on `2face105eaae2134c7863b662809e095eb664526` until the verified candidate is promoted.

## 2026-12-15 - Controlled deployment migration gate evidence

- Main was fast-forwarded to `05825c28dc78ea4551513467b97636ba602ace84` after the security, recovery, PostgreSQL 18 rehearsal, full backend CI, and candidate preflight gates passed. The frontend deployment for that exact commit is live as `dep-dcgebejncjis738ir680`.
- The first API deployment attempt failed closed because production lacked `GSN_MIGRATION_EXPECTED_HEAD`; the existing preflight therefore rejected the candidate head. The missing non-secret configuration was saved as `20261214_public_guest_notifications` without triggering an out-of-band deploy.
- The retried existing deployment mechanism then reached the migration and failed safely before completion: `gsn_migrator` is not the owner of `marketplace_public_discovery_enquiries`; production ownership is `gmfn`. The Alembic transaction rolled back completely: production remains at `20261214_asp01_sources`, continuity columns are absent, and the guest-message table is absent.
- Read-only production grants show `gsn_migrator` has the intended reference grants but not table ownership. No production ownership or permission change was made. Founder decision required: approve an existing owner-mediated migration route or explicitly approve the minimum ownership/role correction; neither may be silently assumed.

## 2026-12-15 - Public guest migration ownership reconciliation

- Production ownership evidence identified the complete affected object set: the existing `marketplace_public_discovery_enquiries` table is owned by `gmfn` and is altered by `20261214_public_guest_continuity`; that migration also creates `marketplace_public_discovery_guest_messages` and its indexes/sequence; `20261214_public_guest_notifications` creates `public_guest_web_push_subscriptions` and its indexes/sequence. The two new tables did not exist because the failed deployment transaction rolled back.
- Production role evidence showed `gsn_migrator` is non-superuser, non-inheriting, can `SET ROLE gsn_taxonomy_owner`, cannot `SET ROLE gmfn`, and has only the existing parent-table `REFERENCES` grants. `gmfn` remains the owner of the existing enquiry and application parent tables. This explains why the prior rehearsal passed: it did not re-own the existing enquiry table as `gmfn` before running the pending migrations.
- The candidate now reuses the established ASP-01 owner-mediated path. PostgreSQL owner-required changes to the existing enquiry table and creation of both new guest tables run through the runtime `DATABASE_URL` owner session after database, TLS, PostgreSQL 18, session identity and ownership checks. This avoids elevating `gsn_migrator` and avoids leaving a cross-transaction temporary grant behind. New guest tables therefore follow the existing `gmfn` application-ownership model and retain the existing application CRUD/sequence grants.
- The controlled migration preflight now fails closed when the existing enquiry table is not owned by the configured application owner. The focused role rehearsal now sets that table to `gmfn`, verifies the new ownership shape, verifies temporary migrator references are removed, and preserves runtime identity/record checks.
- Local evidence after the correction: migration execution-path tests `9 passed`; affected commerce/public-discovery tests `21 passed` with a workspace-local pytest temp root; targeted Python compilation and `git diff --check` passed. The local Node repository preflight remains blocked by the known Windows sandbox `EPERM` path-resolution issue; authoritative CI remains required. No production ownership, permissions, migration, deployment, retention activation, public discovery activation or external publication was performed.

