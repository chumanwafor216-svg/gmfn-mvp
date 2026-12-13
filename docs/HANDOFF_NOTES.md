## 2026-12-13 - Recorded Product Inspection retention-domain decoupling

- Reproduced and corrected the remaining retention blocker in the existing scheduler. The scheduler now remains one worker, but it independently selects the existing Spotlight/marketplace cleanup path and the Recorded Product Inspection warning/deletion path. Inspection retention can therefore run with `GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED=true` while `GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP=0`; unrelated cleanup is not invoked in that mode.
- The reverse compatibility case remains covered: enabling the existing Spotlight flag with inspection disabled still invokes the original marketplace deletion retry and Spotlight compaction path, without inspection cleanup. No worker, paid service, infrastructure dependency, or parallel retention engine was introduced.
- Focused validation after the correction: retention isolation, Recorded Product Inspection, and migration execution-path tests passed (`13 passed`). The existing seven-day retention, 24-hour expiry notification, participant-only access, deletion evidence, preservation holds, and intentionally prohibited migration downgrade remain unchanged.
- GitHub authentication remains unavailable in the Codex execution context. `gh auth status` reports the existing account token invalid, Git HTTPS reports `SEC_E_NO_CREDENTIALS`, and the supported browser login attempt remained interactive and did not complete. No credentials were exposed or replaced. The candidate is not yet published and has no exact-SHA CI.
- No production role, secret, database, environment flag, migration, merge, deployment, recovery resource, or readiness flag was changed.
- Production authority procedure is prepared but deliberately unexecuted. In an approved Render administrative session, first verify `gmfn` database ownership, `public` schema owner, `alembic_version` owner, and existing grants. Then create `gsn_taxonomy_owner` as `NOLOGIN NOINHERIT`; create `gsn_migrator`, `gsn_runtime`, and `gsn_taxonomy_authority` as `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT`; grant `CONNECT` to the three login roles; grant `gsn_taxonomy_owner` to `gsn_migrator` with `SET TRUE`, `INHERIT FALSE`, and `ADMIN FALSE`; grant `CREATE,TEMPORARY` on database `gmfn` to `gsn_migrator`; grant `CREATE` on database `gmfn` to `gsn_taxonomy_owner`; grant `USAGE,CREATE` on `public` to `gsn_migrator`; and grant only `USAGE` on the authority schema to runtime/authority roles. Existing `gmfn` application access remains unchanged and is not replaced. Any ownership transfer required by the existing taxonomy migration must be separately verified against current owners before execution; it is not assumed by this inspection release.
- Store a newly generated migrator connection string only as the Render secret `GSN_MIGRATION_DATABASE_URL`; never place it in GitHub, chat, logs, or the application `DATABASE_URL`. Verify the connection as `current_user=gsn_migrator`, verify `pg_has_role(current_user, 'gsn_taxonomy_owner', 'SET')`, run only the sole inspection migration, then verify `alembic_version` and new-object ownership/grants. Keep `gsn_runtime` unused for this release because the existing `gmfn` application identity has not been proven interchangeable.
- The existing protected recovery workflow remains the required recovery gate: dispatch `Render Status` with `mode=recovery` and `confirmation=CREATE_PRODUCTION_EXPORT`. Its documented evidence must include a completed export id/timestamp, PITR `AVAILABLE` and restore timestamp, protected recovery resource id, critical-table verification, no downloaded production data, and final suspension with an empty external IP allow-list.

## 2026-12-13 - Recorded Product Inspection migration execution-path correction

- The production read-only preflight confirmed Render backend `srv-d7h2c8ugvqtc73eshtd0` and frontend `srv-d7h4oe9f9bms739lhh9g` are live at production commit `08db289d0f8218d0d4c1072e57a45cb99ba8df6a`. Production PostgreSQL `dpg-d7h15li8qa3s73crpcr0-a` is PostgreSQL 18, database `gmfn`, current Alembic revision `20261212_message_response_reactions`, and the Recorded Product Inspection tables are absent. The database size was 63,600,319 bytes against the configured 15 GB disk; Render MCP did not expose actual disk-free utilisation.
- The production role query found only the elevated `gmfn` login: `CREATEDB` and `CREATEROLE` remain present, while `gsn_migrator`, `gsn_taxonomy_owner`, `gsn_taxonomy_authority`, and `gsn_runtime` are absent. The current `render.yaml` pre-deploy command was `alembic upgrade head` and Alembic read only `DATABASE_URL`, so the restricted migration architecture was not actually selected.
- The focused correction adds `GSN_MIGRATION_DATABASE_URL` and an explicit `GSN_MIGRATION_REQUIRED=1` pre-deploy mode. Missing migration credentials or an ambiguous migration-secret configuration now fail closed; ordinary runtime and local Alembic use retain `DATABASE_URL`. The application runtime `DATABASE_URL` is not replaced. This is a configuration/execution-path correction only; it does not create production roles or change production secrets.
- The corrected execution path passed five targeted tests, the Recorded Product Inspection suite passed `6`, Alembic reports the sole local head `20261212_recorded_product_inspection`, repository preflight passed, and `git diff --check` passed. The candidate-local test process required approved elevated execution because the isolated `C:\tmp` worktree does not permit Python to create its disposable SQLite file under the default sandbox.
- Retention coupling remains a production blocker: enabling the existing `GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP` invokes marketplace media deletion retries and expired Spotlight compaction before Recorded Product Inspection warning/deletion. The code does not prove that unrelated existing media is untouched; the blueprint therefore keeps the loop disabled. No production environment, role, credential, database, migration, merge, deployment, or readiness flag was changed.
- Fresh logical export/PITR creation was not dispatched because the authenticated Windows Git transport is unavailable in the Codex context (`SEC_E_NO_CREDENTIALS`) and the read-only GitHub integration does not expose workflow dispatch or branch-protection administration. Candidate `d7bd8020bafdf97aca7c5675e635ac6541b3f5ad` is not present on GitHub and therefore has no candidate CI yet.

## 2026-12-13 - Recorded Product Inspection release preparation correction

- Continued from validated isolated candidate `61d91183785ba5966b428996eb01cfea317e272c`; the inherited mobile-composer assertion remains preserved and independently reproduced on authoritative baseline `08db289d0f8218d0d4c1072e57a45cb99ba8df6a`. It is an existing application/test-contract defect, not an inspection regression, and remains on the physical acceptance checklist.
- Verified the pilot limits in the implementation: browser `MediaRecorder` capture only, 60-second hard maximum, 25 MB maximum, participant-only protected playback/download, SHA-256 evidence, 7-day retention when `GMFN_RECORDED_INSPECTION_RETENTION_DAYS=7`, and non-destructive row/hash/event retention after media deletion. The UI now states that approximately 30 seconds is recommended while preserving the 60-second stop.
- Closed the missing 24-hour warning requirement through the existing retention worker. `notify_expiring_recorded_inspections` sends one idempotent participant notification within the final 24-hour window, records `expiry_notice_sent`, uses the existing `protected_sales_inspection` action route and dispatch channels, and does not include media content. Physical deletion remains separate and records `access_expired`, `deletion_confirmed`, or retryable `deletion_failed`; preservation holds remain excluded.
- Validation after this correction: inspection suite `6 passed`; adjacent DemandBox/protected-trade/reaction suites `24 passed`; frontend `tsc -b && vite build` passed (`371 modules`); candidate-local temporary junction was removed and no dependency installation was performed. Available C: capacity after validation was approximately `3.933 GiB`, above the mandatory `2 GiB` reserve.
- Release configuration is prepared but not applied: after the additive migration and fresh recovery checkpoint are approved, set backend `GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED=true`, `GMFN_RECORDED_INSPECTION_RETENTION_DAYS=7`, and `GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP=true`; set frontend `VITE_RECORDED_PRODUCT_INSPECTION_ENABLED=true`. The repository Render blueprint currently keeps `GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP=0`, so enabling the feature without an explicit approved retention-loop change would leave deletion unserved; no production configuration was changed.
- Production storage capacity, current Alembic revision, production role/grants, fresh export/PITR retrievability, and the exact protected rollback reference remain Render/operator evidence, not locally verified facts. The migration is additive and its downgrade remains intentionally prohibited; release rollback must be application-first, preserving the inspection tables and evidence. No merge, migration, deployment, credential/role change, resource resumption, or readiness activation occurred.
- Required founder release decisions remain: approve the exact environment values and retention-loop activation; confirm live storage headroom and fresh logical-export/PITR evidence; confirm the migration-only identity can apply the sole inspection revision without unrelated migrations; approve protected merge/deploy; then complete two-phone acceptance of request, recording, participant-only review/download, accept/reject/repeat, expiry warning, and composer behaviour.

## 2026-12-12 - Task 13 conversation and attachment reliability candidate

- Isolated candidate is based on authoritative `main` at `b41a0b108d007b2586c36ad2dfccf6b81299ac5f`; the primary dirty worktree was not modified. The existing shared `DemandResponsePanel` remains the General Chat and DemandBox message surface, and the existing backend response/media routes remain the source of truth.
- Root-cause evidence: the backend already returns the complete authorised response history in deterministic `created_at, id` order and associates media by `response_id`; a new regression proves three ordered messages, two attachments on one response, per-message photo consent, and participant access boundaries. The frontend defect was overlapping initial/silent refreshes and request changes allowing stale responses to overwrite the active conversation. Protected media had no cache bypass or retry path. Mixed portrait/initial rendering is also an intentional per-message `show_sender_photo` privacy outcome, not evidence that the backend exposed or lost identity data.
- Scoped correction: `DemandResponsePanel` now discards stale/unmounted loads and clears prior rows when changing request; protected media uses `cache: "no-store"` and exposes a truthful retry after failure. Existing copy, download, voice, invoice, ID Card, transaction, receipts, access-control and photo-consent behavior remain unchanged.
- Validation: focused backend suites passed (`23 passed`); Task 13 conversation reliability audit passed (`10 checks`); frontend `tsc -b && vite build` passed (`370 modules`); repository preflight and `git diff --check` passed. Existing General Chat focused audit failures (composer keyboard contract, focused floating controls, focused launcher) and broader DemandBox package-contract failures remain separately recorded inherited findings; they were not weakened or silently dismissed.
- Physical acceptance remains separate: two authorised phones must verify General Chat and DemandBox history after refresh/navigation/reconnection, attachment retry/display, consented portrait versus initial fallback, and privacy/access boundaries. No deployment, merge, database migration, or Public Demand change is included in this candidate.

## 2026-12-11 - Marketplace member-to-shop association recovery (PR #22 deployed)

- The previous limit-50 directory change alone was insufficient: MarketplacePage joined a capped /marketplace/shops/directory response to a separately capped member list, so a legitimate member could lose the Shop button when the shop was beyond the directory page.
- The existing authoritative relationship is MarketplaceShop.owner_user_id, unique per GSN identity. The existing /clans/{clan_id}/members response now carries a privacy-safe active-shop summary for each returned active community member using one community-scoped database join; no endpoint, service, or network request was added.
- Marketplace member loading now uses the existing member endpoint without the former frontend limit of 50. Directory pagination remains independent for browsing and counts; Shop actions use the member-associated summary first, then retain the existing directory fallback. Inactive/historical shops and members without shops do not receive a Shop button.
- Focused fixture coverage now deliberately caps the mock directory at six while retaining eligible member shops at positions seven and fifty-one. It verifies one active-status label, exact /shop/{GSN-ID}?clan_id=... destinations, focused member selection, confirmation handoffs, and no horizontal overflow.
- Validation: tests/test_clan_members.py -k list_clan_members passed (3 passed); Marketplace directory and privacy regressions passed (10 passed); frontend production build passed (tsc -b && vite build, 370 modules); node --check passed; Marketplace phone smoke passed. The source-shape audit:marketplace-community-member-row remains red on retired strings/selectors and is recorded as an obsolete implementation-shape audit, not treated as a functional pass.
- Protected PR #22 merged as d116a5dde2047427233fb5870d2b37d25ecf88a4 from candidate 96a30dabe39b1da41654c7b6ab1d565d892b0875. Render workflow 48905613642 deployed frontend dep-dce990d9el5s739tv210 and API dep-dce99td9el5s739u2jjg; both reached live and the workflow verified the API identity contracts. Frontend/API public checks returned 200, with API health reporting dev_mode false. Physical acceptance was not performed. Princess Joy, Web Push/WhatsApp activation, AI/media/voice enhancement, Mentor, paid-shop entitlement, and unrelated historical candidates remain outstanding.
## 2026-12-11 - Marketplace member Shop visibility and row-density correction

- PR #20 and PR #21 remain implemented and deployed; physical phone and WhatsApp acceptance are still outstanding. Their approved invitation artwork, canonical preview gateway, conversation visual recovery, Shop Diary sharing and existing communication controls remain preserved.
- The current isolated candidate is local only and has not been committed, pushed or deployed. It fixes an evidenced Marketplace defect without adding an endpoint: the parent Marketplace page now requests up to 50 existing community Shop-directory rows, matching the existing 50-member roster, so members beyond the former first-six response can retain their existing canonical Shop action.
- The compact member roster now renders one membership-status label instead of duplicating it, keeps 40px action hit targets, and reduces row padding/minimum height from 56px to 52px. A hydration guard prevents persisted section state from closing a Marketplace lane opened by the member.
- Validation: isolated frontend TypeScript/Vite build passed (370 modules), git diff --check passed, existing communication reliability tests passed (3 General Chat notification tests and 34 DemandBox/notification/Web Push/WhatsApp tests), media-quality gate passed, and GSN Mentor phone smoke passed.
- The existing Marketplace phone smoke remains red before its member-row assertion on both the unmodified main baseline and this candidate; the inherited focused-member-row/audit contracts remain untouched and are not reported as passing. The focused member Shop result therefore remains unverified in rendered runtime pending that inherited fixture/route failure being corrected separately.
- Princess Joy remains open: no authorized identifier or incident timestamp was supplied, so no member or private record was guessed. Minimum safe correlation input remains an authorized GSN ID or exact incident timestamp plus the affected route/account context.
- Existing AI providers are bounded by the current provider adapters, feature gates and allowances; no new provider or expenditure was activated. Existing media normalization/quality infrastructure is reusable and audited, while professional voice enhancement remains unimplemented beyond recording/storage/playback. Mentor registry version remains 2026-12-08.1; no member-facing Mentor change was necessary for this batch.
- Additional paid-shop entitlement remains outstanding because no authorized entitlement/payment contract or tariff exists. Current canonical-shop creation/reactivation behavior and existing shops remain unchanged. Community Home slow-network/physical one-touch acceptance, Web Push two-account proof, and installed-PWA freshness remain outstanding.
## 2026-12-11 - Continuing production recovery after PR #18 and PR #19

### Scoped candidate (PR #20 deployed; physical acceptance outstanding)
- PR #20 was merged through the protected process as merge commit `76d89f10567fb439d658b29ca43a9410976949b5`. GitHub Actions `Trigger Render Deploy` run `48895820571` deployed the exact frontend commit through Render deploy `dep-dce86oss728c7391ao50`; the workflow verified the public build marker and shell cache policy. The candidate is frontend-only; backend deployment was explicitly skipped (`Backend deploy needed: false`).
- Production evidence is limited to the protected deployment workflow, static build-marker verification and live shell/cache checks. Authenticated conversation behaviour, physical WhatsApp recipient acceptance and physical phone acceptance remain separate outstanding requirements.
- Baseline is protected `origin/main` at `6498fca3c19da0e24a0cc9ff7767e0490d895975`. The primary dirty worktree remains untouched. This candidate contains only targeted frontend recovery edits plus this register update; no backend, schema, notification, payment or PWA infrastructure changes are included.
- Conversation integrity: deployed PR #18 reduced fixed focused chrome from `168px` to `98px`, a measured `70px` budget increase. The prior short fixture still measured a `126px` message thread before and after, so that fixture does not prove more long-thread messages are visible; physical and long-thread acceptance remain required. Compact header, composer, watermark, distinct presentation, attachments, voice and Protected Sales paths are preserved.
- Corrected visible encoding defects in the shared conversation and DemandBox surfaces, including the emoji trigger, separators, arrows, presence marker, menu labels and payment/Trade Record text. Targeted UTF-8 scanning now reports no known mojibake markers in these two surfaces.
- Fixed-layer obstruction boundary: existing Personal Assistant and General Chat launchers remain available elsewhere but are suppressed on DemandBox and Community Home surfaces, in addition to focused General Chat. This reuses the existing launchers and persisted-position logic; it does not remove the underlying assistant or chat functionality. Community Home phone smoke passed, but physical one-touch acceptance and slower-network verification remain outstanding.
- Shop Diary sharing now reuses the existing branded Shop poster preparation and `SocialTagShareButton` native-file path. The caption carries merchant identification, canonical Open Shop destination and exact live-update destination; no new sharing engine was introduced. The whole-shop Gallery share path was preserved.

### Existing architecture dispositions
- Spotlight audio boundary is already satisfied in current main: Live Spotlight renders the current Shop Update/GSN-managed voice only; individual product voice players remain under Products & Services. Existing Spotlight playback reliability policy tests pass. No audio code was changed in this candidate.
- Shop entitlement: the current backend creation path already returns or updates one canonical active shop per owner and reactivates an existing dormant owner shop. Additional paid-shop entitlement is not connected to an authorised commercial entitlement/payment contract; no tariff was invented and no historical shop data was restricted.
- Private conversation routing remains the existing shared Marketplace request/response infrastructure with `conversation_kind=general_chat`; backend route/deep-link compatibility is preserved. The broad focused-chat Trade Record context remains a compatibility item for product-owner acceptance, not silently reclassified as fixed. Princess Joy incident remains open.
- Direct-link behavior is now explicit: a known participant path retains the existing preferred-recipient routing; a generic `demand_id&focus=conversation` link cannot safely select one of multiple private participants, so the focused DemandBox now reuses the existing participant-thread selector and explains the next action. No private thread is exposed before selection.

### Validation and known failures
- Frontend `tsc -b && vite build` passes on the isolated candidate. Shop Diary Phase 1 and Phase 2 audits, Community Home phone-button audit, mobile tap-stability audit, and Spotlight playback reliability policy tests pass.
- Focused General Chat rendered-runtime validation passed in a populated fixture: the focused shell, visible watermark, two messages, keyboard-safe composer, attachment/voice/emoji controls, `resize: none`, hidden textarea overflow and launcher suppression all rendered correctly. The remaining `audit-general-chat-focused.mjs` failures are obsolete source-shape assumptions: it requires sticky composer positioning and the former exact launcher JSX, while the current page-scroll and route-wide suppression behavior is intentionally different. The audit was not weakened or rewritten.
- Focused DemandBox direct-link validation passed after the scoped selector fix: one exact request opened; two private participant choices were shown; the user-facing picker said `Choose a conversation above to open it.`; selecting a thread restored the message list and composer with equal thread/outer scroll heights (`294px`). The preserved smoke assertion at `frontend/tools/smoke-demand-box-simple-phone.mjs:1036` is obsolete because direct conversation mode intentionally omits the queue; the smoke source was not weakened or rewritten.
- Targeted Live Spotlight runtime validation passed after observing the rendered DOM: the current Spotlight contained one GSN-managed Shop Update voice player and zero individual product voice players; product voice remains outside under Products & Services. The full inherited visual smoke still has unrelated hero-frame and popover-state failures, so this does not claim the broader visual suite is green.
- Targeted Shop Diary runtime validation passed: the chooser rendered the `WhatsApp link` and `Share shop picture` paths; the actual WhatsApp payload contained merchant `Diary Kitchen`, canonical `/share/shop-update/704`, and `gsn_share=share_shop_update`. The branded poster/native-file path remains source-backed; physical WhatsApp recipient acceptance is separate.
- Vite/Playwright required elevated execution because sandboxed child-process spawn returned `EPERM`. Community Home smoke passed under approved execution. Physical phone acceptance is not claimed.

### Historical and access reconciliation
- Read-only inventory: `122` local branches, `107` distinct local branch tips (duplicate tips are retained for semantic disposition), `8` ahead-of-upstream branches, `75` worktree records, and one preserved 36-file stash. Existing records of `40` no-upstream branches and `11` remote non-main tips ahead of origin/main remain obligations; no candidate was deleted, reset or staged.
- Default Git access still inherits `HTTP_PROXY/HTTPS_PROXY/ALL_PROXY=http://127.0.0.1:9`, which causes remote connection failure. Clearing those variables only for an approved fetch in the clean clone reaches GitHub and confirms `origin/main=6498fca3c19da0e24a0cc9ff7767e0490d895975`; global proxy configuration was not changed. The primary `.git/FETCH_HEAD` also has restrictive deny ACEs, so no permission change was attempted.
- Outstanding obligations preserved: semantic historical deduplication/disposition, stale direct-link smoke assertion reconciliation, Community Home physical acceptance, floating-control and private-routing acceptance, Princess Joy correlation and customer confirmation, stale PWA/device freshness, shop entitlement commercial decision, Spotlight physical audio acceptance, and the full physical acceptance register.

## 2026-12-11 - Conversation density recovery after deployed PR #17

### Deployed corrections
- PR #17 is deployed at frontend merge commit `a183e9e5d0c18196baa2312007227f943500e109`, release head `b0e6f3dfcdc2e5bd2a70dd556d880d20853eecae`, through Render deploy `dep-dce6jtq9lscs73enerr0` for the existing `gmfn-frontend` static site. No backend deployment was required for PR #17.
- The deployed batch restored the existing focused General Chat and DemandBox presentation variants and `GsnFaintWatermarkField`; physical phone acceptance remains separate and outstanding.
- The founder-circled shield-and-star image was traced to the focused request-card `gsn-app-icon-192.png` branch in the pre-PR17 `DemandBoxPage` implementation. PR #17 removed that noninteractive image and restored the existing category icon path. The `gsn-app-icon-192.png` asset and PWA branding remain preserved; the live PR17 chunks contain no request-card app-icon reference.

### Bounded conversation-density correction (deployed)
- Isolated clean-worktree baseline: `a183e9e5d0c18196baa2312007227f943500e109`. PR #18 merged through protection as `fefa26af794c4b29245675d071aa87e12636a9d9`; Render workflow `48885398875` deployed frontend-only Render deploy `dep-dce76qt9el5s739m9q9g` for that exact main commit. Candidate files were `frontend/src/components/DemandResponsePanel.tsx`, `frontend/src/components/ProtectedVoiceNotePlayer.tsx`, `frontend/src/pages/DemandBoxPage.tsx`, `frontend/src/pages/GeneralChatPage.tsx`, and `frontend/tools/smoke-demand-box-simple-phone.mjs`.
- Reused the existing shared `DemandResponsePanel`, `GsnFaintWatermarkField`, `ProtectedVoiceNotePlayer`, attachment menu, protected Trade Record controls, and current page-scroll mode. No messaging engine, API, schema, notification or payment contract was added.
- The candidate reduces focused header/composer chrome, removes only the inactive focused Trade Record banner while preserving `Invoice & Agreement` in the attachment menu and active/open records, compacts focused voice playback horizontally, and fixes the inherited compact-request auto-focus that caused the redundant Conversations row.

### Evidence and measured layout
- `npm run build`, repository preflight, `node --check frontend/tools/smoke-demand-box-simple-phone.mjs`, and `git diff --check` passed in the isolated candidate; the protected PR check also passed. Render recorded `Backend deploy needed: false`.
- Focused Playwright render at `390x844` produced `C:\tmp\gsn-conversation-after-390x844.png`: header `44px` (baseline `52px`), composer `54px` (baseline `116px`), focused panel width `294px` (baseline `282px`), and message thread `126px` in both measurements. Fixed conversation chrome falls from `168px` to `98px`, increasing the measured post-header/composer viewport budget by `70px`. Watermark count remains present and inactive Trade Record elements are `0` in the focused state.
- The focused DemandBox smoke no longer fails at the inherited redundant Conversations-row assertion; the preserved attachment-menu Invoice & Agreement check and Buy now Trade Record opening check also pass. The same legacy run later blocks at the pre-existing direct-link expectation for `My requests 1` (`frontend/tools/smoke-demand-box-simple-phone.mjs:1036`); that assertion was not weakened. Live bundle verification for commit `fefa26af` found the focused DemandBox chunk, watermark and compact voice-player markers, attachment Trade Record marker, and no request-card `gsn-app-icon-192` reference.

### Historical reconciliation and outstanding requirements
- Read-only inventory currently measures `122` local branches, `40` without upstream, `8` ahead of upstream, `104` origin remote refs (`11` non-main tips ahead of `origin/main`), `75` worktree records, and `1` stash. Quantification is recorded; semantic deduplication and disposition of every historical candidate remain outstanding and no historical candidate is included in this batch.
- Community Home repeated tapping, floating-layer obstruction, private-conversation routing, stale PWA/device freshness, and physical acceptance remain outstanding requirements. No claim of production completion is made for them.
## 2026-12-11 - Communication receipts protected release and production verification

- PR #15 merged through the protected process as merge commit `154150dd057e7ebeef667dde9aa2206b429a6d69`, with release head `928c083ac2057cf5319919437ac1ffb488a83224`. The scoped batch contains only the shared communication receipt implementation, its migration, focused tests, and this handoff evidence; unrelated worktree changes remain outside the release.
- GitHub Actions `Trigger Render Deploy` run `48860735771` deployed the exact merge commit. `gmfn-frontend` is live as Render deploy `dep-dce53hvlot8c7392lhh0`; `gmfn-api` is live as `dep-dce54f5g1s2s73aotfpg`. Both Render records report commit `154150dd057e7ebeef667dde9aa2206b429a6d69`.
- Production verification passed: the workflow completed frontend static-shell/build-marker and cache-policy checks, API identity-contract checks, `/health` returned HTTP 200 with production mode, `/system-status` returned HTTP 200 with database `ok`, and public OpenAPI includes the deployed `voice-played` route plus `delivered_at` and `recipient_voice_played_at` fields.
- Local release evidence passed: full protected backend tests after the migration-head test expectation was advanced (`2004 passed, 36 skipped` in the two duplicate workflow runs), PostgreSQL concurrency checks (`12` required tests each), focused receipt suites, frontend production build, repository preflight, Python compilation, and Alembic single-head validation. The initial CI failure was a stale existing migration-head expectation; it was corrected to `20261211_message_receipts`, not suppressed.
- Truth boundary: production deployment and unauthenticated contract checks do not prove a live two-account message, recipient playback, browser permission, background delivery, locked-screen delivery, or physical-phone acceptance. The existing acceptance register remains `Untested` for those rows until two authorised phones provide evidence.
- Web Push VAPID secrets were synchronised by the approved deployment workflow. Authenticated `/web-push/status` and `/web-push/test` still require the founder's signed-in accounts. Founder action: on each authorised phone open `https://gmfn-frontend.onrender.com/app/my-gmfn-and-i?tab=settings`, choose System notifications `On`, grant the OS/browser permission, then select `Test phone notification`; afterwards create one legitimate notification from Phone A to Phone B and record foreground, background, locked-screen, tap-routing, and failure results. No credentials or tokens should be shared in chat.
- Existing queue boundary remains: in-app notifications are durable; WhatsApp fallback has the durable delayed/retry/cancel queue but is provider-disabled; Web Push is synchronous best-effort without a separate durable retry queue. The live service remains one API instance, so the process-local introduction limiter is pilot-only and does not survive restarts or future scaling. No new notification engine or paid provider was activated.
- WhatsApp remains fail-closed pending Meta WABA/phone ID, approved UTILITY template, long-lived token, public URL, webhook verification/signature configuration, consented test number, and founder-approved cost decision. Transactional email is not wired; free-first candidates assessed are Brevo (300 emails/day), Resend (3,000/month with 100/day), and MailerSend (500/month), with no provider account or billable service activated.
- Clean current-main test environment evidence: `@playwright/test` 1.60.0 and Chromium are installed in the isolated worktree; Mentor phone smoke, Shop assets, Shop hero selection, and Shop gallery slot replacement passed after allowing Vite/esbuild execution. The inherited Shop gallery inventory, Spotlight presentation-contract, and Spotlight owner-visibility smoke failures remain separate and were not weakened.
- Princess Joy's incident remains open; no member identity or private communication was guessed or exposed. Physical acceptance, customer confirmation, and any provider-backed WhatsApp/email evidence remain outstanding.
## 2026-12-11 - Communication receipts candidate and delivery-channel status

- The isolated current-main candidate adds truthful in-app delivered_at and sender-visible recipient voice playback receipts to the shared Marketplace response contract used by DemandBox and General Chat. Playback is recorded only when the recipient starts the protected audio player; the recipient cannot see the sender-only playback receipt.
- Added migration gmfn_backend/alembic/versions/20261211_message_receipts.py; the Alembic head is 20261211_message_receipts.
- Validation passed in the isolated worktree: DemandBox voice/response suite 6/6, General Chat suite 13/13, Web Push and WhatsApp fallback suites 25/25, frontend TypeScript/Vite build (369 modules), repository preflight, Python compilation, and git diff --check.
- Live public diagnostics remain healthy (/health 200, /system-status 200/database ok). Authenticated live Web Push proof was not performed because the audit requires a founder-provided session token; no token was recorded. A real two-account phone test remains outstanding.
- WhatsApp queue/provider configuration remains fail-closed and disabled in production until Meta credentials, approved utility template, webhook, consented number and controlled test are completed. Email delivery is not wired.
- This candidate is local/isolated only. No push, backend migration, frontend deployment, or physical-phone acceptance has been performed for these receipt changes.
## 2026-12-11 - GSN Shop invite preview keeps the quiet WhatsApp finish

- Corrected the invite-share regression identified from the founder's phone evidence: the current GSN Shop artwork remains the preview image, while static preview metadata now says `Join the GSN marketplace community. Tap the card to open.`
- Personal/Marketplace WhatsApp fallbacks now send the versioned preview destination only instead of repeating the inviter sentence and raw URL in the message body. Native Web Share also sends the preview URL without a second text caption. Community QR announcement sharing remains unchanged and keeps its policy/code/expiry message.
- Preview version advanced from `gsn-shop-v3` to `gsn-shop-v4` so WhatsApp requests the updated metadata. This does not revoke or change invite validity and cannot rewrite older WhatsApp messages.
- Validation passed: `audit:simple-community-invite`, `audit:existing-community-invite-line`, TypeScript/Vite production build, and `git diff --check`. The broader `audit:link-contracts` remains red on its existing unrelated shell, PWA, Shop, and preview-gateway expectations.
- This batch is frontend-only. No backend, invite route, admission rule, QR policy, production data, or deployment has changed yet.
## 2026-12-10 - Prefer covered link previews over raw invite attachments

- The phone retest confirmed that the GSN Shop artwork was correct, but file-first native sharing showed it as a separate image and exposed the full invite URL in the caption.
- `frontend/src/lib/joinInviteShare.ts` now shares the versioned invite URL first, strips the URL from caption text, and leaves the branded poster file as a fallback only when link sharing is unavailable.
- This preserves the clickable invite destination while allowing WhatsApp to render the GSN Shop Open Graph card around the link.
- Focused invite audit and frontend production build are required before the next deployment.

## 2026-12-10 - Route every Marketplace invite share through branded preview URL

- The phone evidence showed that the Marketplace `Copy Join Link` and social-share dialog could still send the old unversioned `/start/join/{code}` URL, bypassing the new GSN Shop preview cache-buster.
- `frontend/src/pages/MarketplacePage.tsx` now stores the versioned invite URL for Marketplace copy, email, WhatsApp, and social actions; `frontend/src/components/SimpleCommunityInviteCard.tsx` applies the same rule to QR and personal invite copies.
- The actual join path and admission behavior remain unchanged; `gsn_preview=gsn-shop-v3` only refreshes social metadata and does not expire the invite.
- Focused invite audit and frontend production build passed. This correction is validated and ready for the next approved frontend deployment.
## 2026-12-10 - Bust stale WhatsApp invite previews

- The 16:18 and 16:19 phone screenshots still showed the old generic `GSN / A GSN page has been shared with you` preview, so the prior static metadata deployment was not sufficient on the actual phone share path.
- `frontend/src/lib/joinLinks.ts` now adds `gsn_preview=gsn-shop-v3` to canonical invite URLs used for social sharing, forcing WhatsApp and other crawlers to request the updated GSN Shop metadata instead of reusing the old URL preview.
- `frontend/src/lib/joinInviteShare.ts` now uses that versioned URL in the shared caption whether the phone sends the approved billboard file or falls back to link sharing, without duplicating a link already present in the caption.
- `frontend/index.html` now names the static page `GSN Shop`, and `frontend/public/sw.js` advances the PWA shell cache to `v23` so installed phones can receive the new share logic.
- Old WhatsApp messages cannot change retroactively. After deployment, close/reopen or refresh the installed GSN app, prepare a new invite, and send that new message. Validation passed: focused invite audit and frontend production build.
- This batch is validated locally and awaits the product owner's deployment approval.
## 2026-12-10 - Invite billboard is now consistent across invite codes

- The live screenshots showed that the native attachment worked, but some invite codes returned the old generic `Welcome to GSN` card from the backend or static frontend preview.
- Because the live Render service is currently a static site, `frontend/src/lib/joinInviteShare.ts` now downloads the static approved `gsn-shop-entrance-approved-poster.jpg` directly from `public/branding` for every invite share.
- `frontend/index.html` now uses the same Shop poster and GSN Shop copy for static Open Graph/Twitter previews; `frontend/src/lib/joinLinks.ts` keeps link-only sharing on the canonical frontend invite URL.
- `frontend/server.mjs` also keeps the same approved poster for the future web-service runtime path. Invite URLs, admission rules, and join behavior are unchanged.
- Existing WhatsApp messages remain unchanged; users must create/share a fresh invite to see the corrected billboard.
- Frontend production build passed. This follow-up is ready for the approved frontend deployment.
## 2026-12-10 - Invite billboard download uses the same-origin branded proxy

- The phone screenshot showed the deployed Marketplace flow falling back to text-only sharing; the native share helper was fetching the invite image directly from the API origin, so the file attachment could be skipped on the phone.
- `frontend/src/lib/joinInviteShare.ts` now converts the invite to the canonical frontend route and fetches `/start/join/{code}/share-card.png?preview=gsn-shop-v2`, which is served by the frontend's same-origin proxy and falls back to the approved GSN Shop artwork.
- `frontend/src/components/SimpleCommunityInviteCard.tsx` now uses the same billboard share helper for both community QR sharing and one-person invites, instead of bypassing the billboard path with direct `navigator.share`.
- Devices that do not support file sharing still fall back honestly to the preview URL; WhatsApp cannot attach an image from a browser when its share sheet rejects files.
- Focused invite audit and frontend production build passed. This correction is committed and ready for the approved deployment.
## 2026-12-10 - Marketplace invite requests the branded Shop-front link

- `frontend/src/pages/MarketplacePage.tsx` now requests the reusable `open_marketplace` invite policy for the Marketplace invite loader instead of silently obtaining the generic invite.
- `frontend/src/components/SimpleCommunityInviteCard.tsx` applies the same policy when its Marketplace variant prepares or refreshes a link.
- The existing backend `/share/join/{code}/card.png` route already uses the approved GSN Shop-front artwork for valid invite previews, and the WhatsApp native-share helper downloads that card before opening the phone share sheet.
- This makes newly prepared Marketplace links carry the GSN Shop branding and reusable-link policy. Previously shared WhatsApp messages cannot be retroactively changed and may remain cached outside GSN.
- Validation and deployment status are still pending for this local change.
## 2026-12-10 - Spotlight share modal buttons remain readable

- `frontend/src/styles/public-shop.css` now limits the Spotlight product-rail overlay treatment to direct rail controls instead of every nested `data-gmfn-action-root` button.
- This prevents the share chooser rendered inside the rail from inheriting the dark translucent/blur pseudo-layer, which was obscuring `Close`, `WhatsApp`, and the other share-channel labels as grey pills.
- Share/tag, public Spotlight product-action, and Spotlight presentation audits passed; the frontend production build passed with 369 modules. This correction is local only and has not been deployed.
## 2026-12-10 - Spotlight immersive close control remains visible

- `frontend/src/pages/ShopGalleryPage.tsx` now moves the full-screen Spotlight toggle to the top-right safe area while immersive mode is open.
- The control receives a higher stacking layer than the bottom immersive action bar, so the `X` close action remains visible and returns the user to the normal Spotlight layout.
- Normal Spotlight mode keeps the existing bottom-right expand control; Escape remains supported on keyboards.
- Spotlight presentation audit and frontend production build passed with 369 modules. This correction is local only and has not been deployed.
## 2026-12-10 - Spotlight advertiser CTA no longer flickers during ownership check

- `frontend/src/pages/ShopGalleryPage.tsx` no longer presents an actionable `Contact advertiser` button while the signed-in owner check is pending.
- During that short async window the primary CTA is disabled and reads `Checking advertiser...`; it then settles to `Contact advertiser` for a visitor or the owner-safe `Share` action for the advertiser/shop owner.
- The click handler also guards the pending state, so a slow ownership response cannot open the advertiser call destination prematurely.
- Focused Spotlight audits passed and the frontend production build passed with 369 modules. This correction is local only and has not been deployed.
## 2026-12-10 - Invite WhatsApp sharing attaches the approved billboard

- The marketplace WhatsApp action no longer relies only on `wa.me` text, which cannot attach the GSN billboard and leaves WhatsApp to decide whether to render a preview.
- `frontend/src/lib/joinInviteShare.ts` fetches the authoritative invite card and uses the native phone share sheet to attach it with the invite caption when the device supports file sharing.
- `frontend/src/pages/MarketplacePage.tsx` and `frontend/src/pages/marketplace/MarketplaceToolsSection.tsx` use that path for marketplace invites; `frontend/src/pages/BuildFirstCirclePage.tsx` uses the same shared helper.
- Devices without file-share support fall back honestly to the text-only WhatsApp link; existing WhatsApp messages cannot be retroactively changed.
- Frontend build passed with 369 modules. This correction is validated and ready for the approved deployment batch.
## 2026-12-10 - Invite previews reuse the approved public Shop-front card

- The invite preview card route now reuses the existing public Shop-front renderer when the inviter has an active public Shop for that community.
- This replaces the generic `GSN INVITE` artwork for valid shop-backed invites while keeping the invite link, title, and approval/instant-join description in the surrounding share metadata.
- The owner-only `Edit shop` control from the supplied authenticated screenshot is not copied into a public invite preview because recipients cannot use it.
- Invites without an active inviter-owned public Shop retain the truthful generic invitation fallback.
- Focused validation passed: `python -m pytest -q tests/test_share_preview.py -k "join"` -> 5 passed, 29 deselected.
- This correction is local only and has not been deployed.
## 2026-12-10 - Invite share now uses the Shop-style branded preview gateway

- Join invite sharing now follows the existing public Shop sharing pattern: the phone share sheet receives the API-backed `/share/join/{code}` preview URL so WhatsApp/social crawlers can render the invitation card from the authoritative inviter/community record.
- The copied and non-share fallback message still contains the canonical frontend `/start/join/{code}` destination; the preview gateway redirects humans there after rendering metadata.
- Both ordinary personal invites and community QR sharing use the preview URL only for native social sharing. WhatsApp Cloud API approval is not required for this path.
- No deployment, DNS change, Meta configuration, or WhatsApp message was performed in this change.
- Validation: frontend production build passed with 368 modules. The broad link audit still reports ten unrelated existing failures in other shop files; no invite-preview failure was reported.
## 2026-12-10 - Direct supplier invite from DemandBox

- Corrected the DemandBox supplier invitation path: an unrecognised seller no longer gets sent to the large `BuildFirstCircle` detour.
- `frontend/src/pages/DemandBoxPage.tsx` now renders the existing compact `SimpleCommunityInviteCard` inside the seller-contact panel, using the matched seller shop name and the selected community ID.
- `frontend/src/components/SimpleCommunityInviteCard.tsx` now accepts an optional `recipientName` so the matched supplier name is prefilled while still editable.
- The invite still uses the existing canonical join-link API and the community's configured admission policy. It does not silently convert reviewed communities into Instant Join or remove required secure account activation.
- Validation passed: `frontend` `npm run build`.
- No deployment was performed.
## 2026-12-10 - WhatsApp activation blocker removed

- Found and fixed the existing WhatsApp background-loop defect in gmfn_backend/app/main.py: the one-shot dispatcher was incorrectly decorated as an async context manager, which would prevent asyncio.to_thread from calling it correctly when the loop was enabled.
- Syntax validation and AST decorator validation pass.
- Local and process environment inspection found no Meta credentials, template name, webhook secret, or app secret. No secrets were printed or written.
- Production activation still requires Meta Business setup and Render secret entry. The safe public values are already declared in render.yaml; the loop remains disabled until the controlled-number test is approved.
## 2026-12-10 - Serious GSN WhatsApp notification policy

- Approved behavior: serious unread GSN notifications can queue one delayed WhatsApp reminder for a verified, opted-in recipient.
- Updated gmfn_backend/app/services/whatsapp_notification_service.py with the centralized WHATSAPP_SERIOUS_NOTIFICATION_KINDS policy, including approvals, verification, support, financial/ROSCA, community confirmation, serious demand, accepted direct-chat, and participant ROSCA invitation events.
- WhatsApp template body parameters now produce the generic message “You have a message on GSN.” and “Open GSN to read it.”, followed by the absolute in-app action URL.
- The worker backfills eligible unread serious notifications so notification creation paths that commit later are not missed. Existing five-minute delay, unread cancellation, verified-phone, explicit opt-in, and conversation deduplication remain.
- Tests: python -m pytest tests/test_whatsapp_notification_fallback.py -q -> 16 passed.
- No real WhatsApp message was sent. Meta credentials, approved template, webhook registration, and loop enablement remain deployment-owner actions.
## 2026-12-10 - Meta WhatsApp notification activation scaffolding

- Confirmed that the existing Meta WhatsApp Cloud API sender, delayed opt-in queue, webhook verification, delivery status handling, and Render worker loop already exist.
- Added the missing Meta/WhatsApp variables to `gmfn_backend/.env.production.example` and `render.yaml`, keeping outbound delivery disabled with `GSN_ENABLE_WHATSAPP_FALLBACK_LOOP=0` until the business account, approved template, callback, and controlled-number test are complete.
- Added the Meta activation checklist and callback/template contract to `docs/WHATSAPP_DEMAND_FALLBACK_RUNBOOK.md`; no access token, app secret, phone number ID, or verify token was added to the repository.
- Fixed backend lifespan shutdown to cancel `whatsapp_fallback_task` cleanly.
- Validation passed: `python -m pytest tests/test_whatsapp_notification_fallback.py -q` (13 passed), Python compilation for the touched backend modules, and `git diff --check`.
- Unabated truth: no Meta account was configured and no real WhatsApp message or delivery was claimed. Activation still requires Meta credentials/template approval, Render secret configuration, webhook verification, and a consenting live test recipient.

## 2026-12-04 - Legacy decision-case simplification

- Updated `frontend/src/pages/DashboardPage.tsx` so the existing `DashboardLegacyThinkApply` exercise stays available for ordinary Legacy lessons but is not rendered beneath a decision case that already has its own choices and reveal flow.
- This keeps the first Legacy case to one story, one decision, one reveal, and one weekly action; no route, API, schema, permission, or deployment behavior changed.
- Validation: `frontend` `npm run build` passes. `frontend/tools/audit-market-wisdom-contracts.mjs` remains red on three existing contract-pattern checks (audio contract, decision-case route-action pattern, and the intentional `proofNextWeek` type field); these were not introduced by this edit and still need a separate audit-maintenance pass.
## 2026-12-04 - GSN feature value standard and Legacy outcome audit

- Added `docs/GSN_FEATURE_VALUE_STANDARD_2026-12-04.md`, a reusable outcome-led standard for evaluating every GSN feature by starting problem, promised movement, first action, evidence, boundaries, repeat value and commercial value.
- Added `docs/GSN_LEGACY_OUTCOME_AUDIT_2026-12-04.md`, which maps the current Legacy implementation and finds the main gap: the local story/decision structure exists, but improved capability, weekly evidence and willingness to pay are not yet demonstrated.
- No frontend, backend, schema, route, permission, deployment or release behavior changed in this audit.
# 2026-12-02 - Remaining media and Marketplace phone fixes reconciled (branch only, not deployed)

- Reconciled the remaining validated frontend fixes onto one clean candidate branch without merging the unrelated dirty root worktree or changing backend contracts.
- Audio and video players now stop physical playback when the page is hidden or backgrounded, cancel delayed starts, and resume Spotlight autoplay only when the page is visible and the member has not manually paused it.
- Spotlight now clears a stale no-next cooldown after the only visible item becomes canonically qualified, and the Shop Spotlight surface removes the persistent blue side/control rims while preserving keyboard focus visibility.
- On compact phones, opening Marketplace Members now replaces the long Marketplace front, the member roster appears before the secondary Shops & Services directory, selecting one member replaces the list, and Community Confirmation returns to the same anchored member lane.
- Added a dedicated 390x844 phone smoke for the Marketplace member-to-confirmation journey and strengthened the focused media, Spotlight, Shop Gallery, and member-row audits.
- Validation passed: production TypeScript/Vite build with 357 transformed modules; audio, Shop Gallery, Spotlight presentation, Marketplace member-row, and Marketplace front-package audits; the 390x844 member-to-confirmation phone smoke; and `git diff --check`.
- Unabated truth: three broad Marketplace audits are already stale on the untouched release base. The button inventory expects 94 actions while the release contains 102, and the department/trade audits still assert superseded structures. They were not silently re-baselined or misreported as regressions from this patch.
- No main promotion or Render deployment has been performed.

# 2026-12-02 - Entrepreneur Market identity foundation (WP5, branch only, not deployed)

- Added the private, admin-only WP5 foundation for stable venture/institution identities, versioned publication decisions, typed links to existing GSN records, and draft Institution Profiles.
- Added Alembic revision `20261202_entrepreneur_market_identity` after `20261201_trade_demand_response`. The four new tables are `entrepreneur_market_entries`, `entrepreneur_market_publications`, `entrepreneur_market_links`, and `institution_profiles`.
- Added explicit fail-closed gate `GSN_ENTREPRENEUR_MARKET_FOUNDATION_V1_ENABLED`. When disabled or absent, every foundation route returns `503`; every route also requires the existing admin role.
- Publication is deliberately two-step: create a draft, then explicitly publish it with current source authority and observation time. Only temporary `platform_admin` authority is accepted in WP5. Expired publications are retired before a replacement can publish; suspension/archival removes the current projection without deleting source history.
- Registration references are never returned or stored raw. The foundation stores only a server-keyed HMAC-SHA256 digest and last four characters; reference storage fails closed when no protection secret is configured. Institution Profile status remains `draft`; it does not claim ownership, officer authority, accreditation, certificate validity, or GSN verification.
- Typed links point to existing Shop, product/service, community, Community Domain, or internal public-evidence records. They do not copy prices, offers, product descriptions, community truth, or evidence contents, and linked records cannot be deleted while referenced.
- No anonymous/public Entrepreneur Market route, frontend screen, institution claim, officer-authority workflow, certificate verification, directory search, fee, revenue allocation, or Mentor capability was opened. Those remain WP6-WP10.
- Validation passed: 10 focused foundation tests plus 6 adjacent public-discovery tests; Python compilation; Alembic clean-database upgrade -> downgrade -> upgrade; and `git diff --check`. Ruff is not installed in this environment, so no Ruff result is claimed.
- Unabated truth: this is only the private identity/publication substrate. It is feature-gated off by default, has no public user value until later packages are approved, and has not been deployed.

# 2026-12-01 — Public buyer, Entrepreneur Market and institution verification implementation map

- Added `docs/GSN_PUBLIC_BUYER_ENTREPRENEUR_MARKET_IMPLEMENTATION_MAP_2026-12-01.md` as the executable sequence for the current-revision audit. It maps approval gates, dependencies, exact frontend/backend touchpoints, proposed contracts, tests, rollback boundaries and controlled rollout evidence.
- Kept the architecture honest: public buying, entrepreneur/institution discovery and Demand Box are three user intentions over existing GSN infrastructure, not three new platforms.
- Recorded the institution-verification reuse boundary. The implementation should reuse the community verification request → authorised responder → response → audit interaction pattern, but must use separate institution, officer-authority, certificate-claim, request, response and outcome records because community-member confirmation encodes the wrong subject and truth claim.
- Defined the first safe executable slice as production proof plus public discovery entry, signed-out intent preservation and zero-result Demand Box handoff. Institution schema work follows only after identity, authority, privacy, retention, correction, revocation and commercial decisions are approved.
- No runtime code, database migration, production data, feature flag, commit, push or deployment was performed.

# 2026-12-01 — Public buyer and Entrepreneur Market current-revision audit

- Added `docs/GSN_PUBLIC_BUYER_AND_ENTREPRENEUR_MARKET_CURRENT_REVISION_AUDIT_2026-12-01.md` after reconciling the founder's public-buyer and Entrepreneur Market directives with current frontend, backend, models and tests.
- Confirmed the strongest current public path is the direct Shop/product purchase draft through sign-in into one protected Demand Box conversation and the existing Protected Trade lifecycle.
- Confirmed `/discover` is a bounded explicit-publication product projection, not a platform-wide Entrepreneur Market or institution directory.
- Confirmed the public entry surfaces do not currently expose product/service discovery clearly, and signed-out service enquiry does not preserve the exact unfinished in-app request like product purchase does.
- Confirmed Community Domain is reusable operating/governance infrastructure but no first-class directory entry, institution claim or institution-issued certificate verification model exists.
- Recorded the founder clarification that institution-issued verification should reuse the community verification request-to-authorised-responder interaction pattern. The audit explicitly prevents reusing community membership truth as certificate truth and preserves institution-officer authority and private record scope.
- Confirmed existing Pipeline Credit, Spotlight and advertising settlement infrastructure is reusable, but current community advertising revenue is restricted to governed GSN house campaigns and no Entrepreneur Market operator allocation contract exists.
- No runtime code, migration, production data, feature flag or deployment was changed. Next safe action is founder review of the data/authority/commercial decision register before implementation.

# 2026-12-01 - Demand Box atomic transaction actions (branch only, not deployed)

- Closed the server-side race gap without adding any user step. Listed and unlisted Demand Box handoffs now derive one deterministic source identity and unique Trade Record code; a concurrent duplicate creation returns the saved record after the database uniqueness collision.
- Every protected-trade transition now reloads the saved row with a database lock before validation. Exact same-action retries reuse the existing event through a server-derived fingerprint; a different stale action is validated against the winner's saved state and rejected.
- Kept intentionally repeatable notes and evidence attachments repeatable. Preserved seller payment-reference metadata by flushing the prepared reference before the locked event refresh.
- Added focused coverage for exact retry reuse, stale conflicting decisions, matched-product identity and unlisted-response identity. The Demand Box audit now requires the lock, deterministic identity, integrity recovery and fingerprint contracts.
- Validation passed: 13 protected-trade tests; the focused matched-product retry test; the focused unlisted Demand Box trade test after using `C:\tmp` because Windows denied pytest's default temp directory; Demand Box front-package audit; production TypeScript/Vite build with 356 transformed modules; and `git diff --check`.
- Unabated truth: code-level serialization is present, but physical simultaneous requests against deployed PostgreSQL, two-phone interruption and low-end Android behavior remain unproven. Nothing is promoted to `main` or deployed without the owner's explicit request.

# 2026-12-01 - Mutual Demand Box problem resolution (branch only, not deployed)

- Closed the next commerce gap inside the existing private Demand Box conversation. After either participant records `Not received` or opens an issue, one side may propose a short solution to continue or end the trade, and only the other participant may accept or reject it.
- The successful trade path has no new step, page, form or approval. The resolution control appears only after a problem is already recorded; one proposal plus one counterparty decision is the minimum added problem-path work.
- Resolution truth is stored in the existing Trade Record metadata and event history. Accepted continuation restores the saved pre-problem stage, accepted cancellation ends the record, rejection keeps the problem open, and a proposer cannot approve their own proposal.
- Added role-aware backend guards, response fields, compact conversation controls, focused regression tests, source audit coverage, screen specifications and gap-map documentation.
- Validation passed: 11 protected-trade tests, Python syntax compilation, `npm run audit:demand-box-front-package`, the full production TypeScript/Vite build with 356 transformed modules, and `git diff --check`.
- Unabated truth: this closes the code-level mutual-resolution gap, but simultaneous two-phone decisions, interrupted low-end Android use and physical continuation/cancellation proof remain unverified. There is still no independent mediation, refund engine or GSN ruling.
- Worktree: `C:\Users\chukwuma pc\gmfn_mvp\.codex-worktrees\commerce-completion-gap-map-20261201`; branch: `codex/commerce-completion-gap-map-20261201`. Nothing is promoted to `main` or deployed without the owner's explicit request.

# 2026-12-01 - Deferred-credit settlement after fulfilment (branch only, not deployed)

- Closed the next mapped commerce gap without adding a page or payment engine. Deferred-credit seller release plus buyer receipt remains `MUTUALLY_CONFIRMED` fulfilment evidence, but now carries a separate settlement state: `PAYMENT_DUE`, `PAYMENT_REPORTED`, or `SETTLED`.
- After credit fulfilment, the same private Demand Box conversation continues through the existing seller-direct payment reference: seller sends saved account details and the shared code, buyer records `I have paid`, and seller records `Confirm payment received`.
- The conversation and private GSN document now say when fulfilment is confirmed but payment is still due. Buyer-reported payment remains distinct from seller acknowledgement, and neither claims independent bank verification.
- The optional Shop/product share finish now requires both mutual fulfilment and financial settlement, preventing an unpaid credit transaction from being presented as fully finished.
- Backend regression coverage proves the sequence from credit receipt through payment due, buyer report and seller acknowledgement while preserving the original fulfilment evidence. The Demand Box source audit cages the continuation, wording, document truth and share gate.
- Validation passed: all nine protected-trade tests, Python syntax compilation for the changed backend and test files, `npm run audit:demand-box-front-package`, the full production TypeScript/Vite build with 356 transformed modules, and `git diff --check`.
- Worktree: `C:\Users\chukwuma pc\gmfn_mvp\.codex-worktrees\commerce-completion-gap-map-20261201`; branch: `codex/commerce-completion-gap-map-20261201`. Nothing is promoted to `main` or deployed without the owner's explicit request.

# 2026-12-01 - Evidence-aware private transaction outcome document

- Closed the remaining contradiction between the truthful Demand Box completion card and the official-looking printable/shareable GSN transaction document.
- Final document wording now uses derived_outcome_state as its authority. Raw received, closed or one-sided receipt state can no longer produce GSN Fulfilment Record; final-looking states use the neutral GSN Transaction Outcome Record.
- The document states the evidence outcome, seller release/completion evidence and buyer receipt/non-receipt evidence separately. Only MUTUALLY_CONFIRMED says both sides recorded completion.
- Provider-only completion, requester-only receipt, not-received, dispute, cancellation and legacy final statuses retain explicit non-mutual or problem wording.
- Added the trust boundary that this record does not create a TrustSlip, rating, score, endorsement, delivery guarantee, payment guarantee or product warranty. Existing privacy, escrow, bank-verification and proof-of-delivery limits remain.
- Added Demand Box audit guards that require all derived outcome translations and forbid restoring GSN Fulfilment Record or a raw received-status success condition.
- Verification passed: Demand Box front-package audit, TypeScript/Vite production build (356 modules), and git diff check.
- Unabated truth: the code and export copy are aligned, but physical print/share, legacy-record, two-phone and low-end Android proof remain pending.
- This correction is not deployed. Deployment still requires the product owner's explicit request.

# 2026-12-01 - Demand Box agreement summary-first correction (branch only, not deployed)

- Replaced the exposed seller agreement form with one concise prepared summary covering item/service, quantity/scope, final total, payment timing, fulfilment and terms. Every correction now stays behind one `Change details` / `Add missing details` disclosure.
- `Send agreement` is the only primary action and remains disabled until the prepared facts are complete. `Not now` is secondary. Opening the summary remains write-free and buyer acceptance is still required.
- Removed the proactive seller-account setup action from agreement preparation. `Add seller account details` remains available only after the accepted agreement reaches payment and the payment-reference action reports missing seller details.
- Corrected the commerce gap map to record that the unlisted request-bound Trade Record bridge already exists in this branch. No backend route, schema, payment authority or lifecycle contract changed in this correction.
- Validation passed: `npm run audit:demand-box-front-package`, `npx tsc -b --pretty false`, full `npm run build` with 356 transformed modules, and `git diff --check`. Two-phone, return-from-account-setup and low-end Android proof remain pending. Nothing is promoted to `main` or deployed without the owner's explicit request.

# 2026-12-01 - Demand Box reopened-sale identity (branch only, not deployed)

- Added one compact identity before the private chat trail for an exact transaction conversation. It shows the item or service, the other participant, the Trade Record code when present, and one plain current-stage label derived from the saved Trade Record.
- Loading and uncertain recovery states remain truthful: the card says the saved stage is being checked or needs checking rather than guessing payment, release, receipt or completion.
- The correction is presentation-only and reuses the existing conversation, Trade Record, participants and refresh authority. It adds no route, schema, notification, payment, endorsement or second transaction state.
- Validation passed: `npm run audit:demand-box-front-package`, `npx tsc -b --pretty false`, full `npm run build` with 356 transformed modules, and `git diff --check`. Physical stale-link, notification, two-phone and low-end Android proof remains pending.
- Worktree: `C:\Users\chukwuma pc\gmfn_mvp\.codex-worktrees\commerce-completion-gap-map-20261201`; branch: `codex/commerce-completion-gap-map-20261201`. Nothing is promoted to `main` or deployed without the owner's explicit request.

# 2026-12-01 - Demand Box interruption and duplicate-retry recovery (branch only, not deployed)

- Added saved Trade Record restoration on conversation open, four-second visible polling, browser focus and visibility return. Transaction actions are hidden while the saved state is loading or uncertain, and a failed refresh no longer clears known state or exposes a fresh-create path.
- Added immediate action locks and stable retry identities for record creation, agreement cards, seller payment details and stage actions. If a persisted agreement is missing its current chat card, the seller receives one `Send agreement card` recovery action. Payment retries reuse the same saved reference and message identity.
- Listed matched-product retries now reuse an existing Trade Record with the same seller, buyer, Shop, product and source demand. The focused backend regression confirms repeated identical creation returns one record. Unlisted conversation creation already reuses its canonical demand-response identity.
- Validation passed: changed Python files compile, the focused matched-product retry test passes, the Demand Box front-package audit passes, the full TypeScript/Vite production build completes with 356 modules, and `git diff --check` passes.
- Unabated truth: physical browser-kill, slow-network, duplicate-tap, two-phone and low-end Android proof is still pending. Matched-product reuse is application-level because the source demand ID is metadata rather than a database uniqueness constraint, so a simultaneous first-create race is not yet proven safe. No push guarantee is claimed.
- Worktree: `C:\Users\chukwuma pc\gmfn_mvp\.codex-worktrees\commerce-completion-gap-map-20261201`; branch: `codex/commerce-completion-gap-map-20261201`. Nothing is promoted to `main` or deployed without the owner's explicit request.

# 2026-12-01 - Demand Box truthful post-completion share finish (branch only, not deployed)

- Added the next mapped lifecycle correction: only the request owner/buyer sees the optional share finish, and only after the saved Trade Record reaches mutually confirmed completion with a real public Shop link.
- The primary action reuses the canonical public Shop link; a linked-product alternative reuses the exact public product route. `Not now` hides the prompt for the current conversation view.
- Share copy says the buyer found the Shop through GSN but explicitly avoids a rating, recommendation, seller endorsement or GSN guarantee. Native phone sharing falls back to copying the bounded message and link. No backend referral record, trust score, rating, recommendation or endorsement was created.
- `not_received` and disputed states do not expose the positive share finish. Seller-only completion never exposes it.
- Validation passed: `npm run audit:demand-box-front-package`, `npx tsc -b --pretty false`, full `npm run build`, and `git diff --check`. Work remains on `codex/commerce-completion-gap-map-20261201`; nothing is promoted to `main` or deployed without the owner's explicit instruction.
# 2026-12-01 - Demand Box credit-risk and completion correction (branch only, not deployed)

- Corrected the commerce lifecycle boundary: Merchant Verification is now limited to release-before-payment / `buying on credit`, not ordinary paid fulfilment. Paid trades move from seller payment acknowledgement directly to `Record release / work completed` in the private conversation.
- The buyer can now create and share the existing signed Merchant Verification desk in that private credit conversation. The shared link lets the seller review current TrustSlip evidence and record goods release, courier or waybill, expected delivery and payment schedule without creating a second trade engine.
- Added seller-only `credit.risk_accepted`. Deferred-credit release now fails until the seller explicitly records that the buyer is known or Merchant Verification evidence was checked, identifies the scope as release before payment, and accepts the risk. The event records that GSN does not guarantee repayment.
- Added role-aware in-conversation completion: seller release/completion, buyer `Received and OK`, collapsed pause/not-received/issue paths, and final mutually-confirmed or problem states. The same saved Trade Record restores the next action after reopening.
- Updated the Demand Box status language, phone smoke, front-package audit, focused backend regression test, screen specification and commerce gap map. Files changed: `frontend/src/components/DemandResponsePanel.tsx`, `frontend/src/pages/DemandBoxPage.tsx`, `frontend/tools/audit-demand-box-front-package.mjs`, `frontend/tools/smoke-demand-box-simple-phone.mjs`, `gmfn_backend/app/services/protected_trade_service.py`, `gmfn_backend/tests/test_protected_trades.py`, `docs/SCREEN_SPECS.md`, and the two task documentation files.
- Validation passed: all nine protected-trade backend tests, Python syntax compilation for the changed backend and test files, the Demand Box front-package audit, the full production TypeScript/Vite build (356 modules), and `git diff --check`.
- Branch: `codex/commerce-completion-gap-map-20261201`. Nothing was promoted to `main` or deployed; the owner requires deployment only on explicit request.
# 2026-12-01 - GSN Mentor capability layers and truthful composed workflows (local, not deployed)

- Added a five-layer capability model: direct capability, governed workflow, practical outcome, trust-enabled opportunity and background infrastructure. The public Mentor now answers `What can GSN do?` with five useful outcome families and asks for the person's goal instead of dumping the internal register.
- Added truthful communication capability entries. Written conversations and voice notes are live only in supported workflows; native GSN video calling is planned and has no live route; community video-meeting organisation is partial because notice, response and follow-up exist but a complete native call, consented recording, transcript and decision workflow is not verified.
- Added goal-first inference so ordinary members can describe an outcome without knowing the feature name. Composed workflows may not claim a stronger status than their weakest essential component.
- Updated the Mentor engine, current source index, project protocol and README pointers, plus static authority/assistant audits and phone-smoke cases. No backend route, provider, permission, transaction, schema, frozen Legacy presentation or deployment configuration changed.
- Validation passes: document-authority audit across 261 Markdown files, global personal-assistant audit, the 390x844 Mentor phone smoke, production TypeScript/Vite build with 356 modules and `git diff --check`.
- Worktree: `C:\tmp\gmfn-mentor-capability-layers-20261201`; branch: `codex/mentor-capability-layers-20261201`. This work remains local and must not be deployed until the owner explicitly requests it.
# 2026-12-01 - Documentation authority and historical reconciliation (local, not deployed)

- Audited the tracked documentation tree and the owner's local Markdown set. The tracked tree had 233 Markdown files, while 78 additional Markdown files were untracked; 19 files named by the root README as required reading were missing from version control.
- Promoted 26 already-authored documents into the isolated branch: nine current source/product/research authorities and 17 additional files that the README already required contributors to read. The remaining 52 local Markdown records were not copied blindly because they include operational, customer-discovery, email and potentially superseded material that needs a separate privacy and retention decision. The promoted set was scanned for credentials and direct contact data; no credentials were found, and one unnecessary external enquiry reference was redacted wherever it appeared across six historical files.
- Established the current definition chain: GSN means Global Support Network; it is trusted-community commerce and community trust infrastructure; TrustSlip is the flagship bounded, purpose-specific presentation; TrustPassport is the fuller controlled evidence record and is not public by default.
- Added current-authority notices to historical audits that retain broad phrases such as `full trust story`, and aligned canonical, philosophy, positioning, white-paper and Mentor-registry documents to the same evidence boundary.
- Added `audit:document-authority` so required authorities, source pointers, historical warnings and prohibited obsolete wording are checked automatically. The runtime Mentor and fallback guide now also name trusted-community commerce while retaining the TrustSlip-first definition.
- No backend route, permission, transaction, schema, frozen Legacy presentation or deployment configuration changed. Nothing in this documentation reconciliation has been pushed or deployed.
# 2026-12-01 - TrustSlip-first GSN Mentor definition correction (local, not deployed)

- Audited the deployed Mentor answer against the canonical product language, the 2026-12-01 Mentor registry and the runtime public adapter. The deployed runtime was using the newest registry, but the `gsn` entry had copied the general mission paragraph instead of the controlling TrustSlip-first product definition.
- Corrected the canonical Mentor registry, shared feature-guide fallback and browser-safe runtime adapter so `GSN` expands to `Global Support Network`, is defined as community trust infrastructure, and names TrustSlip as the flagship bounded, shareable evidence product.
- Direct `What is GSN?` / `Why does GSN exist?` answers now use the approved compact foundation pattern: definition, familiar example, next-choice question and one calm evidence boundary. They no longer dump status, completion and feature-report labels into the first answer.
- Added static and phone-smoke regression checks for the Global Support Network expansion, TrustSlip-first definition and absence of the verbose status/completion report on the foundation answer.
- No route, permission, transaction, backend, provider, schema or frozen Legacy presentation changed. This correction remains local until the owner explicitly requests deployment.

# 2026-12-01 - itel low-memory Android shortcut recovery (local, not deployed)

- Participant evidence from an approximately 81-second itel screen recording shows the real failure: Chrome exposes `Install and create shortcut`, but becomes unresponsive while the animated React Cover remains behind the browser menu. The recording also shows 16 open tabs, increasing pressure on a low-memory phone. This is not user error and not proof that the shortcut command is absent.
- Android shortcut actions now leave the React app and open `/phone-shortcut.html`, a static no-animation helper. It exposes `/cover?source=pwa` through `history.replaceState` before Chrome creates the shortcut, consumes only a temporary same-session return path, and contains no user-specific data in the saved URL.
- The helper covers the real browser labels, `Create shortcut` when Install is unavailable, home-screen versus All Apps placement, duplicate-icon cleanup, and the honest `Wait once, then close unused tabs and retry` recovery path.
- The service-worker cache advances to `gsn-pwa-shell-v22`, precaches the helper separately, and explicitly prevents the static helper from replacing the offline React Cover shell.
- iPhone/Safari instructions, manifest browser-shortcut safety mode, canonical start URL, entry routes, authentication, account data and backend contracts remain unchanged.
- Validation passed: Android shortcut audit, entry-flow polish audit, PWA boot-recovery audit, icon protocol audit, production build, Android browser smoke (including simulated constrained-phone Cover effects), and PWA recovery browser smoke. Nothing in this slice has been deployed.

# 2026-12-01 - Public-safe Mentor registry connected to runtime (branch only)

- The deterministic GSN Mentor now resolves from `frontend/src/components/GsnMentorPublicRegistry.ts`, a reviewed browser-safe adapter derived from the canonical knowledge registry. Confidential originals, internal filenames, participant details and funding information remain outside the frontend bundle.
- Mentor answers now state the feature purpose, why it helps, connected GSN features, a plain example, current status, next step, completion signal and a no-guarantee boundary. Live, partial, experimental, planned and institutional-future states are explicit.
- Purpose, TrustSlip, Spotlight, Shop, Demand Box, Marketplace, Legacy, Focus Commitments, Finance, ROSCA and related public-safe knowledge were deepened. Planned and institutional-future concepts do not receive misleading navigation actions.
- The Personal Assistant uses the legacy route matcher only when the Mentor registry returns `unknown`; a recognised future concept can therefore be explained honestly without inheriting an unrelated `Take me there` button.
- Validation passes: `audit:global-personal-assistant`, `smoke:gsn-mentor-intent`, `npm run build` (355 modules) and `git diff --check`. The smoke now scopes conversation reset checks to the active Mentor panel and verifies purpose, TrustSlip boundaries, Spotlight connections, ROSCA money boundaries and future-feature honesty.
- This work remains on `codex/mentor-knowledge-registry-20261201`. It has not been promoted to `main` or deployed because the owner requires deployment only on explicit request.

# 2026-12-01 - Spotlight Contact advertiser first-paint correction

- The Public Shop Spotlight action no longer treats an unresolved shop-ownership lookup as confirmed advertiser ownership. That false owner state was the direct cause of the owner-only `Share` button appearing briefly before changing to `Contact advertiser`.
- Ownership now has a separate pending state. The commercial action and its correct label render from the Spotlight record on first paint; only a confirmed Shop or advert owner receives the owner-only `Share` action.
- Write-capable product intentions and private engagement remain blocked while ownership is unresolved. Safe read/contact routes keep their existing behavior. Spotlight geometry, rotation, media, labels, permissions, serving and backend contracts are unchanged.
- Validation passes: Public Shop Spotlight product actions, Spotlight presentation, controls, completion, Public Shop button inventory, `git diff --check`, and the production build with 353 modules. The existing full owner-visibility browser smoke started successfully but did not terminate within three minutes on this Windows host, so it is recorded as a timeout rather than a pass.
# 2026-11-30 - Community Announcement neon hierarchy

- The existing unified Community Announcement composer now uses the shared authenticated cyan-violet neon frame around one dominant white writing surface.
- Paperclip options retain every approved capability and now use restrained colour families for faster recognition: media violet, document blue, poll gold, availability green, duration rose, QR violet, public link cyan and settings slate.
- Continue and the enabled final publication action carry the stronger neon emphasis. Disabled publication remains visually quiet; Cancel and all posting/review behavior remain unchanged.
- No Event or Location option was added, because those standalone actions have no approved announcement contract. Routes, permissions, upload rules, voice recording, poll accounting, QR privacy and submission idempotency are unchanged.
- Validation passes: the Community Announcement contract audit, notice-board phone audit, Community Home phone-button audit, the corrected 390x844 Community Home browser smoke (including six or more distinct attachment colour families and successful post payload), git diff --check, and the production build with 353 modules. Screenshot proof: C:\tmp\gmfn-community-home\community-notice-attachments-neon-390x844.png.
# 2026-11-30 - Legacy share now carries the member's GSN Shop first

- Owner approved a Shop-to-Legacy share order: the existing public GSN Shop
  social-preview route now leads the share as `GSN SHOP - Products & Services`,
  allowing WhatsApp to render the approved shop signboard instead of the
  generic GSN welcome card.
- The member's public Shop link is built only from the real issued GSN ID. If
  that ID is unavailable, Legacy shares the daily message without inventing a
  shop URL and explains the omission after the share/copy action.
- The useful content remains self-contained after the Shop link: lesson title,
  explicit `Today's message` summary, `Try this today` action and quiet
  `Shared from GSN Legacy - Bridging the Gap` attribution.
- No Shop data, lesson data, route, permission, backend mutation or navigation
  contract changed. The implementation reuses the existing approved public
  Shop poster and redirect route.
- Validation passes: Legacy contract, Dashboard actions, Dashboard button
  inventory, Dashboard phone buttons, share/tag action audit, `git diff --check`
  and the production build with `353` modules. The broad link-contract audit
  remains red on its pre-existing PWA/Shop Assets/Shop Gallery assertions; none
  of those files or failed assertions belongs to this change.
# 2026-11-30 - Public Shop Spotlight rail removal

- The production screenshot exposed three separate decorative defects: full-height
  Public Shop rail pseudo-elements, the generic section outline inherited by
  Spotlight, and a second cyan/violet border plus inset glow on the Spotlight
  stage, including immersive mode.
- The page rails are removed. Normal and immersive Spotlight now use a
  borderless, shadowless neutral-black media stage, so complete `contain` media
  remains uncropped without blue letterbox gutters. The joined action dock is
  neutral charcoal; existing action rims and media controls remain unchanged.
- Spotlight rotation, timing, media fit, serving, accounting, routes,
  permissions and backend contracts are unchanged.
- The Shop Diary and Public Shop action audits now reject restoration of the
  removed rails and inherited Spotlight outline. The focused contracts, 390px
  rendered proof and production build pass; deployment verification remains a
  separate release step.
# 2026-11-30 - Legacy same-owner bridge correction (local, not released)

- Owner rejected the current hero's ambiguous identity: the small table seller
  and the successful owner must read as the same woman, because her visible
  progress is the meaning of `Bridging the Gap`.
- New generated project asset:
  `frontend/src/assets/dashboard/dashboard-legacy-bridging-same-owner-v2.webp`
  (1600x800 WebP, approximately 216 KiB). It preserves matching facial
  structure, eyes, smile, skin tone and braiding across the market-table and
  organised-owner stages, with one visible gold bridge between them.
- `Economics & Finance` now sits as a compact badge beside `Legacy`; the identity row is raised and the separate lower department badge is removed so no words cover the earlier seller's face.
- The broad left-to-right darkness is replaced by a local upper-left text scrim,
  so the earlier woman's face and table remain visible. The duplicate generic
  section icon is removed; only the approved open-book-and-light learning mark
  remains beside `Legacy`.
- All hero words remain accessible HTML. No claim of guaranteed wealth is made.
- The single Legacy outer surface now carries a visible static cyan-and-gold neon rim plus a two-pixel inset perimeter so the light survives parent clipping; inner takeaway, action and audio blocks remain undecorated so the lesson hierarchy stays calm.
- Focused Legacy audit and production build pass after the same-owner artwork, neon rim and text relocation; physical phone review remains required before commit/deploy.
# 2026-11-30 - Legacy story-led mentor explanation (local, not released)

- The owner clarified that Legacy lessons need the depth of a real mentor
  conversation: a believable person and situation, what changed, the principle,
  how it applies, what to do now, and one question that proves understanding.
- The governed buyer lesson now uses Chika's repaired freezer as the concrete
  situation. The mentor explains what to disclose, what evidence could help,
  and that an informed buyer may still decline.
- The public lesson contract now carries the governed business/community/
  leadership applications and use/not-use boundaries to the frontend.
- Device audio now reads the topic, takeaway, real situation, mentor explanation,
  business application, use context, action, reason, caution, GSN connection and
  final learner question in one exact ordered transcript.
- The open Think & Apply section shows the same mentor explanation before the
  learner answers. No answer is sent, saved or graded unless a future contract
  is separately approved.
- The owner's sample structure was adopted, but its unverified income figures,
  testimonials and guaranteed-money claims were deliberately not copied.
- This work remains local and undeployed pending focused tests, production build
  and physical-phone acceptance.
# 2026-11-30 - Legacy bridge-journey hero refinement (local, not released)

- Worktree: `codex/legacy-zero-assumption-20261130`.
- Owner supplied a new `Legacy - Bridging the Gap` visual reference showing a
  dignified informal trader connected to an organised, staffed and system-led
  business destination.
- Production treatment keeps the reference story but removes all baked-in text,
  logos and UI so `Legacy`, `Bridging the Gap` and the derived department remain
  accessible HTML and cannot compete with the lesson title.
- `Legacy` is the institution name; `Bridging the Gap` is its permanent
  learning promise; the daily lesson title remains separate below the hero.
- New assets:
  - `frontend/src/assets/dashboard/dashboard-legacy-bridging-destination-v1.webp`
    (1600x800 WebP, approximately 190 KiB).
  - `frontend/src/assets/gsn-icons/icon-legacy-learning-mentorship-3d.webp`
    (transparent open-book-and-light learning mark, approximately 15 KiB).
- Dashboard hero places the HTML identity and learning mark in the image's
  purpose-built dark upper-left area, removes the extra glass panel, keeps the
  destination dominant, and gives the photograph a truthful descriptive alt.
- This remains uncommitted and undeployed until the Legacy contract audit,
  Dashboard cages, production build and a 390x844 physical-phone review pass.
# Active Handoff Notes
## Legacy dream-future presentation - 2026-11-30

- The owner approved the public line `LEGACY - Bridging the Gap`, replacing `Building to Last` on the visible hero, API taxonomy response and shared lesson attribution. The department remains beneath it; internal `market_wisdom` compatibility names remain unchanged.
- The owner rejected an empty illustration and another upgraded rural-market scene. The approved visual job is now explicit: sell the future a small business owner dreams about - a respected organised operation with customers, trained staff, computers and records, fulfilment/logistics, and systems that can continue without the owner performing every task.
- `dashboard-legacy-economic-destination-v4.webp` is a dedicated generated 2:1 hero with a full business-success scene rather than a coloured blank half or abstract blue/yellow/green ribbon. Books and a warm light represent applied learning; real plants represent sustainable growth. A representative owner may show oversight and time freedom but is not presented as the lesson author.
- The first surface now follows the approved mockup hierarchy: hero identity, lesson title/source, then one unified teaching panel containing cream/gold takeaway, pale-blue practical action and deep-blue real audio zones. Internal dividers preserve distinct roles without creating three competing cards. One closed explanation/tools disclosure follows. The non-interactive `Learn`, `Apply`, `Improve` and `Grow` tiles remain removed because they looked like destinations but had no routes.
- The takeaway uses dedicated books-and-light artwork with a sharper text-to-image transition and clearer right-side bulb/books/business scene. `Try this today` uses the generated transparent `dashboard-legacy-target-v1.webp` target rather than a CSS sketch. The audio zone remains part of the same panel and keeps the approved circular play/pause mark, visible waveform and forward cue. The broad outer cyan/gold glow was rejected as less disciplined than `Your Focus Commitments`; Legacy now uses a crisp neutral edge, controlled shadow and one quiet blue-to-gold top light accent. The destination art is rendered as a real image beneath a separate scrim so it stays sharp. Inner zones do not receive repeated neon. Existing complete read-aloud still reaches the final question. Nigerian English remains first preference; a plausibly mentor-style installed voice is preferred next, with a slight pitch reduction. The UI states truthfully that browser metadata cannot guarantee an old man's voice. Sharing, local-only Think & Apply answer, feedback and commerce handoffs remain behind the same disclosure. Validation passes: the Legacy contract audit, Dashboard action/button/phone/attention audits, `30` focused backend tests, `git diff --check`, and the production build with `351` modules. This successor remains local and uncommitted; physical-phone visual and voice acceptance are still pending.
## Legacy complete lesson audio and takeaway distinction - 2026-11-30

- Owner clarification distinguishes three teaching jobs: `Give the Buyer the Missing Facts` is the topic, `A buyer feels safer when the seller explains the item clearly` is the takeaway/reason, and `Choose one item...` is the practical action. The visible strong band now says `The takeaway` so it cannot be mistaken for a second title.
- Device read-aloud now speaks the complete governed sequence through the real-life scenario and final Think & Apply question. Playback uses short queued utterances instead of one long browser utterance, reducing the risk of Chrome stopping before the lesson finishes, and the pace is reduced from `0.92` to `0.84`.
- Voice selection prefers a real `en-NG` or Nigerian-named system voice when the device exposes one. User selection is preserved. When the device has no Nigerian English voice, Legacy says so rather than mislabelling another English accent.
- `Why this helps` uses a restrained warm-gold cue and `How GSN helps` uses a restrained blue cue. Both remain secondary to the visible takeaway and action and stay inside the closed explanation/tools disclosure.
- Validation passes: the focused Legacy/Dashboard audits; an authenticated mocked-voice browser test proving eight ordered sections, `0.84` rate, `en-NG` preference and the final question; an authenticated 390px hierarchy/colour/overflow check; `git diff --check`; and the production build with `349` modules. Physical-device listening and owner visual acceptance remain pending. It is local, uncommitted and not deployed.
## Legacy visible teaching hierarchy - 2026-11-30

- Owner-approved reusable standard keeps three items visible in descending emphasis: the governed lesson title, one full-width executive lesson, and one gold `Try this today` action. They no longer appear as equal competing headings.
- The executive lesson and action now span the warm paper without rounded inner-card boundaries or duplicate horizontal padding. The key lesson uses stronger weight, warm depth and restrained shadow so it reads as the main idea rather than another control.
- The icon-led device-audio action remains visible. `In simple words`, `Why this helps`, `How GSN helps`, voice selection, sharing, `Think & Apply`, feedback and commerce handoffs sit behind one closed `Open explanation and tools` disclosure.
- Legacy colour roles are now explicit: gold/yellow means the next practical action, red is reserved for a real warning or blocked state, and green is reserved for completion or confirmed success.
- This successor is still local and uncommitted. The focused Legacy/Dashboard audits pass; the authenticated 390px browser check confirms full-width summary/action bands, no horizontal overflow, a closed secondary disclosure and correct open-state reveal; and the production build passes with `349` modules. Owner visual review on the physical device remains required, and no deployment is claimed.
## Legacy zero-assumption lesson and value-first sharing - 2026-11-30

- Founder approval requires Legacy to teach as though the learner has no business or academic background. The visible card now draws one title, main idea, plain explanation, practical action and reason from the same governed entry; unrelated commerce observations and capability guidance no longer become the main teaching message.
- The generic network/globe header is replaced by the dedicated `dashboard-legacy-learning-v2.webp` artwork: a warm light bulb, open book and three small steps on deep navy. `Legacy`, `Building to last` and the department remain compact so they do not compete with the single lesson title.
- The information-gap lesson now explains the seller/buyer problem in ordinary words and uses one matching example about Chika disclosing a recent repair on a used freezer. The local answer is not sent, saved or graded. A learner can explicitly copy/share an answer; nothing is transmitted automatically.
- Lesson sharing follows the approved value-first rule: useful lesson first, quiet GSN Legacy attribution second, optional invitation last. Native device sharing is preferred; copy and WhatsApp are bounded fallbacks. The lesson links only to the site origin, not an authenticated Dashboard deep link.
- Device read-aloud still uses browser `speechSynthesis`, now with an available device-voice choice. No audio is uploaded, generated or purchased. `Use this in GSN` routes to an existing relevant surface; no new workflow, data model, permission or backend mutation is introduced.
- The `Useful` response is now visible and explicitly described as private lesson-selection feedback, not a public like count. Other feedback remains secondary and exposure-bound.
- Focused Legacy/Dashboard audits, the authenticated 390px hierarchy check, `git diff --check` and the production build now pass. Physical-device visual and voice acceptance remain pending. Do not claim this successor deployed unless deployment is separately authorised and verified.
## Legacy beginner mentor and Think & Apply contract - 2026-11-30

- Founder-approved refinement makes the Dashboard Legacy lesson speak to a complete beginner: the actual governed lesson is now the visible nugget, while internal selection observations no longer appear as the teaching message. All `137` governed seeds use plain action-led wording, and stored version-1 governed seed copy refreshes safely to copy version `2`; non-governed content is not rewritten.
- Every lesson now carries exactly one integrated `Think & Apply` real-life scenario question. It asks the learner to recognise the problem, consider another explanation, choose a practical response and justify it; the self-check names problem recognition, application, reasoning, practicality and justification without demanding academic vocabulary or claiming mastery.
- The learner may draft an answer locally on the Dashboard. The draft is not sent, stored, scored or submitted to an AI/provider. No paid evaluation route exists for Legacy, so automated grading remains intentionally unavailable rather than being faked or silently creating API spend.
- Validation passes: `30` focused backend tests; Legacy contract audit; Dashboard action, button-inventory, phone-button, attention-semantics and phone-frame/hitbox audits; and the TypeScript/Vite production build with `348` modules. Physical-phone review of the active lesson body and Think & Apply disclosure remains required because the inherited phone fixture does not render an active Legacy lesson.
- On 2026-11-30 the owner explicitly authorised this verified successor for commit, push, promotion to `main` and deployment. That authorisation accepts the recorded physical-phone review as a post-deploy acceptance check rather than a release blocker.

## Legacy premium library surface refinement - 2026-11-30

- Owner phone review approved the Legacy lesson and device read-aloud but found the message narrow and unnecessarily tall because the Dashboard applied two visible inner card boundaries and three cumulative horizontal padding layers.
- The successor keeps one outer Legacy boundary, converts the top into a deep-navy/gold photographic identity header using the existing neutral network/globe asset, and presents the lesson on one warm open-width reading surface. No photographed person is presented as the mentor or source.
- The nested lesson borders, shadows and duplicate padding are removed; lesson copy, transcript, read-aloud controls, feedback, Focus Commitments and Shop Analytics handoffs remain unchanged.
- Validation passes: Legacy contract audit; Dashboard action, button-inventory and phone-button audits; Dashboard attention semantics; authenticated Dashboard phone-frame audit; git diff --check; and the TypeScript/Vite production build with 347 modules. The phone capture confirms the compact photographic header, but the inherited audit fixture does not render an active lesson body, so physical-phone width, total-height and read-aloud acceptance remain required before deployment. This work stays isolated from the owner's root worktree and the separate Spotlight reconciliation worktree.

## Legacy daily mentor lesson and device audio - 2026-11-30

- Owner-approved product transition changes the user-visible Dashboard `Market Wisdom` surface to `Legacy` with the line `Building to last`. Existing `market_wisdom` routes, database tables, API fields, permissions, exposure/feedback records, Focus Commitments and Shop Analytics handoffs remain intact.
- Legacy is organised without a migration into five derived departments: Business & Enterprise; Economics & Finance; Leadership & Management; Psychology & Personal Growth; and Community, Society & Values. It also identifies five governed source streams: GSN activity and evidence; practical and professional knowledge; academic and research knowledge; cultural traditions and proverbs; and faith and religious traditions.
- The rapid five-message carousel is replaced by one coherent daily lesson. The former five roles remain internal composition only: Lesson, GSN connection, Mentor's guide, Try this now and GSN in practice. The visible card leads with one nugget, one action and one reason, with the complete message behind a readable transcript disclosure.
- `Listen to full message` uses browser/device `speechSynthesis` on the exact transcript. It is user-initiated, supports pause/resume, does not autoplay, does not upload or create audio, and uses no paid OpenAI or other audio API. Device voice availability and quality will vary.
- New non-trusted approved content is held for review when it uses known computer-reporting phrases or omits its plain explanation/action. Cultural, faith and GSN-activity source types require a named source. Existing trusted governed seeds remain compatible.
- Validation passes: `34` focused backend Market Wisdom/Legacy tests; Legacy contract audit; Dashboard action, button-inventory and phone-button audits; Dashboard attention semantics; `git diff --check`; and the TypeScript/Vite production build with `347` modules. The broad protected-button suite passes all changed Dashboard/Legacy checks and retains unrelated baseline failures in DemandBox/Marketplace smooth scrolling and raw buttons inside `VoiceNoteRecorder`.
- This work is isolated from the owner's unrelated root worktree. Physical-phone listening, pause/resume and device-voice quality remain unverified. Local commit status is recorded after commit; no push or deployment is implied by this entry.
- Local-only implementation is committed on `codex/legacy-structure-20261130-edit` with subject `feat: present Legacy as one daily mentor lesson`. It has not been pushed, promoted to `main`, or deployed.

## Spotlight voice-to-reviewed-draft correction - 2026-11-30

- Founder phone evidence established the intended sequence: select the Spotlight media/product, speak the promotion idea, transcribe it, let AI prepare customer-facing wording, review or edit that wording, explicitly apply it, then continue through the existing `Check and publish` and `Publish now` controls.
- Production evidence shows the failed recordings reached the configured OpenAI transcription provider but received HTTP `429`. The latest exact rejection was `provider_http_429_retry_exhausted`; repeated Personal Assistant transcription attempts failed the same way. This is an external provider-project allowance/rate-limit problem, not evidence that the member spoke incorrectly or that the phone recording never reached the backend.
- The local correction replaces the multi-step Spotlight voice wizard with one bounded record -> transcript -> AI draft -> owner approval flow beside the customer message field. The transcript and draft remain editable, the recording is never published, AI does not claim to inspect the media, and the normal review/publication gates remain authoritative.
- Recorded duration now comes from the recorder timer as well as the media blob. Transcription clients allow the backend provider timeout to finish. Backend `429 insufficient_quota` responses now become a truthful non-retryable `provider_insufficient_quota`; other provider `429` responses remain bounded retryable rate-limit failures.
- Validation passes: `18` backend voice-guidance tests, the focused voice-assistant audit, Spotlight controls, Spotlight completion and Spotlight intelligence/coaching audits, `git diff --check`, and the TypeScript/Vite production build with `346` modules.
- Remaining truth: code cannot restore the OpenAI project allowance. Live phone transcription is not proven working until the provider account has usable credit/rate capacity and the founder repeats the physical-phone flow. The corrected UI preserves the recording, explains the provider failure honestly and permits typed fallback instead of blaming the recording.

## Cover phone-shortcut wording and Community Announcement phone safeguards - 2026-11-29

- Founder-approved entry wording now uses the existing compact three-step install helper to say `Put GSN nearby in 3 steps`; no extra cover action or competing installation engine was added.
- The unified Community Announcement composer now uses border-box phone geometry, blocks horizontal overflow, auto-grows text only to the existing bounded height, keeps a two-column sticky final footer, and exposes plain recording/uploading/posting status.
- A synchronous in-flight lock now closes the same-frame repeat-tap gap before React state updates. Completed announcement voice notes remain attached as audio and do not depend on a transcription service that this route does not have.
- Focused Community Announcement, notice-board phone notification, entry-flow, entry-copy and member-entry audits pass. The frontend production build passes with 346 modules. The broad protected-button audit retains inherited failures in unchanged shared and commerce files; none is in this batch.
- Physical-phone keyboard, microphone, attachment-failure and smallest-screen acceptance remain unverified. This local successor is not pushed or deployed.

## Community Announcement unified composer - 2026-11-29

- Founder-approved local UI retrofit is implemented on branch `codex/community-announcement-unified-composer-20261129`, based on preserved local candidate `23528536`.
- The existing Community Announcement system now presents one message/recording box with Paperclip, microphone and Continue controls. Continue only prepares the draft; the sticky `Post notice` action remains the sole publication control.
- The paperclip opens one compact menu for the already-supported photo/video, document, public link, choice poll, availability, board duration, public QR and notice settings. Standalone Event and Location actions were not added because the current announcement contract does not support them.
- Existing posting permissions, review flow, upload limits, 60-second voice lifecycle, poll/availability behavior, expiry, Community Memory, public-link privacy and backend routes are unchanged. Repeat final taps are blocked locally while one submission is active.
- Focused composer, notice-board notification, Community Home inventory/phone, WhatsApp bridge and audio-waveform audits pass. The frontend production build passes. The broad protected-button audit still reports inherited Demand Box/Marketplace tap findings and raw buttons in the unchanged shared `VoiceNoteRecorder`; its browser visual checks are also blocked in this environment by `spawn EPERM`. No reported protected-audit failure is in the changed composer file. Physical-phone keyboard, microphone, attachment-failure and small-screen acceptance remain to be completed.
- This successor is local only. No push, merge, GitHub workflow, Render deployment or pipeline-credit use is authorised until the founder explicitly says to deploy.

## Personal Assistant movable launcher correction - 2026-11-29

- Founder phone evidence showed the closed GSN assistant launcher overlapping the authenticated Profile bottom-navigation item. Root cause: the launcher was fixed to the bottom-right with no user-controlled position.
- Local successor branch `codex/gsn-assistant-movable-launcher-20261129` defaults the closed launcher to the right-middle edge. A member can drag it; release snaps it to the nearest side, preserves a header safety gap, reserves 96px above the bottom rail, stores only the device position and reclamps it after resize or rotation. A drag does not open the assistant.
- Only `frontend/src/components/GsnPersonalAssistant.tsx`, the focused assistant audit and governing documentation are affected. Frozen bottom-navigation layout, Market Wisdom presentation, routes, permissions, assistant task behavior and the open panel remain unchanged.
- Focused global-assistant, voice/chat and bounded-integration audits pass. The TypeScript/Vite production build passes with 346 modules. The broad protected freeze retains unrelated baseline Demand Box/Marketplace scroll findings and raw `VoiceNoteRecorder` button findings; browser sub-audits were blocked by local `spawn EPERM`.
- This successor is local only. No push, GitHub workflow, Render deployment or pipeline-credit use is authorised until the founder explicitly says to deploy.

## Personal Assistant one-box voice correction - 2026-11-29

- Based on deployed candidate `a5742f214cd152b4091e10cec94bdffbbfd81c7a`, production evidence showed a valid 6.60-second, 106,890-byte WebM phone recording reached the OpenAI transcription adapter but ended in a retryable provider failure. The old UI falsely implied that the member's recording itself was unqualified.
- The assistant now uses one composer for typing and voice. Tapping the microphone starts the existing recorder in that box; stop keeps compact playback, delete and record-again controls; the existing send arrow transcribes and immediately processes the understood wording through the same deterministic GSN intent rules. Recording never auto-submits.
- A definite provider failure keeps the recording and permits an explicit new retry. An unknown outcome retains the same request identity and does not blindly resubmit. Rapid repeated Send is locked while one submission is active.
- The visible message trail is task-scoped only. `Finish and clear`, close, and confirmed navigation clear it; session storage is no longer used for assistant messages.
- Focused evidence: assistant audit passed, backend voice suite passed `17/17`, and the TypeScript/Vite production build passed with `346` modules.

## Spotlight AI final acceptance preparation - 2026-11-29

- Release-candidate Market Wisdom context correction based on `06c6c5a9`: the five existing readings no longer repeat one backend finance action. Market keeps the reviewed lesson action; Guide uses approved decision guidance; Now uses live attention context; GSN capability uses that capability's own decision guide and `whyItMatters`. This specifically prevents Community Finance review copy from appearing under Recognised Community Identity or Continuity and Handover.
- Release-candidate reviewed-library expansion based on `06c6c5a9`: added a sourced starter set for West and East Africa, South Asian microbusiness realities, Japanese lean inventory, cooperative economics, information asymmetry, behavioural economics, opportunity cost and one explicitly original GSN motivational nugget. Reviewed context appears on a bounded Tuesday/Thursday/Sunday UTC cadence only when it remains relevant to active signals. No migration, sixth reading, new route or new engine was added. The starter set does not yet represent every region or economic tradition.
- Release-candidate Market Wisdom clarity correction based on `06c6c5a9`: the reviewed action `Review the last three related records in Community Finance` now carries a plain-language reason through the public recommendation and mentorship contracts. The existing five-reading Dashboard card shows one `Next practical step` and one `Why` without changing timing, routes, permissions or selection. Existing seeded rows with the old ambiguous explanation are translated at serialization time; no database migration or data rewrite is required.
- Release-candidate local acceptance refinement based on `06c6c5a9`: the authenticated GSN assistant now uses a compact GSN-logo launcher, a microphone-only voice toggle, warmer first-surface language and a reviewed deterministic feature guide covering GSN, trust, TrustSlip, Trust Passport, Spotlight, Shop, Demand Box, Marketplace, Vault, Trade Records, Market Wisdom, Focus Commitments, Community, Finance and the assistant itself. Explanations can offer the existing authoritative route; this creates no second workflow and takes no consequential action.
- Preserve `33961bedb5d67f62a993df06f1684db8279e97a1`; active successor branch is `codex/spotlight-ai-final-acceptance-20261129`.
- Inventory confirms the Spotlight line already contains the completed TrustSlip first-paint audit correction and the bounded writing, guidance, voice/chat, allowance and coaching work. No other clean descendant branch contains a separate completed job missing from this candidate.
- Added the exact no-help beginner phone procedure and bounded real-provider matrix in `docs/SPOTLIGHT_AI_FINAL_ACCEPTANCE_PREPARATION_2026-11-29.md`.
- Rechecked official model pricing and retention documentation on 29 November 2026. Current standard ceilings remain USD 0.010/text submission, USD 0.00225/30-second transcription and USD 10/application pilot. The external USD 15 budget, automatic-top-up state and provider-project retention control remain account-level blockers.
- Tightened the existing fidelity guard against common unsupported performance claims and added mocked truthful-wording, invented-performance and Nigerian-English transcript-preservation evidence.
- Verification: `26` backend tests passed; all seven affected frontend audits passed; the production TypeScript/Vite build passed with `344` modules. The locked dependency audit still reports 17 inherited advisories (`1 low`, `3 moderate`, `13 high`); no dependency file changes in this successor.
- No physical phone, beginner comprehension test, live provider request, push, merge, migration, external publication or production deployment is included.

## Spotlight Intelligence founder acceptance candidate - 2026-11-29

- Preserved implementation: `718e6368710fbd411e979620dedd3c06e2136cea`.
- Active local branch: `codex/spotlight-intelligence-acceptance-20261129`.
- Voice/chat reconciliation is complete without a merge: `0d706d6f` equals the patch in `68b5385e`, and `7761b5e7` equals the completion-record patch in `c0270508`.
- Corrected the liquid-soap photograph advice to fit the existing one-picture uploader: one honest cleaned-pot result photo beside the product, rather than an assumed before/after pair.
- Expanded focused evidence for a liquid-soap photograph, useful demonstration video, incomplete description, novice fallback and no-media-inspection truth boundary.
- Unified physical-phone, isolated real-provider and cost-controlled acceptance programme: `docs/SPOTLIGHT_INTELLIGENCE_FOUNDER_ACCEPTANCE_2026-11-29.md`.
- Verification: `24` backend tests passed; seven focused frontend audits passed; production build passed with `344` modules. Protected freeze retains only baseline-identical Demand Box/Marketplace tap and raw `VoiceNoteRecorder` findings; all browser sub-audits passed.
- Live provider calls, push, merge, migration and production deployment remain unauthorised.

## Spotlight Intelligence Priority 1 local retrofit - 2026-11-28

- The founder-authorised local batch preserves the current production release and the latest authorised commerce/AI base. It adds no migration, second assistant, new analytics engine, live provider call, push or deployment.
- Free Spotlight now follows the approved post-selection sequence: real picture/video selection, one compact reviewed value-demonstration suggestion, short description, existing review and explicit publish. Advice covers the customer problem, truthful proof to show, short wording and one affordable phone-friendly improvement.
- Reviewed deterministic examples cover soap, tailoring, catering, hairdressing, plumbing and a truthful general fallback. A photograph is recommended where it explains value better than demonstration video. The advice never claims that GSN or AI inspected the file.
- Optional wording refinement reuses the existing backend-only provider adapter, durable attempt, owner permissions and atomic member/global/pilot allowance. Fake remains default and visibly simulated; live execution requires the existing global, feature and real-provider switches.
- Applying wording is explicit and reversible. It changes only the description draft; product, price, Shop, community, media, rotation, twelve-second showing, exposure accounting and Protected Sales remain authoritative and unchanged.
- Existing Shop Analytics wisdom may contribute one practical experiment only when its current confidence/state supports it. The UI says the evidence does not establish causation.
- Focused acceptance must retain the five-business coaching audit, AI route/fidelity/idempotency tests, Spotlight controls/completion audits, protected-button baseline classification and the production build. Physical seller comprehension and real-model quality remain unproven.

## Bounded voice/chat, analytics guidance and shared pilot successor - 2026-11-28

- Preserve latest authorised base `582cb645bd1cab0e0037ccdbed09179a1d06f757`. The local implementation successor is `0d706d6f4030379783282a71d2ae057bd34b63b9` on `codex/ai-assistance-20261128`. No push, merge, migration, production write, provider call or deployment occurred.
- Shop Control now has one optional Spotlight setup guide that reuses the existing Spotlight product selector, draft setters, media, preview and publish flow. Typed and transcribed answers use the same editable field; the member corrects speech before applying it and may switch modes without losing matching Shop/community, product, draft, message, media or stage context.
- A backend-only transcription adapter reuses the existing AI attempt and allowance tables. Fake remains default; real execution requires the global, transcription and real-provider gates plus a server-only key. Fake output is visibly simulated and cannot masquerade as live AI.
- Optional Shop Analytics assistance receives only the already-displayed deterministic observation, uncertainty, possible explanations, achievable next action and review point. It does not retrieve facts or replace the authoritative reading. The frozen Dashboard Market Wisdom presentation is untouched.
- Writing, guidance and speech share atomic 3/member/day, 100/global/day and 1,000/total-pilot submission limits. Retries and unknown outcomes count. Official standard prices checked 28 November give a conservative application ceiling of USD 10; the USD 15 external provider budget and disabled automatic top-up remain unverified activation blockers.
- Focused backend evidence is `22 passed`, including mocked multipart transcription, shared cumulative allowance, duplicate/unknown handling and explicit non-owner `403`. Voice/chat, writing, bounded-integration, Spotlight controls and Spotlight completion audits pass. The production build passes with 342 modules.
- Actual microphone, accent, browser-permission and physical-device voice-to-typing acceptance remains outstanding. Server-side independent audio-duration decoding is also absent; current duration enforcement uses browser-measured duration plus a server file-size limit.
- Exact capabilities and activation settings are in `docs/AI_VOICE_CHAT_ASSISTANT_CAPABILITY_MATRIX_2026-11-28.md` and `docs/AI_LIVE_PROVIDER_ACTIVATION_PACKAGE_2026-11-28.md`.

## Disabled real-provider and cumulative pilot controls - 2026-11-28

- Preserve prior candidate `2a443de9344738628af0bc79aca297c9e7af89ae`. Provider-preparation implementation is locally committed at `2a6eea2882f9144aca9087d03954612967d02f2f` on `codex/ai-assistance-20261128`; no push, merge, migration, production write or deployment occurred.
- The existing Shop Update service now supports a backend-only `openai_responses` adapter, but the default remains fake and `GMFN_AI_REAL_PROVIDER_ENABLED` defaults off. No live provider request was made.
- Every provider submission atomically reserves member/day, global/day and pilot-period allowance scopes in the existing table. Explicit transient retries count again; timeout/transport ambiguity is durable `unknown` and receives no blind retry. Default limits are 3/member/day, 100/global/day and 1,000/total pilot.
- Only the existing Shop Assets Shop Update composer is wired to the adapter. Market Wisdom and Shop Analytics remain deterministic; navigation, Focus, Community Domain and sharing use existing non-provider paths. Transcription, retrieval and direct external publication remain absent.
- Focused evidence: 55 backend tests passed, including mocked HTTP request/response, invented-response rejection, retry/unknown, expiry, cleanup and atomic cumulative budget cases. Writing-assistance, bounded-integration and Market Wisdom audits passed.
- Community Domain audit runtime dropped from about 112 seconds to about 0.5 seconds by replacing pathological greedy backtracking with equivalent ordered-fragment evaluation. The same single active-domain `OperatingSummaryPanel` presentation-contract failure remains; relevant product sources are unchanged from the preserved candidate, so it is baseline debt, not a regression or pass.
- Live activation remains blocked on official model/price verification, a dedicated provider project with a verified hard budget and automatic top-ups disabled, provider retention controls, synthetic 30-case evaluation and separate rollout approval. See `docs/AI_LIVE_PROVIDER_ACTIVATION_PACKAGE_2026-11-28.md`.

## Consolidated bounded AI local candidate - 2026-11-28

- Work continues only in isolated branch codex/ai-assistance-20261128, preserving commerce base 8d3a4f7894a82c3986025113b4c84b4d468f41bf. The root worktree and production remain untouched.
- Deterministic Market Wisdom Part A is preserved at 883eda91 plus feedback-binding correction 36c7d67b. Fake-provider Shop Update Part B is preserved at 1957495.
- Bounded integrations reuse existing navigation, Shop Analytics, Focus event notes, Community Domain settings and native sharing. They add no commerce, analytics, governance, memory, scheduler, notification or publication engine.
- Focused backend evidence is 40 passed. Frontend Market Wisdom, writing-assistance, sharing, bounded-integration and Dashboard inventory audits pass. The production build passes with 340 modules.
- Broad Community Domain audit runtime timed out; focused Domain coverage passes. Broad Demand Box, Marketplace and VoiceNoteRecorder protected-audit failures are unchanged baseline debt. No blocked audit is represented as passed.
- Live providers remain disabled. The local provider is fake; real transcription, retrieval and direct social publication are absent. See docs/AI_LIVE_PROVIDER_ACTIVATION_PACKAGE_2026-11-28.md.
- No push, merge, production migration, production-data use, external publication or deployment occurred. See docs/AI_COMBINED_LOCAL_RELEASE_CANDIDATE_2026-11-28.md and register section 41.

## Production acceptance closure and deploy-hook incident - 2026-11-28

- Production frontend and backend remain live on d95453c7ea89f29235ac4511ff6a2d9cd99f81e7. This acceptance cleanup does not authorise or trigger another deployment.
- TrustSlip first-paint acceptance is passed. The application intentionally presents the approved setup surface before a holder document exists. The live audit now expects data-gsn-trustslip-setup-only=true and Choose purpose and community first. rather than the later holder-certificate selector. The focused live rerun passed: Trust Passport first surface 5215 ms; TrustSlip setup first surface 1313 ms; no browser errors. No TrustSlip application code changed.
- Safe production buyer/seller smoke requires two explicitly authorised test accounts and a clearly labelled test-only Shop product. Each tester signs in directly and keeps their own credentials. The buyer opens the exact product, opens the write-free purchase check, confirms one quantity with To be agreed, and verifies one private request/conversation. The seller opens the single in-app notification and replies Smoke acknowledged - no sale or payment. The buyer verifies the same conversation after a normal return or reauthentication. Record only account IDs, product/request/conversation IDs, notification count, timestamps and outcome. Cancel the test request where the existing UI permits; otherwise leave it clearly labelled and make no agreement.
- The smoke must not modify ordinary members, issue or accept a Trade Record, send bank details, report or acknowledge payment, mark dispatch/collection/fulfilment, or create TrustSlip evidence. No production test accounts are named in repository configuration, so the live smoke remains blocked until the founder explicitly identifies two legitimate authorised accounts.
- Security finding: GitHub still contains an ordinary Actions variable named RENDER_API_DEPLOY_HOOK_URL; treat its value as compromised. A repository secret with the same name exists, and .github/workflows/render-deploy.yml already reads only secrets.RENDER_API_DEPLOY_HOOK_URL. The current backend path does not trust or call that hook; it requires RENDER_API_KEY and an exact service/commit deployment.
- Render's documented compromise response is dashboard-only **Regenerate Hook**. The connected Render API tools expose no deploy-hook create/revoke operation, and this session has no authenticated browser surface. Therefore the old hook has not been revoked, the existing secret has not been represented as a rotated replacement, and the ordinary variable has not been deleted prematurely. Required owner action: in gmfn-api settings regenerate the deploy hook without invoking it, copy the replacement directly into the GitHub Actions secret, verify only the secret name, then delete the ordinary GitHub variable. Never paste either URL into chat, logs, commits or reports.

## Outstanding completed-work release preparation - 2026-11-28

- Confirmed production frontend and backend are both live on `074249d3aabae65e84131992106d27ff3f047eb0`. The production PostgreSQL `alembic_version` is `20261126_add_demand_response_read_state`.
- The migration-safe release boundary is `36c7d67b2ab5e5b637cc5f626382c8430b75353f` on `codex/release-outstanding-20261128`. It contains only the completed Vault commerce continuation and deterministic Market Wisdom mentorship commits `6afb1b3e`, `8d3a4f78`, `883eda91` and `36c7d67b`.
- This release boundary adds no migration and changes no dependency manifest. Render's normal `alembic upgrade head` pre-deploy command should therefore be a no-op at the existing production head.
- The later AI writing/provider/voice candidate remains preserved at `7761b5e79dd04dfee98fa73aeb7b0ef45be108c4` and is excluded from this release. Its `20261128_ai_assistance_attempts` migration was authorised only for isolated testing, not production. Live AI calls, external posting, automatic top-ups and unapproved financial capabilities remain disabled and absent from this release.
- Focused release evidence passed: `75` Vault, Demand Supply, Market Wisdom and privacy backend tests; Vault, Market Wisdom, authenticated-return, entry/auth and route-fallthrough audits; single Alembic head; backend compilation; production TypeScript/Vite build (`340 modules`); and the three browser visual audits when run in an authorised execution environment.
- Broad protected-button freeze remains red on exactly the production-baseline signatures: three Demand Box smooth-scroll calls, the Demand Box no-jump expectation, Marketplace overscroll and four raw `VoiceNoteRecorder` buttons. The candidate and `074249d3` produced the same signatures. The three sandbox `spawn EPERM` blockers passed when rerun outside the sandbox.
- The broad link audit also remains red on the same nine production-baseline expectations in `pwaInstall`, Shop Assets and Shop Gallery. None of those product files or dependency manifests changes in this candidate.
- Local rollback/reference branches preserve `backup/production-20261128-074249d3` and `backup/ai-local-20261128-7761b5e7`. The dirty root worktree and all existing local worktrees remain untouched.

## Vault commerce sign-in and Trade Record handoff correction - 2026-11-28

- Preserved Vault candidate `6afb1b3edfbc765626fc04d58941ecc51f288312` and baseline `074249d3aabae65e84131992106d27ff3f047eb0` on `codex/vault-commerce-20261128`. This correction remains local; production, Render, GitHub, schemas and migrations are untouched.
- Exact Vault sign-in continuation now allows only one safe single-segment `/vault/{token}` return target. External, protocol-relative, malformed, nested and encoded-slash paths remain rejected. Authentication reopens the same private offer but never confirms a request automatically.
- Root cause of `DemandBox match handoff not found`: the confirmed Vault purchase stored an exact server-validated `purchase_intention:v1` product and Shop, while the Trade Record resolver still required that private product to qualify as an ordinary visible Demand Box match. The request, conversation and notification were valid; only the later handoff was incorrectly rejected.
- The resolver now accepts an exact persisted purchase intention only when the request owner created it and the active product, active Shop, community, product seller and Shop owner all still agree. Only the exact buyer or seller can open it. Once that direct intention exists, altered product or Shop identifiers fail closed instead of falling back to organic matching. Existing ordinary Demand Box matching remains unchanged.
- Exact isolated evidence passed against `C:\tmp\gsn_vault_acceptance_6afb1b3e.db`: seller `GSN-U-ACCEPTSELLER` resolved request `3`, product `142`, Shop `131` and `Vault acceptance leather shoes` with `PERSISTED_PURCHASE_INTENTION` and `VAULT_ORIGIN`. The read-only handoff created no Trade Record.
- Validation passed: all `47` focused Demand Supply and Vault backend tests, including actual private Trade Record creation, outsider rejection and tampered product/Shop rejection; authenticated return-target, route-fallthrough and Vault integrity audits; production TypeScript/Vite build (`339 modules`); and diff integrity. The first build attempt was blocked by sandbox `spawn EPERM`; the identical escalated build passed.
- Manual phone acceptance has proved the exact private offer, sign-in return, one request, one private conversation and correct buyer/seller content. Seller creation and the remaining payment/dispatch continuation should now be resumed from the same request; do not create another Vault request to substitute for this evidence.
## Vault commerce continuation local candidate - 2026-11-28

- Preserved baseline `074249d3aabae65e84131992106d27ff3f047eb0` on `codex/vault-commerce-20261128`. This is a local implementation only; no push, merge, migration, production write, Render trigger or deployment is authorised or performed.
- A successfully opened exact private Vault offer now uses `Request to buy` when priced or `Request quote` when unpriced. It preserves quantity, fulfilment and one stable request identity through sign-in, reopens a write-free check and writes only after explicit `Confirm request`.
- The public open issues a short-lived signed continuation scoped to the exact link, block, product and Shop. Authenticated resume consumes no additional view and issues a short-lived buyer-bound purchase proof. The purchase route revalidates buyer, exact scope, revocation, link expiry, product/block/Shop state, Community Domain policy and entitlement immediately before reusing the existing Demand Box transaction engine.
- The final allowed view remains visible and can complete its bounded continuation; a later open is exhausted. Revocation and other live-state failures still stop continuation. Vault attribution is stored in existing purchase activity, while signed continuation/purchase tokens are not persisted there.
- Replay with the same client request identity returns one request, one initial private thread and one actionable seller notification. The existing Trade Record, seller banking, payment reporting and fulfilment lifecycle remain unchanged. There is no schema, migration, new messaging engine, payment guarantee or inspection guarantee.
- Honest boundary: the Vault URL remains a bearer invitation, not a named-recipient invitation. The commercial continuation becomes bound only after a member signs in.
- Passed: 11 focused Vault/purchase tests, Vault access integrity audit, Python compilation, `git diff --check`, TypeScript and Vite production build (`339 modules`). Physical two-account phone acceptance remains pending and is not claimed.

## Community Demand Box matched-product sales-first local candidate - 2026-11-27

- Preserved base `0a42bffc5a3a7e868f9bb66988239b13f2a1430a` on `codex/demand-box-complete-journey-20261126`. AI and writing-assistance work are suspended. No push, merge, migration, production write or deployment is authorised by this batch.
- A reliable active Shop-product match now leads with `Request to buy` when priced or `Request quote` when unpriced. `Ask seller` remains a secondary enquiry and does not create a purchase intention.
- The compact confirmation is write-free until `Confirm request`. Confirmation revalidates the open demand, exact product, Shop, ownership and requester, then saves quantity, fulfilment, price mode and source on the existing community request, opens its existing private participant conversation and creates one focused seller notification.
- Stable retry identity makes exact replay idempotent. Changed terms conflict instead of silently overwriting the saved request. The seller later restores the same product/Shop terms and can continue the existing Trade Record, payment-reporting and fulfilment lifecycle.
- A general responder without a validated Shop product remains conversation-only. GSN does not invent a product, Shop, availability, price, agreement, payment verification or transaction context.
- Passed: all 35 focused backend tests; Demand Box front-package and expanded-search audits; TypeScript and Vite production build (`340 modules`); and the focused phone smoke at `360x780`, `390x844` and `430x932`. The broader Marketplace lane audit remains red on an unchanged baseline `MarketplacePage` rule.
- The broad protected-button freeze remains red on the same base-state `VoiceNoteRecorder` raw buttons, Demand Box smooth-scroll/no-jump rules, Marketplace overscroll and Shop Control video-selection expectation, with one dashboard browser timeout. The two flagged Demand Box scroll calls are present at `0a42bffc` and absent from this diff; all other flagged product files are unchanged.
- Physical two-account phone acceptance remains required and must not be inferred from automated browser evidence.
## Shop authentication and seller-notification correction - 2026-11-27

- Preserved base `a43fda11df4e7b2c54aa05064bde697d9006131c`; local Shop successor is `45a34b4e0a03a6613aa901ae833dac83710a8a59` on `codex/demand-box-complete-journey-20261126`. No push, merge, migration, production write or deployment occurred.
- Login now preserves existing safe `/app` returns plus one exact single-segment Public Shop path with seller/product context. External, protocol-relative, malformed, backslash and nested Shop returns are rejected. Authentication still never confirms a purchase.
- Product purchase-intention seller notifications alone include `focus=conversation`. Ordinary Demand Box and product-enquiry destinations remain unchanged; replay still produces one request, one initial private thread and one seller notification.
- Passed: executable return-target cases, entry/auth, route-fallthrough, Community Domain continuation, Public Shop action inventory, all 24 marketplace-request tests, `git diff --check`, and the TypeScript/Vite production build (`340 modules`).
- The broad protected-button freeze remains red on the same recorded VoiceNoteRecorder, Demand Box smooth-scroll/no-jump, Marketplace overscroll and Shop Control video-selection baseline signatures; three visual sub-audits were also blocked by sandbox `spawn EPERM`. None of the flagged product files changed in this correction.
- Physical-phone acceptance was not run. A fresh signed-out buyer with no Shop must still verify exact product return without buyer-Shop creation and immediate visible conversation after opening the real seller notification.
- The canonical working philosophy/decision master is now `docs/GSN_PHILOSOPHY_AND_DECISION_REGISTER_CURRENT.md` version 0.31. Its imported source tail contained unrelated sensitive web-session data; that tail was excluded from the repository.

## Public Shop Sales-First Batch 1 local candidate - 2026-11-27

- Baseline `92ce2d698f95cd846e98f82c61dbce089ab681d8` remains preserved on `codex/demand-box-complete-journey-20261126`. This is a local successor batch only; no push, merge, migration, Render trigger, production write, AI work or deployment is authorised or performed.
- An opened active Public Shop product now uses `Request to buy` when priced and `Request quote` when unpriced. It opens a compact write-free confirmation with quantity and Collection, Delivery or `To be agreed`; the copy separates request, agreement, payment report and bank verification. `Ask seller` remains a secondary enquiry.
- Signed-out purchase intent returns through sign-in to the exact Shop/product and reopens the check without confirming. The product is revalidated before the explicit write. The draft and stable client request identity survive an uncertain submission, and the primary purchase path does not fall back to WhatsApp or copied text.
- Explicit confirmation reuses the existing protected marketplace-request endpoint and opens the exact private Demand Box conversation. The backward-compatible response now reports whether an existing request was reused and its current persisted Trade Record stage. Reuse shows saved terms, warns that new Shop selections did not amend them and retains original Spotlight attribution.
- Backend authority remains unchanged: visible active product, active Shop, seller/Shop/product/community ownership, membership and self-purchase checks still govern the write. The existing request, one private conversation, seller notification, Trade Record, direct-seller payment reporting and fulfilment engine remain the only transaction infrastructure; there is no schema change.
- Focused evidence passed: Public Shop action inventory, all 24 marketplace-request tests covering replay/reuse/privacy/ownership/attribution/continuation, mocked 390x844 Shop purchase smoke, Demand Box front-package audit, Python/JavaScript syntax, TypeScript/Vite production build and diff integrity. The broad protected-button freeze remains red on pre-existing raw `VoiceNoteRecorder` buttons, Demand Box smooth-scroll/no-jump rules, the Marketplace fixed-card overscroll rule and one Shop Control video-selection regex. The recorder, response panel, Marketplace page, Shop Control page and all three failing audit files are byte-identical to baseline `92ce2d6`; the two flagged Demand Box smooth-scroll statements and absent no-jump signature are also unchanged from that baseline. No assertion was weakened to hide them.

## DemandBox GSN-prepared Trade Record documents - 2026-11-27

- Founder-approved local correction replaces the seller's blank Trade Record form and false quantity-one/NGN defaults with `Make this agreement official`. The existing authenticated demand/product/Shop handoff remains the authority; GSN pre-fills the structured product, quantity, fulfilment, listed price, currency, calculated total and practical fulfilment note. Opening the review writes nothing.
- The seller confirms only truthful final terms. Quantity remains correctable behind one secondary disclosure; final total, currency, payment timing and terms remain explicit. `Confirm and send terms` creates the existing seller-issued server record, while buyer acceptance/amendment, same-record reissue, direct-seller payment code, buyer payment report, seller acknowledgement and Merchant Verification fulfilment remain unchanged.
- Every persisted Trade Record now exposes one collapsed private `GSN transaction document` in the same conversation. It reuses the existing GSN headed-paper component and shows timestamp, code, participants, Shop, item, quantity, final total, fulfilment, terms and a truthful stage title. Buyer payment reporting is not called payment receipt; seller acknowledgement explicitly says GSN did not independently verify the transfer.
- `Print or save PDF` isolates the record for browser printing. `Share record copy` uses the native share sheet with copy fallback. Both omit the private conversation and seller bank details and preserve the non-escrow, no-bank-verification, no-warranty and no-automatic-delivery-proof boundary.
- Marketplace was deliberately not removed: its frozen Trade Records surface is already a read-only historical archive/pointer. It does not create, edit or progress transactions, so removing it would damage retrieval without reducing transaction complexity.
- Changed scope is frontend and documentation only: `DemandResponsePanel`, `DemandBoxPage`, new `GsnTradeRecordDocument`, focused DemandBox audit/smoke, frozen spec and acceptance documentation. No backend route, permission, schema, migration, payment rail, production data, push, merge or deployment changed.
- Verification passed: focused DemandBox front-package audit, TypeScript/Vite production build (`339 modules`), all eight protected-trade backend lifecycle tests, JavaScript syntax/diff integrity, and the DemandBox phone smoke at `360x780`, `390x844`, and `430x932`. Physical buyer/seller confirmation of the new prepared form, printable document and native phone share sheet remains pending and is not claimed.

## Spotlight video rejection correction and final local acceptance - 2026-11-27

- Comparison baseline `8debf98f609fccbca28dac27036993564d169c2d` remains preserved on `codex/demand-box-complete-journey-20261126`. The correction is a local successor only; no push, merge, migration, infrastructure change, Render trigger, production write or deployment occurred.
- The founder's exact rejected video was not supplied and the original production observation remains unreproduced. The local phrase `not qualified` does not occur in the Spotlight submission path. The equivalent proven failure was Shop Control Free Spotlight -> Add video -> browser metadata preflight, before upload, server preparation, campaign publication or exposure qualification, with `GSN could not verify this video. Use a playable MP4, WebM, or MOV file.` Missing/delayed metadata or a browser metadata error was incorrectly treated as permanent invalidity.
- Shop Control now treats unavailable browser metadata as recoverable uncertainty for a bounded source, preserves the selected file and words, and uses the existing authenticated server preparation as authority. A verified server result becomes the review preview; an interruption preserves the draft and gives a concrete retry. Proven low resolution, sub-second duration when known, extreme aspect ratio, oversized or server-unprocessable media still fails truthfully. No silent crop, mute, replacement or publication was added.
- Focused video evidence passed: local Chromium metadata simulation for known-good, delayed metadata, metadata error and genuinely low-resolution input; interrupted upload/retry phone smoke with one final publication; and eight real ffmpeg/backend tests for physical trim/normalisation, silent-video audio addition, unreliable duration, unknown FPS, genuine low FPS, genuine sub-second output, server verification and intended sound. The founder's unavailable original file is not represented as tested.
- Exposure and entitlement remain unchanged: a prepared file is not a campaign, delivered exposure, entitlement, payment or sale. Images rotate for 5 seconds; current scenario policy maps 7-second video to 8 seconds, 9 to 9 and 12 to 12. Dwell starts only after effective media readiness. Hidden, pending, failed and unusable media receive no qualification or delivered-exposure credit; failed video may use the existing ready image fallback only after that image is actually ready. No allocation was added.
- The isolated two-user API acceptance passed on the exact local candidate with FastAPI TestClient, a per-process disposable SQLite database and synthetic buyer `1`, seller `2`, outsider `3`, Shop `131`, product `141`, campaign `151` and broadcast `161`. The seller received exactly one persisted in-app `Private request for you` notification for the initial request; no external push, SMS, WhatsApp or real-money destination was configured or invoked.
- The same acceptance run proved one idempotent purchase request, one initial private thread, immediate buyer and seller access, outsider rejection, seller-issued Trade Record, buyer terms acceptance, direct seller payment instructions, signed-out denial, recovery of the same transaction after reauthentication, buyer payment reporting without bank confirmation, seller receipt acknowledgement, seller release, buyer receipt confirmation and final `MUTUALLY_CONFIRMED` fulfilment. Database counts remained one request, one initial thread and one Trade Record.
- Final-candidate phone checks passed at 390x844 for write-free confirmation-card opening, one confirmation write, immediate exact conversation access, keyboard visibility, no horizontal overflow and back/forward replay without duplication. `BackgroundSessionGuard` also passed: backgrounding closed the session, return required sign-in and hidden/returning state recorded zero qualification or impression. This is headless Chromium evidence, not a physical-device claim.
- Final gates passed: the eight-case Spotlight timing policy, Public Shop Spotlight product-action audit, media-quality audit, JavaScript syntax checks, `git diff --check` and the TypeScript/Vite production build (`338 modules`). The broad Spotlight presentation-contract audit remains red on two canonical-outage/duplicate-refill regex expectations; both that audit file and its owner-visibility smoke are byte-identical to baseline `8debf98`, so assertions were not weakened and the failures are recorded as pre-existing rather than regressions.
- The three authorised visual passes remain retained: Dashboard passport (`29.8s`), Shop Control analytics (`38.3s`, with the existing duplicate React-key warning) and trust infrastructure (`57.1s`). They were not rerun merely to substitute for missing physical-device evidence. A physical buyer/seller phone pass and the founder's original rejected asset remain the two precise unavailable prerequisites.

## Spotlight combined correction and acceptance candidate - 2026-11-27

- Candidate `2d84654bbd0dc90f8d9dcb9ee7e8015a972b2399` was investigated before correction on `codex/demand-box-complete-journey-20261126`. This batch remains local: no push, merge, migration, Render trigger, production write or infrastructure change occurred.
- Public Shop now preserves the complete owner-supplied Spotlight picture/video with `contain`, and stable exhausted inventory states that no other Spotlight is ready instead of promising an indefinite preparation state.
- The explicit Spotlight product handoff opens the existing guided creator directly at the validated empty numbered space. Merely opening or previewing the creator writes nothing; only `Post item` creates the product and returns its exact saved identity.
- Ordinary in-app return preserves a live local Spotlight file. A hard refresh can restore only serialisable words, URLs and settings, so the owner receives an explicit reselection warning and the saved product picture is never silently substituted for the lost local Spotlight picture.
- Focused browser acceptance passed real 7/9/12-second MP4 readiness, delayed readiness, failed-video fallback, image/image, image/video, video/video and video/image transitions, sound continuity, fullscreen open/close, `contain`, 360/390/430 geometry, replay, retry, expiry and the existing background privacy sign-in gate. The complete Spotlight owner-visibility smoke passed in `255.3s`.
- Focused commerce evidence passed: four backend tests prove deterministic private request/thread reuse, one seller notification, exact advertisement attribution, owned public-product validation, invalid Shop/community/product rejection and canonical GSN House routing. The three-plus Spotlight draft, purchase and ordinary product journeys also passed.
- Additional green gates: Public Shop product-action, premium-media, presentation, controls, Shop Control inventory and Public Shop inventory audits; JavaScript syntax checks; `git diff --check`; and the frontend production build (`338 modules`).
- Broad protected-button failures are not regressions from this batch: raw `VoiceNoteRecorder` buttons plus DemandBox smooth-scroll/no-jump and Marketplace overscroll rules exactly match the recorded pre-batch baseline. Three visual sub-audits were blocked by sandbox `spawn EPERM`. The broad three-plus audit also retains an unchanged Marketplace DemandBox-shortcut baseline failure; the focused Spotlight modes are green.
- Physical two-user/device acceptance remains unverified and is not claimed: this workstation has no `adb` installation and no authorised buyer/seller test-account references. A real-device pass must still confirm publication, buyer confirmation, immediate conversation access, exactly one seller notification, Trade Record, payment continuation and fulfilment.
- Security-contract truth: backgrounding the authenticated app intentionally closes the session through `BackgroundSessionGuard`; this batch proves no hidden qualification/impression and return through sign-in. It does not falsely claim playback resumes after backgrounding.

## Spotlight sales-first correction implemented locally - 2026-11-27

- Founder-authorised local batch implemented on `codex/demand-box-complete-journey-20261126`; no push, merge, migration, Render trigger or production deployment was performed.
- Shop Control now explicitly links an active community-visible product owned by the publishing Shop. The blank choice remains a general Shop promotion. `Add a new Shop item` reuses the existing guided numbered-space product flow, stores the serialisable Spotlight draft in tab session storage, and returns with the saved product selected; opening that flow creates nothing.
- Direct Spotlight publication now validates product, Shop, seller and community ownership, stores `source_product_id` on the existing campaign, includes it in content/replay identity, and fails closed if a formerly linked product becomes private or its ownership no longer matches.
- Public Shop now uses `Request to buy`, `Request quote`, `View shop`, or GSN House `Contact advertiser` according to verified source context. It no longer infers booking, stock or availability from category, wording or advert expiry, and it never routes `GSN-HOUSE` to a synthetic Shop.
- Explicit buyer confirmation reuses the existing protected DemandBox request, one deterministic private buyer-seller response thread, existing Trade Record, seller banking and fulfilment continuity. Campaign and broadcast ids are stored in the existing purchase-intention activity JSON. Retry and active-request reuse create no duplicate request, conversation or seller notification.
- Backend regression evidence uses separate authorised buyer and seller users and proves one response plus one targeted seller notification per request, exact attribution, ownership rejection, private-product rejection, stale-product fail-closed behavior, and same-key publication replay. A live two-browser/account journey was not available and is not claimed.
- Passing validation: four focused marketplace request/public-Shop tests, the existing GSN House canonical publication test, Public Shop Spotlight product-action audit, Spotlight presentation audit, Public Shop button inventory, Shop Control button/field inventory, Python compile, `git diff --check`, and the frontend production build (`338 modules`).
- The mandatory broad protected-button freeze remains red only on documented unrelated baseline debt: raw `VoiceNoteRecorder` buttons, DemandBox smooth-scroll/no-jump rules, a Marketplace overscroll rule, and visual audits unable to start because port `5173` is already occupied. The batch-related Shop Control inventory is green after freezing the one approved selector and one guided-product action.
- Browser limitation: ordinary same-page product creation preserves selected local media in React state, and serialisable text/URL/settings survive a refresh; browser security prevents reconstructing an unsaved local `File` object after a hard refresh, so the owner must reselect that local file if they refresh during the handoff.
- Production remains on frontend `b4caf88c5e87717c568d270395f41a55d2fbd6f3`; this batch is local-only and awaits a separate deployment authorisation.

## Spotlight empty-state owner plus restored - 2026-11-27

- Root cause: the approved owner-only `Add Spotlight` plus still existed, but the complete Spotlight action row used `display: none` whenever no Spotlight record was saved. The create shortcut was therefore unreachable in the exact empty state where the owner needed it.
- `ShopGalleryPage` now keeps a single 48px owner plus visible when Spotlight is empty, hides visitor/commercial actions until a real Spotlight exists, and keeps the existing create-versus-manage route, community context, origin/back state, and no-write-on-open contract.
- The shortcut remains outside advert self-action gating, so its visibility belongs to exact shop ownership rather than the currently rendered advert action state.
- Verification passed: focused 390x844 owner-empty Spotlight browser proof, TypeScript/Vite production build (`338 modules`), JavaScript syntax checks, and `git diff --check`.
- Known baseline debt remains: the broad three-plus, Public Shop inventory, and Spotlight presentation audits still contain stale Marketplace and retired contact-action expectations from before the deployed purchase-intention controls. They were not weakened or represented as green.
- This fix is local-only until it joins a successful batch and receives explicit deployment approval. Do not deploy it alone.

## Frontend batch deployed - 2026-11-27

- Render frontend is live on `b4caf88c5e87717c568d270395f41a55d2fbd6f3`; the API remains intentionally unchanged on `08cb1e8c782c002178dc81ae20cf306c66d0417f`.
- The outstanding production difference is frontend/workflow/docs only; there is no `gmfn_backend` or `render.yaml` change, so the API must not be redeployed with this batch.
- Release review found and corrected a preferred-recipient state loop in `DemandResponsePanel`: after a requester manually closes the preselected seller thread, participant refresh no longer forces it open again. A later explicit seller focus still reopens it.
- Exact live-SHA comparison found two additional regressions introduced by the pending read-only Trade Records archive: the lazy parent still passed 23 removed live-trade props, and the touch audit still expected the removed `next-step` surface. Dead wiring is removed and the audited surface is now `archive-guidance`.
- The DemandBox phone smoke now preserves non-owner action privacy, tests buyer-only `Buy now` and `Chat` on an owned request, follows the current `focus=conversation` route contract, uses stable disclosure locators, respects the shared 360ms repeat-tap guard, and accepts the intentional 96px compact Shop action.
- Passing release-relevant gates: production TypeScript/Vite build, DemandBox front package, Marketplace front package, Marketplace touch blockers, Marketplace lazy-data boundaries, PWA boot recovery, and the complete DemandBox phone journey at 360x780, 390x844, and 430x932.
- The broad protected-button freeze remains red from separately documented existing debt: raw `VoiceNoteRecorder` buttons, DemandBox smooth-scroll rules, and unrelated visual sub-audits. Exact audits against live SHA `08cb1e8c` confirm the broad Marketplace button inventory and trusted-trade lane were already red before this batch; they are not represented as green or fixed here.
- Deployment evidence: GitHub Actions run `45956679357` succeeded; Render frontend deploy `dep-dc4iq1rl550s739g1cbg` reached `live` on the exact approved SHA; public build-marker and no-store checks passed; every API deployment step was skipped.

## Batch-first deployment is now mandatory - 2026-11-27

- Successful jobs are committed and accumulated locally; they are not pushed,
  promoted, or deployed one by one.
- A coherent combined batch must pass its relevant checks and receive explicit
  product-owner approval before promotion to `main`.
- `Trigger Render Deploy` remains manual-only and is dispatched once for the
  final batch SHA. Same-SHA active/live deployments are reused, and the deploy
  hook remains fallback-only to the Render API path.
- Only an urgent production outage or security repair may bypass the batch
  accumulation wait. Validation, owner approval, exact-SHA deployment, and
  deployment evidence remain mandatory.

## Render frontend duplicate-trigger fault repaired - 2026-11-27

- The manual `Trigger Render Deploy` workflow previously ran both the frontend
  deploy hook and exact Render API trigger whenever both credentials existed.
  One workflow dispatch therefore created two frontend builds for the same SHA.
- The exact-commit Render API path is now primary. The deploy hook runs only as
  a fallback when the API path is unavailable.
- A repeated manual dispatch now reuses an existing active or live frontend
  deploy for the exact commit instead of starting another build. Failed or
  deactivated deploys are not reused, so a legitimate retry remains possible.
- The workflow remains `workflow_dispatch`-only and Render frontend Auto-Deploy
  remains off. No Render deploy, billing change, environment change or service
  restart is part of this workflow correction.
## Spotlight Phase A functionality candidate - 2026-11-25

- Work remains uncommitted in the preserved isolated worktree on `codex/spotlight-unified-frame-review-20261125` at pre-change HEAD `756f94076889b11cfba4de2be60e009b695c4daf`. No push, merge, deployment, dependency installation, new worktree or production write occurred.
- Private product Save now treats an explicit local `false` as authoritative, so Save -> Unsave -> Re-save works even when the original Public Shop payload said `is_saved: true`. Failed requests leave the last confirmed state intact, and incomplete success payloads fall back only to the requested target state.
- The existing authenticated `GET /marketplace/products/saved` API now has a frontend wrapper and a bounded, lazy `Saved products` disclosure inside Marketplace `Shops & Services`. It filters Vault-private rows, shows no public save count, and returns each item to its canonical Public Shop product rather than adding another page.
- Spotlight visitor sharing is labelled and instrumented as `Share`. The existing owner-only `Paid Repost` handoff, pricing and entitlement path remain unchanged.
- Authenticated ownership is checked against the advertised source Shop, not merely the host Public Shop. While that check is pending or unavailable, self-save/contact/follow actions stay blocked; confirmed source-Shop owners do not receive them. Owners of the host Shop can still act as visitors on another Shop's advertised product, and existing owner management controls remain.
- No Spotlight rotation, selection, qualification, exposure, fairness, dwell, media, payment, pricing, entitlement, permission API, backend route, schema or persistence behavior changed.
- Passing lightweight checks: Phase A Spotlight product actions, Marketplace front package, Public Shop button inventory, share/tag actions, Spotlight controls, Spotlight presentation contract, Spotlight premium media, Spotlight system feed, JavaScript diff whitespace.
- Unverified under current storage restrictions: TypeScript/Vite build, Spotlight presentation-policy transpile test and browser behavior. `typescript`, `vite` and `@playwright/test` remain unavailable and were not installed. The broad Marketplace inventories also retain stale pre-existing count/directory failures; Phase A adds two authorised saved-product action templates. The protected-button suite additionally retains its documented DemandBox/voice raw-action failures and Playwright-dependent gaps.
- Free space remained approximately `31.5 GiB`, above the founder's `20 GiB` stop threshold.

## Founder-approved unified Public Shop Spotlight layout - 2026-11-25

- Work stayed isolated on `codex/spotlight-unified-frame-review-20261125`, based on `359b691ece9523ca95887cb34029ad465469a111`. The local frontend release-candidate commit is `6c70d322cf0e5d72cbceddc006b655bdc04538f2`.
- The compact `P&S Update` ticker now includes the current shop community, falling back to the active Spotlight community and never hardcoding the screenshot's example location. Its 44px contract, owner-only Shop Update shortcut, rotating message and deliberate voice control remain intact.
- Public Shop Spotlight now uses `data-spotlight-layout="unified-spotlight-stage"`: the former separate white information card no longer occupies vertical space, its source/title/description/facts remain available through a bounded in-media disclosure overlay, and the existing Spotlight badge, owner-only `+` and source-aware WhatsApp/call action sit in one normal-flow row below the media.
- Compact media height is `clamp(510px, 66svh, 620px)` and wider presentation uses `clamp(500px, 64vh, 680px)`. Existing `contain` media fit, active video identity, audio state, loading/fallback behavior, reduced-motion handling, loop, dwell, qualification, rotation, selection and fairness logic were not changed.
- Focused verification passed: Shop Diary Phase 1, Public Shop button inventory, Spotlight controls, presentation contract, premium-media audit, system-feed audit, eight presentation-policy cases, TSX transpile diagnostics, JavaScript syntax checks and `git diff --check`.
- The broad protected-button audit still reports unrelated pre-existing raw DemandBox/voice/media actions. Its browser sub-audits also cannot start because `@playwright/test` is not installed in any preserved dependency tree.
- Production build and fresh 360/390/430 browser screenshots remain unverified because the storage recovery removed every complete frontend dependency tree. `npm run build` stops before compilation because `tsc` is unavailable; browser smoke stops because `@playwright/test` is unavailable. No package installation was performed under the storage directive.
- The only preserved pre-change fixture image is `frontend/screenshots/spotlight-unified-frame/before/public-shop-live-spotlight-before-390.png` with SHA-256 `9647A5891771D30F15FD0CE6842F31469C6E71C07D22A7E455F1D5C2F8CE11C4`. It is historical evidence, not a newly captured exact-baseline screenshot. No post-change screenshot is claimed.
- Free space was `31.833 GiB` at verification start and `31.728 GiB` before the release-candidate handoff. The 20 GiB founder threshold remained protected. No cleanup, clone, new worktree, dependency installation, push, merge, deployment, cloud upload or production change occurred.

## Expanded Spotlight premium media presentation - 2026-11-24

- The expanded Live Spotlight keeps the approved integrated `P&S Update` structure while presenting the advert as one continuous premium dark-navy media surface; the removed `GSN TODAY` interruption remains absent.
- Expanded Spotlight images now preserve their complete proportions with `contain`, use natural colour without artificial saturation, request an appropriately sized high-priority active image and preload only the governed next image at low priority.
- Shared media surfaces keep their previous rendering defaults. Natural-colour treatment is deliberately opt-in to the expanded Public Shop Spotlight so unrelated Shop, Marketplace and Dashboard media do not change.
- No upload/storage API, transcoder, adaptive-streaming provider, rotation, serving, payment, publication, privacy or consent authority changed. Frontend presentation cannot recover detail absent from the owner's original media.
- Focused verification passed: `audit:spotlight-premium-media`, `audit:spotlight-controls`, `audit:spotlight-presentation-contract`, `test:spotlight-presentation-policy`, `git diff --check` and the production frontend build. The broader `audit:media-quality-gate` could not run because this approved baseline does not contain `gmfn_backend/requirements.txt`.
- This work remains a local release candidate only. No push, merge, Render deployment or production configuration change was performed.

## Public Shop product preference and similar discovery - 2026-11-24

- Founder-approved visitor refinement keeps the ordinary Public Shop grid compact: closed product cards retain the product name, exact seller-entered price/currency and one open `+`; seller messaging is deliberately deferred until that exact product is opened.
- Opening a product now reveals one ordered vertical action rail beside the media: close, product heart, ask availability, share, then see similar products. The heart reuses the existing product-save authority as product preference evidence; it does not follow the Shop.
- `Ask availability` reuses the existing native Shop-to-DemandBox enquiry authority and prepares the truthful question `Is this product still available?`; the existing WhatsApp fallback and Shop-owner control separation remain intact.
- Open product details show the product name, concise description, exact seller-entered price/currency and the Shop's safe city/area. The Shop name is not repeated inside its own product card.
- `See similar products` reuses `/discover` and the existing public-product search contract. It excludes the source product, preserves each seller's own currency without conversion or cheapest ranking, and provides a return path to the originating product.
- No backend route, schema, migration, payment, Shop-follow, Protected Trade, taxonomy-repair or public-discovery activation rule changed.
- Verification passed: `npm.cmd run build` and `npm.cmd run audit:shop-gallery-button-inventory`. The broad protected-button gate still reports unrelated pre-existing raw DemandBox/voice controls and a dashboard browser timeout; the Public Shop inventory and relevant protected visual checks pass.

## DemandBox reliable-match Phase 0-1 - 2026-11-22

- Founder-authorised local-only implementation preserves the existing DemandBox request, protected voice, private replies, lifecycle, Shop/product destinations, Ask Community and governed one-hop relay.
- `find_supply_for_demand()` now ranks all eligible candidates before applying the result limit. Evidence combines product title/description relevance, area compatibility, selected-community preference and recency. Paid Spotlight and trust posture remain excluded.
- A reliable result requires product-title overlap, demand-title evidence in the product description, or at least two relevant description overlaps. Shop-name context alone is rejected. This deliberately avoids presenting weak or accidental matches as useful supply.
- The selected community is preferred when comparable, while an already-authorised stronger wider-community result remains eligible. Community relationship is never presented as professional verification or guaranteed trust.
- An opened request immediately shows at most three compact reliable listings. The page says availability and suitability are unconfirmed, removes the extra View matches step, and preserves the complete request/voice/reply surface as the dominant content.
- Realistic regression cases cover plumber, mechanic, ogili, vegetables, plural variation, irrelevant listings, recency, result limiting and community/relay relationships. `ogiri` is not silently guessed to mean `ogili`; safe typo/fuzzy handling remains a known future question rather than an invented Phase 0-1 capability.
- Mobile smoke passes at 360x780, 390x844 and 430x932. Screenshot evidence is generated locally at `tmp/gsn-demandbox-phase01-matches-390.png` and is not a production artifact.
- No route, API, database schema, migration, permission, payment, delivery, Shop Diary, Spotlight or TrustSlip behavior changed. No merge, push or production deployment is authorised by this work.

## DemandBox respond-in-place simplification - 2026-11-22

- Founder-approved correction removes the second `Listen & reply` / `Reply privately` navigation step from an opened DemandBox request. `View request` remains the single phone opening action.
- The opened request now shows its complete written message, protected request voice note when present, existing private exchange and inline text/voice reply composer together. Technical request facts and privacy/contact terms remain secondary disclosures.
- Privacy and evidence boundaries are unchanged: every responder still has a separate private exchange with the requester, protected audio still uses the authoritative endpoint, owner voice deletion retains its tombstone, and no backend route, schema, permission or public-discovery rule changed.
- A direct `demand_id` route now prioritises the exact row, opens it, and selects `Yours`, `For you`, or the fallback queue according to the loaded authoritative record. On ordinary entry without an explicit queue, answerable `For you` work is preferred.
- Queue buttons now expose their selected state with `aria-pressed`. Explicit `queue=` links still override the ordinary useful default.
- Updated `docs/SCREEN_SPECS.md`, the DemandBox front-package audit and the two-viewport phone smoke so the obsolete second disclosure cannot silently return.
- Verification passed: `npm.cmd run audit:demand-box-front-package`, `npm.cmd run build` (332 modules), and `npm.cmd run smoke:demand-box-simple-phone` at 390x844 and 360x780. The smoke covers explicit All, direct Yours, ordinary For you, inline private conversations, protected voice deletion, lifecycle actions and voice-request posting.

## Demand-to-outcome journey audit - 2026-11-22

- Added `docs/GSN_DEMAND_TO_OUTCOME_JOURNEY_AUDIT_2026-11-22.md` to reconcile the founder's latest simplicity direction with the existing Demand Box, Spotlight, Public Shop, Marketplace Trade Evidence and campaign systems.
- The audit confirms that GSN already has most required engines: community/private demand, protected voice, private response, WhatsApp/call handoff, supply matching, Spotlight discovery, Shop contact, prefilled Trade Evidence and lifecycle evidence.
- The primary gap is surface orchestration. A responder currently finds a queue, opens a request, opens `Listen & reply`, then uses the composer; a requester can require further match and Shop transitions before reaching seller contact or evidence.
- The recommended first correction is `Respond in place`: a direct or targeted demand opens the exact request with its message/voice and inline private reply composer. Technical details remain secondary and current privacy/API authorities remain unchanged.
- No code, route, API, schema, permission, payment, production data or deployment changed. The current Screen Spec and mobile smoke deliberately require the closed `Listen & reply` disclosure, so implementation needs one scoped founder-approved spec amendment rather than an accidental contract break.
- Focused evidence passed: Demand Box front package, Marketplace front package, Public Shop button inventory, Spotlight system feed and Demand Box phone smoke at 390x844 and 360x780. Public Shop inventory currently reports 41 whole-route action-template families, supporting the audit's clutter concern.

## Discovery completion and Spotlight Slice 2 candidate - 2026-11-20

- Candidate baseline is `3ce16134e1b6a07b040099dbe7faad5bc626f7d3`; implementation stays on `codex/public-shop-audio-fallback` and does not promote or deploy.
- Public discovery now consumes `next_cursor`, appends deduplicated results with the active filters, and distinguishes complete from partial coverage. Partial counts use `at least`; partial zero-result copy does not falsely claim that no older match exists.
- Discovery search evidence now stores coverage completeness, scan-limit state and scanned-publication count so partial scans can be excluded or segmented in usefulness analysis. Publication authority, privacy exclusions, owner controls and direct Shop behavior are unchanged.
- Added the default-off `GSN_SPOTLIGHT_SLICE2_SIMULATION_V1_ENABLED` admin simulation. It uses protocol `1.3` and parameter set `spotlight-slice2-sim-v1`; it never collects money, debits credits, persists bookings, activates campaigns, changes capacity or creates a customer promise.
- The existing GSN campaign Command Centre page now has a programme board plus accessible list for selected advert/media, authorised audience, region/timezone, dates/dayparts/expiry, allocation, capacity/conflicts, funding class, actual delivery, shortfall/remedy and interrupted-batch recovery.
- The simulation preserves GBP 0.50 per Pipeline Credit, 30 opportunities split 10/10/10, no five-person target or ceiling, and a five-view same-advert recognised-viewer daily cap that survives booking/community changes. Selection consideration is never counted as supplied opportunity.
- Reference evidence includes one 30/30 fulfilled merchant booking, one 29/30 sponsor shortfall with a simulated one-credit restoration retaining sponsor classification, and a three-item interrupted batch recovered with three unique bookings and zero duplicates.
- The existing live `2 + 1 Demand Box override` lifetime frequency rule is deliberately unchanged. It remains a required live-service decision before paid serving, as do audience pricing, service clock, remedy, live capacity, reporting privacy and accounting terms.
- Full boundaries, scenarios and remaining decisions are recorded in `docs/GSN_DISCOVERY_COMPLETION_AND_SPOTLIGHT_SLICE_2_IMPLEMENTATION_REPORT_2026-11-20.md`.
- The completed Slice 1 discovery audit was not repeated. Its documented six unrelated broad link-contract failures remain baseline failures outside this candidate.
- Focused verification passed: 63 public-discovery/new-simulation/existing-house/frequency/presentation backend tests, the Command Centre campaign contract audit, Python compilation, single Alembic head `20261120_public_discovery_coverage`, and the 331-module production frontend build. Initial temp-directory and esbuild failures were Windows sandbox restrictions; the unchanged commands passed with isolated writable/process access.

## Commercial decision register reconciled - 2026-11-20

- Added docs/GSN_COMMERCIAL_DECISION_RECONCILIATION_2026-11-20.md so settled decisions, implementation work, recommendations and evidence questions are no longer mixed together.
- Settled working Spotlight terms are GBP 0.50 per Pipeline Credit, 30 scheduled opportunities, 10 morning / 10 afternoon / 10 evening, scheduled opportunity rather than impression as the purchased unit, no five-person ceiling, five recognized-viewer qualifying occasions before daily suppression, no reset after another purchase, and ten seconds as the scheduling calculation baseline.
- Pipeline Credits are the settled standard customer-facing direction for ordinary merchant Spotlight. The authoritative booking, capacity, fulfillment, adjustment and reporting rail remains unconnected, and live payment remains suspended.
- Deliberately published active public offers are discoverable by default with owner hide, pause and withdrawal controls. Mandatory discovery without owner control is rejected; existing Shop records still require reconciliation.
- Promotion revenue may enter a clearly labelled conditional five-year scenario now. It remains unsuitable as dependable operating income or a certain break-even claim until demand, delivery, cost, repeat-purchase and retention evidence exists.
- Recommendations remain recommendations: first merchant cohort, sponsored merchant programme, Community Domain monthly subscription, embedded-first TrustSlip and one-community Spotlight order lines have not been silently converted into founder decisions.
- Genuine open matters include distribution scope, multi-community pricing, timezone, late booking, remedies, overnight allocation, VAT/future currencies, capacity headroom, exact Community Domain obligations, measured evidence costs, matching performance and external TrustSlip reuse.
- Updated the Spotlight protocol audit and financial-engine audit to remove stale wording that reopened the settled price, unit, dayparts, shared-opportunity meaning, ten-second baseline and Pipeline Credit direction.
- No product behavior, API, schema, payment state, production data, main promotion or deployment changed.

## Spotlight rotation and impression protocol audit - 2026-11-20

- Added docs/GSN_SPOTLIGHT_ROTATION_AND_IMPRESSION_PROTOCOL_AUDIT_2026-11-20.md for the settled working GBP 0.50 Pipeline Credit / 30 scheduled-opportunity contract.
- Current ordinary Spotlight is viewer-request driven: campaigns default to 10 rounds, issuance only reserves, and a round is spent only after one-second / 60%-visible / active-document qualification.
- The proposed product sells scheduled availability independent of a view and may serve concurrent viewers. Current Spotlight equates each spent round with one qualifying presentation and allows only one live campaign-version reservation.
- Current frequency is two qualifying impressions per viewer per campaign lifetime plus one DemandBox override, keyed by campaign ID. It is not five per recognized viewer, offer and day, and a new campaign resets it.
- GSN-HOUSE timed campaigns offer reusable window and due-slot foundations, but are admin-only, have no payment effect and do not separate audience-empty supply from platform failure.
- Commercial rails conflict or remain disconnected: legacy Subscription Spotlight is GBP 1 per day (six for GBP 5), Member Credit Spotlight is gated/test-active, and Pipeline Credit paid_spotlight.day is unconnected.
- Recommended first-pilot scope is one credit per advert, community and local service day, with separate multi-community order lines. This is an audit recommendation, not an approved price amendment.
- Payment remains suspended. No behavior, API, schema, canonical price, permission, production data or deployment changed.

## Public Shop visitor shelf continuity repaired - 2026-11-20

- Reviewed the supplied 13-second phone recording frame by frame. The definite
  product defect was the passive `Product coming soon` card appearing inside a
  visitor's run of real products when an earlier numbered owner space was empty.
- Visitor shelves now show all real products first. If later products remain
  behind `Show more`, the passive card waits until those products are revealed,
  then follows the complete real-product sequence. Visitor `Show more` counts
  hidden real products only.
- The exact owner contract is unchanged: the first-empty numbered `+` remains
  in its real shelf position, retains its existing count, and still enters the
  exact Shop Control add-item workflow without writing on open.
- The visitor card keeps its next-empty identity, two-column pairing/span rule,
  shop-message audio, neon presentation, permissions, APIs and 12-space limit.
- Added an explicit frozen-contract exception plus static and browser
  regressions for both contiguous eight-item inventory and the recorded early
  gap case `[1, 2, 4, 5, 6, 7, 8]`.
- Verification passed: Public Shop button inventory audit, focused 390x844
  progressive owner/visitor Playwright smoke, scoped diff check, and the
  production TypeScript/Vite build.

## Persistent Cover shortcut and returning-member entry - 2026-11-20

- Cover now owns one persistent compact `Save GSN on your phone` launcher. It
  expands into the existing three manual browser steps and remains hidden in an
  already-installed standalone display. Welcome remains free of install help.
- A valid GSN ID now leaves only a boolean same-browser returning-member marker.
  Plain later Cover visits go directly to Sign In without retaining or showing
  the member's phone number or GSN ID. Explicit public Cover, Create,
  invitation, and activation links continue through their dedicated journeys.
- Sign In Back deliberately opens Welcome; Welcome Back deliberately opens the
  public Cover view. This avoids the prior entry gate redirect loop.
- Truth boundary: this does not identify a person on a new browser or phone.
  Recognition there still requires sign-in or a trusted entry link.

## TrustSlip four-layer receipt model adopted - 2026-11-20

- Refined the working TrustSlip definition into four public layers: activity,
  structured evidence receipt, purpose-specific TrustSlip presentation, and
  recipient decision.
- Evidence statements remain an internal projection from receipts, not a fifth
  public product layer or a universal assessment of the holder.
- Added the distinction between automatic supported-event capture and automatic
  verification, plus activity-level linking to prevent stage receipts from
  being counted as several completed transactions.
- Added honest packet-selection scope, linked corrections and disputes,
  receipt-traceable AI summaries, imported-evidence source labels, and concrete
  TrustSlip cost drivers.
- The clarification does not create a new payer or revenue line and does not
  change the promotion-led financial-engine decision.
- No product behaviour, API, schema, price, permission, production data, or
  deployment changed.

## Financial engine decision and implementation audit recorded - 2026-11-20

- Added `docs/GSN_FINANCIAL_ENGINE_DECISION_AND_IMPLEMENTATION_AUDIT_2026-11-20.md`.
- Recorded the qualified founder decision that GSN should be promotion-led
  commercially: free organic utility and discovery, paid merchant promotion,
  corporate opportunity distribution, and stabilising enterprise/community
  services. TrustSlip remains the evidence infrastructure, not advertising.
- The code audit confirms substantial Spotlight, pacing, attention, advertising
  settlement, community-allocation, and payout foundations.
- Material gaps remain: Shop search is selected-community scoped; public Shop
  pages require a known identity/link; payment operations default to suspended;
  member-credit Spotlight is gated/test-active; Pipeline Credit paid Spotlight
  is catalogued but not connected; corporate campaigns remain admin-led; and
  repeat buyer/revenue evidence is not established.
- Advertising remains GBP 0 in the base forecast until buyer, delivery, cost,
  accounting, privacy, and repeat-purchase gates are passed.
- No product behaviour, API, schema, price, permission, production data,
  deployment, or canonical commercial rail changed.

## TrustSlip evidence and commercial working synthesis recorded - 2026-11-20

- Added docs/GSN_TRUSTSLIP_EVIDENCE_AND_COMMERCIAL_WORKING_FRAMEWORK_2026-11-20.md
  as the durable record of the current founder brainstorming.
- TrustSlip is recorded as a purpose-specific evidence receipt or case file,
  not GSN's judgement of universal trustworthiness. The recipient decides.
- The record covers the utility, evidence, and revenue engines; commercial
  alternatives; investor framing; boundaries; forecast discipline; risks; kill
  criteria; and four bounded next-test lanes.
- Institutional programmes remain a route to compare with Community commerce,
  Spotlight, and Community Domain services; no route is declared proven.
- No product behaviour, canonical protocol, price, permission, API, schema,
  route, production data, or deployment changed.

## Notification badge acknowledgement repaired - 2026-11-20

- Opening `/app/notifications` now acknowledges the current user's unread
  notification rows once before loading the inbox, then forces the shared app
  badge service to refresh. The Menu and drawer badge therefore falls from
  `99+` to zero after the notification centre is opened instead of remaining
  indefinitely.
- The existing explicit `Clear badge` control remains as a recovery action if
  the automatic acknowledgement request fails.
- Concurrent bulk-read calls are coalesced in the shared API helper, preventing
  React development Strict Mode from submitting the same acknowledgement twice.
- Read state no longer falsely classifies a still-pending community join
  review as resolved in shared guidance. Pending work remains visible until
  the backend reports that the join request itself is no longer pending.
- Scope is limited to notification acknowledgement, shared badge refresh, and
  the read-versus-resolved guidance boundary. Notification creation, delivery,
  permissions, community decisions, routes, and the frozen Dashboard Market
  Wisdom presentation are unchanged.
- Verification passed: the Notifications inventory contract, the phone Action
  Inbox smoke path, the 328-module production build, the full protected
  frontend freeze suite, and scoped diff checks. The protected suite still
  logs its unrelated existing duplicate React-key browser warning.

## Community Domain Vault contract audit repaired - 2026-11-19

- The Community Domain product contract audit no longer expects the retired
  direct Vault bank-payment function and endpoint. Its Vault activation guard
  now follows the frozen Pipeline Credit quote-and-spend contract.
- `VaultControlPage.tsx` already blocked disabled Vault before requesting a
  quote. It now checks the feature policy again immediately before the accepted
  quote is spent, and visibly disables both quote agreement and final spend
  while the Community Domain has Vault turned off.
- Removed the dead `vaultPaymentNeedsAction` calculation left behind when
  direct Vault bank-payment creation was retired.
- Verification passed: focused ESLint, Community Domain product contracts,
  Vault Control button inventory, Vault access integrity, Private Vault visual
  language, the 328-module production build, scoped diff checks, and the full
  protected frontend suite.
- The broader action-response and trust-action audits remain red on unrelated
  existing contract drift across several pages, including older Vault
  copy/link and pilot-activation expectations. Those separate assertions were
  not concealed or rewritten as part of this policy-boundary repair.
- No backend route, schema, payment rail, price, entitlement rule, production
  data, commit, push, or deployment changed.

## Welcome three-intent gateway fixed - 2026-11-19

- The ordinary Welcome surface is now one compact gateway even when Cover
  preserves a previous Create intent.
- `Create community` remains the dominant action and opens the isolated
  `/create` journey.
- `Join an existing community` is a compact secondary action, clearly says
  that no invitation is needed, and opens the isolated `/join` search and
  request journey.
- `Already a member? Sign in` remains a slim direct path to
  `/login?force=1`; it does not compete with the primary Create action.
- Gateway navigation removes stale `entry`, `entry_from`, `flow`, `mode`,
  and `intent` query markers before Create or Join, preventing either journey
  from inheriting the other lane. Real invitation and approved-activation deep
  links remain dedicated entry states.
- The retired `Founder path / Set up the basics / Begin` card and the former
  multi-screen ordinary chooser stay absent. Once an intent is selected, each
  journey owns its screen and does not expose the other two paths.
- Pixel 5 coverage verifies all three destinations, minimum action geometry,
  zero horizontal overflow, and complete Create and Join journeys.
- Verification passed: entry-flow, entry-copy, and entry-auth audits; focused
  ESLint; Pixel 5 browser journey; 328-module production build; and the complete
  protected frontend suite.
- The phone capture was generated at
  `frontend/screenshots/corrected-community-entry-pixel/00-community-intent-gateway.png`.
  The CLI image viewer could not open it because the Windows split-root sandbox
  refused startup, so no manual visual-inspection claim is made; browser
  visibility, geometry, navigation, and overflow checks passed.
- The protected suite remains green with the known non-failing duplicate React
  key `0` and oversized `CommunityDomainDashboardPage.tsx` code-generation
  warnings. The broader Community Domain contract audit now also passes after
  the separate Vault policy-boundary repair recorded above.
- No backend route, schema, permission, admission rule, production data,
  commit, push, or deployment changed.

## GSN ID Card face-to-face QR sharing - 2026-11-19

- The authenticated GSN ID Card Share action now opens a focused sharing
  surface instead of immediately opening the device share sheet.
- Face-to-face sharing shows one large scan-ready QR for the stable public
  `/id/:gmfnId` card. Remote sharing remains available through `Share link`
  and preserves the existing `/share/id/:gmfnId` social-preview gateway.
- The QR and remote preview are two delivery methods for the same public card,
  not separate records. The focused surface says this plainly and confirms
  that the member's phone number is not shared.
- While sharing is active, Save picture, Refresh, Copy GSN ID, verification
  link, and profile settings are hidden. `Back to card actions` restores the
  existing chooser without changing card, TrustSlip, auth, or backend rules.
- Static and 390 x 844 phone-browser guards cover the QR payload, same-card
  wording, phone-number privacy, focused-action isolation, remote share
  payload, and return path.
- Verification passed: Identity Integrity static contract audit, focused audit
  ESLint, scoped diff checks, the real 390 x 844 Dashboard/card interaction,
  the 328-module production build, and the complete protected frontend suite.
- The complete protected suite remains green and still prints the known
  non-failing duplicate React key `0` and oversized
  `CommunityDomainDashboardPage.tsx` code-generation warnings. Full-file
  ESLint for `IdentityIntegrityPage.tsx` also still reports the unrelated
  pre-existing redundant `Boolean(trustSlip?.phone_verified)` expression
  already present in `HEAD`; this task did not conceal or rewrite it.
- No backend route, schema, permission, public payload, auth rule, production
  data, commit, push, or deployment changed.

## Create and join journey boundary enforced - 2026-11-19

- Owner video review confirmed that Create Community was still exposing
  invitation and search-admission controls before the community existed. That
  joined two journeys that the product contract requires to remain separate.
- `/create` now contains only identity, account activation, community name,
  short description, and the final create action. Existing saved drafts are
  sanitised so retired join-policy fields do not return.
- Community creation keeps backend-compatible safe defaults: valid invitations
  join instantly, public search is off, and the stored search policy is
  community vote if an owner later enables discovery.
- `/join` remains find/select/verify/request only, now labels its exit as
  leaving the join journey, and correctly clears direct-community selection
  state when choosing another community.
- Authenticated Create Community aliases, Community Home, and Marketplace now
  open the dedicated `/create?stage=community` journey instead of the mixed
  `/app/clans` management page.
- Entry audit and Pixel smoke coverage now fail if pre-creation join controls,
  join-page create controls, mixed create aliases, or non-default hidden
  admission values return.
- Verification passed: focused entry-flow and existing-community invite-line
  audits, focused ESLint for the changed entry and audit files, the complete
  Pixel 5 create-and-join smoke, the 328-module production build, scoped diff
  checks, and the full protected frontend suite.
- The full suite still prints the known non-failing warnings: three duplicate
  React key `0` messages and Babel code-generation de-optimisation for the
  oversized `CommunityDomainDashboardPage.tsx`. Full-file ESLint on
  `CommunityHomePage.tsx` also remains blocked by 15 unrelated pre-existing
  unused declarations; this task did not hide or rewrite that debt.
- No backend route, schema, permission, admission engine, invite journey,
  search-join engine, production data, commit, push, or deployment changed.

## Protected frontend suite baseline reconciled - 2026-11-19

- The complete `audit:protected-button-freeze` suite now passes end to end.
  The earlier statement that it had unrelated pre-existing failures is no
  longer true for the current working tree.
- Real interaction regressions were repaired rather than waived: the corrected
  Create Community and Find Community entry pages now use shared stable button
  and link primitives, the shared entry shell uses `OriginLink`, and the My GSN
  public-profile hash landing no longer requests smooth post-action scrolling.
- Stale guards were reconciled with already-approved and released contracts:
  identity-first `/create`, search-based bare `/join`, coded invitation entry,
  direct first-screen invite forms, current Member Activation completion,
  stable `/id/:gmfnId` card QR/copy/share behavior, the 72px compact Dashboard
  photo control, the included 12-space Shop model, and Pipeline Credit pricing
  route coverage.
- Shop Control keeps its five-row phone overview under the frozen 96px row
  ceiling by reducing compact row vertical padding. The paid-services audit now
  expects the truthful seven-item catalogue: four available, one paused, and
  two planned. The retired paid extra-shop-space row was not restored.
- Verification passed: mobile tap stability, global raw-action hygiene, entry
  flow/copy/invite contracts, mobile visual route coverage, Shop Control
  analytics visual audit, the complete Dashboard passport browser trace, and
  the full protected frontend suite with exit code 0. Focused ESLint, the
  328-module production frontend build, and `git diff --check` also passed.
- Remaining non-failing console debt is still visible: the browser audits emit
  three duplicate React key `0` warnings, and Babel reports de-optimised code
  generation for the oversized `CommunityDomainDashboardPage.tsx`. Neither was
  hidden or reclassified as a pass condition by this reconciliation.
- No backend route, schema, permission, admission rule, payment behavior,
  deployment setting, production data, commit, push, or deployment changed.

## Join Requests focused-card presentation polish - 2026-11-19

- Owner phone review removed the redundant icon-led `Waiting` badge from the
  focused Join Requests person card and requested a premium presentation pass.
- Ordinary phone entry now uses one calm text-only state, a compact
  community/joining-setting strip, a long-name-safe applicant heading, labelled
  phone and inviter rows, a restrained progress block, and slimmer closed
  disclosures for other waiting people, joining settings, past decisions, and
  route tools.
- The action path remains exact-request and decision-first. Committee Voting
  still exposes `Approve`, `Ignore for now`, and `Disapprove`. Instant Join
  and non-admin Admin Approval now show a truthful compact explanation without
  the false `Should this person join?` question or unusable decision controls.
- Routes, request focus, vote values, thresholds, admin authority, admission
  modes, notification retirement, activation handoff, APIs, permissions,
  schemas, desktop behavior, and the preserved `advanced=1` workspace are
  unchanged.
- Verification passed: Join Requests layout audit, membership-admission-policy
  audit, 390 x 844 browser smoke for both Committee Voting and Instant Join,
  horizontal containment, scoped diff checks, and the 328-module production
  frontend build. Visual captures are in
  `C:\tmp\join-requests-polish\join-requests-focused-390.png` and
  `C:\tmp\join-requests-polish\join-requests-no-vote-390.png`.
- The broad protected-button suite reached and passed the changed Community
  Join Requests stage. It remains red on unrelated pre-existing mobile-tap,
  raw-entry-action, Dashboard passport timeout, Shop Control analytics,
  Member Activation copy, existing-community invite-line, and mobile
  route-coverage checks. Focused ESLint also remains red only on pre-existing
  unused `err` catches in the page and missing Node/browser globals in the
  smoke script.

## Finance selected-currency workbench - 2026-11-12

- `/app/finance` no longer hardcodes NGN. It loads the saved preferred
  currency as the initial lane, accepts a route `currency` override, and keeps
  the user's choice in the URL.
- The Finance hero now has one compact currency selector and states the truth:
  currencies stay separate; GSN does not combine or convert balances.
- Finance requests all recorded pool currencies for selector discovery, while
  the visible pool totals, recent events, borrower aggregates, expected
  payment workload, supporter earnings, supporter exposure, and community
  liquidity are filtered to the selected currency.
- Money In, Money Out, Payment Setup, and Payout Details links inherit the
  selected currency. The legacy currency-untyped membership pool balance is no
  longer used as Finance's visible balance.
- `GET /guarantor-earnings/me`, `GET /guarantors/exposure/me`, and
  `GET /analytics/clan-liquidity` now accept an optional `currency` query.
  Omitting it preserves the prior all-currency response for older callers;
  Finance always supplies it.
- Community-wide liquidity money rows remain visible with their required
  wording, but now carry the selected currency and are backed by a
  currency-filtered API response.
- Focused verification: 24 backend tests passed; TypeScript and focused ESLint
  passed; Finance front-package, Finance actions, and surface-ownership audits
  passed; Finance button inventory passed; backend compilation passed; the
  production frontend build completed with 327 modules.

## Vault free-pilot fulfilment and simplified test journey - 2026-11-12

- Supersedes the earlier same-day statement that `pilot` is preview-only. Current lifecycle truth: `shadow` remains quote-preview only; `pilot` may fulfil a connected service through an auditable zero-credit waiver; `enforced` is the only mode that may debit Pipeline Credits; `suspended` blocks new quote and fulfilment decisions.
- Vault pilot activation still traverses the server quote and service-order gate. The quote records the configured nominal price, while the spend order and confirmed Vault order record `0.00`, `pilot_waived`, no debit ledger entry, and the activated entitlement. Stale quotes are rejected if the commercial lifecycle changes before fulfilment.
- The payment-operations kill switch still blocks enforced debits. It does not block a pilot waiver because no payment or balance movement occurs.
- `/app/vault-control` now presents one current step on phone: choose one or two spaces, `Continue free`, add the private offer, create/share the block link, then extend or revoke it. The enforced quote/agreement/debit panel remains in source and only appears when lifecycle is `enforced`.
- `/vault/:token` now puts the shared offers immediately after the identity hero. Repeated access lectures and duplicate navigation were removed; expiry, view count, restrictions, and the security note remain under compact `Link details`.
- `/app/command-center/pipeline-credit-pricing` now distinguishes service fulfilment from credit debit. `pilot` is described as a recorded zero-credit waiver; `enforced` is described as real debit mode.
- Operational requirement: deployment alone does not mutate production commerce state. To make the pilot usable, an operator must save a provisional `vault.slot` service price and set commercial lifecycle to `pilot`. Do not select `enforced` until charging is approved and test accounts can acquire customer Pipeline Credits.
- Validation: `python -m pytest -q tests/test_pipeline_credit_commerce.py tests/test_vault_domain.py` (`18 passed`); frontend production build (`327 modules`); Vault inventory, access-integrity, visual-language, media-quality, share/tag, and three-plus audits passed. The broad protected-button suite still fails on unrelated existing mobile-tap/visual-route checks outside Vault; its Vault-specific stages passed.
## Pipeline Credit dormant control plane implementation - 2026-11-12

- Added migration `20261112_pipeline_credit_control_plane` with immutable global commercial-status versions and country acquisition-pack versions.
- Implemented dormant modes: default `research` blocks quotes/debits; `shadow` and `pilot` create only non-spendable previews; `enforced` is the only spendable mode; `suspended` blocks new decisions. The global payment-operations guard still applies independently.
- Command Centre now edits global service credit costs, commercial status, and country-local acquisition packs. One-click `Suspend` exists. No price or pack is seeded or activated.
- Service quotes ignore client region and use global service cost. Acquisition packs remain separate, and checkout/acquisition orders are still disconnected.
- Vault reflects the commercial modes and never lets a shadow/pilot preview be agreed or spent.
- Validation recorded: 38 backend-focused tests, three named frontend audits, and the 327-module production frontend build.
- Remaining truth: no server-resolved billing-country assignment, pack checkout/acquisition orders, tax/refund/expiry policy, named-cohort pilot enforcement, evidence review/effective-time flow, or legacy Member Service Credit retirement.

## Pipeline Credit regional affordability and dormant enforcement architecture - 2026-11-12

- Consolidated all existing Pipeline Credit pricing, migration, revenue, costing, forecast, UI, ledger, quote, and Vault decisions into `docs/GSN_PIPELINE_CREDIT_REGIONAL_AFFORDABILITY_AND_ENFORCEMENT_ARCHITECTURE_2026-11-12.md`.
- External benchmark: OpenAI separates wallet funds, usage credits, and feature rate cards; telecoms separate airtime/cash balance from local bundles; ITU measures affordability against monthly GNI per capita; World Bank income groups and PPP are evidence inputs, not automatic prices. No reviewed company publishes a country-tier formula GSN can truthfully copy.
- Settled architecture: country-local acquisition packs fund one non-cashable, non-transferable balance; ordinary GSN services use globally versioned credit debits; the server owns account country/profile; sponsor support is a separate governed grant.
- Initial Region A 100%, Region B 50%, Region C 25%, five-credits-per-Region-A-GBP-one, Spotlight, Repost, shop, and Vault values remain research hypotheses only. No price was activated or seeded.
- Lifecycle is Research -> Draft -> Shadow -> Pilot -> Enforced -> Suspended -> Retired. Command Centre must use reviewed `Enforce and lock`, immutable effective versions, and progressive disclosure; saving a draft must never activate charging.
- Runtime truth found during audit: the operator UI and Vault are hardcoded to global/GBP, the quote API trusts client `region_code`, service rows are region-scoped, customer acquisition is not connected, legacy Member Service Credits remain, and no enforce-and-lock model exists.
- Safety repair: `/pipeline-credits/service-spends` now obeys `GSN_PAYMENT_OPERATIONS_ENABLED`; suspended payment operations return structured `payment_operations_suspended` without a debit or Vault delivery.
- Corrected the live Finance explanation that falsely equated one credit with GBP 1. Tracked canonical sources now explicitly supersede that historical untracked example without absorbing the untracked costing file into this deployment.
- Regional charging remains unenforced until country assignment, acquisition packs, comprehensive enforcement, accounting/tax/refund/expiry policy, delivery readiness, and real customer-discovery evidence are complete.

## Configurable customer Pipeline Credits and Vault first slice - 2026-11-12

- Owner direction: all new chargeable GSN service actions must consume a
  customer-facing, non-cashable Pipeline Credit balance. Command Centre owns
  the conversion and per-service costs; no price is seeded or hardcoded.
- Added purpose segregation to the decimal Pipeline Credit ledger. Existing
  accounts remain `provider_operations`; new customer accounts use keys such
  as `customer_service:user:<id>`, a stored decimal balance, and optimistic
  version checks. Existing provider balances were not relabelled or moved.
- Added migration `20261112_pipeline_credit_commerce` with versioned pricing
  policies, service-price versions, immutable 15-minute quotes, and idempotent
  service-spend orders. The migration is the single Alembic head.
- Added platform-admin route
  `/app/command-center/pipeline-credit-pricing`. Conversion and every service
  price start vacant. Operators can save fixed-credit prices or
  conversion-derived prices; changing the conversion creates new versions for
  conversion-derived services and does not rewrite old quotes or spends.
- Registered Vault, Paid Spotlight, Paid Repost, extra shop space, Merchant
  Verification, member capacity, Community Domain, ROSCA, and Meeting Pack.
  Truth boundary: only `vault.slot` has a connected debit-and-delivery handler.
  The other entries are catalogue preparation, not working purchase flows.
- Vault owner flow now chooses one or two available blocks, requests an exact
  server quote, sees debit/current balance/resulting balance/version/expiry,
  explicitly agrees, and asks GSN to spend. A successful transaction debits
  the customer account, creates a confirmed Pipeline Credit Vault order,
  activates blocks, grants the configured-duration entitlement, then opens the
  Add Product editor for the first newly active block. Insufficient balance
  leaves all delivery state unchanged.
- New `POST /payment-instructions/vault` requests return
  `vault_uses_pipeline_credits`; historical bank-paid Vault records remain
  readable and reconcilable. No direct Vault bank/card purchase is created.
- New API surfaces:
  `GET /pipeline-credits/admin/pricing-catalogue`,
  `PUT /pipeline-credits/admin/pricing-policy`,
  `PUT /pipeline-credits/admin/service-prices/{service_code}`,
  `GET /pipeline-credits/service-catalogue`,
  `GET /pipeline-credits/me-service-balance`,
  `POST /pipeline-credits/service-quotes`, and
  `POST /pipeline-credits/service-spends`.
- Important unfinished boundary: ordinary customer Pipeline Credit acquisition
  is not connected to the new customer-service account yet. Existing bank
  top-up behavior remains provider-operation/community credit. Controlled
  admin allocation can fund test accounts, but the runtime must not be called
  a finished universal live wallet and Vault must not imply acquisition is
  available on its screen.
- Verification passed: 5 new commerce tests; 37 focused Pipeline Credit,
  Vault, and payment-boundary tests; 24 legacy provider top-up/provider-gate
  tests; all 3 migration round-trip/head tests; the complete backend suite at
  1,795 passed and 24 skipped; Vault button, access-integrity, and visual
  audits; admin route-guard audit; `git diff --check`; Python compilation;
  single Alembic head; and the 327-module production frontend build.
- The broad Trust Action audit still has six unrelated pre-existing failures
  in TrustSlip Verify, Public Shop follow guidance, Community Confirmation,
  and the public trust-slip API. Its three obsolete Vault bank-payment checks
  were updated and Vault no longer appears in that failure list.

## Public Shop owner shortcuts and product disclosure - 2026-11-12

- Owner phone evidence showed the Public Shop Spotlight owner `+` missing while
  the collapsed product-card disclosure incorrectly appeared as a `+`.
- Public Shop owner recognition now also accepts the authenticated owner route
  identity, while retaining the exact signed-in GSN identity and backend shop
  ownership checks. Visitors still do not receive owner controls.
- The Spotlight owner `+` continues to open the existing Spotlight workflow.
  A new owner-only Private Vault `+` opens `/app/vault-control`; the frozen
  Vault Control screen itself was not changed.
- The Spotlight information row now uses down/up arrows for expand/collapse,
  so the central owner shortcut is the only `+` in the Spotlight block.
  Products & Services card controls remain unchanged.
- Verification passed: workflow-plus audit, Public Shop button inventory,
  Private Vault visual-language audit, `git diff --check`, and the 326-module
  production frontend build. The broad Button Stability audit remains red on
  unrelated existing AppLayout, DemandBox, Shop Gallery action-order, and Shop
  Assets expectations.

## Vault integrity Stage 1 - 2026-11-12

- Scope: integrity-only corrections for frozen `/app/vault-control` and public
  `/vault/:token`; no layout, visual-language, or interaction redesign.
- Public access now fails closed for every backend terminal state, reads
  restrictions from the backend `restrictions` object, and renders private
  content only from `POST /marketplace/vault-access/:token/open`.
- The matching GET route is now metadata-only. The open route locks the access
  link row, checks the limit, consumes one view, records the open, and only then
  returns the one scoped private product. A focused regression proves a
  two-view link returns no product on GET, opens twice, then returns exhausted.
- Owner slot truth now comes from active backend block numbers whenever Vault
  status exists, including authoritative zero and non-contiguous states.
  Historical confirmed-payment count is used only while backend status is
  unavailable.
- Community Domain Vault writes now enforce `off`, `admin_only`, and
  `members_submit_admin_approves` fail-closed boundaries with domain
  owner/admin scope. Vault link creation/extension, private-product writes, and
  Vault payment instructions pass the acting user. Shop and product writes now
  use Marketplace Shops policy rather than the unrelated Shop Diary switch.
- Vault payment creation also verifies that the selected shop belongs to the
  submitted community before creating an expected payment.
- Privacy decision: a proposed public owner-name, GSN-ID, and community-name
  payload expansion was rejected and not implemented because bearer-link
  recipients do not need that extra identity disclosure.
- Documentation now records the actual two-slot pilot, authoritative backend
  slot truth, metadata-only GET/content-opening POST contract, and both Vault
  screens in the registry.
- Verification passed: Vault backend tests (9), payment/product policy tests
  (9), frontend Vault integrity audit, Vault button inventory, private Vault
  visual-language audit, Community Domain product contract audit, Python
  compilation, and the 326-module production frontend build.
- Publication: the scoped Vault patch was committed and pushed to the working
  branch and `main`. The final handoff commit is the commit selected for the
  manual Trigger Render Deploy workflow with both frontend and API deployment.
- Full backend CI reached 1,789 passed and 24 skipped tests. Its only failure
  was the pre-existing taxonomy migration-head assertion expecting
  `20261106_assisted_activation` while the test database is already at
  `20261110_public_profile`; no Vault test failed.
- No schema migration was added by this Vault repair.

## Consumed activation-link and phone-shortcut repair - 2026-11-10

- Owner evidence: Naomi reopened the old approval/activation link on a family
  phone because that phone had no GSN home-screen shortcut. The link displayed
  private activation-code recovery even though account setup had already
  finished.
- Production truth: GSN ID `GMFN-U-9CED9F0E`, join request `28`, and active
  Homeland isa membership belong to the same user. The activation grant was
  consumed at `2026-11-10T09:00:46.065Z`; this account is already active.
- Root cause: `MemberActivationPage` trusted the GSN ID and request ID in the
  old URL, but another browser had neither the protected activation token nor
  a safe request-bound way to check whether activation had already completed.
  It therefore exposed the pending-account recovery UI again.
- Backend repair: `POST /auth/activation-entry-status` accepts only the exact
  GSN ID + approved request ID pair and returns only
  `activation_pending` or `already_active`. Wrong pairs fail closed with the
  same 404 response. The retired GSN-ID-only public account-status lookup stays
  retired, and no phone, email, profile, password, token, or membership detail
  is returned.
- Frontend repair: an already-active exact pair clears stale continuation state
  and replaces the activation route with a prefilled Sign in redirect. Sign in
  explains that the one-time setup link was already used. Unconfirmed links do
  not expose private-code recovery; they lead to Sign in or the original
  protected approval browser.
- Forward prevention: successful activation no longer auto-leaves before the
  shared `Keep GSN nearby` phone-shortcut handoff can be used. Phone
  verification/private recovery remains the primary next action. Newly
  generated administrator activation messages label the setup link one-time
  and include the separate permanent Sign in page.
- Verification passed: all 106 secure-activation and join-request backend tests,
  focused source ESLint, Entry/Auth contracts, Member/Entry actions, Entry copy
  response, Entry flow polish, and the 326-module production frontend build.
  The broad Button Stability audit remains red on unrelated existing
  AppLayout, DemandBox, Shop Gallery, and Shop Assets expectations.
- Deployment evidence: combined application commit `1475e05b` was pushed
  unchanged to `codex/public-shop-audio-fallback` and `main`. Manual workflow
  `42892021779` completed successfully on that exact commit. Render frontend
  deploy `dep-dbpniqjrjlhs73adcgf0` and API deploy
  `dep-dbpnjh5g1s2s73b8hmj0` both reached `live`; the workflow then passed its
  frontend shell and live API identity-contract checks. An independent live
  request returned `already_active` with `login` as the next action for the
  consumed exact GSN-ID/request pair, without exposing personal details.

## Public Shop voice fallback repair - 2026-11-10

- Owner evidence: the Ardent Ebony Uplift LTD shared Public Shop and a second
  phone both omitted the recorded shop message from the Product coming soon
  card.
- Production truth: shop `GMFN-U-63655DE6` has no persistent welcome voice,
  but public Shop Update `24` has active, undeleted 27.41-second attachment `4`.
  Newer text-only update `25` was selected as the featured row and therefore
  hid the valid older voice.
- Frontend repair: Public Shop still uses the newest live update for visible
  text, but now independently selects the newest live public update containing
  an undeleted voice attachment. Welcome voice still has priority when present.
- Regression coverage: the phone smoke now places a newer text-only update
  before a valid voice update and confirms the coming-soon player requests the
  valid voice attachment.
- Verification passed: focused ESLint, Shop Diary Phase 1 and 2, workflow-plus
  and Public Shop button-inventory audits, the production build, and the exact
  browser regression scenario. The broad smoke later fails in an unrelated
  owner product-hero expectation. The protected freeze retains unrelated
  failures in My GSN smooth-scroll, Dashboard QR graphics, Shop Control
  analytics counts/geometry, and Member Activation copy.
- Deployment evidence: this repair shipped in combined application commit
  `1475e05b` through workflow `42892021779` and live frontend Render deploy
  `dep-dbpniqjrjlhs73adcgf0`. Independent live asset inspection confirmed the
  deployed Shop Gallery chunk contains the repaired latest-valid-voice
  fallback path.

## Launcher-to-in-app notification wayfinding - 2026-11-10

- Root cause confirmed: the service worker and launcher badge already use the
  real backend unread count, and push taps already preserve exact action URLs,
  but manually opening GSN exposes no shell-level marker showing where those
  unread items live.
- The authenticated phone shell now mirrors that same count on `Menu`. Opening
  Menu shows one immediate Notifications shortcut and repeats the count on the
  existing Notifications row. No sixth bottom tab or new notification source
  was added.
- Verification passed: Web Push readiness, Notifications button inventory,
  authenticated five-tab rail, Dashboard phone buttons, and the production
  frontend build. The broad protected-button suite still reports unrelated
  pre-existing failures in `MyGMFNAndIPage.tsx` and `MemberActivationPage.tsx`,
  plus sandbox-blocked visual workers; none are in this patch's touched files.
- Deployment evidence: application commit `4276a9b0` was pushed unchanged to the
  pilot branch and `main`. Frontend-only workflow `42879703462` completed
  successfully on that exact commit, Render frontend deploy
  `dep-dbpmga59fdbs73fbu5eg` reached `live`, and every backend/API deploy step was
  correctly skipped.

## Market Wisdom neon removed - 2026-11-10

- At the product owner's clarified direction, restored the former light
  blue/white outer stage and white inner panel and removed the outer frame,
  active-reading glow, and glow text from Market Wisdom only.
- The five-reading rotation, capability reading, 45-second timing, copy,
  geometry, actions, routes, permissions, APIs, and data remain unchanged.
  Other Dashboard neon surfaces are untouched.
- Verification passed: authenticated neon presentation, Market Wisdom
  contracts, Dashboard actions, Dashboard button inventory, Dashboard phone
  buttons, and the 326-module production frontend build.
- Published in code commit `af15f247` to the pilot branch and `main`. GitHub
  workflow `42877403830` completed successfully and verified frontend Render
  deploy `dep-dbpm9ql9fdbs73fb9ar0`; no API deploy was requested.

## Public identity privacy presentation corrected - 2026-11-10

- Removed the redundant `Profile / Professional details published` and
  `Communities / Not shown` tiles from `/id/:gmfnId/profile`.
- Removed `Back to GSN ID` from both published and unpublished public
  professional-profile variants so the shared profile has no navigation
  control. The opted-in headline, summary, and single privacy note remain.
- The stable public ID card now reads `Linked privately` only when linked-
  community evidence exists; it exposes no community name, count, role, or
  administrative status. Unknown evidence still reads `Not shown`.
- Verification passed: identity opportunity gateway, public TrustSlip first
  viewport, public TrustSlip privacy boundary, and the 326-module production
  frontend build.
- Published in final code commit `3bc55d11` to the pilot branch and `main`.
  GitHub workflow `42874194250` completed successfully and verified frontend
  Render deploy `dep-dbpm0umc6qcc73deer2g`; no API deploy was requested.

## Market Wisdom static-neon presentation polish - 2026-11-10

- The product owner explicitly requested a more polished neon presentation for
  the existing five-reading Market Wisdom card.
- The scoped implementation deepens the phone stage to navy, illuminates the
  existing heading, and gives only the active reading a signal-aware static
  cyan/gold/violet rim. Desktop remains softer.
- Reading order, capability rotation, 45-second timing, copy, actions, routes,
  dimensions, Shop Analytics, permissions, APIs, and backend data are unchanged.
- Verification passed: authenticated static-neon presentation, Market Wisdom
  contract, Dashboard actions, Dashboard button inventory, Dashboard phone
  buttons, and the 326-module production frontend build.
- No dedicated authenticated Dashboard screenshot runner exists in the repository;
  final visual confirmation remains an actual-phone check after deployment.
- Published in commit `bbe1605f` to the pilot branch and `main`. GitHub
  workflow `42870631199` completed successfully and verified frontend Render
  deploy `dep-dbplnd1srm7s73ar0ti0`; no API deploy was requested.

## Market Wisdom fifth GSN capability reading - 2026-11-10

- The product owner explicitly approved a fifth Market Wisdom reading:
  `Market -> GSN -> Guide -> Now -> GSN capability`.
- The capability reading rotates through the canonical 12-capability GSN bank,
  showing one capability at a time with its `what it is` and `why it matters`
  explanation. It advances once per completed five-reading cycle.
- `Guide` now carries only the decision rule, preventing it from repeating the
  new capability explanation. No control, action, route, fetch, permission,
  backend contract, card geometry, or 45-second interval changed.
- Verification passed: Market Wisdom contract, Dashboard actions, Dashboard
  button inventory, Dashboard phone buttons, and the 326-module production
  frontend build.
- The protected freeze suite reached and passed the updated Market Wisdom guard,
  then remained red on four unrelated existing checks: My GSN and I smooth
  scroll, Dashboard QR graphics detection, Shop Control mobile visual counts,
  and Member Activation missing-identifier copy.
- Published in commit `b4f0c49a` to the pilot branch and `main`. GitHub
  workflow `42868913431` completed successfully and verified frontend Render
  deploy `dep-dbplih59fdbs73f90jgg`; no API deploy was requested.

## Public GSN ID evidence-truth correction - 2026-11-10

- The stable public identity route `GET /trust-slips/public-identity/{gmfn_id}`
  now returns the current TrustSlip issue/expiry timestamps and privacy-safe
  evidence booleans for phone, photo, bank/wallet, and identity documents. It
  does not return phone numbers, bank names, account numbers, named
  communities, or community totals.
- `/id/:gmfnId` now shows the real issue date when a current TrustSlip exists.
  Phone and bank/wallet show `Recorded` or `Verified` from current evidence;
  the public photo remains `Shown`.
- The public ID card and professional profile no longer turn one community
  confirmation option into the false aggregate `Membership 1 / Admin 0`.
  Community totals remain `Not shown`, and the profile tile states only that
  professional details were published.
- Verification passed: 25 TrustSlip/public-identity backend tests, identity
  opportunity gateway audit, public TrustSlip first-viewport audit, public
  TrustSlip boundary audit, and the 326-module production frontend build.

## Public GSN ID personal-profile gateway correction - 2026-11-10

- Corrected `/id/:gmfnId` so its Opportunity Gateway consistently shows the
  `Personal profile` route alongside available `Check this TrustSlip` and
  `Shop & verification` actions.
- The profile action no longer disappears when the holder has not published
  professional details. `/id/:gmfnId/profile` continues to fail closed with
  `No public profile published`, so no phone, email, named community, exact
  location, verification signal, or private evidence is exposed.
- Tightened `frontend/tools/audit-identity-opportunity-gateway.mjs` to reject
  publication-gated profile buttons while retaining the privacy-safe route
  boundary.

## Public Shop compact waveform clarification - 2026-11-10

- Owner clarification kept the existing placement contract unchanged: visitors
  receive the public shop recording in the Products & Services `Product coming
  soon` card, while the exact owner retains the compact `P&S Update` strip.
- Both compact controls now use the same recognisable play/pause plus waveform
  signal as Community Bulletin and DemandBox instead of relying on visible
  `Listen`, `Audio`, or `Voice note` wording.
- The owner strip no longer disappears after one natural playback. Owner and
  visitor controls reset for replay; recording selection, 24-hour Shop Update
  fallback, persistent welcome voice, product voice and placement are unchanged.
- Verified with the focused `05-public-shop-normal-visitor-430` visual case,
  owner-only `smoke-three-plus-shortcuts`, all three focused Shop/audio audits,
  and the production build. The complete shortcut smoke still stops earlier at
  its pre-existing product-source hero wait in `testOwnerShopShortcuts`; that
  unrelated failure does not reach the Shop audio assertions.

## Shared voice waveform and compact deletion correction - 2026-11-10

- Phone evidence showed Community Bulletin voice playback had regressed to the
  browser-native audio bar and a full-width red `Delete voice note` action.
  DemandBox, Shop Voice and recording previews each carried separate versions
  of the same behavior, so fixing only Community Home would have repeated the
  regression.
- `AudioWavePlayer` is now the shared compact GSN playback surface for Community
  notices, DemandBox recordings, full Shop Voice cards and recorder previews.
  It keeps deliberate play/pause, progress, elapsed time and duration while the
  real audio element remains hidden from the visual layout.
- Sender-only deletion is now a quiet 30px `Delete` action beside recording
  metadata. Permanent deletion still requires the existing second confirmation
  and preserves each domain's retained-history tombstone. Recorder removal is
  also subordinate rather than occupying half the action row.
- `audit:audio-wave-player` prevents these surfaces from restoring native
  `controls`, the legacy oversized delete label, or independent playback UI.
  The focused source audits and production build cover this correction.

## Stable GSN ID and profile-route correction - 2026-11-10

- Phone review exposed a wrong dependency in the first opportunity package:
  the shareable GSN ID QR, Share action and public profile route all depended on
  a current TrustSlip code. Members with `TrustSlip pending` therefore could
  not use the identity card or find the profile angle.
- The GSN ID is now the stable public anchor at `/id/:gmfnId`. The card QR and
  owner Share action use that route whenever a GSN ID exists; TrustSlip status
  remains visible but no longer blocks sharing.
- `/id/:gmfnId/profile` is the stable minimal professional-profile route. It
  reads only the public ID face and explicitly opted-in headline/summary. The
  new unauthenticated identity contract deliberately excludes phone/email,
  verification indicators, community names/counts/roles, exact location,
  private evidence and Shop entitlement.
- TrustSlip remains a separate conditional opportunity. When a public code
  exists the scanned card offers `Check this TrustSlip`; while pending, the ID
  still works and makes no verification claim. An already-public Shop is found
  through the existing privacy-controlled public Shop endpoint, not exposed by
  the new identity contract.
- The covered `GSN ID Card / Tap to use` actions now include `Public profile
  settings`, which opens the existing Profile settings editor directly. Public
  publishing remains off by default and requires a professional headline.
- Local verification passed: nine focused backend identity/profile privacy
  tests, all four affected frontend source-contract audits, `git diff --check`,
  and the 325-module production build.

## GSN ID opportunity boundary correction - 2026-11-10

- Phone review proved that the new authenticated GSN ID Opportunity Gateway was
  a duplicate dashboard: Shop Control, Marketplace, Demand Box and Communities
  already belong to the signed-in shell and made the shareable ID page unclear.
- The authenticated card-only route now returns to one job: display and share
  the GSN ID card. The duplicate owner gateway is removed completely.
- Legacy scanned `/t/:code/card` links retain a bounded three-destination contract:
  current TrustSlip verification and its privacy-preserving community evidence,
  an explicitly opted-in minimal public professional profile, and `Shop &
  verification` only when current merchant verification and the public Shop
  face both pass. The label deliberately avoids claiming GSN guarantees the
  shop merely because the verification service is active.
- The legacy `/t/:code/profile` variant shows only public name/photo, GSN ID,
  professional headline, short summary and aggregate role/community footprint.
  Phone, email, exact location, named communities, private Trust Passport
  evidence and unpublished profile fields stay hidden. Direct visits fail
  closed when the member has not opted in.
- Profile settings now own the headline, short summary and off-by-default public
  consent. Item 4 in the owner's opportunity list remains deliberately
  unimplemented because it has not yet been defined.
- Verification passed: focused identity opportunity, Identity Integrity,
  public TrustSlip first-viewport and public/private-boundary audits; eight
  focused backend profile/privacy regressions; Alembic single-head check;
  public TrustSlip browser state smoke; `git diff --check`; and the 325-module
  production build.

## Join Community one-part-name repair - 2026-11-09

- Owner evidence showed a Homeland ISA invite recipient entering the one-part
  name `Naomi`, phone, and country while `Join Community` appeared inert.
- Root cause: frontend readiness and backend validation required a surname even
  though the screen described family name as conditional. The disabled submit
  action gave no visible explanation.
- Join Entry now accepts legitimate one-part names, keeps surname optional in
  both new and existing-identity payloads, and leaves the primary action
  tappable outside active submission so missing required information is shown.
- Instant invite behavior remains unchanged: membership and GSN ID are issued,
  then the protected activation handoff opens password setup. Reviewed invite
  modes remain pending and existing GSN identity claims still require sign-in.
- A focused backend regression covers one-part-name instant admission and the
  activation handoff. Frontend contract audits and production build are part of
  the release verification.

## Core member-tab neon legibility extension - 2026-11-08

- Owner-approved scope extends the readable static phone treatment from
  Dashboard to the existing Community Home, Marketplace and My GSN/Profile
  hierarchy. It does not introduce new cards, controls, navigation or content.
- Community Home now uses the readable frame tier only on the selected-community
  identity hero and Bulletin. Only Invite, Share and Open notice receive the
  quiet action edge; switcher, attention, secondary tools and admin stay calm.
- Marketplace now uses the readable frame tier only on identity, Needs, Shops &
  Services, Matches and suggested next step. Only Invite someone, Add need,
  Open directory, matched-shop and suggested-next-step handoffs receive the
  quiet edge; money, support, links, trade, ROSCA and admin remain unchanged.
- My GSN/Profile now uses the readable frame tier only on the compact identity
  hero and selected-community card. Its single existing state-aware primary
  action receives the quiet edge; More, attention, credits, Shop, trust,
  Settings, Guide and official links remain unchanged.
- Verification passes the authenticated-neon, Community Home action/phone/
  billboard, Marketplace front/member-row, surface-ownership, member-entry,
  capability-mirror and Pipeline Credit audits; the Profile first-paint browser
  audit; the Marketplace 390x844/457x915 browser smoke; `git diff --check`; and
  the 324-module production build. Profile and Marketplace phone captures were
  visually inspected and show the stronger static outer edge.
- The Community Home phone smoke still stops at its inherited pre-screenshot
  Bulletin reactions selector timeout. This exact debt was already reproduced
  on the untouched base and remains unrelated to the frame/action styling; the
  focused Community Home audits pass. No production deployment is implied.
## Dashboard neon legibility correction - 2026-11-08

- Owner evidence: the supplied phone screenshot showed the approved Dashboard
  neon frames reading too faint and the existing shell/card buttons reading as
  if they had no light treatment.
- Repair: `authenticatedNeon.ts` now keeps the restrained shared tier and adds
  a Dashboard-only readable frame tier plus one reusable static action-edge
  helper. Dashboard identity, My Pulse, DemandBox, Focus, TrustSlip and the
  Market Wisdom outer frame use the readable phone tier. Existing Dashboard
  actions use a subordinate edge instead of `boxShadow: none`.
- Shared phone shell: `Menu` and `Tools` now have a visible static edge. All
  five bottom tabs have a quiet inactive edge while the current destination
  remains clearly strongest. Tab order, routes, labels, 76px geometry, active
  matching, safe-area behavior and pre-auth exclusion are unchanged.
- Preserved: Market Wisdom internals, four readings, timing, copy, Shop
  Analytics handoff, routes, action counts, hitboxes, permissions, APIs and
  backend data contracts did not change. Community and Marketplace retain the
  prior restrained outer-frame tier.
- Verification passed the authenticated-neon, mobile-tab-rail, Dashboard
  action, inventory, phone-button and Market Wisdom guards; the 390px Chromium
  Dashboard hitbox/route audit; a visually inspected phone screenshot; and the
  324-module production build.
- The broad protected-button freeze reaches and passes every changed Dashboard
  assertion, then remains red on inherited entry/auth copy and existing-invite
  expectations. Its unrelated browser subprocesses also hit sandbox `EPERM`;
  the changed Dashboard browser audit was rerun separately with permission and
  passed. `npm ci` reports 17 dependency vulnerabilities (1 low, 3 moderate,
  13 high); they were not altered as part of this visual correction.

## Marketplace focused member confirmation repair - 2026-11-07

- Owner evidence: the supplied 14.5-second phone recording showed Confirm I know this member landing inside the full GSN Workspace manager-policy surface instead of a focused member task. The previous done claim was therefore incomplete even though the Marketplace roster itself was present.
- Root cause: CommunityConfirmationPolicyPage treated request as focused but explicitly excluded member_witness_action=record. Record deep links loaded and exposed the manager workspace before reaching the witness section.
- Repair: record and request are now separate focused modes. Record mode keeps the selected member prefilled, shows one Confirm I know this member action, collapses the optional factual note, returns to Marketplace, and excludes manager-front, policy, affiliation, registration, responder and privacy workload from the focused journey.
- Preserved: the existing record API, signed-in verifier identity, selected-community scope, active-member checks, evidence meaning, permissions, request mode, manager settings, backend contracts and Marketplace directory remain unchanged.
- Verification passed: focused Marketplace member-row and Notifications inventory audits, Community Confirmation outcome boundary, phone-surface simplicity, targeted ESLint, a 324-module production build, and an exact 390x844 browser smoke proving the selected member, first-viewport action, manager-front exclusion, horizontal fit and record payload.
- The complete protected-button freeze reaches and passes the changed confirmation/Marketplace assertions, but remains red on inherited Shop Analytics row/count expectations and stale entry/security assertions. Those failures are outside this route-local repair and were not hidden or broadened into this fix.

## Authenticated core-page static neon - 2026-11-07

- `/app/dashboard`, `/app/community`, and `/app/marketplace` now share one deep-navy compact stage and one restrained static cyan-violet-gold presentation token. Dashboard lights its existing identity, My Pulse, DemandBox, Focus, Market Wisdom outer frame, and TrustSlip; Community Home lights only identity and Bulletin; Marketplace lights only identity, Needs, Shops & Services, Matches, and suggested next step. Desktop retains the existing light page treatments with softer frames.
- No control, route, card/lane order, disclosure, action geometry, data read, permission, ranking meaning, or backend contract changed. Dashboard Market Wisdom internals, Community Home facts/Bulletin behavior, Marketplace discovery/matching boundaries, and the existing Marketplace member row remain untouched.
- The shared static token lives in `frontend/src/design/authenticatedNeon.ts` and contains no animation or transition. `frontend/tools/audit-authenticated-neon-presentation.mjs` cages the approved surfaces and static-only boundary alongside each route's existing frozen audits.
- Verification passed the shared neon guard; Dashboard action, inventory, phone and Market Wisdom audits; Community Home action, phone and billboard audits; Marketplace front, action and member-row audits; the Marketplace 390x844/457x915 browser smoke; and the 324-module production build. The Marketplace smoke was hardened to await the asynchronous directory result instead of asserting while it still said `Searching...`.
- The Community Home phone smoke still times out waiting for its pre-existing Bulletin reactions selector. The same timeout reproduces on untouched deployed base `6a8c853c`, so it is inherited test/product-fixture debt rather than a neon regression. Generated screenshots exist, but the split-worktree Windows sandbox prevented direct image-tool inspection in this session; do not claim a completed human visual review.
- The broad Marketplace button-inventory audit also remains red with the same 99-versus-94 action baseline and moved-directory source expectations on untouched `6a8c853c`. Focused Marketplace front/action/member-row audits and the corrected browser smoke pass; this visual slice does not recage unrelated inventory debt.

This file is the compact current-state handoff required by `README.md` and
`docs/PROJECT_PROTOCOL.md`. The fully repaired historical record through
2026-10-17 is preserved in
[`archive/HANDOFF_NOTES_ARCHIVE_THROUGH_2026-10-17.md`](archive/HANDOFF_NOTES_ARCHIVE_THROUGH_2026-10-17.md).

## Dashboard Attention Guide exact-action handoff repair - 2026-11-10

- The Attention Guide now uses the first real actionable notification's title,
  detail, CTA label, and exact destination instead of classifying any member
  with a GSN ID as a seller and falling back to an unexplained `Open Shop`.
- Generic Dashboard shop guidance now opens the authenticated Public Shop alias
  `/app/shop/me`; explicit shop-management notifications can still open Shop
  Control when management is the actual task.
- Repeated unchanged issues are quieted after a shown, dismissed, or acted touch.
  Attention semantics, Dashboard action, phone-button, and production-build
  checks pass.

## TrustSlip Stage 1 truth and public-disclosure audit - 2026-11-10

- TrustSlip lifecycle state now distinguishes active membership, inactive
  membership, superseded anchors, revocation, freezing, and expiry without
  falling back to an active claim.
- Leaving every community retains the stable GSN ID and TrustSlip code but no
  longer claims active membership. Leaving anchor A while active in B creates a
  current B-anchored TrustSlip and leaves the A code resolvable as superseded.
- Anonymous verification is no-cache, fails unsupported visibility closed to
  minimal, suppresses exact private counts and wider-community inference, and
  exposes at most the authorized primary anchor.
- Identity surfaces no longer make broad active-network or live-verified claims
  without current phone evidence, a current TrustSlip, and current anchor
  membership.
- Repository tests prove the shop privacy authority when enabled, but
  `GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED` defaults off when unset. Production
  privacy enforcement remains unproven until the Render environment and a live
  anonymous check confirm it.

## Spotlight no-repeat rotation correction - 2026-11-10

- A real canonical Public Shop fairness defect was reproduced. With eight live
  campaigns, then a ninth campaign joining after the first two-item window,
  the old stateless window algorithm showed only seven unique campaigns before
  repeats and could repeat a campaign in the immediately following window.
  Static 30/32-campaign tests had not covered inventory insertion or removal.
- `GET /marketplace/public/shop/{gmfn_id}/spotlight-opportunity` now accepts a
  bounded `X-Spotlight-Rotation-Seen-Campaign-Ids` cursor, excludes campaigns
  already shown or queued in the current pass, and reports
  `canonical_visibility.rotation_cycle_complete`. The client clears its seen
  set only after that explicit completion response, then starts the next pass.
  A newly active campaign remains unseen and therefore joins the current pass.
- `/shop/:gmfnId` records a campaign only after its full governed dwell, sends
  completed plus currently queued ids on refill, keeps the existing two-item
  response bound, and retains the existing 5-second image / 8-10-second video
  dwell. Delivery, exposure, quota, lifecycle, replay, paid/repost separation,
  and the frozen Dashboard Market Wisdom surface are unchanged.
- The canonical route deliberately gives every eligible campaign one queue
  occurrence per pass. The new regression includes a paid-tagged campaign and
  proves it appears exactly once before restart. Legacy paid-first / weight-3
  compatibility metadata still exists in the unmounted legacy feed path, but
  the current Public Shop does not use weighted client duplication. No governed
  paid-frequency product has been added.
- Verification passed: all 20 Spotlight presentation backend tests; dynamic
  insertion/no-repeat/cycle-restart regression; Spotlight presentation,
  controls, quota and system-feed audits; eight presentation-policy cases; and
  the 314-module production frontend build.
- Remaining truth: this is synthetic and build verification, not a completed
  physical-phone 10-20 minute observation against live production inventory.
  Old clients that do not send the new seen-campaign header retain the older
  stateless behavior until the corrected frontend and backend are deployed
  together.

## Marketplace community member row - 2026-11-07

- The opened Marketplace Shops & Services lane now leads with a compact
  selected-community member roster while preserving the complete existing
  Shops & Services Directory beneath it.
- The roster searches the already loaded member payload by name or GSN ID,
  shows ten rows per page, uses a saved member portrait or initials, and labels
  only real role/shop state. It intentionally does not show `Receiving` or
  `Paused` because confirmation availability belongs to manager-protected
  policy data rather than the ordinary member contract.
- Tapping one row opens one neon-framed detail panel. Its actions hand off to
  the existing member-witness record/request flow with the selected person
  prefilled, open the existing Public Shop when available, and expose
  confirmation settings only to authorised managers.
- No shop-directory search, cursor, neutral ordering, listing review, route,
  permission, evidence, API, or backend contract changed. The focused member
  row audit and TypeScript/Vite production build pass.

## Permanent authenticated phone tab rail - 2026-11-07

- The owner-approved dark rail from Demand Box is now the permanent shared
  authenticated-phone standard rather than a route-local exception. Every
  `AppLayout` phone surface uses the same deep navy rail, premium realistic 3D
  icon tiles, and one restrained static cyan-violet active frame.
- The five anchors remain `Shop`, `Community Home`, `Marketplace`, `Dashboard`,
  and `Profile` in that exact order. Destinations, active matching, Shop Control
  escape behavior, safe-area handling, normal-flow placement, pre-auth/public
  exclusion, route warming and stable tap protection are unchanged.
- Shared tab geometry is intentionally 76px so the approved 40px icon tiles and
  two-line `Community Home` label remain legible on narrow phones. The new
  `audit:authenticated-mobile-tab-rail` guard prevents route-local visual
  variants and protects the permanent standard.
- Verification passes the dedicated rail guard, surface-ownership, entry-flow,
  Trust/Admin overflow, Dashboard inventory and tap-stability audits, the
  322-module production build, and the production app-tab browser audit. The
  broad button audit still reports unrelated pre-existing Demand Box and Shop
  matcher failures; Marketplace inventory remains red on its existing action
  baseline drift. Neither failing suite identifies a new rail regression.

## Demand Box neon phone front - 2026-11-07

- `/app/demand-box` now follows the founder-approved phone reference: dark navy shell, restrained static cyan/magenta neon, visible `Demand Box` title, gold selected-marketplace row, approved human market image with `People helping people`, direct `Post a need` and `Ask community`, three primary queue lanes, compact Filters/Community-search status, one neon white request paper, collapsed history, and Marketplace-active five-tab bottom navigation.
- The closed phone request remains truthful and data-driven. It shows real status, requester/owner context, sender portrait or initials for community requests, title, area and date, then uses one full-width `View request` action. Opening still uses the same single-card key and does not write business data.
- Authorised owner/admin relay controls moved into the compact Filters disclosure rather than disappearing; desktop retains its existing Community search settings disclosure. The global companion card is suppressed only on this focused route so it cannot interrupt the request paper.
- The opened request branch was not redesigned. Protected voice, sender identity, one-responder-at-a-time private conversation, left/right chat bubbles, time, portrait/initials fallback, request/privacy details, matches, one-hop search, Fulfilled, Cancel, Copy request, WhatsApp contact, Past requests and Post again remain reachable.
- No backend, API payload, permission, lifecycle, privacy, matching, relay, voice, contact or desktop contract changed. Production build passes; focused front-package, expanded-search, Marketplace ownership and surface-ownership audits pass; the phone browser smoke passes at 390x844 and 360x780 and verifies the bottom rail, sender portrait, participant isolation and alternating private chat trail.
- This work is verified locally in an isolated worktree. It has not been pushed or deployed because the current freeze policy requires the product owner to explicitly declare the batch ready to publish.

## Visitor Public Shop audio persistence correction - 2026-11-07

- Phone evidence showed the visitor compact voice control disappeared after one natural playback and the `Product coming soon` card ignored a current live Shop Update voice unless a separate persistent welcome recording existed. Both behaviours contradicted the latest owner instruction.
- The visitor compact strip and coming-soon card now select the same current public message: persistent shop recording first, then the current live Shop Update voice. Natural completion resets the visitor strip control for replay instead of hiding it.
- The exact owner's recorder, compact completion behaviour and progressive `+` remain unchanged. No backend, API, storage, deletion, attribution, 24-hour Shop Update lifecycle, product voice, shelf reveal or capacity contract changes.
- Verification passes the Shop Diary audit, Public Shop action inventory, workflow-plus audit, focused 390x844 owner/visitor browser smoke and 322-module production build. The smoke proves visitor replay survives natural completion and a current live Shop Update voice appears in both the visitor strip and coming-soon card.

## Visitor public shop message card - 2026-11-07

- The exact owner's progressive `+` block remains untouched and receives no audio player. The owner's existing persistent shop-message recorder/playback stays in the current Shop Update area.
- A visitor's progressive `Product coming soon` card divides into equal upper/lower halves only when the owner has a current persistent shop-level recording. The upper half keeps the coming-soon identity; the lower half contains a familiar speaker plus play/pause symbol with an accessible action name and no long exposed explanation.
- The visitor card has the approved restrained static blue-violet-gold neon finish. Its play action reuses the existing slow Public Shop neon action rim and existing reduced-motion stop; no flashing or new animation system was introduced.
- The visitor recording is deliberate tap-to-play and remains replayable. It does not autoplay and exposes no recorder, replacement, deletion, item-add or owner controls. Without a recording, the visitor sees the existing full coming-soon poster and no misleading inactive audio symbol.
- Superseded presentation detail: the visitor compact strip and coming-soon card now intentionally share the same selected public message so visitors can replay it in either location. Persistent shop recording remains preferred; the current live Shop Update voice is the fallback and keeps its existing 24-hour lifecycle. Product voice, ownership, storage, APIs, the six-position reveal boundary, `Show more`, twelve-space capacity and backend contracts are unchanged.
- Verification passes the Public Shop action inventory, Shop Diary and workflow-plus audits, the focused 390x844 owner/visitor browser smoke, `git diff --check`, and the 321-module TypeScript/Vite production build. The smoke verifies the owner `+` remains unchanged, the visitor message/audio areas are equal halves, the public recording request is issued, the persistent voice is not duplicated in the visitor ticker, and a shop without a recording exposes no inactive audio control.

## Guided Shop item creation - 2026-11-07

- The embedded phone Shop item task now guides a new owner through three clear stages: `Picture or video`, `Details`, and `Review`. The approved existing media picker, product fields, optional voice recorder and final product preview are reused rather than replaced.
- Continue requires picture/video media, Preview requires the item name and price, and neither action writes business data. The existing submit path runs only when the owner taps `Post item` from Review.
- Back and `Edit details` preserve entered media, text, price and optional voice. Successful save still reopens and focuses the exact numbered shop space and keeps the existing Public Shop continuation.
- Existing-item editing, standalone Pictures & Products, media preparation, sound rights, product visibility, review policy, permissions, API payloads and backend contracts remain unchanged.
-- Verification passes the Shop Assets slot audit, Shop Control button inventory, workflow-plus audit, the isolated 390x844 phone browser journey, and the 321-module TypeScript/Vite production build. The broader multi-scenario shortcut smoke still stops earlier on an untouched universal-shop-hero fixture timeout, before this journey runs; the new focused mode proves this workflow independently and that broader failure must not be reported as caused by or fixed by this package.

## DemandBox sender identity and conversation trail - 2026-11-07

- The existing `/app/demand-box` opened request keeps its real sender portrait when that request explicitly shares it, with initials as the privacy-safe fallback. No identity-check photo is exposed and a portrait remains recognition rather than reliability evidence.
- The private reply exchange now reads as a familiar phone conversation: incoming messages sit left, the signed-in member's messages sit right, each bubble keeps the sender portrait or initials, and message time remains visible. No delivery, read, online, or typing status is invented.
- Request owners now view one responder exchange at a time instead of visually mixing separate private conversations. Backend audience rules, voice notes and sender deletion remain unchanged.
- Request details, privacy and WhatsApp contact, supply matches, one-hop search, Fulfilled, Cancel, Copy request, collapsed Past requests, and Post again all remain present and unchanged.
- Verification passed the focused DemandBox front-package and expanded-search audits, the participant-isolation browser smoke at 390x844 and 360x780, and the 321-module TypeScript/Vite production build.
- The complete protected-button sweep passes the DemandBox-adjacent and other frozen guards it reaches, including browser-backed Dashboard and Trust checks, but remains red on untouched Shop Analytics fixture expectations and pre-existing entry/activation/invite contract assertions. This DemandBox package does not modify those files or weaken those guards.

## Public Shop next-empty product space - 2026-11-07

- Owner-approved frozen-area exception: every Public Shop now includes all 12 product/service spaces. The first six shelf positions are the complete initially open shelf. The exact signed-in owner sees one large central `+` for the first empty space when it falls within those six; after six occupied positions, that same card stays behind `Show more` with every later product. Visitors follow the same reveal timing but see only the passive coming-soon poster.
- The existing exact-space Shop Control handoff remains authoritative. Saving advances the prompt, filling all 12 removes it, and deleting a product makes the first empty space available again. Visitors retain a passive coming-soon poster and never receive the owner creation link.
- Reveal logic follows numbered spaces rather than raw product count: deleting any position within 1-6 restores that owner `+` in its numbered place immediately, while products and the progressive card in positions 7-12 remain under the truthful `Show more` count. The visitor poster follows the same boundary.
- Backend capacity is fixed at 12 and still rejects space 13. New `extra_shop_blocks` payment instructions and credit use return a truthful retired-package conflict; historical payment and entitlement records remain readable but no longer alter capacity.
- Shop Control and Shop Assets no longer advertise paid selling space. Other community-service packages, product review, media, permissions, Shop Diary, Vault, Spotlight, Dashboard Market Wisdom, and Community Home are unchanged.
- The six-position reveal correction passes the Public Shop action inventory, workflow-plus audit, focused 390x844 owner/visitor browser smoke, and the 321-module TypeScript/Vite production build. The smoke proves contiguous space 9 stays hidden for both roles until `Show 3 more`, a deleted space 3 returns before space 4, all 12 occupied spaces produce no thirteenth prompt, and merely opening the owner `+` performs no business write.
- Verification passed: 19 focused backend package/Public Gallery tests, Python compilation, Public Shop/Shop Assets/Shop Control/workflow-plus audits, the focused 390x844 browser smoke for the eight-item owner and ninth-space plus, and the 321-module production build. The broad protected-button suite reached this change's Shop Control guard successfully but remains red on pre-existing untouched entry/activation/invite assertions and Windows-sandbox browser process spawning; do not misreport that broad suite as green.

## Instant-join legacy activation continuity - 2026-11-06

- Production inspection confirmed that current `instant_invite` entry works as designed: submission creates active membership and a GSN ID, then sends the new member directly to protected password creation before sign-in and Community Home. Recent requests #25 and #26 have activation grants; #25 completed activation successfully.
- Request #24 is an older approved instant member created before activation grants were introduced. It has active membership and a GSN ID but no safe password-creation proof. This is a legacy data gap, not evidence that current instant join is generally failing.
- Reopening an invite as an accepted but unactivated member now reports `Membership accepted - account setup not finished` and offers `Finish account setup`. It no longer shows a false pending status or sends that person toward Community Home before sign-in is possible.
- An authenticated community administrator can repair an approved legacy request only through the existing supervised `Help them finish joining` flow. The backend locks the exact request, verifies the active membership, creates the missing request-bound activation grant, records a trust event, and then issues the existing 15-minute private code.
- A GSN ID alone remains insufficient to create or reset a password. Allowing that would let anyone who learns another member's public identifier take over the account. Supervised recovery does not mark the phone as verified.
- Focused activation coverage passes all 19 tests, the membership-admission policy audit passes, and Python compilation succeeds.

## Community voice destination clarification - 2026-11-06

- Live Render logs and a read-only production database check confirmed that the
  healthy Community Bulletin voice attachment was posted to Blessed Satch
  family (`GMFN-C-000013`), while the phone showing `No new announcement` was
  using Homeland isa (`GMFN-C-000008`) through an admin account that is not a
  Blessed Satch member. GSN correctly preserved the community boundary.
- The later 18:35 voice upload was a successful DemandBox request, not a
  Community Bulletin announcement. DemandBox requests remain separate and do
  not silently become official Bulletin announcements.
- Community Bulletin success feedback now names the exact destination
  community and says only that community's members can see it. DemandBox
  success feedback now names its community and explicitly says the request is
  in DemandBox, not the Community Bulletin.
- No recording, membership, visibility, posting, review, expiry, or playback
  contract changed. The existing notice-board audit now protects the two clear
  destination confirmations.

## Join Requests plain-language review - 2026-11-06

- The Join Requests page now defaults to ordinary language for community
  leaders with limited technology experience. Statuses are `Waiting`,
  `Accepted`, and `Not accepted`; decisions are `Let this person join`,
  `Not sure`, and `Do not let them join`.
- The default person card now shows the saved name, phone, inviter, community,
  sent time, simple agreement progress, and direct safety guidance. Request
  numbers, invite codes, Community IDs, GSN IDs, QR policy names, role badges,
  and approval terminology are no longer exposed on that surface.
- Joining-rule controls are closed behind `Change how people join`. Completed
  decisions stay behind `Show past decisions`, and the duplicate approval-rule
  card and two low-value summary counters were removed.
- Approved-member follow-up now says `Send joining details`. The supervised
  fallback says `Help them finish joining`, `Private number`, and `Joining
  link`; its expiry, private-delivery warning, identity confirmation, backend
  permissions, and single-use security controls remain unchanged.
- The dedicated Join Requests audit now prevents the removed technical labels
  from returning and requires the plain decision language. TypeScript and the
  Vite production build pass.

## Join-request applicant identity display - 2026-11-06

- The Join Requests review response now includes the stored applicant display
  name and E.164 phone number. The generated `@pending.gmfn.local` address is
  an internal placeholder and is no longer returned as a public applicant email.
- The review card shows the applicant's real name and phone prominently. The
  compact card keeps the phone visible without exposing internal identifiers.
- Existing requests benefit immediately because the name and phone were already
  stored on the pending user record; affected applicants do not need to submit
  another request. For request #26 this means the review can display the saved
  member name and `+2347060852000` instead of
  `2347060852000@pending.gmfn.local`.
- Verification passes all 84 join-request backend tests, the dedicated Join
  Requests layout audit, Python compilation, TypeScript compilation and the
  Vite production build.

## No-cost supervised activation fallback - 2026-11-06

- Pilot activation no longer depends on paid SMS. An authenticated community
  administrator can open an approved join request, confirm that they personally
  recognized the approved applicant, record a short private verification note,
  and create a six-digit activation code through
  `POST /clans/{clan_id}/join-requests/{request_id}/activation-assistance`.
- The code is bound to the exact community, approved request, applicant and
  authorized activation grant. It expires after 15 minutes, is single-use,
  revokes an older open code when replaced, permits at most five checks, has a
  one-minute issuance cooldown and allows at most five issues per request per
  hour. Only its bcrypt hash is stored; the plaintext code is never placed in
  the activation link, QR code, trust event or database.
- The applicant enters the private code on `MemberActivationPage`. Successful
  confirmation through
  `POST /clans/join-requests/{request_id}/activation-assistance/confirm`
  rotates a fresh one-hour password-creation proof. The code is consumed before
  that proof is returned, so it cannot be replayed.
- The administrator UI is compact and appears only inside an approved request.
  It copies the private code and ordinary activation link separately and warns
  the administrator to hand the code over in person or during a trusted private
  call, never through a public group, printed QR or permanent notice.
- This is deliberately **not** phone verification. Successful assisted
  activation leaves `users.phone_verified_at` unchanged and all API responses
  report `phone_verified: false`. Trust events record the issuing administrator,
  applicant, request and challenge without recording the secret.
- `MemberActivationPage` first restores a saved status continuation
  automatically. If that is unavailable, it shows the supervised private-code
  panel; the unfunded phone/SMS path remains collapsed for a future provider.
  Password fields and the Finish action remain hidden until protected approval
  proof has been restored.
- Migration `20261106_assisted_activation` adds the dedicated
  `account_activation_assistance_challenges` table and is the single Alembic
  head. The production SMS switches remain disabled.
- Verification passes the TypeScript and Vite production build, all 17 secure
  activation tests, and 87 adjacent join-request/admin-boundary tests. The new
  activation audit assertions pass; `audit:entry-auth` remains red only on its
  pre-existing unrelated `JoinEntryPage` existing-GSN payload regex.
- This is suitable only for a supervised pilot. It avoids SMS cost but creates
  administrator workload and social-engineering risk, and it does not prove
  possession of a phone number. A scalable rollout still requires an affordable
  verified delivery channel or another independently verified recovery method.

## Cross-browser approved-member activation recovery - 2026-11-06

- Root cause: the public Community QR remained valid, but the approved member's
  one-hour activation proof lived only in the original browser session. Opening
  the approval in WhatsApp, another tab or another phone could therefore leave
  the member with a GSN ID and request number but no authority to set a password.
- Same-browser recovery now uses the existing 30-day read-only status proof to
  rotate a fresh one-hour activation proof through
  `POST /clans/join-requests/{request_id}/activation-continuation`. The status
  proof remains in the `X-Join-Status-Token` header and no activation secret is
  placed in a QR code, query string or WhatsApp URL.
- Cross-browser recovery now uses the phone recorded on the approved join
  request. Start and confirm routes create an `EntryPhoneVerification` scoped
  to the applicant and exact join request, then return a fresh one-hour
  activation proof only after the one-time code is approved.
- The existing Twilio Verify service supplies the abuse controls: 15-minute
  challenge expiry, resend cooldown, per-session/per-phone send limits and a
  five-check maximum. The local challenge is marked verified and consumed on
  success, so it cannot be replayed. The applicant's phone is marked verified
  because possession of the already-recorded number was proved.
- `MemberActivationPage` first restores a saved status continuation
  automatically. If that is unavailable, it shows the supervised private-code
  panel first; the phone/SMS recovery panel remains collapsed until an approved
  provider is funded and enabled. Password fields and the Finish action remain
  hidden until protected approval proof has been restored.
- Migration `20261106_activation_phone` adds
  `entry_phone_verifications.activation_join_request_id` with a foreign key and
  index. Alembic reports this migration as the single head.
- Production remains fail-closed. `render.yaml` still deliberately sets
  `GMFN_ENTRY_PHONE_DELIVERY=registration-only` and
  `GSN_PHONE_VERIFICATION_ENABLED=0`; therefore this release does **not** claim
  live SMS delivery. Enabling cross-device codes requires confirmed Twilio
  credentials/service SID, Pipeline Credit account and cost, payment-operations
  switch, then `GMFN_ENTRY_PHONE_DELIVERY=sms`. Until those external settings
  are verified, same-browser restoration works and the cross-browser panel
  gives truthful administrator-help guidance instead of exposing a preview OTP.
- Verification passes all 17 focused secure-activation tests, TypeScript build,
  Vite production build and Alembic single-head inspection. The assisted-code
  and retained phone-recovery assertions pass in `audit:entry-auth`; that audit
  remains red only on its pre-existing unrelated `JoinEntryPage` existing-GSN
  payload regex.

## Non-expiring Community QR links - 2026-11-06

- Customer-discovery workshop follow-up removes calendar expiry only from an
  explicit Community QR package, identified by its saved `qr_policy_key`.
  Personal invitation links keep their existing expiry and, for instant entry,
  their single-use boundary.
- New Community QR records are stored with `expires_at = NULL`. Active legacy
  Community QR records also ignore an older stored expiry so an already printed
  or shared QR does not need replacement merely because its former date passed.
- Permanent does not mean uncontrolled: inactive or revoked links remain
  blocked, admission-policy changes still retire old links, QR-policy changes
  still retire the previous QR package, and domain-level invite controls remain
  authoritative.
- Public preview and join-request responses report no expiry for Community QR
  links. The Community QR screen therefore stops exposing an `Open until` date,
  while ordinary invitation previews continue to show and enforce one.
- Verification passes all 84 tests in
  `gmfn_backend/tests/test_join_requests.py`, including an active expired legacy
  Community QR that remains usable and an expired personal link that remains
  rejected.
- Exact workshop-link identity is not yet certified because the reported phone
  screenshot does not expose the URL or invite token. If its record is active
  and is an explicit Community QR, this fix preserves the same link. If it is
  inactive, revoked, incomplete, or an ordinary personal invite, the owner must
  generate one fresh Community QR after deployment and share that canonical
  `/start/join/{invite_code}` URL.

## Public Shop compact voice and update strip - 2026-11-06

- Founder phone-video follow-up removes the obsolete HTML `Open Shop` panel
  from every canonical Public Shop after entry. The label remains valid only
  for outward share metadata/captions that lead into the shop; it is no longer
  a second in-page action beneath the shop entrance.
- A signed-in non-owner visiting another member's shop now receives one compact
  40px `Back to Marketplace` row above the entrance. The return path prioritizes
  the incoming shop link's community context, so a visit carrying `clan_id=44`
  returns through the canonical `/app/marketplace?community=44` member-shop
  section rather than the shop owner's default community. The exact owner and
  logged-out public recipients do not receive this authenticated return row.
- Founder-approved Public Shop phone correction combines the rotating `P&S
  Update` text and a deliberate welcome/latest-update voice `Listen` control in
  the existing 44px strip. Visitors can now see and operate playback without
  opening a hidden owner surface, and the strip does not increase page height.
- The root playback defect was not the saved recording: Public Shop correctly
  normalized the backend voice fields, but `effectiveShop` dropped them before
  rendering. The effective public profile now preserves attachment, duration,
  deletion and speaker metadata, so both owner and visitor views receive the
  real saved welcome note.
- The exact owner sees one compact `+` inside the same strip. It reuses
  `/app/shop-control#shop-assets-diary` for Shop Update text and/or voice and
  performs no write on open. Visitors never receive that owner shortcut.
- Founder follow-up proportion refinement keeps that owner shortcut's 42px tap
  area but reduces its visible inset plus to 30px. The voice action is now a
  quieter secondary pill capped at 100px wide and 40px high, while the ticker
  remains 44px high and gives more width to the rotating message.
- Pause remains available while audio is active. When playback naturally ends,
  the voice pill collapses for that page visit and the rotating update continues
  in the reclaimed space; refresh or revisit restores Listen. The compact ticker
  no longer pauses from sticky hover after a phone touch.
- The duplicate large lower Shop Update card is hidden on ordinary phone
  visits. An exact shared `diary_entry_id` still opens the full update and its
  own voice player; desktop retains the full card and Marketplace-return
  presentation. Product voice, the 24-hour update window, storage, permissions,
  Community Bulletin voice and backend contracts are unchanged.
- Verification passes the production build; Shop Diary Phase 1/2, Public Shop
  action-inventory and workflow-plus audits; and all 22 Shop Diary browser
  scenarios across 360/390/430/1024px. The voice visitor scenario fetches and
  plays a synthetic WAV, completes playback, verifies the voice pill collapses,
  and confirms the rotating message remains running. The signed-in non-owner
  scenario verifies the 40px return row, absence of the retired `Open Shop`
  panel and real navigation to the originating `community=44` Marketplace.
- The broader protected-button freeze reaches and passes the Shop checks, then
  remains red on pre-existing unrelated entry/auth guards: typed existing-GSN
  invite submission, Member Activation identifier copy, and existing-community
  invite/QR-policy frontend-backend patterns. This Shop correction does not
  touch those files or contracts.

## Community Bulletin voice announcements - 2026-11-06

- Founder-approved Community Bulletin voice is implemented on the existing
  Community Home and detached Community Notice surfaces. A member can post
  text, one voice note of up to 60 seconds, or both; voice-only notices use the
  truthful compact summary `Voice announcement`.
- Voice follows the existing selected-community policy and Community Records
  review path. Pending playback is limited to the exact sender and authorised
  community officers. Approval moves the same attributed recording to the
  published notice rather than copying it into a second media contract.
- Authenticated community members deliberately tap `Listen`. Detached public
  playback is available only when the existing public announcement link is
  enabled and the notice is unexpired. There is no autoplay, transcription,
  comment thread, cross-community discovery, or reuse of Shop/DemandBox voice.
- The exact sender can permanently delete only the recording. Playback is
  revoked immediately, while the notice, sender attribution, review event and
  Community Memory remain. Dedicated private storage is protected from static
  access and participates in bounded reference-aware cleanup.
- Backend coverage lives in
  `gmfn_backend/tests/test_community_notice_voice.py`; the pre-existing
  Community Notice suite and frontend production build also pass. The first
  API pre-deploy exposed and rejected an overlong PostgreSQL index name before
  changing the live service; the migration now uses an explicit bounded name
  and the voice suite guards every new table identifier against PostgreSQL's
  63-character limit. Final phone
  microphone/playback review and pilot deployment verification remain part of
  this handoff until the published commit is confirmed live.

## Community Confirmation neon phone fronts - 2026-11-07

- Founder-approved presentation enhancement is implemented locally for
  `/app/community-confirmations` and
  `/app/community-confirmations/policy`. Both routes share one static
  cyan-violet-gold phone frame, local `Community confirmation` title and
  permission-aware `Your inbox` / `Manager settings` switch.
- The empty inbox now leads with one off-white neon paper, envelope identity,
  `No requests to answer`, the existing truthful `You're up to date`
  reading and one `Check again` action. Live requests still precede tools,
  retain all three immediate and six specialist answers, and mutate only through
  the existing explicit `Record my answer` action.
- The default manager phone front now leads with `People who can answer`,
  `Request settings`, `Cases to review`, `Privacy & sharing`, and
  `Back to my requests`. These rows reveal or navigate to the existing policy,
  responder-pool, reviewer and privacy controls; no second workflow or backend
  contract was created. Focused verification and witness routes remain direct.
- The global companion is blocked only on the Community Confirmation route
  family so it cannot cover the focused phone task. It remains unchanged on
  other routes. Desktop presentation, permissions, APIs, reviewer evidence,
  relay preferences, witness records, TrustSlip boundaries and public privacy
  remain unchanged.
- Verification passed: 322-module production build; Community Confirmation
  outcome-boundary audit; phone-simplicity audit; expanded 390x844 browser smoke
  covering the live responder task, empty state, all nine response types,
  focused request/review behavior, manager menu, manager-to-reviewer handoff and
  horizontal overflow. Temporary visual captures were reviewed for the empty
  inbox and manager settings. The broad protected-button freeze remains red on
  unrelated pre-existing main-branch AppLayout, Demand Box, Shop, entry and
  analytics expectations; this slice does not change those contracts.
- This Community Confirmation slice is approved for release on `codex/community-confirmation-neon`; promote the exact verified commit to `main` and confirm the matching Render deployment before calling it live.

## Playable Public Shop sharing - 2026-11-05

- Founder-approved first step is implemented locally: Public Shop `Share`
  prepares a lightweight playable MP4 from the exact approved `My GSN Shop`
  entrance, adds the active shop's dynamic name in a shallow transparent lower
  caption, and opens the phone's native share sheet. The user then chooses
  WhatsApp or another app and the recipient.
- The native caption is deliberately short: the dynamic shop name followed by
  `Open Shop: <canonical /shop/{GSN_ID} URL>`. The video itself contains no
  `Open Shop` button. Ordinary WhatsApp sharing cannot create a custom
  interactive button, so unsupported browsers retain the existing
  `WhatsApp link` and static Open Graph preview fallbacks.
- Backend `GET /share/shop/{GSN_ID}/live.mp4` is read-only and available only
  for a real active shop. It uses the backend-packaged approved source,
  one-thread bounded FFmpeg rendering, a serialized render guard, a
  source/name-aware temporary cache and a 96-file cache cap.
- The canonical Public Shop page, stationary visitor `Open Shop` HTML panel,
  static social card, Public Shop URL structure, Shop Diary, Products &
  Services, Spotlight, Vault, TrustSlip, permissions, privacy and payments are
  unchanged. Network fetching remains page-scoped; the reusable social chooser
  receives only a file-preparation callback and does not become an auto-post
  integration.
- Verification passed: all 25 share-preview tests; approved-asset and real
  personalized-render tests; share-action, Universal Shop Hero and Public Shop
  action audits; complete protected-button freeze; 313-module production build;
  and rendered-frame review using `Ardent Ebony Uplift LTD`. The older
  `smoke:shop-gallery-slot-replacement` still fails its unrelated pre-existing
  newest-replacement-block assertion and reports duplicate key `0`; this
  sharing slice does not alter slot replacement.

## Shop Diaries approved neon background - 2026-11-05

- Founder-approved protocol `GSN-SD-NEON-001` is implemented locally as a
  presentation-only Public Shop/Shop Diaries enhancement. The existing
  `ShopGalleryPage` structure now sits in one scoped deep-midnight showroom
  with static electric-blue, violet and restrained pink illumination.
- The approved Shop Entrance, Products & Services order, product cards/media,
  add/open controls, Show More, Live Spotlight, Private Vault, Shop Update,
  Marketplace navigation, permissions, routes, data and backend contracts are
  unchanged. Decorative rails and card-edge lighting use CSS only, remain
  pointer-transparent and introduce no animation or flashing.
- Genuine same-data evidence uses the live Ardent Ebony Uplift LTD Public Shop:
  `frontend/screenshots/shop-diary-neon/before-live-ardent-products-430.png`
  and
  `frontend/screenshots/shop-diary-neon/after-live-ardent-products-430.png`.
  The read-only comparison confirmed the same six visible product ids, names
  and prices and no failed images; only the local after page carried the neon
  marker. Full-page styling evidence uses the same fixed six-product fixture at
  `frontend/screenshots/shop-diary-neon/before-visitor-430.png` and
  `frontend/screenshots/shop-diary-neon/after-visitor-430.png`; desktop
  evidence is
  `frontend/screenshots/shop-diary-neon/after-desktop-1024.png`.
- Verification passed: Shop Diary Phase 1 and Phase 2, Universal Shop Hero,
  Public Shop button inventory, all 20 Shop Diary browser scenarios at
  360/390/430/1024 px, the complete protected-button freeze, and the production
  frontend build.
- The separate live product-count diagnostic still reports 11 of 12 visible
  products for `GMFN-U-63655DE6`, with block 2 empty. That is current shop
  data, not a neon regression, and was not altered. Live Spotlight delivery can
  vary between sequential public sessions, so the dynamic full-page live
  captures are not presented as same-data proof; the fixed-fixture browser
  suite verifies Spotlight/Vault/Shop Update styling and behavior instead.
  Founder deployment approval was received on 2026-11-05. This verified
  frontend-only slice is authorised for commit, promotion to `main`, and
  Render deployment.

## Shop Diaries storefront visibility correction - 2026-11-05

- Founder video review confirmed that the Public Shop/Shop Diaries identity
  card covered too much of the approved glass-door entrance and that the
  signed-in owner saw a redundant `Open Shop` panel while already inside their
  own shop.
- The dynamic shop name, category and existing owner Edit Shop action now sit
  in one shallow, genuinely see-through lower caption. Text shadow preserves
  readability while the storefront merchandise and doors remain visible.
- The separate stationary `My GSN Shop / shop name / Open Shop` HTML panel
  remains directly below the animation for external visitors and shared-link
  recipients. It is omitted only when the authenticated owner is viewing their
  own Shop Diaries/Public Shop.
- Canonical `/shop/{GSN_ID}` URLs, shop data, Products & Services, sharing,
  social-preview metadata, TrustSlip, privacy, Marketplace and Reel behavior
  remain unchanged.
- Verification passed: Universal Shop Hero and Public Shop action inventories,
  the 313-module production build, and focused 430 px logged-out visitor plus
  360 px signed-in owner browser cases. The visual test cages the caption at no
  more than 120 px, confirms the visitor `Open Shop` link still targets
  `#products-services`, and confirms the owner does not receive that redundant
  panel.
- Follow-up production monitoring ran the deployed owner shop for 38 seconds,
  crossing three 10.3-second animation loops and the 30-second background
  refresh. The page did not remount, the hero stayed 350 px high and fixed at
  the same top position, scroll remained at zero, and the same video node stayed
  connected. The proven blink risk was Chromium briefly dropping the video to
  readyState 1 during each loop seek/wait.
- The reusable entrance now preloads the approved MP4 and holds its exact
  approved poster over that 20-40 ms decoder gap, then clears the poster only
  after playback resumes. The phone caption also keeps the full category and
  Edit shop action centered on one compact line directly beneath the shop name.
  The focused 360 px browser check verifies the category is not ellipsized,
  the loop cover appears during seek, playback clears it, and the original
  video element is never replaced. The complete protected-button freeze passes.

## Reusable instant-admission Community QR - 2026-11-05

- Production diagnosis confirmed the two previously supplied links were not
  fresh instant-admission links: `27gKWQinb-HGiQ` is inactive and snapshots
  `admin_approval`; `-ac-2BHEezQPlw` belongs to Homeland isa and snapshots
  `community_vote` with reviewed access.
- Root cause confirmed: personal instant invitations were correctly single-use,
  but the explicit Community QR was generated through the same one-use limit
  while its UI simultaneously claimed it could serve many people. Its share
  text also hardcoded community approval even when the saved community mode was
  Instant Join.
- The explicit Community QR is now reusable until expiry, retirement, or an
  admission-mode change. Personal instant invitations remain single-use.
  Instant QR submissions create membership immediately, generate one GSN ID per
  person, and return the existing direct `/activate-membership` handoff so the
  person creates a password without closing and reopening the flow.
- The Marketplace Community QR card now reads the generated link's actual
  admission snapshot. Instant mode says `Instant admission`, shares
  `Open to join`, and explains the GSN-ID/password step; reviewed modes still
  state that community approval is required.
- Existing approved reviewed requests cannot remotely move a closed browser.
  If the applicant left the pending page, the admin must use the existing
  approved-member activation handoff and send its activation message/link.
- Verification passed: all 83 join-request tests, two admission/share source
  audits, the 313-module production frontend build, whitespace checks, and the
  complete protected-button freeze.

## GSN Shop Entrance Gate 3 - 2026-11-05

- Status: founder-approved Gate 3 is implemented and release-verified.
- The existing picture and video GSN Shop Reel renderers now preserve the
  owner's actual content as the opening three/eight seconds and append the
  exact approved `My GSN Shop` entrance as a bounded two-second closing
  segment. The backend packages a byte-identical copy of the approved MP4 and
  fails truthfully rather than silently substituting another storefront.
- Existing five/ten-second duration, standard GSN frame, seller attribution,
  public-shop destination, privacy, session restore, review, sharing and
  download contracts remain unchanged. The API exposes the closing-segment
  identity and duration and explicitly states that owner content remains
  primary.
- Picture sound remains optional and requires the owner to confirm creation or
  permission. Video keeps its existing keep/mix/replace choices and rights
  confirmation. The Reel preview remains muted with explicit `Sound on`
  unlock; no public/browser autoplay restriction is bypassed and no built-in
  music catalogue was added.
- Verification passed: exact-asset packaging, rendered picture/video Reel
  tests (including authorised picture sound), image-Reel API metadata/rights,
  media-quality source audit and Shop Control action/button inventory.

## GSN Shop Entrance Gate 2 - 2026-11-05

- Status: founder-approved Gate 2 is implemented and release-verified; Gate 3
  is now implemented too.
- The canonical public shop destination remains `/shop/{GSN_ID}`. Immediately
  beneath the approved animated entrance it now renders a separate permanent
  HTML panel with `My GSN Shop`, the current shop's dynamic name and one
  `Open Shop` action. That action preserves valid query context and opens the
  existing `#products-services` section; it is not part of the video or poster.
- Existing public-shop Share, Verify, WhatsApp, follow, analytics, Products &
  Services, Shop Update, Spotlight, Vault, TrustSlip, privacy and permission
  behavior remains unchanged. Product/block deep links and ordinary root-shop
  links retain their existing URL structures.
- The existing `/share/shop/{GSN_ID}` Open Graph/Twitter preview keeps its
  dynamic shop/owner/product/price text and 1200x630 PNG contract, but the image
  area now uses a backend-packaged byte-identical copy of the approved cropped
  storefront poster and the card action reads `OPEN SHOP`. Shop Update, Vault
  and join-preview cards remain on their existing visual paths. No claim is
  made that WhatsApp can animate a link preview.
- Verification passed: production TypeScript/Vite build (313 modules), Public
  Shop action inventory and Gate 2 source contract, focused share-preview tests,
  approved-poster packaging test, generated 1200x630 PNG, and 430/360 phone
  browser cases. Browser checks proved the panel sits below the animation,
  renders both `Diary Kitchen` and `Ardent Ebony Uplift LTD` dynamically,
  has no horizontal overflow, and moves to `#products-services` when tapped.
- The broad link-contract audit still reports five pre-existing mismatches in
  PWA install, Shop Assets and older Public Shop patterns. Gate 2 does not hide
  or modify those unrelated failures; its dedicated contract passes.

## GSN Shop Entrance Gate 1 - 2026-11-05

- Status: founder-approved Gate 1 is implemented and release-verified. At the
  Gate 1 checkpoint, public shop sharing metadata and GSN Reel composition were
  not changed.
- The supplied approved 570x1280 screen recording contained phone/editor chrome.
  The production asset is a non-generative crop of that exact recording using
  `crop=430:414:70:421`; it removes every visible phone/editor control while
  preserving the complete glowing `My GSN Shop` sign and glass-door animation.
  The derived H.264 MP4 is muted, 549,379 bytes and has a cropped source poster.
- One reusable `GsnShopEntranceAnimation` now owns muted autoplay, inline loop,
  poster fallback and the static ambient treatment. Public Shop uses it behind
  the existing shop identity/category/description/Edit Shop information in a
  lighter transparent lower overlay. All Share, Verify, WhatsApp, follow,
  analytics, products, Spotlight, Vault, TrustSlip and route behavior remains
  unchanged.
- Focused Shop Picture uses the same entrance preview. Existing owner-selected
  picture upload, profile-portrait consent, save, reset, remove, payload,
  storage and media preparation remain intact; the selected picture remains
  visibly reviewable as supporting shop identity media.
- Frozen specs and the Universal Shop Hero audit now cage this explicit visual
  exception. The Shop Diary write/presentation contracts remain separate and
  unchanged.
- Verification passed: Universal Shop Hero, Public Shop button inventory, Shop
  Assets slots, Shop Diary phases 1/2, Shop Control button inventory,
  share/tag actions, complete protected-button freeze, TypeScript/Vite
  production build, and focused 360/390/430 phone browser cases. Browser cases
  proved decoded video, muted loop, inline/no-controls behavior, no horizontal
  overflow, the owner preview, and the same entrance with both `Diary Kitchen`
  and `Ardent Ebony Uplift LTD` dynamic shop identities.

## Simple member community-confirmation starter - 2026-11-04

- The existing confirmation API, responder inbox, eligibility policy, and
  public outcome remain authoritative. No second confirmation engine or
  backend route was created.
- Signed-in TrustSlip now supports a focused community-confirmation variant.
  Identity Integrity and the normal TrustSlip confirmation actions open this
  simple starter before any confirmation request is sent.
- The starter shows only three guided steps: choose one community, send one
  request through the backend-owned eligible responder pool, and follow the
  focused result as members respond.
- The screen does not hardcode two or three members. It displays the actual
  eligible responder count when the backend provides one, because community
  confirmation policy remains server-owned.
- Phone, community, TrustSlip, selected-community, and responder-readiness
  blockers become one state-aware primary action. Callback channels, business
  numbers, readiness tables, and the full TrustSlip paper stay off this starter.
- Existing success feedback and the automatic public outcome handoff remain in
  place after a request is accepted.
- Verification passed: production frontend build, focused ESLint, whitespace
  checks, and the existing 390 by 844 Trust infrastructure mobile visual audit.

## Human-led invite and public-shop link packaging - 2026-11-04

- Existing canonical invite and public-shop link systems were retained; no new
  link, QR, invite, shop, schema, upload, or consent system was created.
- Canonical /start/join/{code} pages now ask the authoritative join-preview API
  for the inviter and community before emitting social metadata, while the
  copied URL remains clean and query-free.
- Invite visual media is restricted to the actual inviter's active public shop:
  saved public shop picture first, then that inviter's eligible public-product
  picture. Another community member's shop/product can no longer become the
  invitation face. Private GSN profile portraits are not read by the social
  preview path.
- The shared PNG is now a photo-led navy-and-gold card with the message on the
  left and public media on the right. Missing/broken media uses a lively
  people-market illustration instead of the former formal-document treatment.
- Public Shop cards now say Explore my shop on GSN when no exact product is
  being shared, use eligible public product/shop media when locally available,
  and retain truthful public-record language without inventing verification,
  sales, popularity, reach, location, or availability.
- Static talking video before click is not promised. A future owner-recorded
  welcome video remains a separate landing-page phase with an explicit Play
  action and consent.
- Focused verification passed during implementation: backend compile, complete
  share-preview tests, public join-preview tests, generated-card visual review,
  and the new inviter-media ownership audit. Full build/deploy verification is
  recorded when this slice is published.

## Marketplace Community QR simplification - 2026-11-04

- Owner phone evidence showed the reusable community QR hidden behind the
  Marketplace Access & Public Links explanation and a long personal-invite
  relationship form. Blessed Satch is an ordinary community and does not need a
  Community Domain before it can create this QR.
- Marketplace Invite people now leads with Community QR and the existing
  Reviewed community access policy. The owner presses one Create community QR
  action, then sees the QR plus Copy community link and Share community link.
- Invite one person instead remains available behind one closed disclosure. The
  long relationship questionnaire and Real-life meaning lecture stay off the
  compact phone surface; desktop retains the advanced optional form.
- No QR engine, route, schema, permission, or Community Domain dependency was
  added. This presentation calls the existing community invite-link endpoint
  with qr_policy_key reviewed_access.
- Verification passed: focused ESLint, simple-community-invite audit,
  TypeScript/Vite production build, and the complete protected-button freeze.

## Public community QR visibility - 2026-11-04

- Confirmed the existing QR infrastructure already lives in the community invite
  package; no second QR system was created.
- Valid QR-policy links on /start/join/:code now expose the same canonical
  community join QR. Phone keeps the page compact behind an explicit Show
  community QR disclosure; desktop shows the QR with the entry-policy details.
- Personal invite links and invalid or expired links remain QR-free. The
  previously shared Blessed Satch code lJjNHMkb returns not_found from the
  production preview API, so the owner must create a fresh Blessed Satch
  community QR package rather than reuse or relabel that dead credential.
- The QR encodes only the canonical /start/join/:code URL. Scanning still
  preserves the community approval boundary and does not imply verification.
- Verification passed: focused ESLint, existing-community invite-line audit,
  TypeScript/Vite production build, and the complete protected-button freeze.

## Private Vault everyday-item visual correction - 2026-10-29

- Owner clarification defines Vault as a private, consent-led way to offer lawful
  ordinary personal goods, including items the owner may still be using. It is
  not a bank safe, diamond locker, luxury catalogue or secret-document store.
- `/app/vault-control` and the Public Shop Vault card now share one lightweight
  three-photo strip showing produce, clothes and home goods. The literal safe
  door/emblem and Vault-specific safe icons were removed from those surfaces.
- Plain copy now says that everyday items may be offered/shared privately while
  preserving `Owner invitation only.`, `Request access`, `Copy request`, exact
  private links and the authoritative state-derived next task.
- This presentation correction adds no chat, video-call, payment, inspection or
  guarantee behavior. GBP 5 pricing, two-space maximum, proof flow, media gate,
  permanent deletion, link lifecycle, permissions, API calls and backend
  contracts are unchanged.
- Added `audit:private-vault-visual-language`; the 130452-byte WebP asset, Vault
  inventory, 310-module production build, complete protected-button freeze and
  isolated 390x844 three-state Vault smoke pass. The standalone Public Shop
  inventory still has a pre-existing Spotlight regex mismatch: it expects a
  456px compact minimum while committed `HEAD` already uses `0`; this change
  does not touch that Spotlight lane.

## GSN ID card white-band spacing correction - 2026-10-29

- Owner phone evidence showed the card's white institutional footer beginning
  too high and visually sandwiching the member photo, green Active Network
  Membership badge and its signal line.
- The confirmed cause was compact card geometry: the footer started at 78% of
  the core while the member details extended to roughly 80%. The phone footer
  now starts at 83%; desktop keeps its existing 78% boundary.
- The navy map field follows the corrected phone boundary, leaving visible navy
  breathing room beneath the complete membership block. The green border,
  status text, signal line and photo are no longer covered.
- A source audit now cages the 17% compact-footer contract, and the Dashboard
  phone browser audit measures a minimum four-pixel gap between member details
  and the white footer.
- Verification passed: Identity Integrity front-package audit, 308-module
  TypeScript/Vite production build, Dashboard card-only phone browser audit,
  Trust infrastructure mobile visual audit, complete protected-button freeze,
  and direct inspection of the captured card and membership/footer crop.
- This is a route-local presentation correction only. It changes no Dashboard
  Market Wisdom behavior, route, data, QR, sharing, identity, TrustSlip,
  permission, backend or desktop card contract.

## Full-width business-led Public Shop hero - 2026-10-29

- Owner evidence showed Universal Shop Hero v1.1 selecting media correctly but
  rendering it as a small thumbnail inside the old information card. The
  approved references require a true full-width photographic shop identity
  hero.
- Public Shop now leads with the first eligible public product photograph,
  then the owner-saved shop picture, then the neutral GSN fallback. Broken,
  private, inactive, Vault, Spotlight and Shop Update/Diary media remain
  excluded or fall through through the same bounded selector.
- The photographic hero carries the existing shop name, category, short
  description, truthful GSN-member/community context and an owner-only Edit
  Shop route. Existing GSN ID, community, follow/analytics, Share, Verify,
  WhatsApp, products, Spotlight, Diary, payment and permission contracts remain
  unchanged.

## Compact phone source-return row - 2026-10-29

- Owner phone evidence showed the shared source-return navigator consuming a
  large first-view block by repeating `Return path`, `Back to Marketplace`, and
  `Back` for one navigation action.
- On authenticated phone surfaces with a valid origin, the shared app shell now
  renders one 44px `Back to {source}` row. Desktop retains the fuller source
  label and separate Back action.
- The stored origin path, route metadata, `preserveOrigin={false}` behavior,
  Dashboard identity/Pulse/content, header, Tools, drawer and bottom navigation
  are unchanged. The Dashboard Market Wisdom model was not edited.

## Universal Shop Hero v1.1 - 2026-10-29

- Founder approval established a narrow Public Shop and focused Shop Picture
  presentation exception without database, API, route, permission, payment,
  TrustSlip, Spotlight, Shop Update/Diary, or product-capacity changes.
- The Public Shop signboard now uses one deterministic media order: the
  owner-saved public shop picture, then the first eligible active public product
  picture in public-space order, then the neutral GSN storefront fallback.
  Broken media advances through the same bounded order. Vault, private-product,
  Spotlight and Shop Update/Diary media are excluded.
- Silent profile-photo inheritance was removed from Public Shop normalization.
  Focused Shop Picture instead offers a closed, owner-only optional portrait
  disclosure. The owner must choose `Use this portrait publicly`, review the
  preview and still tap `Save picture`; the portrait is converted to an
  independent file and passes through the existing authenticated marketplace
  image engine. Later profile changes do not alter that public shop copy.
- Existing Public Shop identity, Share, Verify, WhatsApp, follow, owner
  shortcuts, product shelf, Spotlight and Shop Update/Diary actions remain in
  place. The existing Shop Picture file/link/save/reset/remove paths remain in
  place.
- Verification passed: deterministic selector runtime tests; Universal Shop
  Hero, Public Shop button, Shop Assets slot, and both Shop Diary audits; the
  complete protected-button/frozen-surface suite; the TypeScript/Vite production
  build; three focused Public Shop backend tests; and the 390x844 Public
  Shop/Shop Picture smoke. The phone smoke proves the public hero uses eligible
  product media without silently inheriting a profile portrait, keeps portrait
  consent closed by default, and prepares an explicit owner choice through the
  ordinary file-preview path without a business write.
- Separate existing smoke debt remains: the two older slot-replacement smokes
  fail to find their expected newest space-6 product in current fixtures. This
  implementation does not touch product replacement, public-space ordering, or
  those selectors; the newer comprehensive Shop/Public Shop phone smoke passes
  the live space, exact-item and replacement-adjacent contracts. The protected
  visual suite still reports the repository's existing duplicate React key
  `0` warnings three times.

## Landscape GSN membership card - 2026-10-29

- The owner approved a close implementation of the supplied landscape GSN
  membership-card reference for the authenticated Dashboard GSN ID entry.
- `/app/identity?view=card&display=card-only` now renders one responsive
  navy-and-gold landscape credential with a GSN globe/wordmark, quiet world-map
  field, member photo, name, GSN ID, one evidence-derived membership status,
  real live-record QR/URL, and one compact institutional footer boundary.
- The previous serial/generated strip and six Phone, Bank / Wallet, ID document,
  Photo, Communities, and Memberships tiles are removed from the receiver-facing
  card. The normal `/app/identity` Identity Anchor remains unchanged.
- `View Membership Record` is the only face action. Share, Refresh, Copy card,
  and Copy verify link remain unmounted until it is tapped; one tap does not
  expose the wider Identity Integrity page. The shared PNG is generated as a
  landscape card from current member data and the live QR, not from a fixed
  screenshot.
- Truth boundary: the visual composition is close to the supplied reference but
  not a pixel clone. No source globe/map artwork existed in the repository, so
  those marks are original SVG/CSS recreations; the legal boundary and live-data
  behavior are deliberately retained.
- Verification passed: Identity Integrity contract audit, Dashboard action
  audit, phone Dashboard/card-only browser audit, Trust infrastructure mobile
  visual audit, rendered 390px card inspection, and the TypeScript/Vite
  production build.
- The complete protected-button freeze still fails only on the pre-existing
  Dashboard inventory baseline (42 StableButtons versus 41; 52 effective roots
  versus 51) and reports the existing duplicate React key `0` warnings. Its
  card route/hitbox and Trust visual checks passed; this change does not alter
  Dashboard controls to hide that unrelated debt.
- Deployment evidence: application commit `68f25ee36f1a55bcadd929d2ae004de72852e0af`;
  GitHub Actions run `40799095285`; Render frontend deploy
  `dep-dbh9rhg473hc739bsqcg`, verified live on the exact commit. The public
  frontend marker passed and backend deployment was correctly skipped.

## Duplicate TrustSlip shortcut removed - 2026-10-29

- Owner phone evidence proved that Identity Integrity exposed two TrustSlip entry points at once: the recommended task's primary `Open TrustSlip` action and a permanent `TrustSlip` shortcut directly underneath.
- The permanent shortcut was removed. The task-owned `Open TrustSlip` action remains the single TrustSlip entry point, while `Trust Passport` remains because it is a distinct fuller evidence destination.
- The Identity Integrity audit now rejects restoration of the duplicate shortcut. Identity audit, Dashboard action audit, Dashboard passport/hitbox phone-browser audit, and the 297-module production build passed.
- The wider protected-button suite remains red only on its pre-existing Dashboard inventory baseline (42 StableButtons versus 41, 52 effective roots versus 51) and duplicate React key `0` warnings; it reported no Identity regression.
- Deployment evidence: commit `5acf40aa79fef36bf169cd9cc8bae482f65b0af6`; GitHub Actions run `40793638207`; Render frontend deploy `dep-dbh93ku7bikc73duj4b0`, verified live on the exact commit. Backend deployment was correctly skipped.

## Essential-only TrustSlip receiver surface - 2026-10-29

- The owner directed that TrustSlip Verify remove everything a receiver does not need for the immediate decision while preserving evidence reachability and truth boundaries.
- The sealed delivery now shows only that a TrustSlip arrived, who it is from, the community, and one `Open TrustSlip` action. The redundant delivery eyebrow, explanatory certificate sentence, `Recipient copy` label and button-help line were removed.
- The opened phone certificate now shows only Public TrustSlip identity, current validity, result, person, community, one primary real-world action, and one quiet `More about this result` path. The repeated recommendation card and its duplicate wording were removed.
- Supporting evidence remains public-safe and reachable as the existing four-step reader: Why, Evidence, Source/date and Scope. Only one step mounts at a time; the evidence/source rows were shortened, and private Trust Passport material remains excluded.
- Verification passed: Public TrustSlip first-viewport audit, public/private verification-boundary audit, 297-module production build, and the complete public TrustSlip phone-state smoke across current, minimal, expired, revoked, frozen, low-data, no-relay, endpoint-error, redacted-evidence and no-evidence states. The 390x844 envelope and certificate captures were visually inspected.
- Wider baseline truth: the protected freeze suite passes the Trust infrastructure checks but remains red on a pre-existing Dashboard inventory mismatch (42 StableButtons versus the caged 41); the broad Trust action audit remains red on existing patterns in `TrustSlipVerifyPage.tsx` and `CommunityConfirmationInboxPage.tsx`. This cleanup changed none of those files or contracts.
- Deployment evidence: application commit `a486a5106996b032494d4fce961d55f6ba74021a`; GitHub Actions run `40792542963`; Render frontend deploy `dep-dbh8v108v5cc73fpl210`, verified live on the exact commit. Live CDN inspection found `More about this result` and confirmed `Recommended next` and `Opens a quick decision card.` are absent. Backend deployment was correctly skipped.

## Essential-only Identity Integrity surface - 2026-10-28

- The owner directed that `/app/identity` show only what users need for the next decision, rather than displaying the full identity package at once.
- First arrival now contains one compact identity header (readiness, name, photo, and GSN ID) followed by exactly one recommended evidence task: the first incomplete task. The recommendation remains actionable; completed identity information was not deleted.
- `More identity tools` is closed by default and, when opened, reveals only three separately closed rows: identity facts, copy identity information, and alternate evidence steps. One tap never exposes every tool.
- `More identity details` is also closed by default and contains the explanatory, continuity, recovery, history, next-step, and guide sections as individually opened rows. Cautionary and supporting copy no longer competes with the immediate task.
- The duplicate page-local navigation was removed; the authenticated application shell now owns the title and return path. The Dashboard's dedicated GSN card-only route remains unchanged.
- Verification passed: Identity Integrity front-package audit, Dashboard action audit, Dashboard passport/hitbox phone-browser audit, and the 297-module TypeScript/Vite production build.
- Deployment evidence: app commit `2b9d5cea0ee5f68b85ba5487b5c758e402bd4388`; GitHub Actions run `40790629379`; Render frontend deploy `dep-dbh8mue7bikc73dtcrb0`, verified live on the exact commit. The public frontend marker passed and backend deployment was correctly skipped.

## GSN card removed from normal Identity Integrity - 2026-10-28

- Owner phone evidence showed the normal Identity Integrity page still exposing the `Identity Card / Identity Anchor` switch and therefore retaining a second home for the GSN card. The owner directed that the GSN Identity Card be removed from this page.
- The normal `/app/identity` presentation is now Identity Anchor-only. The two-choice switch, its view state, and the normal-page card branch were removed rather than hidden.
- The Dashboard contract is deliberately preserved: `/app/identity?view=card&display=card-only` still mounts the GSN card with its covered action chooser, but no PageTopNav, Anchor package, or secondary evidence sections.
- Verification passed: Identity Integrity front-package audit, Dashboard action audit, 297-module TypeScript/Vite production build, and phone-browser route testing that proves normal Identity Integrity mounts neither the switch nor the GSN card while Dashboard card-only mode still works.
- Deployment evidence: app commit `d3e4107037d520cb040ba76aef7fbdf291e4d007`; frontend-only GitHub Actions run `40789283675`; Render frontend deploy `dep-dbh8h7e1egvs73eqr580`, verified live on the exact commit. Backend deployment was correctly skipped.

## GSN ID-card title action - 2026-10-28

- Owner clarification established that the pill labelled `GSN Identity Card` on the card itself must serve as the single `use this card` control. The separate full-width `Use this ID card` button below the card was duplicate surface clutter and has been removed.
- The title pill is now an accessible shared `StableButton`. It keeps the compact in-card appearance, begins with `aria-expanded=false`, and toggles only the existing card-action chooser. The chooser still contains Share/Finish, Refresh, Copy card, Copy verify link, and the concise identity boundary; none is mounted before the title is tapped.
- The phone-browser contract now proves that the one action toggle is physically inside the screenshot-ready ID card and that no visible `Use this ID card` duplicate remains. Identity Anchor tasks and the page's secondary sections remain absent from Dashboard card-only mode.
- Verification passed: Identity Integrity front-package audit, Dashboard action audit, 297-module TypeScript/Vite production build, and the phone-browser Dashboard passport/hitbox audit.
- Deployment evidence: commit `00fd78d2162de5dd4f1386a00118eca252a03ec6`; frontend-only GitHub Actions run `40788068484`; Render frontend deploy `dep-dbh8c5utlv9c73es49ug`, verified live on the exact commit. The public URL build-marker check passed and backend deployment was correctly skipped.

## GSN Shop Reel direct phone-test entry - 2026-10-27

- Owner phone evidence at 20:40 confirmed the corrected current bundle and paired Public Shop shelf, but also proved the Reel was not genuinely test-ready: its empty card only instructed the owner to add a picture elsewhere and exposed no action of its own.
- The compact empty Reel card now exposes one primary `Choose picture for Reel` action. It opens a dedicated file-input control surface but reuses the existing `handleSpotlightImagePicked` preparation engine, validation, feedback and state. No uploader, backend route, media engine, payment or Pipeline Credit path was duplicated.
- After preparation, the card changes to the existing `Create Reel from picture` flow. A selected picture remains eligible even when a video is also selected; creating the separate picture Reel still does not turn the Spotlight into video or publish it.
- Verification passed: Shop Control action/field inventory (15 primary buttons, 31 native fields, 3 audited file-input roots), media-quality audit, the Shop Control phone visual audit, the complete protected-button freeze, and the 295-module TypeScript/Vite production build. The protected visual sweep still reports the known duplicate React key `0` browser warning three times; this correction neither introduced nor repaired that separate defect.
- Deployment evidence: code/docs commit `03761fae693c71a7aa707b179565ffa0aa1d6369`; frontend-only GitHub Actions run `40581873060`; Render frontend deploy `dep-dbggu4mgekts738nrj6g`, live at `2026-10-27T20:53:36Z`. The workflow verified the public frontend and skipped every API deploy step. Direct live-chunk inspection confirmed `Choose picture for Reel`, the `shop-control-reel-image-file` input and `Create Reel from picture`, and confirmed the rejected `Add a picture or finish one short video above` instruction is absent.


## Android installed-app stale bundle repair - 2026-10-27

- Owner phone evidence at 20:30 and 20:31 showed the installed Android app still running the older Shop Control Reel card and older odd-count Public Shop shelf after the corrected frontend had become live. The live CDN already contained `Create Reel from picture` and `Product coming soon`; the failure was the running installed-app shell, not either feature implementation.
- Root cause: `checkForFreshInstalledShell()` detected a changed deployed shell but deliberately took no action for non-iOS standalone sessions. iPhone had an explicit update prompt; Android retained the in-memory bundle until a full close/reopen.
- Commit `d08597c6f5a5e4b6a802983554d270cb16f7f26b` now reloads a stale Android standalone shell only when no `[aria-busy=true]` action or selected file upload is present. Busy/upload states remain untouched and are retried on a later focus, visibility or interval check. The current already-stale phone session still requires one full swipe-away/reopen because old JavaScript cannot apply its own replacement logic.
- Verification: the targeted PWA boot-recovery audit and 295-module TypeScript/Vite production build passed. The broader link-contract audit reached the new Android assertion but still reports two separate pre-existing Shop Gallery link-pattern mismatches; do not call that full audit green.
- Deployment evidence: GitHub Actions run `40579251320` passed as frontend-only; backend/API steps were skipped. Render frontend deploy `dep-dbgglnkot0ks73cpt1h0` is live on the exact commit. Public CDN inspection confirmed the safe reload branch invokes reload only when the busy/file guard is false, `Create Reel from picture` is present, obsolete `turn a still picture into video yet` copy is absent, and the Public Shop chunk contains the visitor `Product coming soon` placeholder contract.


## `gmfn-api` Render compute upgrade after repeated OOMs - 2026-10-27

- Render event and metric evidence confirmed repeated out-of-memory restarts while `gmfn-api` was running on the legacy Starter allocation of 0.5 CPU and 512 MiB RAM. The latest observed OOM was at `2026-10-27T19:30:14Z`. Media processing with FFmpeg/Pillow is a credible burst source, but the available evidence does not prove a conventional memory leak or one exclusive cause.
- The owner approved a vertical upgrade. The live service is now on Render plan `1c-2g`: 1 CPU, 2 GB RAM, one instance. Its existing 10 GB persistent disk at `/var/data/gmfn-uploads` remains attached and unchanged.
- Infrastructure source of truth now declares `plan: 1c-2g` in `render.yaml`. The secured `Trigger Render Deploy` workflow accepts only the explicit `1c-2g` API-plan change, applies it through the Render API, deploys the exact selected commit, and verifies the live plan afterward.
- Deployment evidence: commit `22f59bfb0d48a1811f286dc28b63052fc448518e`; GitHub Actions run `40577060794`; Render deploy `dep-dbggfjmgekts738mq8l0`, live at `2026-10-27T20:24:02Z`. The public `/health` endpoint returned HTTP 200 with `{"ok":true,"dev_mode":false}`.
- Independent post-deploy metrics reported a `2,147,483,600`-byte memory limit, 1 CPU, and one instance for the replacement server. Render recorded the plan-change, successful build/pre-deploy, server-available, and successful deploy events with no new OOM event in that deployment window.
- Truth boundary: the upgrade supplies four times the previous memory and twice the CPU, but it is not proof that the underlying media-memory risk is eliminated. Continue monitoring controlled Reel/media tests; process concurrency, input limits, temporary-file cleanup and memory profiling remain the proper engineering follow-up if usage again approaches the new ceiling.


## GSN Shop Reel free pilot - 2026-10-27

- Owner continuation `1` extends picture Reels with the existing owner-sound engine: the compact Reel card may accept a supported sound file or a phone recording, requires the existing creation/permission confirmation, forces the truthful single add-sound behavior for the otherwise silent picture source, normalises loudness, and rejects output that does not contain the selected audio. This is not a GSN music catalogue or a licensing claim.
- Picture-Reel sound has its own state and cannot alter or block the original image Spotlight. Choosing a replacement picture clears both its previous prepared Reel and its picture-only sound. Uploaded-video sound keeps the existing mix/replace behavior.
- Verification for this continuation: all 29 focused backend media tests passed with real FFmpeg, including API rights rejection and confirmed output-audio inspection; the 295-module TypeScript production build, media-quality audit, Shop Control inventory, Spotlight controls, share-action audit, and complete protected-button freeze passed. The protected phone sweep still reports the pre-existing duplicate React key `0` warning three times; this change neither introduced nor repaired it.

- Picture-Reel completion is now implemented locally: after selecting a Spotlight picture, the owner can create a separate five/ten-second vertical MP4 without changing or publishing the still Spotlight. The authenticated owner-only endpoint reuses the marketplace image preparation, contains the full picture on a blurred portrait canvas, adds a subtle camera push and the existing shop-derived GSN lower third, verifies MP4/H.264 output, and enforces the existing 4 MB Natural Finish ceiling.
- Picture Reels may remain silent or use owner-provided/recorded sound through the shared editor. Built-in music/licensing is not implemented, and the offline `campaign_renderer/` prototype was not imported into the live app. Existing uploaded-video mix/replace behavior remains unchanged.
- The new production route is `POST /marketplace/media/image-reel`; it accepts only 5 or 10 seconds, requires the exact shop owner (or admin), produces a managed `qv1_*.mp4`, and returns a non-generative truth boundary. No schema, payment, Pipeline Credit, Spotlight serving, Dashboard Market Wisdom, or Public Shop contract changed.
- Picture-Reel verification passed all 26 focused backend media-quality tests (including real FFmpeg generation), TypeScript, the 295-module production build, media/Shop/share/Spotlight contract audits, the 390x844 Shop Control visual audit, and the complete protected-interface freeze suite. The visual suite still reports the pre-existing duplicate React key `0` warning three times; this change does not address or suppress that separate defect.
- Completion pass: the phone's primary Reel action is now the combined reviewed-video plus attributed-link share sheet; channel-specific link sharing remains available through the existing Social/WhatsApp Bridge, with download as fallback. The compact caption mentions Shop, current Spotlight, Demand Box for unmet needs, and separately checked TrustSlip evidence without promising that every shop has those features.
- The most recently prepared Reel is now restored after a refresh from same-origin tab-session storage scoped by the authenticated owner's GSN ID. Choosing another video clears the stored Reel before preparation, preventing the wrong media from being shared.
- Completion verification passed TypeScript, the 295-module production build, the focused Shop/Spotlight/share/action audits, the 390x844 Shop Control visual audit in both empty and restored-Reel states, and the complete protected-interface freeze suite. The visual run still reports the repository's existing duplicate React key `0` warning; this pass did not identify or alter that separate source.
- Owner decision implemented locally: `GSN Shop Reel` sits directly below the Free Spotlight composer inside Shop Control. The five first-level Shop actions and frozen Dashboard Market Wisdom remain unchanged.
- The pilot is free. It creates no payment, entitlement or Pipeline Credit debit.
- V1 reuses the existing reviewed five/ten-second `GSN Natural Finish`, distinctly attributed public-shop/social-preview links and Social/WhatsApp Bridge. It offers explicit `Share Reel from phone`, `Choose link channel`, and `Download reel` actions; GSN does not auto-post.
- The most recently prepared finished video is retained for the current tab session so it remains shareable after the Spotlight draft clears and after a browser refresh in that tab.
- Truth boundary: production still-photo-to-video conversion is now limited to the conservative silent picture-Reel path above. `campaign_renderer/` remains an offline review prototype and was not wired into the live app. Vault content is excluded, and GSN does not claim external delivery, reads, reach, sales or platform acceptance.
- Verification: TypeScript, the Vite production build, the full protected-button freeze suite, the focused Shop Control/Spotlight/share audits, and the Shop Control phone visual audit pass. The phone audit now covers the compact Reel empty state and also exposed and verified a repair: navigating from focused Spotlight to another Shop hash closes the Spotlight portal. Shop Control inventory was intentionally updated from 57 to 59 source actions for the two explicit reel-file controls.


## Canonical Pipeline Credit migration map - 2026-10-27

- Completed the repository-backed reuse and migration map in
  `docs/GSN_CANONICAL_PIPELINE_CREDIT_MIGRATION_MAP_2026-10-27.md`. No price,
  exchange rate, payment, schema, entitlement, balance or runtime behavior was
  changed.
- Runtime truth: the decimal Pipeline Credit ledger is currently an internal
  provider/API cost-control account, while the integer member-credit engine is
  an isolated test customer catalogue with only one Spotlight consumer. Neither
  is today's universal customer wallet.
- Recommended architecture, still requiring owner approval: reuse the decimal
  Pipeline Credit ledger with explicit customer-service versus provider-cost
  account purposes; import catalogue, quote, purchase-provenance, permission and
  idempotent spend patterns from the member-credit engine; retire the second
  customer balance after audited migration.
- Customer service consumption and GSN provider cost must debit separate
  accounts. Reuse the existing Feature Entitlement engine for delivered rights.
  A service spend must be concurrency-safe and atomic with entitlement/delivery,
  or use a tested reservation and reversal.
- Migration must not convert provider budgets or synthetic/test credits into
  customer value. Only verified non-refunded member purchases may transfer, and
  existing direct-cash entitlements stay valid without a second charge. Each old
  direct-purchase route retires only when its credit replacement passes rollback
  tests.
- Recommended regional design, not yet approved: account-scoped,
  non-transferable credits with versioned regional top-up and service catalogues.
  This avoids arbitrage from freely transferable credits acquired at different
  regional cash rates.
- Evidence validation: 54 focused Pipeline Credit, top-up, payment-boundary,
  member-credit catalogue/purchase/profile and Spotlight tests passed. Two
  migration-safety tests first hit a Windows pytest temporary-directory ACL
  setup error, then both passed when rerun outside that sandbox. No frontend
  build was needed because this batch changes documentation only.

## Revenue and Pipeline Credit owner correction - 2026-10-27

- Updated the repository-backed revenue truth map and added
  `docs/GSN_PIPELINE_CREDIT_AND_MODULE_PRICING_DECISION_REGISTER_2026-10-27.md`.
  The register separates confirmed runtime behavior, owner decisions and open
  choices.
- Owner decision: Paid Spotlight and Paid Repost are separate revenue lines and
  delivery methods. Both must consume Pipeline Credits, but neither future debit
  is fixed. Current runtime still prices both alike.
- Owner decision: chargeable GSN modules should consume a common, non-cashable
  Pipeline Credit balance. The top-up is the funding event; consumed value must
  be attributed to the actual service without counting both events as two sales.
- The exchange rate is deliberately undecided. Approximately five Pipeline
  Credits per GBP 1 is a working thought, not an approved conversion. Likewise,
  one credit for a day of normal Spotlight and five credits for Repost reach
  across five average communities or a target region are discovery examples,
  not prices.
- Runtime truth: GSN currently has a decimal internal provider/API Pipeline
  Credit ledger and a separate integer test Member Service Credit ledger.
  Neither is yet the universal customer credit contract.
- Extra shop/member/DemandBox capacity, Community Domain, Vault, Merchant
  Verification, ROSCA and Meeting Pack must use Pipeline Credits, but their
  debit, duration and renewal units remain open. Historical/runtime cash amounts
  are evidence, not approved future credit prices. Domain pilot payment creation
  remains suspended.
- Open price: Merchant Verification has an annual payment/entitlement rail but
  no preserved approved amount; the current client-supplied GBP 1 is unsafe.
- Extra DemandBox must use credits, but no paid entitlement or chargeable unit
  exists. Extra-member pricing also remains to be confirmed.
- GSN Shop Reel is now defined as a reuse-first promotional compositor built
  from Shop, Shop Diary, Spotlight, media preparation, Campaign Renderer,
  public links and Social/WhatsApp Bridge. It is not a new social feed.
- Bulletin reactions remain organisation utility, not revenue.
- The central advertiser settlement rail exists, but the house publisher is
  quotation-only and peak/time/region multipliers are undecided.
- Customer discovery must set regional service debits using the buyer, region,
  interest/use case, governed reach and delivery cost. A regional-credit design
  must also prevent cash-out, transfer and cross-region arbitrage.
- No runtime price, payment route, entitlement, schema or deployed application
  behavior changed in this documentation correction.

## Verified local Bulletin voting-audience visibility correction - 2026-10-27

- Investigation proved the public-link poll engine was not removed. The
  deployed frontend bundle, frontend payload, backend create/list/response
  routes and focused tests already supported creator-selected `members` or
  `public_link` voting. The defect was discoverability: the choice sat inside a
  normal dropdown and was easy to miss.
- The existing dropdown is now two visible choices: `Members only` and
  `Anyone with the link`. Selecting the latter also preserves the existing
  public-link/QR enablement and explains that outsiders may vote from the shared
  announcement but cannot post announcements or enter private community areas.
- No new poll engine, public-posting permission, membership bypass, response
  accounting, schema, API route or Dashboard Market Wisdom behavior was added
  or changed. Existing notices retain the audience selected when they were
  created; this correction does not silently convert older member-only polls.
- Verification passed targeted ESLint, the WhatsApp Bridge contract audit, all
  36 focused Community Notice backend tests, the 295-module production build,
  the complete protected-button/frozen-surface audit and the 390x844 Community
  Home phone smoke. The phone smoke proves the public choice activates and the
  anonymous public poll path remains usable. Its PNG was generated, but the
  local image-viewer was blocked by the Windows split-root sandbox, so no
  separate human visual inspection is claimed.

## Deployed Bulletin composer unblock and share handoff - 2026-10-27

- Corrected the production-visible disabled-button trap: an announcement longer
  than the 50-word board preview no longer disables `Post notice`. GSN sends
  the first 50 words through the existing board-preview field and preserves the
  complete entered message as the existing full notice, bounded by 600 words.
- Moved the repeated posting-policy, visibility, word-count, comment, poll and
  attachment badges behind one closed `Notice settings` disclosure. The
  composer only surfaces a short explanation when it has compacted a longer
  preview.
- A public-link notice now says that sharing follows publishing. After a
  successful publish, Community Home selects that exact refreshed notice and
  opens its existing detail panel at `Share announcement`. Review-pending and
  non-public notices do not receive a false share handoff.
- No backend rule, route, permission, poll accounting, public package or sharing
  engine changed. Scoped lint, the WhatsApp Bridge contract audit, the complete
  protected-button/frozen-surface audit, the 295-module production build, and
  the extended 390x844 Community Home phone smoke pass. The phone smoke proves
  a valid 74-word notice keeps `Post notice` enabled, sends a 50-word preview,
  preserves all 74 words as full text, keeps settings closed by default, and
  surfaces the exact new public notice's existing share action after posting.
- Application commit `f119476f617045e761fa8b367c8e89c37651477a` was pushed
  to the pilot branch and promoted to `main`. GitHub Actions run `40520716153`
  completed successfully: the frontend deploy hook and exact Render API deploy
  steps succeeded, and the workflow verified the public frontend URL against
  the deployed build.



Keep this file short. Put large work-package histories in a focused dated file
under `docs/` or `docs/archive/`, then link that file here.

## Local GSN Growth Partner model - 2026-10-27

- Completed the truth test: Independent Entrepreneurs cannot all be called
  affiliate marketers. `GSN Growth Partner` is the introducer umbrella;
  `GSN Affiliate Partner` is reserved for an approved performance-advertising
  and commission contract.
- Confirmed the mounted Network Growth Attribution routes already provide
  self-claim prevention, participant accept/challenge authority, one accepted
  introducer, verified invite evidence and bounded activation evidence. They
  deliberately create no commission or payout, and no frontend Growth Partner
  surface connects them.
- Defined a single-tier, invite-only first-sale pilot boundary. No reward is
  allowed for clicks, raw registrations, ordinary membership, free activity,
  member-to-member trade or recruiting another partner. No product or amount
  is approved until revenue-per-module work proves net platform revenue.
- Recorded current UK disclosure, privacy/PECR, employment-status, tax, fraud,
  reversal, visibility, ledger and implementation gates. No runtime, schema,
  route, permission, payment, payout or advertising behavior changed.
- Full record: `docs/GSN_GROWTH_PARTNER_MODEL_2026-10-27.md`.

## Progressive Public Shop next-space guidance - 2026-10-27

- Owner-approved correction implemented locally on the canonical Public Shop Products & Services shelf. It supersedes the earlier two-starter-card rule.
- The shelf calculates one next empty shop space within the owner's existing available capacity. The exact owner sees one large circular `+`; a visitor or signed-in non-owner sees that same position as a passive branded `GSN - Product coming soon` poster.
- The paired-shelf correction shows six real products before `Show more`. The next-space card completes an odd pair or spans both columns after an even count, including an empty shop, so the two-column phone shelf has no stranded blank half-row.
- Space 1 is the only free public product/service space. The prompt/poster advances beyond it only when the existing paid extra-shop-space entitlement supplies capacity, up to the owner-corrected twelve-space ceiling (one free plus up to eleven paid).
- The owner plus routes to the existing Shop Control/Shop Assets task with the exact `manage_block`; opening the task creates nothing and makes no business write. Owner recognition remains bound to the exact shop through matching signed-in GSN identity or the authenticated backend `is_owner` result.
- The old `No public items yet` shelf and its unrelated `Ask for Vault access` / copy actions are removed. The ordinary Vault section, Spotlight, payment, permissions, review and product engine are unchanged.
- Scoped implementation files: `frontend/src/pages/ShopGalleryPage.tsx`, `frontend/src/pages/ShopAssetsPage.tsx`, `frontend/src/pages/ShopControlPage.tsx`, `gmfn_backend/app/api/routes/marketplace.py`, `gmfn_backend/tests/test_marketplace_public_shop.py`, the Public Shop/slot audits and phone smoke, `docs/SCREEN_SPECS.md`, `docs/FREEZE_POLICY.md`, and this handoff.
- Current verification passed: all 73 focused Public Shop backend tests; scoped ESLint; Public Shop button inventory, workflow-plus, Shop Assets slot, and share/tag audits; the strengthened 390x844 three-plus phone smoke; the complete protected-button freeze; and the 295-module production build. The phone smoke proves the empty card spans both columns, one product and its next card form one paired row, six products appear before `Show 6 more`, all twelve appear after expansion, no thirteenth prompt appears, owner/visitor permissions remain distinct, and the exact existing add-item handoff performs no business write.
- Earlier progressive-card implementation commit `6bbafd76a8e221981ee28bd4112e24af085ccab5` was promoted to `main`; GitHub Actions run `40542346527` completed successfully and Render deploy `dep-dbgd5iivcj2c73broa2g` reached `live`. The newer paired-shelf/twelve-space correction supersedes its presentation and ceiling details.

## One free public shop space - 2026-10-27

- Owner correction: each shop receives one free public product/service space; spaces 2 through 12 are paid through the existing extra-shop-space payment and entitlement engine.
- The overall shop ceiling is now twelve. The current capacity mix is one free plus up to eleven paid; this supersedes the earlier same-day ten-space note.
- The Public Shop now reads `shop_product_slots_total` from the authoritative shop payload, so a paid entitlement exposes the next progressive owner plus or visitor opening-soon poster.
- The backend rejects both a second active product without entitlement and an attempt to jump directly into an unentitled higher-numbered space.
- Existing products already occupying formerly free higher spaces are not deleted or hidden and may be edited in place; they do not grant any new free capacity.
- Legacy unnumbered products retain deterministic display assignment across the twelve-space ceiling, without changing the one-free-space write limit.
- This correction does not change the current extra-space GBP price rail or settle the future Pipeline Credit valuation.
- Verification passed: all 73 tests in `test_marketplace_public_shop.py`, scoped ESLint, the capacity-aware Shop Assets slot audit, Public Shop and Shop Control button inventories, workflow-plus audit, the 390x844 phone smoke, the complete protected-button freeze, and the 295-module production build.
- The phone smoke proves an empty shop exposes space 1 across both columns, a filled free space exposes no unentitled space-2 prompt, an authoritative total of two exposes space 2 beside space 1, and a full twelve-space shop exposes no space 13.
- Known unrelated baseline debt remains: `audit:link-contracts` expects an old `copyShopLink` function that is absent from the committed Share-button implementation; this capacity change does not rewrite that sharing contract.

## Local detached-announcement compactness correction - 2026-10-27

- The public page opened from WhatsApp/social links now leads with the community,
  announcement headline, a short body/preview and any active response task.
- Long full text uses `Read full message`. Attachment, announcer contact,
  share/link/QR controls and the longer page boundary start as separate closed
  plus/minus rows. Existing actions, permissions, poll accounting and public
  payloads are unchanged.
- Verification passed: scoped ESLint, the WhatsApp Bridge contract audit, the
  complete protected-button/frozen-surface audit, the 295-module production
  build, and the 390x844 phone smoke. The smoke proves the long message,
  sharing/QR and boundary are closed by default, reopen correctly, preserve
  public polling and do not overflow.
- The broad Community Domain product audit now accepts this compact notice-page
  contract, but that full audit remains red on two unrelated existing
  Marketplace backend/Shop Assets policy assertions outside this work.
- This correction is local only until the owner explicitly says `deploy`.

## Local Bulletin share-action restoration - 2026-10-27

- The existing multi-channel `SocialTagShareButton` is now exposed directly in
  the opened Community Home Bulletin detail whenever the announcement has a
  public package. The member-facing label is `Share announcement`; WhatsApp is
  one channel in the chooser, not the name of the action.
- The compact phone Bulletin remains closed by default. No new sharing engine,
  backend route, permission, auto-posting behavior or Dashboard change was
  introduced.
- Verification passed: the scoped WhatsApp Bridge contract audit, the complete
  protected-button/frozen-surface audit, the 295-module TypeScript/Vite
  production build, and the 390x844 Community Home phone smoke. The phone
  smoke opens the chooser, confirms WhatsApp, Facebook, X, LinkedIn and Copy
  Message, and rejects horizontal overflow while the chooser is visible.
- This correction is local only until the owner explicitly says `deploy`.

## Deployed Bulletin public-audience poll correction - 2026-10-27

- The existing Community Bulletin poll composer now includes `Who can vote?`
  with `Community members only` as the safe default and `Anyone with the
  announcement link` as the explicit public option. Public audience
  automatically creates the existing detached announcement/QR package.
- Member votes continue to use identity-bearing Trust Events. Public-link
  votes use the narrow `community_notice_public_poll_responses` table keyed by
  a SHA-256 hash of a high-entropy browser token. It stores choices only: no
  name, contact or raw IP. The public route validates the public code,
  selected audience, expiry, shown choices and answer mode, and applies the
  existing per-process IP/token rate limiter.
- Aggregate results combine member and public responses. The admin roll call
  keeps member names private to authorised admins and displays public votes as
  anonymous counts only. UI copy labels public totals as browser responses,
  not verified unique people; clearing storage or changing devices can still
  create another response. Public-link visitors can see aggregate counts when
  they open the announcement, before or after voting; the public payload does
  not expose the member/public split or any roll-call identity.
- Community Home no longer repeats ordinary-member acknowledgement/response
  prompts in `Needs your attention` immediately below Bulletin. Distinct
  officer review work remains. Pending-review cards now show a submitted
  poll's question, choice count, answer mode and audience before approval.
- Focused backend Community Notice tests pass (36), the single Alembic head is
  `20261027_notice_public_poll`, the WhatsApp/Bulletin contract audit and full
  protected-button/frozen-surface audit pass, the 295-module production build
  passes, and the extended 390x844 phone smoke passes for both authenticated
  Community Home polling and signed-out public-link polling. A fresh SQLite
  migration rehearsal reached the new head successfully.
- Exact application commit
  `2b41caabf85cbf438ce3820b06e4560c768489c0` was pushed to the pilot branch
  and `main`. Backend CI run `40506695922` passed. Render workflow
  `40506954539` completed successfully after the exact frontend and API
  deploys became live and the workflow's live API identity checks passed.

## Deployed Shop paid-services consolidation - 2026-10-27

- Owner-approved scope: make Public Shop the first established-shop action,
  remove the repeated Promote route, and bring current/future paid options into
  one truthful Shop Control catalogue without creating another payment engine.
- `/app/shop-control` now keeps setup guidance only until the shop and first
  item exist. Its five compact routes are ordered `Your public shop`, `Manage
  shop items`, `Promote your shop` (Free Spotlight), `Shop activity`, and `Shop
  update`. The closed `Paid services & shop settings` row contains Shop details
  and one Paid services gateway.
- `#shop-control-paid-services` lists eight owner-confirmed options. Paid
  Spotlight, Private Vault, merchant verification, paid reposting, and extra
  shop space route to their existing payment/credit engines. Community Domain
  routes to its existing workspace and truthfully says pilot billing is
  paused. Additional paid Trade Records and Advanced Shop Analytics & AI are
  marked planned; their present working surfaces remain accessible and no
  payment or entitlement is invented.
- No backend route, price, payment instruction, entitlement, permission,
  serving rule, Dashboard Market Wisdom, or Community Home behavior changed.
  The Shop Control action audit, 390x844 mobile visual audit, and 295-module
  production build pass. Release commit
  `8cf72e58f2aa7ec92ddb4d67144928eebcaa6c5f` was pushed to the pilot branch
  and `main`. GitHub Actions run `40502616068` completed successfully after
  Render accepted the exact frontend deploy and the live public-URL
  verification passed. No backend deployment was required.

## Local Login transient-guidance correction - 2026-10-27

- Owner-approved scope: stop the expired-session explanation and the Login
  phone-shortcut reminder from occupying the Sign In screen permanently.
- `LoginPage.tsx` now keeps the existing ordinary-versus-Spotlight recovery
  wording and return-target behavior, but the explanation clears after 12
  seconds or immediately through `login.session-expired.dismiss`.
- The shared `GsnInstallPrompt` accepts optional transient/dismissible behavior.
  Login opts into a 10-second unopened reminder and
  `gsn-install.login.dismiss`; opening the three phone steps pauses automatic
  dismissal. Welcome and other existing prompt mounts do not opt in and remain
  unchanged.
- No authentication API, token, permission, route, native-install, PWA asset,
  or return-to-Spotlight behavior changed. Entry/auth, member-entry, link and
  complete protected-button audits passed; the 295-module production build
  passed. A 390x844 production-preview smoke proved the 10-second shortcut
  dismissal, 12-second session dismissal, instruction-open pause, both explicit
  closes and 44px tap areas. This remains local and is not deployed; publish
  only when the owner explicitly approves the current batch.

## Next-session product queue - 2026-10-27

- The owner resumed and completed the Community Confirmation Inbox milestone
  below, then explicitly chose to skip the My GSN & I / cover-related review.
  The commerce-intelligence-to-Market-Wisdom milestone is now complete locally.
  The owner clarified that the GSN Growth Partner and `revenue per module`
  ideas are end-of-day strategy work, not the current runtime task. Resume the
  previously agreed implementation queue with the compact Dashboard Photo
  Frame affordance, followed by audit account
  suspension/closure/removal capability, design
  respectful inactivity reminders from GSN to the user, and use a planned
  12-minute Spotlight recording to measure short dwell times and unequal
  appearance frequency before changing rotation policy. Source review already
  confirms the Public Shop intentionally compresses queues above 24 items
  against a two-minute cycle, down to a two-second floor; tomorrow must decide
  whether to replace that owner-rejected readability tradeoff.
- Exact scope, decision questions, safety boundaries, and acceptance checks are
  recorded in
  [`NEXT_SESSION_PLAN_2026-10-27.md`](NEXT_SESSION_PLAN_2026-10-27.md).
- The linked queue file remains a planning record. Completed runtime work is
  recorded in the milestone sections below. Continue locally and deploy only
  when the owner explicitly says `deploy`.

## Deployed Community Bulletin poll response correction - 2026-10-27

- Extended the already-deployed custom-choice poll without creating a new
  engine, table or migration. The creator now chooses `Choose one answer` or
  `Choose more than one answer`.
- On authenticated Community Home and the detached announcement package,
  tapping a choice only selects it locally. A response is recorded once, when
  the member presses `OK`; no written reply is required.
- The existing Community Notice Trust Event stores the latest selected set.
  Aggregate counts increment every selected choice, while `total` remains the
  number of unique respondents. A later submission replaces that member's
  earlier set.
- Normal members see aggregate choice totals on Community Home. Authorised
  community admins may deliberately open a collapsed `Poll roll call` showing
  who selected each choice; the same member can appear under Friday and Sunday.
  The detached announcement package shows aggregate totals before and after a
  response but never exposes member names, the member/public response split or
  any roll-call identity.
- Backward compatibility is preserved: old one-option requests and old notices
  still behave as single-choice polls. Focused backend verification passes
  (`34 passed`), the four scoped Community Home/WhatsApp contract audits and
  the complete protected-button/frozen-surface suite pass, and the 295-module
  TypeScript/Vite production build passes. The 390x844
  Community Home phone smoke proves Friday and Sunday create no write before
  `OK`, then produce one request containing both choices without horizontal
  overflow.
- Deployed exact release commit `f4d26c28dfab52e0fc514304c4bcd748e8657cd2`
  to both the working branch and `main`. Backend CI run `40497751630` passed.
  API-enabled Render workflow run `40498056230` completed successfully after
  the exact frontend and API deploys became live and its public checks passed.
  Independent post-live checks returned API health `ok`, found both
  `/community-notices/{notice_event_id}/poll-response` and
  `/community-notices/{notice_event_id}/poll-roll-call` in live OpenAPI, and
  found the new poll UI markers in the deployed Community Home and composer
  bundles.

## Community announcement package and custom-choice poll - 2026-10-27

- Implemented the owner-approved distinction between the existing
  Yes/Maybe/No availability response and a true custom-choice poll such as
  `Which day is good for you?` with Monday through Friday choices.
- Reused the Community Notice Trust Event engine. The creator may add one
  optional question with two to seven unique choices; no standalone poll
  application, table or migration was created. A member may change their
  answer, and only their latest choice counts.
- Expanded the detached `/community-notices/:publicCode` output into the
  announcement-only package requested by the owner: full message,
  attachment/poster, QR/link, acknowledgement, availability, custom poll,
  deliberately published announcer contact and the existing social-share
  chooser. It does not show the creator, wider community, member lists or
  aggregate response totals.
- Public reading and sharing remain available without sign-in. Acknowledgement,
  availability and poll responses keep the existing active-membership gate and
  offer sign-in when a public visitor attempts them.
- Extended the existing WhatsApp Bridge with the shared social chooser; it
  still distributes only an already-published public package and does not
  create announcements, read WhatsApp, import replies or duplicate sharing
  infrastructure.
- This is an explicit frozen Community Home/Bulletin exception. Bulletin
  placement, default phone disclosure, route identity, permissions, Dashboard
  Market Wisdom and unrelated surfaces remain unchanged.
- Verification passed: all 31 focused Community Notice backend tests, scoped
  ESLint, WhatsApp Bridge and notice-board notification audits, all three
  Community Home frozen audits, the complete protected-button/frozen-surface
  suite including browser-backed visual checks, and the 295-module production
  build.
- Deployment completed from exact release commit
  `6b40f7811587eb3445b746e30540faa01586b714`, pushed to both the working
  branch and `main`. GitHub Actions run `40490560068` completed successfully
  after the exact frontend and API Render deploys became live and the workflow's
  public frontend/API checks passed. Independent post-live checks returned
  HTTP 200 from the production frontend and API health endpoint, found the new
  poll-response route in the live OpenAPI contract, and found the announcement
  package markers in the deployed Community Notice chunk.

## Community Confirmation one-request decision flow - 2026-10-27

- Completed the owner's next queue item on authenticated
  `/app/community-confirmations`. An ordinary inbox now renders one active
  request card at a time, with a compact `Request x of y` navigator. Previous
  and Next only change the visible request and never record a response.
- Preserved all nine response meanings and made the positive, caution, and
  objection choices equally visible under `What you can confirm`, `Where
  caution is needed`, and `What you cannot support`. Selecting a radio choice
  performs no mutation; only the separate `Record: <selected answer>` action
  calls the existing response endpoint.
- Kept the member identity, community, purpose, request window, aggregate
  count, TrustSlip route, optional private note, and full evidence context.
  Longer evidence and the private note now start in separate closed
  disclosures so the decision appears before operational detail.
- Preserved exact `request_id` notification focus, exact `case_id` reviewer
  focus, reviewer permissions, response payloads, private-note handling,
  public/privacy boundaries, and every backend contract. No backend route,
  schema, permission, response meaning, reviewer authority, or TrustSlip
  behavior changed.
- Verification passed: the 295-module production build; focused Community
  Confirmation boundary, button-stability, and phone-simplicity audits; the
  full protected-button/frozen-surface suite; and the populated, empty,
  notification-focus, reviewer-focus 390x844 browser smoke. The browser also
  proved that navigation and selection do not submit, the explicit record
  action preserves the backend type/reason pair, and the route has no
  horizontal overflow.
- The owner explicitly skipped queue item 2, the My GSN & I / cover-related
  re-audit. Continue next with queue item 3, commerce intelligence into the
  existing frozen Market Wisdom interaction model.
- This milestone is committed locally only. It has not been pushed, promoted
  to `main`, or deployed; publication still requires the owner's explicit
  `deploy` instruction.

## Market Wisdom commerce-signal investigation - 2026-10-27

- Completed the required source map before touching the frozen Dashboard
  Market Wisdom section. The existing owner-only Shop Analytics endpoint
  already combines persisted shop attention, qualified Spotlight attention,
  current community DemandBox context, and protected-trade evidence through
  its Opportunity Engine. Dashboard Market Wisdom currently receives only
  caller-composed context strings and does not query that owner evidence.
- Confirmed the critical truth boundaries: Shop/Spotlight attention is not
  sales or meaningful attention; current open DemandBox count is not matched
  demand; and no shop/permission/read failure is missing data rather than a
  zero reading.
- The smallest proposal is one optional server-owned `commerce_signal` on the
  existing `/market-wisdom/recommendation` response, sourced from a shared
  bounded Shop Analytics projection. It would influence approved-wisdom
  ranking and the existing `Now` reading without adding a fifth signal or
  redesigning the four-signal Market Wisdom model.
- The owner approved one compact contextual handoff action beneath the existing
  reading. Runtime implementation and verification are recorded in the
  completed milestone immediately below.
- Full evidence, proposed response shape, route ownership, duplication risks,
  and implementation files are recorded in
  [`MARKET_WISDOM_COMMERCE_SIGNAL_MAP_2026-10-27.md`](MARKET_WISDOM_COMMERCE_SIGNAL_MAP_2026-10-27.md).
- No runtime source, backend route, schema, permission, Market Wisdom UI,
  push, or deployment changed in this investigation.

## Market Wisdom bounded commerce signal - 2026-10-27

- Implemented an owner-scoped, selected-community-safe commerce projection in
  `gmfn_backend/app/services/market_wisdom_commerce_signal_service.py`.
  It reads active visible products, active serving Spotlight records,
  seven-day persisted shop attention, and current open, non-expired community
  DemandBox requests. It does not duplicate the richer Shop Analytics
  diagnosis engine.
- Extended the existing authenticated
  `GET /market-wisdom/recommendation` response with optional
  `commerce_signal`. Available signal tags influence only approved Market
  Wisdom ranking. No owned shop or a selected-community mismatch stays
  explicitly unavailable with no evidence counts or action route.
- Dashboard keeps exactly four rotating readings: `Market`, `GSN`,
  `Guide`, and `Now`. The bounded signal may shape `Now` and renders the
  owner-approved single compact contextual action only when the server supplies
  a valid `/app/` route. The existing Focus Commitments action remains
  separately conditional on capability 22.
- Truth boundaries remain explicit: views, opens, qualified Spotlight
  impressions, clicks, and contact taps are attention rather than buyers,
  sales, payments, delivery, verification, or trust score; DemandBox rows are
  community request context rather than matches or orders.
- Verification passed: 14 focused backend tests, Market Wisdom contract audit,
  Dashboard button inventory (one intentional new StableButton), the
  295-module production build, and the protected frozen-surface suite.
- Next owner priority is the module economics/revenue map described in
  `NEXT_SESSION_PLAN_2026-10-27.md`. Do not implement pricing from guesses:
  first confirm module ownership, payer, value unit, payment route, cost,
  evidence, and overlap.
- This milestone is local only. It has not been pushed, promoted to `main`, or
  deployed.

## GSN Growth Partner / affiliate terminology to-do - 2026-10-27 08:27

- The owner wants independent people to help bring users and communities into
  GSN and scale the network, and asked whether GSN Independent Entrepreneurs
  can genuinely be called affiliate marketing.
- Working answer: affiliate marketing describes a compensated, attributable
  promotional activity; it is not the name of every entrepreneur. Use
  `GSN Growth Partner` as the provisional umbrella, reserve
  `Affiliate Partner` for disclosed link/code commission tied to a qualifying
  click or paid sale, and keep `Independent Entrepreneur` for someone running
  their own shop or service.
- This distinction also prevents collision with the existing Community Domain
  meaning of an acknowledged parent/affiliate institutional relationship.
- Existing backend foundation:
  `/network-growth/attributions` records consent-bound introduction claims,
  participant acceptance/challenge, verified invite/QR evidence and bounded
  activation milestones. Its explicit current contract has no financial
  effect, commission, residual, payout, employment, territory or advertising
  authority.
- Before implementation, define the qualifying event, payer, reward formula,
  attribution window, duplicate/dispute rule, refunds and reversals, fraud
  controls, tax/KYC/accounting treatment, advertising disclosure, privacy and
  employment-status assessment.
- Keep any first pilot direct and single-tier. Never pay for recruiting other
  recruiters or create a downline. A conservative candidate is a fixed or
  capped first-sale reward after participant confirmation, collected
  non-refunded GSN revenue and a cooling period.
- This is planning only. No role, frontend, entitlement, ledger, payout,
  commission, residual, payment movement or public programme was created.
- Full ordered work is recorded under item 4 in
  `NEXT_SESSION_PLAN_2026-10-27.md`; the revenue-per-module map is now item 5.

## Existing-engines growth flywheel brainstorm - 2026-10-27

- Captured the owner's wider direction without authorising runtime work: GSN
  should reuse and compose its existing engines/buttons into reasons to come,
  activate, return, share and eventually create a measurable audience that
  advertisers may pay to reach.
- The four first-door expectations are buy/find, sell/promote, belong/organise,
  and achieve/prove. Inviting friends, direct referrals and useful phone-media
  preparation can strengthen those journeys but are not guaranteed income,
  buyers or opportunity.
- The future media direction is a small-business promotion assistant: ordinary
  phone photo/video -> simple GSN preparation/template -> shop name, short
  offer and contact/action -> preview -> owner-approved Shop/Spotlight
  publication. First inventory Photo Frame, video/sound preparation, Shop
  Assets, Spotlight, campaign renderer and GSN-HOUSE machinery; do not invent a
  new media engine before proving those tools cannot compose the result.
- Advertiser value is downstream of concentrated permitted audience, repeat
  utility, truthful qualification, brand safety, measurement, action path,
  pricing, billing and reporting. Account count alone does not create a
  credible advertising market.
- Before the day closes, complete the audience/gain/engine map, activation and
  retention events, Growth Partner loop, media journey, advertiser readiness,
  and revenue-per-module map; then revise the business plan and business
  forecast prepared for Steliana with explicit evidence and
  conservative/base/upside assumptions.
- Full capture:
  `GSN_EXISTING_ENGINES_GROWTH_FLYWHEEL_BRAINSTORM_2026-10-27.md`.
- This capture creates no new engine, role, commission, reward, entitlement,
  ad placement, payment, forecast claim, runtime source change, push or deploy.

## Compact Dashboard Photo Frame affordance - 2026-10-27

- Completed locally; not pushed or deployed.
- The visible `/app/dashboard` photo control was the passport `Frame tools`
  trigger. A second `Picture frame` control exists inside an always-hidden
  legacy section, so changing that second control would not have fixed the
  owner's live surface.
- Replaced the visible wide trigger with a compact live picture/initials tile
  plus `Edit photo`: 108px wide on phone, 116px on wider screens, while keeping
  the existing 40px/42px fixed height.
- The accessible name, stable shared button behavior, separate passport/main
  open states, anchored overlay, active file input, and Upload, Change, Remove
  actions remain unchanged.
- Added an optional `triggerContent` slot to
  `frontend/src/components/PictureFrameToolsControl.tsx`; callers without it
  continue to show the original label.
- Updated `SCREEN_SPECS.md`, the static Dashboard phone-button audit, and the
  phone-browser Dashboard frame audit. The browser audit now proves the compact
  trigger's width, height, accessible name, open state, and three visible tool
  actions on a 390px phone viewport.
- Passed:
  - `npm run audit:dashboard-phone-buttons`
  - `npm run audit:dashboard-button-inventory`
  - `npm run audit:tap-stability`
  - `npm run audit:dashboard-passport-hitboxes`
  - `npm run build` (295 modules)
- The frozen Market Wisdom section, profile-image API/data contract,
  permissions, authentication and backend were not changed.

## Account lifecycle capability audit - 2026-10-27

- Completed a read-only frontend/backend audit; no user, membership,
  community, shop, authentication, schema, permission or deletion behavior was
  changed.
- GSN cannot currently suspend, close or delete a platform user account. The
  `User` model has no lifecycle state and `get_current_user` performs no
  lifecycle check.
- Existing operations are subject-specific: platform-admin Community and
  Community Domain lifecycle, ordinary Community soft membership removal, and
  Community Domain membership deactivate/reactivate. None is a global account
  ban.
- Ordinary Community removal preserves the row with `left_at` but records no
  reason, Trust Event or notice. Join approval can reactivate through
  `ensure_membership`; direct admin re-add does not use that helper and risks
  the unique `(clan_id, user_id)` constraint.
- Community Domain member deactivation preserves history, protects owner/final
  admin, logs a zero-delta Trust Event and blocks public active-member proof,
  but stores only whether a note existed-not its text-and creates no notice or
  appeal.
- Shop has no normal pause/close/reactivate lifecycle contract. Pilot cleanup
  can deactivate shop/product records but must not be reused as account
  closure.
- Authenticated Support Desk exists, but it cannot be the only appeal route
  once suspended sessions are rejected.
- Smallest safe proposed implementation: platform-admin user
  suspension/reactivation only, with database lifecycle fields, preview and
  confirmation, authentication/token-issuer enforcement, evidence
  preservation, explicit public-surface rules, notice, and a pre-auth
  appeal/recovery path. Do not implement closure or deletion until retention,
  ownership, public identity and evidence rules are approved.
- Full audit:
  `GSN_ACCOUNT_LIFECYCLE_CAPABILITY_AUDIT_2026-10-27.md`.

## Respectful inactivity reminder design - 2026-10-27

- Completed a design/evidence audit only; no reminder generation, scheduler,
  notification, Web Push, setting, schema or screen behavior changed.
- GSN has no platform-wide user activity timestamp, so it must not tell a
  person that they are inactive. A reminder must name one owned surface, one
  dated/countable observation, why it may matter and one first action.
- Existing Action Inbox, Attention Spine, Web Push, Shop Analytics, follower,
  product/Trust Event and Marketplace Attention records can be reused. No new
  reminder dashboard or engagement score is proposed.
- Companion quiet hours, daily limits and repeat windows are currently stored
  and enforced in the browser. Backend UserSettings and Web Push cannot use
  them for scheduled delivery. Notification rows also lack semantic dedupe,
  snooze, category opt-out and delivery-state fields.
- Shop Control already turns analytics into contextual guidance. Creating a
  second in-app shop nudge would duplicate that work; the real missing
  capability is governed, durable delivery away from that screen.
- Recommended first pilot: enrolled active shop owners with public products,
  verifiable stale seller action and a truthful follower/recent-attention
  reason. Candidate parameters are 14 days without a public seller action, no
  more than one Shop Growth reminder per seven days and one same-reason
  reminder per 14 days, starting with a send-nothing dry run.
- Block general inactivity, Shop Analytics non-visit, buyer-browsing and
  Demand Box relevance reminders until the required evidence exists.
- Web Push remains out of scope until server-owned category consent, timezone,
  quiet hours, caps, digest, dedupe, snooze and opt-out are enforced.
- Full design:
  `GSN_RESPECTFUL_INACTIVITY_REMINDER_DESIGN_2026-10-27.md`.

## Media-aware Spotlight timing and fairness correction - 2026-10-27

- Implemented the owner-approved Public Shop exception: images receive five
  visible seconds; videos receive `clamp(reported duration, 8 seconds, 10
  seconds)`; missing/non-finite video duration receives ten seconds; short
  video keeps the existing loop; failed video with a loaded cover becomes a
  five-second image. Queue-size compression, the two-minute target cycle and
  the two-second floor are removed.
- `SpotlightMediaFrame` now reports effective media kind and video duration.
  A cover cannot open a pending video's readiness gate. Dwell and the separate
  one-second qualification clock begin only after the effective media is ready.
- Public Shop stores readiness/duration per media occurrence, preserves hidden,
  off-screen, keyboard-focus and interaction pauses, preloads the successor,
  requires the complete selected dwell to fit inside the server deadline and
  exposes non-user campaign/presentation/media/dwell diagnostics.
- The new phone timing test found and fixed one real refresh defect: the
  30-second periodic refresh could replace the active object and restart its
  dwell. The timer is now owned by the stable presentation/media key, so refill
  and refresh state changes cannot reset already-earned visible time.
- Canonical responses now contain at most two distinct campaign IDs. The client
  refills at one remaining occurrence. Tokenless replay/visibility validity is
  45 seconds; the fresh counted token stays 30 seconds. Eligibility,
  self-exclusion, pacing, frequency, cursor order and accounting neutrality are
  unchanged. Creative/media equality does not deduplicate distinct campaigns.
- Verification passed: eight executable policy cases; the Spotlight contract
  audit; all 19 focused presentation tests; all 24 media-quality/preparation
  tests; the complete local Vite + mocked API phone smoke including real
  5/8/9/10-second waits, delayed video readiness, image fallback, sound,
  replay, retry, expiry and accounting; and the 295-module production build.
- Dashboard Market Wisdom was not edited. A new ten-minute physical-phone
  recording after deployment remains the required real-device acceptance gate.
- Recording evidence, truth limits, frozen contract and post-deploy gate:
  `GSN_SPOTLIGHT_TIMING_FAIRNESS_PREMEASUREMENT_AUDIT_2026-10-27.md`.

## Shop-first authenticated entry and primary navigation - 2026-10-27

- Implemented the owner's decision that Shop is the authenticated starting
  surface. A normal sign-in with no explicit continuation now opens
  `/app/shop-control`, and bare `/app` resolves to the same owner Shop
  surface.
- Reordered the ordinary phone primary navigation to `Shop -> Community Home
  -> Marketplace -> Dashboard -> Profile`. The Shop tab now opens Shop
  Control and remains visibly active on that route. The five-anchor rail stays
  visible on Shop Control even though its internal work continues to use the
  focused-task model.
- Public Shop remains a separate customer-facing storefront. It was not used as
  the authenticated default because a new member may not yet have a configured
  public shop; Shop Control can truthfully guide both setup and ongoing owner
  work.
- Preserved higher-priority continuation behavior: invite-aware sign-in,
  explicit safe `next` targets, route-state returns, publish recovery,
  session-expiry recovery, and remembered authenticated paths still return to
  their intended task instead of being overwritten by the Shop default.
- Added one shared `DEFAULT_AUTHENTICATED_ROUTE` contract and updated the
  entry, route, surface-ownership, button-inventory, and production-browser
  regression cages. No backend route, payload, permission, schema, Dashboard
  Market Wisdom behavior, Shop Control business action, or Public Shop
  contract changed.
- Verification passed: the 295-module production frontend build; link,
  route-fallthrough, entry/auth, surface-ownership, Dashboard, Marketplace,
  Notifications, and Shop Control audits; the complete protected-button/frozen
  surface suite; and the production-build 390x844 browser audit. The browser
  proved that `/app` opens `/app/shop-control`, Shop is the only active tab,
  all five labels and route targets are in the approved order, and there is no
  horizontal overflow.
- This milestone is local only. It has not been committed, pushed, promoted to
  `main`, or deployed because the current pilot batch policy requires the
  owner's separate publication instruction.

## Community Confirmation Inbox first-surface cleanup - 2026-10-26

- Simplified the authenticated `/app/community-confirmations` first surface
  without changing the responder inbox, response submission, self-service
  relay settings, reviewer assignment/evidence/resolution, SLA scan, policy,
  permissions, payloads, or backend routes.
- Removed the exposed explanation panel and duplicate four-count operations
  framing. Added one `What needs your answer?` summary with Pending,
  Instant, and Relay counts plus one state-aware first action:
  `Review first request`, `Answer this request` for a focused
  notification, or `Refresh inbox` when nothing is waiting.
- Refresh/copy controls, reviewer operations, and relay preferences now start
  inside separate closed disclosures. An ordinary review-case count no longer
  opens reviewer work automatically; an explicit `case_id` notification
  still opens and reveals its protected case. `request_id` focus still shows
  only the requested response card.
- Preserved the complete nine-choice response inventory across positive,
  caution, and objection categories, the private-note boundary, TrustSlip
  route, purpose/evidence guidance, notification handoffs, and backend
  permission enforcement. The first action only reveals existing work and
  performs no response, approval, certification, or review mutation.
- Added the previously missing screen specification, focused source guards,
  and a repeatable populated/empty/request-focus/review-focus 390x844 browser
  smoke. No matching reference mockup exists; the owner-approved compact
  first-surface plan and established institutional tokens are the source of
  truth.
- Verification passed: the 295-module production build, confirmation outcome
  boundary, phone-surface simplicity, Trust actions, button/tap stability,
  global action-ID/raw-action, mobile route coverage, focused 390x844 browser
  smoke, complete protected button/frozen-surface suite, and full mocked
  authenticated mobile visual sweep.
- Remaining truth: this milestone reduces the page entrance and secondary
  operations clutter, but each deliberately opened request is still a detailed
  evidence card with all nine choices, and multiple pending requests still
  render sequentially. A later request-card simplification would need a
  separately approved interaction contract so caution and objection choices
  are not made harder to find.
- This milestone is local only. Do not push, promote to `main`, or deploy
  it until the owner explicitly says `deploy`.

## Command Centre cleanup deployment evidence - 2026-10-26

- Promoted the six verified frontend milestones from Community Ownership
  through System Operations to `main` at application commit `40b6ed53`.
- GitHub Actions run `40416799573` completed successfully for exact head SHA
  `40b6ed536739d032cc0b7dcc84585783dcfe4970`.
- Render frontend deploy `dep-dbftnkbcrg8s73av4f3g` reached `live`; the
  workflow then verified the public frontend marker. An independent no-cache
  request confirmed the live site serves the System Operations `v3` compact
  bundle marker from `assets/SystemOperationsPage-w7YKVA9n.js`.
- Backend deployment was explicitly disabled and the workflow confirmed
  `Backend deploy needed: false`.
- This deployment record supersedes the `local only` notes inside the six
  individual milestone sections below. The 107 unrelated pre-existing
  worktree entries were not staged, committed, pushed, or deployed.

## Command Centre System Operations first-surface cleanup - 2026-10-26

- Simplified the platform-admin-only
  `/app/command-center/system-operations` first surface without changing its
  queue endpoints, request limits, priority order, signal ordering, identity
  photo decisions, correction reason, evidence access, or audit messages.
- Removed three repeated explanation panels, the operator-name/role biography,
  and the extra page-level `/auth/me` request. Replaced them with one
  `What needs attention?` summary: Community, Entry needing help, Immediate
  queue, and Identity cases.
- Added one state-aware first action. Entry support opens locally; unmatched
  bank, pending pool, and expected-payment pressure go to Bank Console;
  near-auto-cancel support goes to Incomplete Support; high identity pressure
  goes to Identity Risk; unhealthy diagnostics go to Command Centre readiness;
  and calm states reveal signals or queue totals.
- Overview, entry support, live signals, operational queues, and next pages
  remain closed. The disclosure-storage key moved to `v3` so returning pilot
  users do not inherit the superseded exposed layout. Sensitive identity-photo
  controls remain inside the deliberately opened entry-support monitor.
- Added the missing screen registry/spec entry, source guards, and a focused
  entry-pressure/calm-state 390x844 browser smoke. No matching reference
  mockup exists; the approved compact Command Centre pattern remains the visual
  source of truth.
- Verification passed: the 295-module production build, Admin/Operations,
  Trust, phone-surface, button-stability, admin-route, institutional-proof,
  visible-language, global action-ID/raw-action and tap-stability audits,
  mobile route coverage, the focused 390x844 browser smoke, the complete
  protected button/frozen-surface suite, and the full mocked 390x844 mobile
  visual sweep.
- Confirmed limitation: these local mocked checks prove UI behavior and
  contract preservation, not that every production queue endpoint is healthy.
  Existing per-endpoint failure fallbacks remain unchanged.
- This continuation is local only. Do not push, promote to `main`, or deploy
  it until the owner explicitly says `deploy`.

## Command Centre Trust Graph safety and first-surface cleanup - 2026-10-26

- Simplified the platform-admin-only `/app/command-center/trust-graph`
  first surface and removed an unsafe frontend integration attempt without
  changing backend graph logic, schemas, permissions, or Trust Event records.
- Confirmed contract defect: active backend
  `GET /admin/trust-graph/{user_id}` builds one named user's relationship
  graph. The page was passing the selected community ID through candidate API
  signatures as though it were `user_id`, which could retrieve an unrelated
  person's graph when numeric IDs overlapped. The frontend normalizer also
  expected a different community-shaped edge/signal payload.
- The page no longer calls the user-specific graph endpoint from community
  context. Until a separately approved community graph endpoint and payload
  contract exist, it honestly shows `Graph feed: Not connected` and uses only
  the existing bounded selected-community Trust Events fallback.
- Replaced two explanation blocks, the operator-name/role greeting, and a
  duplicate five-tile overview with one
  `What does the relationship record show?` summary: Community, Graph feed,
  Evidence signals, and Watch or flagged.
- Added one state-aware read-only action. `Review evidence signals` opens the
  fallback signal list when events exist; `Read structure limits` opens the
  honest missing-data explanation when the fallback is empty. It performs no
  write, approval, recomputation, reconciliation, or Trust Event mutation.
- Structure limits, evidence signals, and next-page destinations start closed.
  The visible boundary says relationship evidence is not proof of wrongdoing,
  a complete network map, a final identity decision, or authority to release
  money, goods, or credit. Zero graph rows are not presented as proof that no
  relationships exist.
- Added the missing screen registry/spec entry, source guards that forbid the
  community-ID-as-user-ID call, and a populated/empty 390x844 browser smoke
  that records any attempted `/admin/trust-graph/8` request and requires the
  count to remain zero. No matching reference mockup exists.
- Verification passed: the 295-module production build, Admin/Operations,
  Trust, phone-surface, button-stability, admin-route, institutional-proof,
  visible-language, global action-ID/raw-action and tap-stability audits,
  mobile route coverage, the focused fallback/empty 390x844 browser smoke, the
  complete protected button/frozen-surface suite, and the full mocked 390x844
  mobile visual sweep.
- This continuation is local only. Do not push, promote to `main`, or deploy
  it until the owner explicitly says `deploy`.

## Command Centre Trust Analytics first-surface cleanup - 2026-10-26

- Simplified the platform-admin-only
  `/app/command-center/trust-analytics` first surface without changing the
  Trust Events endpoint, selected-community scope, 120-record request limit,
  event classification, date ordering, trend comparison, bounded lists, or
  deeper-page destinations.
- Replaced two explanation blocks, the operator-name/role greeting, and a
  duplicate six-tile overview with one `What does the record show?` summary:
  Community, Recorded events, Built or protected, and Weakened or repair.
- Added one state-aware read-only action. `Review recent timeline` opens the
  existing bounded timeline when records exist; `Read the guide` opens the
  reading guidance when no event is visible. The action performs no write,
  approval, recomputation, reconciliation, or Trust Event mutation.
- Signal mix, recent timeline, and reading guidance now start closed. System
  Operations, Exposure, Trust Graph, and Command Centre remain available
  inside the reading guide instead of competing on the first phone surface.
- Added an explicit boundary that the classifications are a reading of
  recorded signals, not proof of wrongdoing, a final identity decision, or
  authority to release money, goods, or credit.
- Added the missing screen registry/spec entry plus focused source guards and
  a populated/empty 390x844 browser smoke. No matching reference mockup exists;
  the approved design tokens and established compact Command Centre pattern
  remain the visual source of truth.
- Verification passed: the 295-module production build, Admin/Operations,
  Trust, phone-surface, button-stability, admin-route, institutional-proof,
  visible-language, global action-ID/raw-action and tap-stability audits,
  mobile route coverage, the focused populated/empty 390x844 browser smoke,
  the complete protected button/frozen-surface suite, and the full mocked
  390x844 mobile visual sweep.
- This continuation is local only. Do not push, promote to `main`, or deploy
  it until the owner explicitly says `deploy`.

## Command Centre Exposure Review first-surface cleanup - 2026-10-26

- Simplified `/app/command-center/exposure` without changing the exposure
  formula, pressure thresholds, combined-queue ordering/limit, API payloads,
  owning-page destinations, or any intervention behavior.
- Replaced two explanation blocks, the operator-name/role greeting, and a
  duplicate six-tile overview with one live `What needs attention?` summary:
  Community, At-risk members, Action queue, and Total exposure.
- Added one state-aware first action. `Review action queue` opens and scrolls
  to the existing bounded queue when records need attention;
  `Review pressure details` opens the existing pressure disclosure when the
  queue is calm. The action performs no write or operational intervention.
- Pressure analysis, the combined queue, and next-page destinations remain
  closed until deliberately opened. The visible authority boundary now states
  that exposure is a risk reading, not settlement, release authority,
  wrongdoing evidence, or proof that money moved.
- Confirmed authority mismatch: the shared frontend Command Centre parent
  admits `adminOrClanAdmin`, but the active backend `/exposure/admin`
  implementation is platform-admin-only. This UX cleanup does not silently
  change that critical contract; rejected callers receive an honest
  unavailable state instead of invented exposure totals. Product direction is
  still required before aligning the route guard or backend authority.
- Added the missing screen registry/spec entry plus focused source and browser
  guards covering both high-pressure queue reveal and calm-state pressure
  fallback at 390x844.
- Verification passed: the 295-module production build, Admin/Operations,
  Trust, phone-surface, button-stability, admin-route, institutional-proof,
  visible-language, global action-ID/raw-action and tap-stability audits, mobile
  route coverage, the focused high-pressure/calm-state 390x844 browser smoke,
  the complete protected button/frozen-surface suite, and the full mocked
  390x844 mobile visual sweep.
- This continuation is local only. Do not push, promote to `main`, or deploy it
  until the owner explicitly says `deploy`.

## Command Centre Revenue Allocation first-surface cleanup - 2026-10-26

- Simplified the admin/community-admin
  `/app/command-center/revenue-allocation` first surface without changing its
  endpoint, route gate, community-membership check, returned-field
  normalisation, copy-paper boundary, or financial calculations.
- Replaced two explanation blocks, duplicate Load/Copy rows, four
  identity/context tiles, and a generic Meaning section with one live
  `What needs review?` summary and one support-ID lookup action.
- The summary now shows only Community, Support ID, State, and the read-only
  boundary. A successful lookup opens the returned allocation split; detailed
  fields and next-page destinations remain closed until deliberately opened.
- Added the previously missing screen registry/spec entry and focused source
  and phone-browser protection for the one-action flow.
- Verification passed: the 295-module production build, Loans and Finance
  action contracts, phone-surface simplicity, button stability, admin route
  guards, Trust actions, institutional proof surfaces, visible GSN language,
  global action IDs and raw-action checks, mobile tap stability, mobile route
  coverage, the focused 390x844 guided-phone smoke, the complete protected
  button/frozen-surface suite, and the full mocked 390x844 mobile visual sweep.
- This continuation is local only. Do not push, promote to `main`, or deploy it
  until the owner explicitly says `deploy`.

## Command Centre Community Ownership guided cleanup - 2026-10-26

- Simplified the platform-admin-only `/app/command-center/community-ownership`
  first surface without changing lookup, preview, execution, evidence
  confirmation, reviewer-note, permission, API, lifecycle, cleanup, steward,
  ownership-transfer or audit-history behavior.
- Replaced the six simultaneously exposed sensitive workflows with one compact
  live case summary and four stable lanes: `Owner repair`, `Steward setup`,
  `Pilot cleanup`, and `Lifecycle close`.
- Owner repair and lifecycle review now separate ordinary `Community` records
  from protected `Community Domain` records before revealing the matching
  workflow. Only one work area is visible at a time; switching lanes preserves
  unfinished local inputs and never submits or mutates them.
- Removed the real pilot organisation, member ID and email defaults from the
  general page. Ordinary visits now require deliberate record entry; existing
  query-parameter handoffs can still open a named support case safely.
- Added focused source guards and a repeatable 390x844 browser smoke covering
  all four lanes, both record scopes, one-visible-task behavior and horizontal
  overflow. Verification passed: the 295-module production build, admin route
  guards, Admin/Operations actions, phone-surface simplicity, button stability,
  global action identities and raw-action checks, mobile tap stability, visible
  GSN language, Trust actions, mobile route coverage, the complete protected
  button/frozen-surface suite, the focused guided-phone smoke, and the full
  mocked 390x844 mobile visual sweep.
- This continuation is local only. Do not push, promote to `main`, or deploy it
  until the owner explicitly says `deploy`.

## Command Centre Identity Risk first-surface cleanup - 2026-10-26

- Simplified the platform-admin-only `/app/command-center/identity-risk`
  first surface without changing identity-risk loading, phone-lineage lookup,
  manual recovery reset, duplicate reconciliation, permissions, payloads,
  query handoff or evidence records.
- Replaced the repeated explanation and large exposed reading guide with one
  `What needs review?` summary showing intervention accounts, monitor
  accounts and total signals. It now states directly that an identity signal
  is a review prompt, not proof of fraud, wrongdoing or duplicate identity.
- Moved the reading guide, phone recovery workflow and duplicate-identity
  reconciliation into stable disclosures. Ordinary visits keep these tools
  closed; a sign-in recovery handoff carrying a phone or GSN ID opens Phone
  recovery review and preserves the prefilled context.
- The identity signal queue remains visible as the page's core evidence area.
  Owner-proof confirmation, reviewer note, stale-phone confirmation,
  activation checks, one-time temporary-password handling, preview-first
  reconciliation and owner-confirmed execution are unchanged.
- Registered and specified the existing screen, and extended Admin/Operations,
  entry/auth, phone-simplicity and button-stability protection around the
  compact layout and recovery handoff.
- Verification passed: Admin/Operations actions, admin route guards,
  entry/auth, Trust actions, institutional evidence surfaces, GSN visible
  language, phone-surface simplicity, button stability, global action IDs and
  raw actions, mobile tap stability, route coverage, the protected Identity
  Risk mobile visual audit, the complete protected-button freeze, the
  295-module production frontend build, and the full mocked 390x844 mobile
  visual sweep.
- Deployment remains intentionally deferred under the owner's milestone rule;
  do not push or deploy this cleanup without explicit approval.

## Command Centre Incomplete Support first-surface cleanup - 2026-10-26

- Simplified the admin-only `/app/command-center/incomplete-loans` first
  surface without changing `GET /admin/loans/incomplete`, admin permission
  checks, selected-community scope, support fields, snapshots, routes or
  business behavior.
- Replaced the repeated explanation, four badges, three large guidance tiles
  and four exposed queue actions with one `What needs attention?` summary.
  It shows incomplete, ending-soon and missing-decision counts, followed by
  one compact coverage-gap and locked-support block.
- Added a direct boundary that locked support coverage is a recorded support
  position, not proof of cash receipt or payment. The queue does not approve
  the whole support request or authorize release.
- Copy queue, Operations, Bank Console and Command Centre remain available
  inside one stable `Queue tools` disclosure. Each support row now presents
  decisions, coverage gap and time remaining as three compact facts while
  preserving amount, requester reference, status, Copy support and Support
  Summary.
- Registered and specified the existing screen, and extended the Admin/
  Operations, Trust, phone-simplicity and button-stability audits to protect
  the compact structure and authority boundary.
- Verification passed: Admin/Operations actions, admin route guards, Trust
  actions, institutional evidence surfaces, GSN visible language,
  phone-surface simplicity, button stability, global action IDs and raw
  actions, mobile tap stability, mobile route coverage, the complete
  protected-button freeze, the 295-module production frontend build, and the
  full mocked 390x844 mobile visual sweep.
- Deployment remains intentionally deferred under the owner's milestone rule;
  do not push or deploy this cleanup without explicit approval.

## Command Centre Trust Events first-surface cleanup - 2026-10-26

- Simplified the admin-only `/app/command-center/trust-events` first surface
  without changing event loading, append-only evidence, routes, permissions,
  snapshot copying or per-event source details.
- Replaced the repeated explanation, five exposed counters, two guidance cards
  and four exposed cross-navigation actions with one `What needs review?`
  summary. It shows total, last-24-hours and negative-delta counts, and states
  that a negative delta is a review signal rather than proof of wrongdoing.
- Analytics, Trust Graph, Identity Risk and Command Centre destinations remain
  available inside one stable `Open deeper analysis` disclosure. Event source
  details remain closed per event until the admin opens them.
- Registered and specified the existing admin route, and added focused audit
  protection against restoring the repeated preamble.
- Verification passed: Admin/Operations actions, admin route guards, Trust
  actions, institutional evidence surfaces, visible GSN language, phone-surface
  simplicity, button stability, global action IDs and raw actions, mobile tap
  stability, the complete protected-button freeze, the 295-module production
  frontend build, and the full mocked 390x844 mobile visual sweep.
- Deployment remains intentionally deferred under the owner's milestone rule;
  do not push or deploy this cleanup without explicit approval.

## Command Centre GSN campaign first-surface cleanup - 2026-10-26

- Simplified the platform-admin-only `/app/command-center/gsn-campaigns`
  first phone surface without changing publishing, preview, schedule, expiry,
  destination, stop, permission, API or payment behaviour.
- Replaced six exposed draft tiles with one compact draft summary. A live
  campaign now keeps its state and expiry visible while its message, delivery
  figures, destination controls and guarded emergency stop sit behind the
  clearly named `Open delivery report and campaign controls` disclosure.
  Refresh status remains immediately available.
- The screen specification and focused campaign audit now protect the compact
  disclosure boundary. Deployment remains intentionally deferred under the
  owner's milestone rule; do not push or deploy this cleanup without explicit
  approval.
- The complete protected-button check exposed an earlier Bank Console smooth
  auto-scroll that could move a tapped control under a phone user's finger.
  It now reveals the requested section with immediate scrolling; the target
  and action are unchanged.
- Verification passed: Admin GSN campaign and admin-route contracts, action-ID
  and raw-action checks, button stability, phone-surface simplicity, mobile
  route coverage, mobile tap stability, the complete protected-button freeze,
  the full 390x844 mocked mobile visual sweep, and the 295-module production
  frontend build.

## Render OOM cleanup deployed and under observation - 2026-10-26

- Render confirmed five `gmfn-api` 512 MiB OOM kills today, not one harmless
  warning. The service also had two confirmed OOM kills on 19 October. The
  current post-`16:15Z` instance was available and near 324 MiB at the end of
  the checked window, which is stable but still leaves limited burst headroom.
- Production logs tied the high-pressure windows to Shop Control's minute-wide
  request fan-out, 8?33 second full TrustSlip reads, duplicate pending-member
  bcrypt checks, and hundreds of `passlib 1.7.4` / `bcrypt 5.0.0` compatibility
  tracebacks. These are proven amplifiers; the exact fatal allocation remains
  unproven because Render sampling missed some short spikes.
- Cleanup uses bcrypt directly, caches pending-account checks by password
  hash, evaluates each TrustSlip community member once, adds the lightweight
  `GET /trust-slips/me/feature-summary` route for owner control surfaces, and
  reduces Shop Control's complete background refresh from one to five minutes.
  Initial load, focus return, explicit action refresh, permissions, TrustSlip
  evidence rules and payment behavior are unchanged.
- Verification passed: 49 entry/auth and focused TrustSlip tests, six focused
  activation/TrustSlip regressions, Python compilation, the 295-module frontend
  production build, and scoped diff checks.
- Full evidence and the controlled rollout threshold are recorded in
  [`GSN_API_MEMORY_FOLLOWUP_2026-10-26.md`](GSN_API_MEMORY_FOLLOWUP_2026-10-26.md).
- Owner approval was received and exact commit `80a91c1a` was promoted to
  `main`. GitHub Backend Tests run `40376565709` passed before release. Render
  frontend deploy `dep-dbfplr799u4c73enjud0` became live at `18:26:22Z`, and
  API deploy `dep-dbfpms4s728c73cgti60` became live at `18:29:06Z`. Coordinated
  deploy run `40377456001`, its live API identity audit, public frontend HTTP
  check, and API `/health` check all passed. No plan or instance-count change
  was made. Continue observing memory and OOM events under normal pilot load;
  the first startup sample is not enough to prove the long-term leak is gone.

## Admin campaign disclosure stability and language-audit alignment - 2026-10-26

- Corrected a real shared-action gap on the platform-admin-only
  `/app/command-center/gsn-campaigns` screen. Emergency stop, other active
  promotions, campaign history, individual history rows, review media and the
  governance boundary now use `StableDisclosureSummary` with unique action
  identities and fixed 44px minimum geometry instead of raw `<summary>`
  controls. Campaign data, permissions, publication, payment, stop and
  destination behavior did not change.
- Corrected two stale visible-language audit expectations left behind when the
  Trust Timeline PDF was moved into its current institutional layout. The audit
  now protects the visible `GSN Trust Timeline` identity and the plain
  `Community consistency signal` label instead of requiring the removed jargon
  `GSN trust infrastructure` and `Cross-Community Integrity` in the old service
  file. PDF generation and output did not change in this follow-up.
- Verification passed: aggregate action-surface and GSN visible-language
  audits, Admin GSN campaign contract, global action-ID audit, complete
  protected-button freeze, the 295-module production frontend build and scoped
  diff checks. Surface ownership and phone-simplicity audits also passed before
  the correction.
- Deployment is intentionally deferred under the owner's milestone release
  rule. This local cleanup must not be pushed to `main` or sent to Render until
  the owner explicitly approves the collected milestone.

## Aggregate link-contract audit alignment - 2026-10-26

- Repaired the three remaining broad link-contract failures after tracing them
  to stale source-pattern expectations rather than broken screens. No runtime
  page, route, user-visible wording, authentication behavior, Marketplace
  payment behavior or frozen Market Wisdom surface changed in this follow-up.
- Community Home is checked through the compact `Manage shop` action and its
  actual Shop Control navigation rather than an obsolete helper sentence.
  Login is checked through its current publish-recovery variable while still
  requiring `/app`-only query return targets and stored-target consumption
  after sign-in. Marketplace promotion is checked through the stable public
  item, target-community and placement control identities instead of the old
  `Paid Repost` and `Target community ID` labels.
- Verification passed: the aggregate link-contract audit, focused entry/auth,
  Community Home and Marketplace action audits, the complete protected-button
  freeze, the 295-module production frontend build and scoped diff checks.
- Deployment is intentionally deferred under the owner's milestone release
  rule. This local cleanup must not be pushed to `main` or sent to Render until
  the owner explicitly approves the collected milestone.

## Aggregate button-stability audit alignment - 2026-10-26

- Repaired the remaining broad button-stability failures after confirming that
  Finance and Public Shop already use the shared stable controls required by
  their focused inventories. No runtime screen, geometry, action, route,
  contact behavior or frozen Market Wisdom surface changed in this follow-up.
- Finance mini-tools are now checked through their stable `debugKey` identities
  rather than visible labels, so ordinary copy changes do not alter action/test
  identity. Public Shop Spotlight contact is checked through the current
  `contact-advertiser` identity because the same control truthfully supports
  WhatsApp when available and a phone-call fallback otherwise.
- Verification passed: the aggregate button-stability audit, Public Shop and
  Finance button inventories, Finance action audit, complete protected-button
  freeze, 295-module production frontend build and scoped diff checks.

## Aggregate Trust audit semantic alignment - 2026-10-26

- Repaired the broad Trust action audit after the repayment and TrustSlip
  cleanup exposed five stale source expectations and one over-broad doctrine
  check. The affected product screens already followed their approved specs;
  no route, page structure, user-visible copy, permission, finance behavior or
  frozen Market Wisdom surface changed in this follow-up.
- Companion polling is now checked with its fresh-notification option;
  DemandBox accepts the approved fulfilled/resolved non-finance closure words;
  Repayment is checked through its plain payment-report, open-support and
  supporter-responsibility boundaries; and Finance is checked for the explicit
  `Finance confirmed` count without requiring an obsolete panel heading.
- Doctrine files may continue to use `proof` inside limitation statements such
  as `not proof of payment`. The audit still rejects certification-like positive
  claims such as `proves active`, `proof state`, `provider-verified proof` and
  `confirmed proof`.
- Verification passed: aggregate Trust actions, focused DemandBox, Loans and
  Finance audits, the complete protected-button freeze, the 295-module
  production frontend build and scoped diff checks.

## Finance payment-status contract cleanup - 2026-10-26

- Corrected Finance to use the status contract already returned by
  `GET /payment-instructions/my/expected`: plain payment label, bank/provider
  guidance, paid amount, remaining amount and `bank_event_id`.
- Removed stale client assumptions about nonexistent `confirmed_at` and
  `matched_bank_event_id` response fields. Part payments now stay in the
  completion workload, show `Part payment confirmed`, and show the amount
  received and amount still left instead of raw values such as
  `partial_payment_applied`.
- Updated the compact Finance status copy from `not received yet` to `needs
  completion`, because a part payment has been received but the expected total
  is not complete. Payment creation, reconciliation, balances, permissions and
  route contracts are unchanged.
- Verification passed: the focused Finance action audit, production frontend
  build and scoped diff check.

## Loan Summary and Repayment payment-record continuity - 2026-10-26

- Corrected `/app/loan-summary/:loanId` so ordinary members load repayment
  expectations through `GET /payment-instructions/my/expected`, while platform
  and community admins retain the broader `GET /bank/expected` view permitted
  by the backend. Previously, the screen always used the admin-only endpoint
  and silently showed no payment record after a normal member received `403`.
- Replaced stale `matched_bank_event_id` and `confirmed_at` assumptions with
  the actual `bank_event_id`, created date, safe payment label, paid/remaining
  amounts and bank/provider guidance returned by the backend. Raw status and
  internal reason text are no longer presented as member guidance.
- The same authorization drift was present on `/app/payment/loans/:loanId`.
  Corrected it so an ordinary borrower keeps the expected-payment status and
  proof panel after reporting a payment; administrators retain their permitted
  broader view. A newly reported payment still reads `Sent for checking` while
  the expanded record preserves the server's underlying reconciliation state.
- Repayment creation, reconciliation, balances, permissions, route contracts
  and the approved phone structure are unchanged.
- Verification passed: focused Loan actions and simple-phone source audits,
  the production frontend build, scoped diff check, and the mocked browser
  smoke at 390x844 and 360x780 with one visible state, one primary action, one
  active task and no horizontal overflow.

## Trust Passport repayment/reversal language continuity - 2026-10-26

- Corrected `/app/trust` Evidence Story so recent trust events no longer expose
  raw backend names such as `repayment.reversed` or
  `loan_fully_repaid_reversed`.
- Added shared frontend trust-event language for confirmed/reported payments,
  full repayment, repayment and supporter reversals, missed/late/overdue
  payments, defaults and identity evidence. Code-like reason/note values are
  translated before display; already-written sentences are preserved.
- Reused the shared translator in the older trust history surface so trust
  event wording does not remain trapped in one page. Scoring, event inclusion,
  lifecycle state, permissions and evidence calculations are unchanged.
- Verification passed: focused Trust Passport Evidence Story audit,
  institutional proof-surface audit, production frontend build and scoped diff
  check. The broad `audit:trust-actions` baseline remains red for unrelated
  Companion, DemandBox and doctrine checks plus stale Finance/Repayment wording
  assertions; those failures were not weakened or hidden in this package.

## TrustSlip repayment-caution continuity - 2026-10-26

- Confirmed that TrustSlip's `last_full_repayment_at` comes from the
  lifecycle-aware trust-score computation, so a reversed repayment is removed
  before the holder summary is built. No duplicate frontend lifecycle rule was
  added.
- Corrected `/app/trust-slip` to translate raw CCI risk flags into plain
  cautions. A historical full repayment no longer makes Finance Discipline or
  Follow-through read `Strong` when the current summary also carries a
  repayment-delay, missing-confirmation or default caution.
- Trust scoring, TrustSlip issuance, verification codes, visibility,
  permissions and public/private evidence boundaries are unchanged.
- Verification passed: Trust Passport/TrustSlip boundary audit, TrustSlip
  evidence-pattern audit, institutional proof-surface audit, production
  frontend build and scoped diff check.
- Final combined package verification passed: 62 backend repayment,
  reconciliation, lifecycle and institutional-PDF tests, plus the focused
  Finance, Loans and Trust Timeline evidence audits.

## Repayment-reversal evidence continuity - 2026-10-26

- The append-only admin reversal route already preserved the original payment
  record, marked its lifecycle as reversed, changed the support record to
  disputed and removed the original full-repayment evidence from clean trust
  scoring.
- Closed the user-facing evidence gap: the live Trust Timeline now keeps the
  zero-delta reversal rows instead of hiding them, and the Trust Timeline PDF
  plus Member Evidence Pack translate repayment, full-repayment and supporter
  outcome reversals into plain language.
- The Member Evidence Pack now includes reversal records alongside the older
  historical repayment entry, so it no longer presents only the earlier full
  repayment after an append-only correction. Payment references, raw event
  names, internal IDs and metadata remain outside the redacted paper.
- Reversal authority, lifecycle states, score calculation, support-record
  status changes and money movement are unchanged.
- Verification passed: all 13 lifecycle/reversal tests, all 39 institutional
  PDF tests, the institutional proof-surface audit, Python compilation and
  diff checks.

## Overdue and missed-payment Finance continuity - 2026-10-26

- Corrected Finance's attention count to prefer the trust engine's normalized
  `missed_payments` and `defaults` aggregates. The page previously looked
  only for raw singular and legacy event names, so genuine repayment pressure
  could be absent from the Finance status and watch list.
- The normalized counts are lifecycle-aware: reversed, disputed or otherwise
  limited evidence is excluded by the trust engine before Finance reads it.
  Raw overdue/default aliases remain only as a fallback for an older response
  shape, avoiding double-counting when canonical fields are present.
- No penalties, event creation, evidence lifecycle, loan status, money
  movement, route contract or frozen Market Wisdom presentation changed.
- Verification passed: all 26 trust/lifecycle tests, the Finance action audit,
  the production frontend build and diff checks.

## Full-repayment Finance continuity - 2026-10-26

- Confirmed that the repayment service already records canonical
  `loan.repaid` evidence and that the trust engine correctly exposes it as
  `computed.counts.full_repayments`.
- Corrected Finance's repayment-history summary to read that canonical
  aggregate first. It previously checked only raw legacy event names, so a
  genuine completed repayment could be absent from the member's Finance
  summary even though the backend had counted it.
- Raw historical names remain a fallback for older response shapes. The
  canonical aggregate is preferred rather than added to those aliases, which
  prevents the same repayment from being counted twice if both shapes appear.
- This changes only the Finance summary reading. It does not create repayment
  evidence, change trust scoring, move money, alter a route contract, or touch
  the frozen Market Wisdom section.
- Verification passed: all 13 canonical trust-event tests, the Finance action
  audit, the production frontend build and diff checks.

## Partial-payment status truth - 2026-10-26

- Corrected the shared status wording for a bank-reconciled part payment. The
  backend instruction service and both payment API serializers now say `Part
  payment confirmed` instead of the incomplete and misleading `Authorised`.
- The shared frontend payment-status translator now recognizes canonical
  `partial` records, so Repayment and Loan Summary no longer fall back to
  `Payment record available` after part of the balance has been matched.
- The technical `authorised_partial` stage, expected-payment status, paid and
  remaining balances, reconciliation behavior, route contracts, permissions
  and frozen screen structures are unchanged. Existing guidance still tells
  the member to complete the remaining payment or provider authentication.
- Regression coverage checks the live reconciliation result, its unchanged
  stage and remaining-balance guidance, the shared frontend translation, and
  all three backend response contracts.
- Verification passed: all 7 reconciliation integrity tests, the loans-action
  audit, Python compilation, the production frontend build and diff checks.

## Pay-in-parts claim continuity - 2026-10-26

- Corrected the borrower `POST /loans/{loan_id}/repayment-claim` gate. It no
  longer treats the first claim as the only claim permitted for the lifetime
  of a support record. A duplicate click remains idempotent while the latest
  report is waiting for finance, but a later `repayment.created` confirmation
  closes that report and permits the next instalment report.
- Closed and defaulted support records now reject new borrower payment reports,
  aligning the claim route with the existing repayment service. The endpoint,
  payload, borrower authorization, event names, payment reference, finance
  confirmation and bank-reconciliation contracts are unchanged. No money is
  moved by this route.
- The finance claim queue now omits a claim once a later `repayment.created`
  event exists for the same borrower and support record. This prevents an old
  instalment report from continuing to look unconfirmed and being actioned a
  second time; a later unresolved instalment becomes the one visible queue row.
- Regression coverage proves one pending claim at a time, a second equal
  instalment after confirmation, preserved paid and remaining balances, and
  rejection after full repayment. The existing frontend already explains that
  finance must confirm a reported payment, so no frozen page structure or copy
  changed.
- Verification passed: all 3 repayment-completion tests, all 7 reconciliation
  integrity tests, Python compilation and the frontend loans-action audit. The
  unresolved lifecycle limitation remains explicit: there is no finance claim
  rejection event, so a rejected report cannot yet be closed independently of
  a confirmed repayment.

## Pay-in-full evidence continuity - 2026-10-26

- Traced the live pay-in-full chain from the repayment screen and payment
  instruction through member report, finance confirmation and automatic bank
  application. The transaction service already records `repayment.created`,
  marks the support record `repaid`, releases supporter responsibility and
  records canonical `loan.repaid` evidence when the remaining balance reaches
  zero.
- Corrected the Member Evidence Pack allowlist so the current
  `repayment.claimed`, `repayment.created`, `repayment.auto_applied` and
  `loan.repaid` records are no longer silently omitted. The paper translates
  them to plain GSN wording and continues to hide payment references, support
  record IDs, internal member IDs and raw machine event names.
- Added an end-to-end regression from `create_repayment` through the generated
  Member Evidence PDF, plus layout and proof-audit coverage for the complete
  current repayment vocabulary. No payment movement, permissions, route
  contracts or frozen frontend structure changed.
- Verification passed: the repayment-completion regression, all 38
  institutional PDF tests, Python compilation and the institutional
  proof-surface audit. A real service-built pay-in-full fixture produced one
  page with both plain-language repayment entries, no private reference or raw
  event code, and no non-watermark text outside the page. The PNG rendered,
  but direct image viewing was blocked by the Windows split-root sandbox; do
  not treat this run as a manual visual sign-off.

## Member Evidence Pack PDF decision-first package - 2026-10-26

- Completed the final locked institutional-document stage in
  `build_user_evidence_pack_pdf`, presented as the GSN Member Evidence Pack.
  The paper now leads with one plain answer, member reference, trust score,
  evidence band and recent-activity count before a single Decision Boundary,
  compact evidence context, recent evidence table and record security.
- Removed repeated contact-redaction rows, the empty breakdown heading and raw
  event-code presentation. The recognized event types have ordinary-language
  labels; any unrecognised type is shown as `Other recorded
  activity`. Private contacts, internal member IDs, support record numbers and
  event metadata remain outside the redacted paper. The empty state explains
  that no matching activity in the 30-day window is not a claim that the member
  has no older history.
- The member lookup, stored-score/fallback calculation, trust band, 30-day
  window, newest-first order, 50-row limit and service signature are unchanged.
  The allowlist now includes the active repayment lifecycle events. The
  ordinary empty fixture stays on one page; an
  18-entry fixture continues cleanly across two pages under repeat-headed
  institutional tables.
- Unabated route truth: repository search found no production API route or
  application caller for this generator. It is currently used only by the PDF
  smoke utility and institutional tests. This work does not invent an endpoint
  or claim that members can download the paper in production.
- Verification passed: all 38 institutional PDF tests, the institutional
  proof-surface audit, Python compilation/import, one-page extraction/privacy
  checks and two-page continuation/privacy checks. Every rendered page was
  visually inspected with no clipping, overlap, isolated security page or raw
  machine event. Deployment is pending; this backend-affecting package has not
  been committed, pushed or claimed live.

## Support Evidence Pack PDF decision-first package - 2026-10-26

- Continued the locked institutional-document order into authenticated
  `GET /analytics/loans/{loan_id}/evidence-pack.pdf`, presented to users as the
  GSN Support Evidence Pack. The redacted paper now leads with the recorded
  support status, requested amount, support gap and supporter progress, then
  explains what the paper confirms, what it does not confirm and the first
  live record check to make before relying on it.
- Replaced the long key/value dump with compact fact, boundary, trust,
  supporter, repayment, timeline and record-security blocks. An ordinary
  empty support record stays on one page. A populated fixture with six
  supporters, six repayments and ten linked events produces an intentional
  two-page paper with repeat-headed tables and the institutional shell on
  every page.
- Private contacts, internal member IDs and event metadata remain outside the
  redacted share copy. Unknown machine event codes are now shown as `Other
  recorded activity`; metadata is represented only as redacted. The route,
  authorization gates, filename, query limits, support calculations, status,
  trust computation, redaction default and database contracts are unchanged.
- Verification passed: all 37 institutional PDF tests, the institutional
  proof-surface audit, one-page smoke extraction/privacy checks, and populated
  two-page continuation/privacy checks. Every rendered page was visually
  inspected with no clipping, overlap, isolated security page or exposed raw
  machine event. Deployment is pending; this backend-affecting package has not
  been committed, pushed or claimed live.

## Community Evidence Pack PDF decision-first package - 2026-10-26

- Continued the locked institutional-document order into community-admin
  `GET /analytics/clans/{clan_id}/evidence-pack.pdf`. The redacted share paper
  now leads with one plain invite-entry answer, four quick facts and a compact
  Decision Boundary before recent entry rows, recorded activity categories and
  record security. An ordinary one-entry snapshot stays on one page; longer
  entry tables continue under the same institutional shell without orphaning
  the activity or security headings.
- Removed the misleading repeated `private member contact redacted` rows from
  the share copy. Redacted tables now omit contact columns entirely, mask
  invite references and generalize unknown internal event codes to `Other
  recorded activity`. Private contacts, internal member IDs, raw event names
  and event metadata remain out of the share paper. The empty state explains
  that no invite-led entry or activity category is recorded in the snapshot.
- The community-admin authorization gate, route, filename, analytics queries,
  event calculations, complete-record service option and database contracts
  are unchanged. The reference fingerprint is labelled as a lookup aid rather
  than a digital signature, and the financial limitation remains in the shared
  footer.
- Verification passed: all 36 institutional PDF tests, the institutional
  proof-surface audit, Python compilation, one-page deterministic smoke text
  and privacy checks, and a two-page ten-entry continuation check. The normal
  page and both continuation pages were visually inspected with no clipping,
  overlap or orphan heading. Deployment is pending; this backend-affecting
  package has not been committed, pushed or claimed live.

## Trust Timeline PDF decision-first package - 2026-10-26

- Continued the locked production-polish order into authenticated
  `GET /trust/me/timeline.pdf`, its `/trust/me/trust-timeline.pdf` alias and
  the Timeline paper embedded in the portable evidence pack. The document is
  now decision-first: page one gives one plain answer, four quick facts, use
  guidance, the Decision Boundary and compact evidence context; page two and
  any continuation pages present the newest activity first in a repeat-headed
  chronology table.
- Internal event codes are translated into ordinary-language activity names.
  Private contacts, payment references, support IDs, raw metadata and raw user
  IDs remain out of the paper, while record provenance and a non-signature
  reference fingerprint remain visible. A meaningful empty state explains
  that no recent rows does not mean older history is absent. Auth, aliases,
  filenames, response headers, event calculations, schemas and the existing
  evidence-pack contract are unchanged.
- Removed an avoidable route cost: downloading the Timeline PDF no longer
  builds an entire evidence-pack ZIP just to obtain optional metadata. Both
  the route and PDF adapter now fall back to the limited trust breakdown when
  a member has no issuable community TrustSlip, instead of failing the PDF
  request with the TrustSlip `ValueError`.
- Verification passed: all 36 institutional PDF tests, the institutional
  proof-surface audit, the Trust Timeline privacy-boundary audit, Python
  compile/import checks, the authenticated Trust Timeline browser smoke and an
  integrated two-page PDF smoke render. Both rendered pages were visually
  inspected with no clipping or overflow. Deployment is pending; this
  backend-affecting package has not been committed, pushed or claimed live.

## TrustSlip evidence PDF decision-first package - 2026-10-26

- Continued the locked production-polish order into the institutional document
  shell for `GET /trust-slips/me/evidence.pdf` and the TrustSlip copy embedded
  in the portable trust evidence pack. The output is now an intentional
  two-page paper: page one gives one status answer, four quick facts, a live
  check panel and a compact Decision Boundary; page two groups record details,
  trust evidence, support/repayment context and current cautions.
- Corrected two source-of-truth failures. The authenticated route and evidence
  pack now supply the full current TrustSlip payload when one can be formed,
  while retaining the previous safe score-summary fallback for a member
  without an issuable community context. QR generation now uses an explicit TrustSlip verification
  URL or the real quoted `/t/:code` path; when no public code exists, the PDF
  shows an honest verification-unavailable warning instead of linking to the
  nonexistent `/trust-slips/ping` route. Auth, filenames, public routes,
  evidence calculations, database schemas and privacy boundaries are
  unchanged.
- The paper continues to redact internal member, support and reconciliation
  identifiers. A reference fingerprint is labelled as a lookup aid rather than
  a digital signature, and the financial limitation remains visible in the
  shared footer. Both rendered pages were visually inspected after a first
  render exposed and corrected an accidental third-page overflow.
- Verification passed: the full 35-test institutional PDF suite, the
  institutional proof-surface audit, Python import/compile checks and the
  two-page smoke render. Deployment is pending; this backend-affecting package
  has not yet been committed, pushed or claimed live.

## Repayment plain-language package - 2026-10-26

- Continued the locked production-polish order into
  `/app/payment/loans/:loanId`. The approved full-payment-first phone process
  was already in place, so no card, task, action, disclosure, route or payment
  behavior was added. The visible steps now say `Get the payment details`,
  `Send the selected amount`, `I have paid`, `Sent for checking` and `Wait for
  payment confirmation` instead of requiring members to decode instruction,
  declaration, reconciliation or exposure terms.
- The money boundary remains explicit in direct language: GSN records the
  payment details and the member's report, does not hold or mark money received,
  and keeps the support open with supporters still responsible until finance
  confirms the payment. Loan Summary and Repayment now use one shared status
  translator so raw support/payment codes are not exposed. Payment instruction,
  repayment-claim and proof APIs, calculations, permissions, stable action IDs,
  part-payment behavior and the report-only meaning of `I have paid` are
  unchanged.
- Verification passed: the 294-module production build; focused Repayment and
  Loan action audits; mocked browser smoke at 390x844 and 360x780; and the full
  protected-button freeze, including its visual subtests. The broad
  button-stability audit now has no Repayment finding and remains blocked only
  by the unrelated existing Finance and Public Shop expectations.
- Deployment truth: this package and the Loan Summary package below were
  committed together as `2f7dddbe`, pushed to the working branch and promoted
  unchanged to `main`. GitHub Actions run `40331782929` deployed the
  frontend-only commit as Render deploy `dep-dbfldu2jnfac73cqjuug`, which
  reached `live`. The workflow verified the public frontend build marker at
  `https://gmfn-frontend.onrender.com`; backend deploy resolved to `false`.

## Loan Summary plain-language package - 2026-10-26

- Continued the locked production-polish order into
  `/app/loan-summary/:loanId`. The approved phone structure was already in
  place, so no card, action, disclosure, lane or route was added. The first
  card now translates raw backend states into member readings and gives one
  short next step.
- Phone-only deeper labels now name the task directly: support record, more
  support tasks, copy record link, payment record, continue support, check
  readiness, money breakdown/record, make repayment and all support requests.
  Shared/copied support snapshots use the same plain status reading. Individual
  supporter decisions, repayment and audit evidence, backend/API contracts,
  calculations, permissions and the non-lender/non-money-movement boundary are
  unchanged.
- Verification passed: the 293-module production build, focused Loan actions
  and Loan Summary/Repayment audits, mocked browser smoke at 390x844 and
  360x780, and the complete protected-button freeze. The first 360x780 run
  caught a 15px first-card height regression; shortening the repayment step to
  `Continue repayment.` restored the locked height with no overflow. The
  separate aggregate button-stability audit remains blocked by unrelated
  existing Finance and Public Shop expectations outside this package.
- Deployment truth: deployed with the Repayment package in frontend commit
  `2f7dddbe` as recorded above.

## Public TrustSlip Verify plain-language package - 2026-10-26

- Continued the approved simplification into public `/t/:code`,
  `/t/s/:shareToken`, `/verify/trust-slip` and their existing aliases. The
  already-compliant structure is unchanged; the first read now says `Public
  TrustSlip`, `Check this TrustSlip`, `What this record says`, `Why this
  answer`, `What to do next` and `Limits of this check` instead of exposing
  Decision Pack, Decision First, audit and decision-boundary terminology.
- Deeper evidence labels now explain the purpose, evidence, source/date, next
  check and limits directly. An additive shared-disclosure `debugId` override
  preserves the existing `full-evidence-and-record-details` and
  `audit-details` action identities while the visible titles change. Direct
  code opening, code entry, evidence derivation, backend/API contracts,
  routes, permissions and the public/private evidence boundary are unchanged.
- Verification passed: the 293-module production build; focused
  first-viewport, verify-boundary, evidence-order and institutional
  proof-surface audits; the complete public-state browser smoke; the signed-in
  private-evidence boundary smoke; and the full protected-button freeze. The
  separate repository-wide trust-action audit remains blocked by unrelated
  pre-existing CompanionLayer, DemandBox and doctrine-copy changes outside
  this package. Physical-phone review and a live public code remain
  outstanding.
- Deployment truth: this package and the Trust Passport package below were
  committed together as `fecc26b9`, pushed to the working branch and promoted
  unchanged to `main`. GitHub Actions run `40328579296` deployed the
  frontend-only commit as Render deploy `dep-dbfl3h0u01pc73blv8og`, which
  reached `live`. The workflow verified the public frontend build marker;
  `/verify/trust-slip` also returned HTTP 200. Backend deploy resolved to
  `false`.

## Trust Passport plain-language package - 2026-10-26

- Continued the approved app-wide simplification into `/app/trust`. The
  Trust Passport structure was already compliant, so this package does not add
  or remove cards, lanes, disclosures, actions or routes. It translates the
  first read from technical labels to `Your trust evidence`, `Overall
  evidence`, `Main community`, `Communities included` and `Next step`.
- The same plain-language distinction now carries into copied Trust Passport
  snapshots: `Overall trust evidence`, `Main community evidence` and `Across
  communities`. The parser still accepts the retired `Aggregate Passport
  reading` label so previously copied text remains readable. Internal
  aggregate/primary-anchor keys, scores, evidence derivation, community IDs,
  permissions, privacy boundaries, APIs and the separate TrustSlip product are
  unchanged.
- Verification passed: the 293-module production build, nine focused Trust
  Passport/share audits, the authenticated app-tab first-paint audit, the full
  Trust Passport/TrustSlip phone-width boundary smoke and the complete
  protected-button freeze. The broad smoke contained stale expectations for
  existing mobile and replacement-code behavior; those assertions were aligned
  with the visible mobile copy and now verify exact replacement writes without
  changing TrustSlip runtime behavior. Physical-phone review and live signed-in
  evidence remain outstanding.
- Deployment truth: deployed with the public TrustSlip package in frontend
  commit `fecc26b9` as recorded above.

## Finance and Trade records deployment - 2026-10-26

- The Finance wording and Trade records phone packages were committed as
  `b5b5b441`, pushed to the working branch and promoted unchanged to `main`.
- GitHub Actions run `40320771684` deployed the frontend-only commit through
  Render. Render deploy `dep-dbfk7fpsrm7s73f9q0dg` reached `live`, and the
  workflow confirmed `https://gmfn-frontend.onrender.com` was serving the
  deployed frontend build. The backend-deploy check correctly resolved to
  `false`.

## Finance task wording - 2026-10-26

- Continued the app-wide plain-language work into `/app/finance`. Its compact
  phone structure was already compliant; the remaining defect was technical
  member-facing wording such as `Banking Rails`, `Records / Events`,
  `Signals / Readiness` and `Pipeline Credits`.
- The Finance chooser now uses direct task names: `Money in`, `Money out`,
  `Payment setup`, `Money history`, `Payment status`, `Support money`,
  `Support readiness` and `Service credits`. The hero, snapshot, signal and
  summary headings were simplified without adding another section or action.
- Canonical lane ownership, routes, calculations, payment/support truth,
  permissions, APIs and GSN's non-bank/non-wallet boundary are unchanged.
  Stable Finance action IDs are now explicit, so future copy corrections do
  not silently change automation or deep-link contracts. No backend or frozen
  Dashboard Market Wisdom code changed.
- The 293-module production build, ten focused Finance audits and mocked phone
  flows at 390x844 and 360x780 passed. Both phone sizes retained one primary
  action, one task disclosure, one active lane and no horizontal overflow.
  Physical-phone review and live money operations remain outstanding. This
  package was deployed in frontend commit `b5b5b441` as recorded above.

## Trade records phone progression - 2026-10-26

- Continued the owner-requested Shop Control simplification into the existing
  Marketplace Protected Trade task. The `Trade records` launcher supplied a
  hash but no trusted source, and Marketplace had no matching focused opener,
  so the shortcut could arrive without opening or landing on the requested
  work.
- Shop Control now adds `source=shop-control`; Marketplace accepts that trusted
  source (and its existing DemandBox trade handoff), focuses Trade records and
  completes the landing when the lazy section mounts. A naked hash remains
  blocked. On phone, `Trade records` leads with one state-aware `What to do
  next` and keeps the current record's three truthful outcome choices in the
  first viewport. Creation/refresh, history, event update, private evidence
  paper and event trail remain under `Records, updates & evidence`; desktop
  keeps the complete workbench open.
- Protected Trade parties, terms, evidence/events, derived outcome truth,
  privacy, permissions, APIs, evidence paper and GSN's non-custodial boundary
  are unchanged. No backend or frozen Dashboard Market Wisdom code changed.
- The 293-module production build, relevant Marketplace/Shop Control audits,
  complete protected-button freeze and mocked 390x844 Marketplace boundary
  smoke passed. The smoke recorded the last outcome button at 839px inside the
  844px viewport, with the deeper disclosure closed and no Trade-surface
  horizontal overflow. Physical-phone review and live Protected Trade writes
  remain outstanding. This package was deployed in frontend commit
  `b5b5b441` as recorded above.

## Owner-shop simplification deployment - 2026-10-26

- The preceding owner-shop phone packages through `Promote in another
  community` were committed as `d5112561`, pushed to the working branch and
  `main`, and accepted by GitHub Actions run `40315356839` as Render deploy
  `dep-dbfjjrvb9u1s73d6ldv0`.
- The same commit was rebuilt by run `40316172484`; Render deploy
  `dep-dbfjm06c6qcc739vgn2g` reached `live`. The batch was frontend-only. The
  Trade records package above started afterward and is not included in that
  deployment.

## Promote in another community phone progression - 2026-10-26

- Continued the owner-requested shop simplification into the existing
  Marketplace paid Network Repost task. Investigation found a real launcher
  defect: both Shop Control surfaces generated the paid-placement hash without
  the source context that Marketplace intentionally requires, so the shortcut
  could land in Marketplace without opening the requested tool.
- Both launchers now add an explicit Shop Control source. The naked-hash guard
  remains intact. On phone, the focused lane says Promote in another
  community, gives one state-aware What to do next, uses Shop item,
  Community ID and How long, and shows only the payment or publish controls
  relevant to the current state. The final action is Publish promotion.
  Desktop keeps the complete operational control set.
- The generic public-link explanation and unrelated Free Spotlight,
  Subscription Spotlight and Trade Evidence shortcuts no longer lengthen the
  focused phone task. They remain unchanged on desktop and on their own routes.
  Product identity, target suggestions, payment code/proof review, credit
  confirmation, duration pricing, placement permissions, backend routes and
  direct paid-Spotlight separation are unchanged.
- The 293-module production build and the Marketplace action, inventory,
  records/links, button-line, front-package, helper-lane, lazy-boundary and
  touch-blocker audits passed after implementation. The records/links audit was
  intentionally updated from the retired Paid Repost/technical copy to the
  approved owner wording. The 390x844 browser smoke proved the explicit Shop
  Control source opens the focused task, no premature payment/publish control
  appears before a destination, and confirmed credit plus a destination exposes
  Publish promotion inside the first viewport with no competing payment action
  or promotion-surface overflow. The complete protected-button freeze also
  passed across Marketplace, Shop Control, Dashboard, Market Wisdom, Community
  Home, Action Inbox, entry/auth, shared tap guards and global action hygiene.
  This package was deployed in frontend commit `d5112561` as recorded above.

## Paid promotion phone progression - 2026-10-26

- Continued the owner-requested shop simplification into
  `/app/shop-control/subscription-spotlight`. The phone surface now says
  `Paid promotion`, gives one state-aware `What to do next`, leads with only
  the relevant plan/payment/publisher/live stage, and keeps the complete other
  stages reachable behind closed disclosures. Desktop retains the complete
  workbench.
- The composer now asks what the owner is promoting, puts the picture/video
  requirement first, keeps optional video controls closed on phone, and exposes
  one clear action. Automatically finished video first uses `Prepare video
  preview`; after that required preview is ready, the same action becomes
  `Publish paid promotion`.
- No payment, pricing, credit, permission, Community Domain, identity,
  one-live-run, media-integrity, authoritative-persistence, serving, pacing or
  exposure contract changed. This package was deployed in frontend commit
  `d5112561` as recorded above.
- Verification passed: TypeScript, the 293-module production build,
  `audit:spotlight-controls`, payment-instruction phone rows, media quality,
  action-response, proof-surface and route-fallthrough audits, plus the complete
  protected-button freeze. The 390x844 Playwright smoke covers activation,
  open-payment, ready-to-publish and live states, keeps only one stage open,
  finds no horizontal overflow or business write, and now fails if the real
  `Publish paid promotion` button ends below the first 844px viewport.
- Unrelated repository-wide debt remains unchanged: the standalone Community
  Domain product-contract audit still reports the existing marketplace backend
  and Shop Assets patterns, and standalone button-stability still reports the
  unchanged Shop Gallery pattern. The Paid promotion-focused assertions pass.

## Private offers phone guidance - 2026-10-26

- Continued the owner-requested shop simplification into `/app/vault-control`.
  The route always led with a large `Vault Control` banner and the activation/
  payment purchase surface, including for an owner who had already paid and
  only needed to add an offer or manage its private link.
- The phone task now uses the member-facing name `Private offers`, a compact
  shop identity, and one authoritative `What to do next` reading. No paid
  space leads to `Activate a private space`; paid but empty space leads to
  `Add your private offer`; a saved offer leads to `Create the private link`
  or `Share or manage your private link` when an active link exists.
- Only that next panel starts open and it is ordered directly after the phone
  identity card. Activation, payment, offer-space, private-link and short
  process-reminder panels all remain reachable. The complete desktop
  workbench remains available.
- Corrected a truthful-state defect discovered by the new guard: the shared
  `isUsableVaultLink` helper treated a missing link as active because its
  status fallback was `active`. A null link now remains absent, so the owner
  sees `Create the private link` rather than false share/manage guidance.
- Quote agreement remains distinct from payment confirmation. GBP 5 pricing,
  the two-space maximum, payment code/proof flow, private product media,
  permanent deletion, exact-offer links, copy/share/open/extend/revoke,
  identity/domain gates, action inventory, API calls and backend contracts are
  unchanged.
- TypeScript, the 37-family Vault Control inventory, the action-response audit,
  and the mocked 390x844 empty/paid-empty/offer-ready browser states passed.
  All three screenshots were visually reviewed, had no horizontal overflow,
  placed the relevant task in the first viewport, and emitted no business
  write on navigation. The 293-module production build and complete protected-
  button freeze suite also passed. Physical-phone review and live payment/
  offer/link operations remain outstanding.
- Separate repository truth: the standalone Community Domain product-contract
  audit still reports existing Marketplace-backend and Shop Assets patterns;
  its Vault-specific assertion passes after being aligned with the existing
  sound-rights save guard. The standalone button-stability audit reports the
  unchanged Public Shop pattern, while trust-actions reports Companion,
  DemandBox and earlier doctrine-copy findings. These broader failures were
  not repaired or hidden inside this focused package.
- Deployment truth: this correction and the preceding More selling space,
  Shop items, Shop update and Shop picture packages were deployed in frontend
  commit `d5112561` as recorded above.

## More selling space phone first-view simplification - 2026-10-26

- Continued the owner-requested simplification into
  `/app/shop-control#shop-control-community-packages`. The direct task
  previously rendered the complete paid-tools layer, including Vault,
  verification and Subscription Spotlight before the requested capacity card,
  then exposed the full ROSCA and meeting operating forms on the first phone
  surface.
- The exact hash is now a focused task. It shows only `More shop & community
  space`, the unchanged price boundary, the four existing purchase choices,
  any current payment reference/proof control, and two compact disclosures.
  `What you already have` and `Use purchased services` stay closed on phone
  and open on desktop.
- The ROSCA cycle/payout and complete meeting/reminder/interest/attendance/
  summary controls remain reachable inside `Use purchased services`.
  Unrelated Vault, visitor-verification and paid-Spotlight cards are absent
  only from this focused hash and remain unchanged on their own paid-tools
  surfaces.
- Prices, package codes, bank-transfer references, proof upload, confirmation,
  entitlements, ROSCA records, meeting records, attendance Presence Evidence,
  permissions, action inventory, API calls and backend contracts are
  unchanged.
- TypeScript, the Shop Control inventory, and the mocked 390x844 browser flow
  passed. The browser proved that purchase choices appear before the closed
  operating forms, both operating lanes remain reachable, there is no
  horizontal overflow, and navigation creates no business write. The
  293-module production build and complete protected-button freeze suite also
  passed. Physical-phone review and a live package purchase remain
  outstanding.
- Deployment truth: this correction and the preceding Shop items, Shop update
  and Shop picture packages were deployed in frontend commit `d5112561` as
  recorded above.

## Shop picture focused-task correction - 2026-10-26

- Continued the owner-requested simplification from Shop items into its
  `Change shop picture` handoff. Investigation found a real route defect:
  the action opened `#shop-control-details`, whose current approved form has
  no picture control.
- The action now opens the focused existing picture editor at
  `/app/shop-control#shop-assets-picture`. Phone shows only the current
  preview, `Choose a picture`, the existing file field, and one primary
  `Save picture` action. The pasted public-image URL remains available
  behind closed `Use a picture link instead (optional)`; reset and remove
  actions remain reachable.
- The focused task returns to Shop items and does not expose Shop items, Shop
  Update, Vault, or the full Pictures & Products workbench beside the picture
  task. The standalone `/app/shop-assets` workbench remains unchanged.
- Existing shop-image save/remove behavior, stored name/contact/description
  fields, upload handling, policy gates, routes outside the new hash, action
  inventory, permissions, API calls and backend contracts are unchanged.
- Shop Assets, Shop Control, shortcut, and both Shop Diary audits plus
  TypeScript and the mocked 390x844 Shop items -> picture -> return -> update
  browser flow passed. The flow confirmed navigation made no business write.
  The 293-module production build and complete protected-button freeze suite
  also passed. Physical-phone review and a live picture save remain
  outstanding.
- Deployment truth: this correction, Shop items, and Shop update were deployed
  in frontend commit `d5112561` as recorded above.

## Shop update phone first-view simplification - 2026-10-26

- Continued the owner-requested correction into
  `/app/shop-control#shop-assets-diary`. The focused route previously led
  with internal `Shop Diary` wording, repeated an add-update heading and
  exposed the optional activity/date/item/evidence form before the owner could
  write the message.
- The phone first view now says `Shop update`, explains in one line that this
  is a short public-shop message, and immediately asks `What should visitors
  know?`. The text box and existing `Publish update` action remain direct.
  Optional metadata is behind `More details (optional)`; `Recent updates`
  stays closed on phone and open on desktop.
- This is a presentation and wording correction only. The one-text-update
  model, 24-hour public window, activity/date/item fields, confirmed Trade
  Evidence boundary, sharing, history, Spotlight review handoff, product/Diary
  separation, permissions, API calls and backend contracts are unchanged.
- Focused Shop Diary Phase 1/2, Shop Assets, Shop Control and shortcut audits,
  TypeScript, the mocked 390x844 focused-task browser flow, the rebuilt
  293-module production bundle, all 17 compiled visual scenarios at
  360/390/430px, and the complete protected-button freeze suite passed.
  Physical-phone review and live publishing remain outstanding.
- Deployment truth: this continuation and the Shop items package below were
  deployed in frontend commit `d5112561` as recorded above.

## Shop items phone first-view simplification - 2026-10-26

- Continued the owner-requested correction into
  `/app/shop-control#shop-control-gallery-tools`. The route previously showed
  a separate Shop Gallery explanation and three secondary shortcuts before
  the actual item task.
- Phone now leads with `Shop items`, the truthful filled-space count and one
  `+ Add item` action. The existing numbered `Your shop items` shelf remains
  closed until requested.
- Shop picture, Shop Update and extra selling space remain reachable after the
  item task behind one phone-closed `Other shop tasks` disclosure; desktop
  keeps it open. All six standard spaces and the existing add, edit, permanent
  delete, copy, repost, exact-product, media and Diary behavior are preserved.
- Static Shop Control, Shop Assets and shortcut audits, TypeScript, and the
  mocked 390x844 add/save/public-link/Diary browser workflow passed. Physical
  phone review and live product writes remain outstanding.
- Deployment truth: this continuation was deployed in frontend commit
  `d5112561` as recorded above.

## Shop simplification deployment - 2026-10-26

- Free Spotlight, Shop Control overview, Shop Details and Shop Activity were
  committed as `84fe4b68`, pushed to the working branch and `main`, and
  deployed through GitHub Actions run `40299673176`.
- The exact frontend commit reached Render `live`, and the workflow's public
  URL build-marker check passed. The batch changed no backend files, so the
  workflow correctly skipped the API deploy.

## Shop Activity phone first-view simplification - 2026-10-26

- Continued the owner-requested plain-language correction into
  `/app/shop-control#shop-control-counts`. The old phone first view repeated
  one diagnosis through a second hero, four status cards, a meaning block, a
  three-step plan, an evidence strip and a disclaimer before giving the owner
  an action.
- The phone first view now shows one `What your activity suggests` reading,
  three truthful last-seven-day figures (`Visitors`, `Item opens`, and
  `Contact taps`), one state-derived `Your next step`, and an explicit warning
  that GSN activity does not prove a sale or payment.
- The complete picture-led Shop Health report, all six analytics panels and
  all seven Opportunity Engine panels remain available behind the closed `See
  activity details` disclosure on phone. The same disclosure remains open by
  default on desktop.
- The next-step control is the same existing tracked action moved earlier on
  the surface; no action root was added or removed. Analytics data,
  calculations, state diagnosis, routes, tracking, permissions and backend
  behavior did not change. The frozen Dashboard Market Wisdom area was not
  edited.
- Verification passed the Shop Control action inventory, Spotlight controls,
  Spotlight system-feed contract, the 390x844 browser audit (including the
  collapsed first view and every preserved analytics/opportunity panel), the
  293-module production build, TypeScript, and the complete protected-button
  suite.
- Known unrelated audit state: `audit-link-contracts` still has the existing
  Community Home `Manage shop` and Login publish-return expectation failures;
  neither route was changed by this package.
- Test limitation: verification used a mocked 390x844 browser rather than the
  owner's physical phone or live analytics data.

## Shop Details phone simplification - 2026-10-26

- Continued the owner-requested novice-language work into
  `/app/shop-control#shop-control-details`, the first task reached by a member
  whose shop is not set up.
- The form now says `Set up your shop` for a new owner and `Change what
  customers see` for an existing owner. Shop name, WhatsApp number and the
  optional description are first; Telegram remains stored and editable but is
  closed behind `More contact options (optional)`.
- A new owner now sees one `Save shop` action and a short explanation of what
  comes next. `Manage shop items` appears only after the shop exists. Existing
  owners use `Save changes`. Save success now says `Shop details saved` instead
  of exposing billboard/system implementation language.
- Corrected the overview guidance at the same time: this form manages name,
  contact and description, not the separate shop-picture task.
- The four stored fields, shop create/update request, community-review result,
  routes, permissions, action inventory, native-field inventory and backend
  behavior did not change.
- Verification passed the Shop Control inventory, Spotlight controls, the
  390x844 Shop Details/overview/analytics browser audit, the 293-module
  production build, the complete protected-button suite and scoped `git diff
  --check`.
- Known unrelated audit state: `audit-link-contracts` still fails its existing
  Community Home `Manage shop` and Login publish-return expectations. The
  updated Shop Details save assertion passed before those later failures; this
  package did not change either unrelated page.

## Shop Control first-view simplification - 2026-10-26

- Trigger: after the Free Spotlight correction, the owner asked to continue
  simplifying wording and surfaces for members who should not need to
  understand internal GSN terminology.
- The `/app/shop-control` overview now shows the shop name and one truthful,
  state-aware `Your next step`. It no longer repeats the same state through
  three hero badges, a duplicate action heading, and five tall phone cards.
- The five required first-level routes remain, but on phone they are compact
  action rows named `Your public shop`, `Shop items`, `Shop activity`, `Shop
  promotion`, and `Shop update`. Private offers, paid promotion,
  cross-community promotion, extra space, and trade records remain reachable
  behind the closed `More shop tools` disclosure.
- Corrected an existing false status: the public-product count was also being
  shown as the Shop Diary status even though this page does not load a Diary
  count. Shop Update now truthfully invites the owner to `Write a short
  message` instead of inventing a count.
- Routes, permissions, action count/order, backend calls, Spotlight lifecycle,
  paid tools, focused product/Diary tasks, media behavior and frozen Market
  Wisdom were not changed.
- Verification passed the Shop Control action inventory, Spotlight controls,
  the 390x844 Shop Control overview/analytics browser visual audit, the
  293-module production frontend build, the complete protected-button freeze
  suite, and scoped `git diff --check`.

## Free Spotlight phone publish-path correction - 2026-10-26

- Trigger: the owner supplied a phone recording of `/app/shop-control` where
  the Free Spotlight composer became unnecessarily long after optional sound
  and Natural Finish controls opened, while the only bottom action was a
  disabled `Preview` button and no publish-labelled action was visible.
- Corrected the caged workflow with an explicit owner-approved exception:
  - the compact header now uses a two-column phone layout;
  - the first surface now says `Promote your shop`, `What are you selling?`,
    `Add a picture or short video`, and `How should customers contact you?`;
  - `Check and publish` appears immediately after the required message/media
    composer and remains sticky on phone;
  - recoverable media and sound-rights blockers now explain the first fix on
    tap instead of silently disabling the action;
  - sound and automatic Natural Finish are inside one closed `Video options`
    disclosure. The separate prepare-finish decision and persistent internal
    shop-record-ready message are removed;
  - enabled Natural Finish is prepared from `Check and publish`, then the user
    enters the required review where `Publish now` is the only write action;
  - optional sound and finish guidance is shorter. No media gate, permission,
    quota, payment, serving, pacing or final-review rule changed.
- Regression coverage: `audit:spotlight-controls` now cages the visible action
  and automatic Natural Finish handoff. `audit:spotlight-controls`,
  `audit:shop-control-button-inventory`, the full
  `audit:protected-button-freeze` suite, and `npm --prefix frontend run build`
  all passed. `git diff --check` passed for the scoped implementation files.

## Pre-React phone shortcut startup recovery - 2026-10-25

- Trigger: an older Android home-screen icon opened a white body between the
  navy system bars, while the current Chrome-badged shortcut and ordinary
  Chrome page still opened correctly.
- Confirmed cause boundary: production and the current built bundle were
  healthy, but the existing installed-shell freshness check begins only after
  React loads. It therefore could not help when a legacy shortcut failed while
  loading the entry JavaScript itself.
- Implemented and published in application revision `bd14b6d2`:
  - `frontend/index.html` now watches startup before React. A standalone phone
    shell gets one bounded automatic recovery attempt; a second failure or an
    ordinary browser failure shows a plain `GSN could not start` card with one
    `Refresh GSN` action and an old-icon remove/re-add fallback.
  - recovery deletes only cache names beginning `gsn-pwa-shell-`, requests a
    service-worker update and reloads with a cache-busting query. It does not
    clear local storage, sign-in storage, drafts or server records, and it does
    not unregister the service worker.
  - `frontend/public/sw.js` advances the shell cache from v19 to v20, caches
    only successful asset responses, and refreshes the `/cover` fallback after
    every successful online navigation.
  - `frontend/src/lib/pwaInstall.ts` now registers `/sw.js` with
    `updateViaCache: "none"` so update checks bypass the browser HTTP cache.
  - focused static and Playwright guards were added through
    `audit:pwa-boot-recovery` and `smoke:pwa-boot-recovery`.
- Verification passed: focused recovery audit, production build, recovery
  browser smoke (healthy boot plus deliberately blocked standalone JavaScript,
  one automatic retry, manual refresh and local-storage retention), icon
  protocol, entry/auth contract and
  the full protected-button freeze suite. `git diff --check` passed for the
  scoped files.
- Existing unrelated verification gap: `audit:link-contracts` still reports
  current Community Home `Manage shop` and Login publish-return expectations.
  Neither page was changed by this repair; the PWA assertions in that audit did
  pass before those two later checks failed.
- Deployment evidence: owner-authorised frontend-only workflow
  `40227579138` completed successfully for exact SHA
  `bd14b6d2118255733f36a88bf1e58bbdfbc3fbc5`. Render deploy
  `dep-dbf5p1jphbkc73a7kv5g` reached `live`; the workflow's public-build check
  passed. Independent requests returned HTTP 200 for the live index, v20
  service worker and every index asset, and confirmed both the recovery marker
  and `GSN could not start` copy in production. The API was intentionally not
  deployed because this batch contains no backend change.
- Unabated truth: an already-open legacy shell cannot execute recovery code it
  has never downloaded. The v20 worker and network-first navigation improve
  the next-open recovery path, but the specific physical phone must still be
  tested. A very old icon that never accepts the new shell may still need to be
  removed and added again. Current Android policy intentionally uses a browser
  shortcut (`display: browser`), so this work does not promise a new no-Chrome
  standalone icon.

## Advertising share, network attribution and Clear Finish deployment - 2026-10-25

- The owner-approved batch containing consent-bound network-growth attribution,
  advertising community-share accounting, and automatic verified-media `GSN
  Clear Finish` was pushed to `codex/spotlight-rotation-continuity` and `main`.
  Final application revision `02e9b4c3` is live on both Render services.
- The first API attempt for application revision `158cd9a4` built successfully
  but failed transactionally during pre-deploy migration. Production PostgreSQL
  rejected the legacy-bootstrap `canonical` Boolean column's integer default:
  `column "canonical" is of type boolean but default expression is of type
  integer`. The existing API remained live and the transactional migration did
  not partially apply.
- Corrective revision `02e9b4c3` changes only that migration default from
  `sa.text("0")` to portable `sa.false()`. SQLAlchemy PostgreSQL compilation now
  emits `DEFAULT false`; SQLite emits `DEFAULT 0`. All 38 focused advertising
  and media tests passed, and the isolated Alembic blank -> head -> previous ->
  head cycle ended at `20261025_ad_share`.
- Successful deployment evidence: GitHub workflow `40224932275` completed every
  step for exact SHA `02e9b4c3c174e00cb830e3ff02a0c920f409fa44`.
  Frontend deploy `dep-dbf59cta647c73eo46i0` and API deploy
  `dep-dbf5a329lscs738s25a0` both reached `live`; the workflow's public frontend
  marker and live API identity-contract audits passed. Independent checks
  returned frontend HTTP 200 and API health `{"ok":true,"dev_mode":false}`;
  immediate post-rollout API error-level logs were empty.
- No payment settings or real financial activity were changed. Advertising
  payment instruction remains fail-closed until the explicit settlement and
  banking configuration is supplied. Community payouts remain prepared/manual
  records rather than automatic bank transfers. Physical Android/iPhone media
  upload comparison remains the next live-user quality check.

## Network growth attribution spine v1 - 2026-10-25

- Implemented an additive, consent-bound backend foundation for recording who
  says they introduced an existing GSN member and through which source. The
  authenticated API is rooted at `/network-growth/attributions`: a claimant can
  submit a claim, each member can read claims involving them, and only the
  named participant can accept or challenge an incoming claim.
- The canonical record separates participant and claimant, records source kind,
  optional community/invite context, evidence status, participant kind, state,
  acceptance time and challenge evidence. Exact Community Invite/QR claims are
  marked `verified_invite_record` only when existing invite ownership and the
  participant's membership row prove the link; every other source remains a
  `claimant_statement` until the participant accepts it.
- Multiple unconfirmed statements may be shown to the participant so the first
  unsupported claimant cannot lock the record. A partial unique database index
  permits only one accepted attribution per participant. Accepting one claim
  atomically supersedes competing pending statements; a participant may later
  challenge the accepted claim. Identical resubmissions are idempotent by a
  stored SHA-256 claim fingerprint, and each claimant is capped at 20 pending
  claims.
- The participant-only response derives four factual milestones from existing
  records: community membership, shop creation, non-house Spotlight activation,
  and protected-trade participation. Claimants do not receive those later
  activity details. The API explicitly says the milestones do not prove reward
  eligibility, payment, sale, or causal credit.
- Hard boundary: this slice creates no Independent Entrepreneur role,
  onboarding approval, trial clock, NGN 12,000 reward, commission, residual,
  payout, territory, employment, advertising authority, payment movement, or
  pricing change. It does not yet provide an ordinary-member frontend screen;
  the canonical My GSN surface is frozen and no approved placement was defined,
  so `mine`, `accept`, and `challenge` are API capabilities only in this slice.
- Changed backend files: `app/db/models.py`, migration
  `20261025_network_growth_attribution.py`, schema/route/service files named
  `network_growth.py` / `network_growth_service.py`, API router registration,
  and `tests/test_network_growth_attribution.py`.
- Verification: migration graph has one head (`20261025_network_growth`), its
  blank -> head -> previous -> head round trip passed, Python compilation
  passed, and all 6 focused attribution tests passed. Status is local commit
  `3681e00d`; it is not pushed, deployed, or live-phone verified.

## GSN campaign batch preview, expiry and network recovery - 2026-10-25

- A 16:45 physical-phone retest exposed a separate first-video rejection: the
  server reported 0.0 frames per second, called the video choppy, and retained
  0 of 10 items. Source inspection confirmed that the lightweight metadata
  reader's unknown/zero frame rate was incorrectly treated as a measured low
  frame rate before FFmpeg could prepare the phone video.
- Unknown source frame rate now follows the same bounded trust boundary as
  unreliable source duration: FFmpeg may prepare it, but the normalised MP4
  must still report and pass the 15-fps floor before acceptance. A genuinely
  measured 10-fps source remains rejected. Verification passed all 17 focused
  media-quality tests, all 18 GSN-house campaign tests, the media-quality
  source audit, and scoped diff checks. Application commit 2a9061dc passed the
  full GitHub backend workflow and was pushed unchanged to the pilot branch and
  main. Backend-enabled deployment workflow 40214270425 succeeded; Render API
  deploy dep-dbf3c7dg1s2s73eb2ecg reached live from the exact commit, public API
  health returned HTTP 200 in production mode, and post-rollout API error-level
  logs were empty. A retry of the same physical-phone batch remains pending.

- Follow-up expiry correction: the former 24-hour frontend `max` and matching API rejection were an actual fixed ceiling, not merely a default. The reviewed expiry is now any explicit future timestamp; 24 hours remains only the initial value and the legacy fallback when a trusted caller omits expiry. Normal-rotation quotation-only accounting now rounds the selected start-to-expiry span up to chargeable days, so a 90-day, two-promotion, one-community preview reports 90 days and 180 repost-equivalent credits. The screen states that expiry does not prove payment, payer authority, or settlement.
- Expiry verification passed: all 18 GSN-house backend tests, the focused four-test expiry/timed-schedule slice, the Admin GSN campaign source audit, targeted frontend lint, the 292-module production build, and the complete protected-button freeze audit. The first protected-audit attempt encountered a temporary local port-5173 collision; its clean rerun passed every protected gate.
- Expiry deployment status: application commit `8228b47f` was pushed unchanged to `codex/spotlight-rotation-continuity` and `main`. Frontend-and-API workflow `40211094249` completed successfully. Render frontend deploy `dep-dbf2o1jsp5es73cfuukg` and API deploy `dep-dbf2oo7b9u1s73bdsssg` both reached `live` from that exact commit. The public campaign chunk returned HTTP 200 with the multi-month/admin-selected contract and without the former 24-hour-maximum wording; API health returned HTTP 200 with production mode, and post-deploy API error-level logs were empty.
- Post-deploy phone evidence corrected the remaining recovery claim: the reported batch reached the live API, and GSN returned HTTP 200 for the preview, one image and eight sequential video preparations. The tenth item never reached the API. The client formerly discarded its nine confirmed results and falsely reduced the whole event to `could not reach the server`.
- The Command Centre now retains each confirmed review upload in the open phone session. A later media interruption reports the exact retained count and changes the action to `Continue final check`, which reuses confirmed media and resumes at the first unfinished item. Changing the draft still invokes the existing reference-safe discard path; no publication occurs during review.
- Follow-up verification passed: the focused Admin GSN campaign audit, the complete protected-button freeze audit and a 292-module production build. Physical-phone proof still requires one interrupted-or-complete batch retest after this follow-up revision is deployed.
- Status: the initial image-upload and preview repair is live as `1904ac0b`. The retained-upload resume follow-up was committed as `43c193ce`, pushed unchanged to `codex/spotlight-rotation-continuity` and `main`, and deployed by successful frontend-only workflow `40209878144`. Render frontend deploy `dep-dbf2grsegpmc73btqqf0` reached `live` from the exact commit. The public campaign-page chunk independently contained the retained-count and `Continue final check` recovery behavior, contained the corrected interrupted-connection wording, and did not contain the former false `GSN could not reach the server` wording.
- `/app/command-center/gsn-campaigns` no longer fixes the prepared-media preview to the first file. Each successfully prepared file becomes the visible preview, and the admin can reopen any queued item with its explicit `Preview` control.
- The pre-publication action is now truthfully labelled `Open final check`. It uploads review media but publishes nothing; the existing read-only review, approval checkbox and separate Publish action remain the publication boundary.
- The operations board schedules a server refresh at the nearest active campaign expiry, so an expired advert leaves active inventory and returns only in the collapsed campaign history. Public Shop already filtered and replenished expired canonical presentations; its rotation, dwell, pacing and accounting were not changed.
- Raw browser `Failed to fetch` text is replaced on the GSN publisher, Marketplace shop preparation and Public Shop reconnect paths. Ambiguous publication failures tell the operator to refresh status before retrying; existing idempotency keys remain the duplicate-publication safeguard. Shop reconnect guidance tells the member to look for the existing shop before attempting another creation.
- Read-only Render evidence then separated two complaints. The live API accepted video uploads but returned HTTP 500 for six observed `POST /marketplace/media/image` requests. Source inspection found a video-finish response block accidentally placed in the image route, where it referenced undefined `selected_finish` after writing the file. The block now belongs to the video response; verified image uploads again return normally.
- Verification passed: Admin GSN campaign audit, Marketplace front-package audit, Spotlight presentation-contract audit, the complete protected-button freeze audit, scoped diff checks, two successful 292-module production builds, all 9 marketplace-media boundary tests and all 15 media-quality tests.
- Remaining truth: the image-upload failure is evidenced and repaired locally, but the member's separate shop-creation failure did not appear as a `POST /marketplace/shops` in the inspected live window. The physical-phone/browser cause therefore remains unproven; recovery copy is safer, but a retest after deployment is still required. Failed pre-fix uploads may have left unreferenced image files because the crash happened after disk write; no destructive cleanup was attempted. Git publishing remains in owner-controlled batch mode.

## GSN-HOUSE timed campaign opportunities - 2026-10-25

- Status: implemented and verified locally on `codex/spotlight-rotation-continuity`; not pushed or deployed at the time of this note.
- The existing Command Centre GSN publisher now offers an optional `Specific window and interval` mode. Normal rotation remains the default and its current Spotlight behavior is unchanged.
- Timed campaigns persist an absolute start/end window and anchored interval in the existing campaign pacing record. No new serving engine or database migration was added. A late qualifying presentation closes elapsed schedule slots and keeps the next opportunity anchored to the original start instead of drifting the whole schedule.
- The operations board reports requested, due, qualified and unfilled-due slots. One slot means one network-wide eligible qualifying-presentation opportunity; it does not guarantee clock-time playback, every-community delivery, handset receipt, reach, completion or sale.
- Preview quotes `promotion count x eligible destinations x scheduled opportunities` with the existing paid-repost function. The extra peak-time surcharge remains explicitly policy-undecided and unquoted. No repost, credit, payment, payer or beneficiary record is created.
- The first UI time bases are Nigeria (`Africa/Lagos`, UTC+1) and the admin device's local time. The timed window must finish before the reviewed campaign expiry; interval bounds are 5-1,440 minutes and the existing 24-hour campaign maximum remains.
- Verification passed: Python compilation; 72 focused GSN/pacing/presentation tests plus the separately rerun temp-directory media-safety case; four new timed-schedule/window tests; TypeScript; the 292-module production frontend build; the Admin GSN campaign audit; and the complete protected-button freeze audit. The first combined run had one Windows pytest temporary-directory permission error, then the exact case passed with approved normal temp access.
- Remaining truth: this is locally verified source behavior only. It is not pushed or deployed. It cannot create playback when no eligible member has Spotlight open. Regional/global targeting and a monetary peak-time surcharge remain unimplemented because authoritative location and approved price policy are still absent.

## GSN campaign board + Natural Finish - 2026-10-25

- The existing Spotlight serving engine was deliberately not changed: rotation, dwell, pacing, replay, qualification, ordinary frequency limits, GSN-HOUSE delivery rounds, audio continuity, placement eligibility, quota and credit consumption remain as before.
- `/app/command-center/gsn-campaigns` now requests one group-level read-only calculation using `promotion count x eligible destinations x one chargeable day`. It reports the existing paid-repost credit/GBP equivalence as a quotation with `financial_effect: none`; it does not create repost, payment, payer, shop or beneficiary records.
- The campaign board now reports the distinct union of active member accounts across currently eligible communities. `Connected now` is explicitly `not_recorded`; addressable accounts are not represented as views. Campaign history also receives current addressable-account and quotation fields.
- The authenticated marketplace video upload route now accepts an optional `gsn_natural` finish for only the current seller's shop (platform admin remains the existing override). It supports five or ten seconds, conservative enhancement, a shop-derived lower third, `Presented through GSN`, 1.6 Mbps video/96 kbps audio targets, and a hard 4 MB output ceiling. Ordinary upload defaults are unchanged.
- Shop Control Free Spotlight and Subscription Spotlight now expose the optional finish, upload it separately for a real server preview, and block publication until the seller reviews that result or turns the option off.
- Verification passed: Python compile, 31 focused backend Spotlight/media tests, the new real-FFmpeg five-second finish test, Admin GSN campaign audit, scoped diff check, TypeScript and 292-module production build. Initial pytest/build attempts were blocked by the restricted Windows token; the same focused commands passed with approved temporary-process access.
- Remaining truth: server-side compression reduces stored/delivered bytes but does not reduce the seller's first upload data. Browser preparation still trims supported clips locally; broader imported-video upload compression would require a later bounded on-device codec decision. A finished preview abandoned before publication can remain as an unreferenced managed file because seller-owned reference-safe discard/retention is not yet connected; this is explicit cleanup debt, not silently claimed as complete.
- This batch is locally implemented and verified but not deployed. Render auto-deploy and Git publishing remain frozen in owner-controlled batch mode.

## Spotlight iPhone sound continuity - 2026-10-25

- The intended Public Shop contract is now explicit: one viewer tap turns
  sound on for subsequent Spotlight videos, and one later tap turns it off for
  subsequent videos. The preference remains local to that open Public Shop
  session; it does not change another member's phone or bypass the phone's
  silent-volume settings.
- The existing parent-owned sound preference was not the whole iPhone fix.
  Rotation previously replaced the active video with a separately preloaded
  video element. Chromium accepted that path, but mobile Safari can associate
  the sound-authorising gesture with the original media element and stop or
  re-mute the replacement.
- Public Shop now retains one active `SpotlightMediaFrame` and its underlying
  video element while changing sources, including while an image-only advert
  appears between two videos. The hidden next-media preload remains separate
  and muted, and is no longer promoted as the active element.
- The focused phone-browser smoke now proves a video -> image -> video
  sequence: the video source really changes, the sound-authorised active
  element survives the image, and its `muted`/`volume` state remains audible
  and reversible.
- Verification passed locally: the 14-scenario Public Shop/Spotlight
  real-browser smoke, Spotlight presentation and system-feed audits, Public
  Shop button inventory, targeted ESLint (two pre-existing hook-dependency
  warnings and no errors), the complete protected-button freeze audit, the
  292-module production build, and scoped diff checks.
- Unabated truth: the automated smoke is Chromium-based and proves the DOM and
  sound-state contract, not physical iPhone audio output. Chika's iPhone must
  reload the deployed bundle and complete one sound-on/rotation/sound-off
  observation before the Apple-phone complaint can be called live-verified.

## GSN selected-destination withdrawal and activation evidence - 2026-10-25

- The first bounded infrastructure slice from the independent-entrepreneur and
  central-advertising gap review is implemented locally without introducing
  unresolved prices, rewards, commissions, residuals, payment movement, or a
  new database entity.
- A platform administrator can now stop future delivery of one destination in
  a live multi-community GSN-HOUSE campaign through
  `POST /marketplace/admin/gsn-house-campaigns/{campaign_id}/destinations/{clan_id}/stop`.
  The request requires an explicit reason and confirmation, invalidates only
  issued presentation leases for that placement, preserves the campaign and
  history, and leaves the other permitted destinations serving. The last
  serving destination must use the existing whole-campaign stop action.
- Publication now records one activation audit snapshot containing the
  requested destinations, eligible destinations, exclusions and reason codes,
  institutional publisher, acting administrator, authorised expiry, and a
  hashed publication key. Each destination publication audit also records its
  authorised expiry.
- Campaign operations reporting now distinguishes current policy permission
  from actual delivery eligibility, identifies withdrawn destinations and
  their withdrawal evidence, and reports the approved 10,000-round GSN-HOUSE
  pilot ceiling even before a pacing row is materialised.
- The registered `/app/command-center/gsn-campaigns` screen now exposes that
  backend authority inside each live campaign's collapsed Destinations area.
  Staff see visible community names/codes, policy and delivery status, expiry,
  and any prior withdrawal reason. One serving-community selector opens one
  focused reason-and-confirmation task; the final serving destination directs
  staff to the existing whole-campaign emergency stop.
- Verification passed locally: Python compilation, `git diff --check`, all 16
  focused GSN-house tests, 81 adjacent Spotlight presentation, pacing,
  eligibility, and delivery tests (97 tests total), the admin GSN-house audit,
  the Spotlight system-feed audit, targeted frontend ESLint, the complete
  protected-button freeze audit, and the 292-module production build.
- Unabated truth: the backend and staff workflow are verified locally but are
  not deployed or live-phone proven. Paid campaign orders, scheduling, reach
  commitments, entrepreneur economics, seller-payment automation, and
  unresolved policy values remain outside this slice. Git publication remains
  in owner-controlled batch mode.

## GSN advert-group expiry control - 2026-10-25

- Before this change, each GSN-HOUSE campaign already received a server-set
  24-hour expiry, but the platform admin could not choose or review one exact
  expiry shared by a multi-media advert group.
- The GSN Spotlight publisher now requires one future expiry date/time before
  review, locks its UTC timestamp into the review, sends it unchanged for every
  sequential media publication, and shows it in review, summary, and history.
- The backend persists the timestamp on the canonical campaign and all
  placements, rejects past or over-24-hour pilot values, and treats a changed
  expiry on the same idempotency key as a conflicting request. Older trusted
  callers still receive the authoritative 24-hour default, so no legacy GSN
  house publication becomes unbounded.
- Verification passed locally: 15 focused backend tests, focused campaign and
  Spotlight audits, targeted ESLint, Python compilation, the complete
  protected-button freeze audit, the 292-module production build, and
  `git diff --check`.
- Unabated truth: this change is verified locally but is not deployed. Git
  publishing remains in owner-controlled batch mode until the owner explicitly
  releases the current batch.

## Spotlight weighted-starvation and stable-window repair - 2026-10-24

- The owner's follow-up report disproved the prior completion claim. The exact
  3:1 client weighting was real, and transient fresh/replay exclusions also
  shifted the server cursor, allowing repeated campaigns while others starved.
- Canonical Public Shop now uses one client occurrence per campaign, campaign
  deduplication, the normal reduced-motion dwell, and route-state clearing.
  The server first creates a fixed four-campaign stable window, then limits
  fresh selection to that window; replays appear only in their natural window
  position, with fallback use only when no stable visibility window exists.
- Owner inspection and independent per-viewer sequences remain unchanged:
  owners may inspect their own shop, while each viewer still receives an
  independently seeded sequence based on their eligible community portfolio.
- Local checks passed: 19 presentation tests, 21 Public Shop Spotlight tests,
  the 32-campaign real-endpoint regression with no repeats and zero accounting,
  both Spotlight audits, targeted ESLint, the protected freeze audit, the
  292-module production build, and the phone smoke.
- Unabated truth: production and physical-iPhone proof remain pending until
  this exact revision is deployed and verified on the live services.

## Spotlight 30-plus phone rotation and transition repair - 2026-10-24

- The owner's 5:09 iPhone recording and report of more than 30 live media
  disproved the completeness of the 2026-10-23 fair-rotation claim below.
  Repeated campaigns, unseen campaigns, two-to-three-second appearances,
  long final-item holds, and navy gaps were real implementation defects rather
  than a recording-background illusion.
- Four causes were repaired on the Public Shop route only: the final queue row
  could not advance until its 30-second server expiry; repeated requests inside
  one server time bucket could receive the same visibility window; a general
  30-second page refresh could replace the queue during a dwell; and the next
  image/video was not mounted until the previous media had disappeared.
- The endpoint now accepts an optional ordered visibility-window cursor while
  preserving the old time-bucket fallback for older clients. Public Shop keeps
  its active queue during unrelated page refreshes, appends unseen refill rows
  behind already-waiting campaigns, starts refill before the final row, and
  consumes every occurrence after one complete visible dwell.
- Public Shop now double-buffers the next media with video preload, holds the
  current media until the next one is ready, bounds a hung preload at eight
  seconds, skips unavailable next media, and explicitly starts a preloaded
  video when it is promoted. Visibility and replay rows remain tokenless and
  accounting-neutral. Dashboard and frozen Market Wisdom were not changed.
- Changed implementation and regression files:
  frontend/src/pages/ShopGalleryPage.tsx,
  frontend/src/components/SpotlightMediaFrame.tsx, frontend/src/lib/api.ts,
  gmfn_backend/app/api/routes/marketplace.py,
  gmfn_backend/app/services/spotlight_presentation_service.py,
  gmfn_backend/tests/test_spotlight_presentation_contract.py, and the two
  Spotlight audit/smoke tools.
- Local verification passed: 18 focused backend presentation tests, the
  Spotlight contract audit, the 14-scenario 390x844 phone-browser smoke
  including ordered windows 0,1,2,3, targeted ESLint with zero errors, the
  complete protected-button freeze audit, and the 292-module production build.
- Unabated remaining truth: this is not yet production proof. The exact live
  30-plus inventory and the owner's physical iPhone still need a post-deploy
  five-minute recording. The owner explicitly released the batch freeze and
  authorised deployment on 2026-10-24. Publication must use the same verified
  commit for the working branch, main, frontend, and API; a trigger alone is
  not evidence that either Render service became live.

## Tomorrow: independent GSN entrepreneurs and remaining Spotlight work - 2026-10-24

- The independent GSN partner/worker/entrepreneur model was not touched by the
  2026-10-23 GSN-house campaign work. It remains a separate product and
  engineering work package; no role authority, employment relationship,
  commission, earnings, territory, referral attribution, payout, or campaign
  publishing right should be inferred from the current system.
- Tomorrow's first task is to define the role vocabulary, identity and
  onboarding, permissions, advertiser/community approval boundaries, referral
  evidence, commercial rules, privacy, audit, suspension, dashboard, and the
  smallest controlled pilot before coding.
- The same next-work record preserves every remaining Spotlight gap found in
  this workstream: regional and branch targeting, viewer-local peak/off-peak
  scheduling, validated active context, paid/free advertising control,
  organisational publishing, advertiser billing/refunds, content classes,
  actual-appearance and playback telemetry, multi-community attribution,
  personal fatigue controls, pagination and scale/load evidence, CDN proof,
  and real multi-user phone validation.
- Durable checklist:
  [`GSN_SPOTLIGHT_AND_PARTNER_NEXT_WORK_2026-10-24.md`](GSN_SPOTLIGHT_AND_PARTNER_NEXT_WORK_2026-10-24.md).

## Spotlight 19-item fair-rotation repair - 2026-10-23

- Owner phone testing with 19 active GSN-house promotions exposed real queue
  starvation: up to four recent qualified replays could occupy a five-item
  response, the bounded visibility window independently reshuffled on each
  30-second bucket, and the browser circularly reused early rows while their
  leases remained current. That combination allowed repeated early media,
  short near-expiry flashes, and unseen later promotions.
- The server now advances deterministic adjacent visibility windows, reserves
  recent qualified replays only as fallbacks, and lets other eligible live
  campaigns fill the bounded phone response first. The single-campaign replay
  contract remains intact and all replay/visibility rows remain accounting
  neutral.
- Public Shop now treats each bounded queue as one pass: an occurrence is
  removed after its complete visible dwell instead of wrapping immediately to
  the start. A row with less than one standard readable dwell remaining is
  skipped; reduced-motion presentation still respects the authoritative server
  deadline. The handset remains bounded and never downloads the full inventory.
- Verification passed locally: 18 focused presentation-contract tests, a
  broader 70-test scheduler/frequency/GSN-house collection, the Spotlight
  contract audit, targeted ESLint, Python compilation, the 292-module
  production build, the complete protected-button freeze audit, and the
  14-scenario real phone-browser Spotlight smoke.
- Application commit `9c62cd0b` is on the working branch and `main`. GitHub
  Backend Tests run `40023993824` passed. Trigger Render Deploy run
  `40024026521` passed: frontend deploy `dep-dbdsnn2qqsrs73d7d1cg` and API
  deploy `dep-dbdsoscs728c738d6lig` both reached `live`, and the public frontend
  plus live API contract checks passed.

## GSN house advertiser contact route - 2026-10-23

- The platform-admin GSN Spotlight publisher now requires one advertiser phone
  number in international format for each reviewed batch. The number is
  normalized once, copied to every independent placement in that batch, and
  retained in campaign review, history, and operations reporting.
- Public Spotlight delivery now exposes one source-aware contact action. An
  ordinary shop promotion keeps its existing WhatsApp action; an official
  GSN-HOUSE promotion with the new structured contact opens the phone dialler as
  `Call advertiser`. This does not manufacture a shop, trust relationship, or
  GSN endorsement, and the frozen Dashboard Market Wisdom area is untouched.
- A nullable `marketplace_broadcasts.advertiser_contact_phone` column preserves
  readability of older rows. New GSN-house publications reject missing or
  local-only numbers; historic campaigns without a stored number remain visible
  but correctly have no invented contact route.
- Verification passed: 13 focused backend campaign tests, the Admin GSN House
  campaign audit, Shop Gallery button inventory audit, Spotlight presentation
  audit, the complete protected-button freeze audit, Alembic single-head check,
  and the 292-module production frontend build. Application commit `fff24b16`
  was pushed to `codex/spotlight-rotation-continuity` and `main`. Backend CI run
  `40019365300` passed. Trigger Render Deploy run `40019411473` deployed the
  exact application commit: frontend deploy `dep-dbds6m40a7sc7394jh4g` and API
  deploy `dep-dbds7trl550s7387gv80` both reached `live`; the public frontend
  marker and live API contract checks passed.

## GSN house batch-media queue and review recovery - 2026-10-23

- Follow-up status: application commit `4319f369` was pushed to
  `codex/spotlight-rotation-continuity` and `main`. Frontend-only workflow
  `40013827897` completed successfully on exact commit `4319f369`; Render
  deploy `dep-dbdrieose3cs73f3fil0` reached `live`, the public marker check
  passed, and an independent production-asset check found both the new
  `Review and publish` label and clarified 2,000-character guidance.
- Owner phone review found that a nine-item queue pushed the primary review
  action below the first-media preview and the full prepared list. The follow-up
  correction moves `Review and publish` immediately below the file picker and
  preparation status, before any media preview/list. The first tap remains a
  non-publishing final check; the explicit confirmation and final publish action
  remain mandatory. The bare `0/2000` message counter was replaced with plain
  guidance that one short sentence is enough and 2,000 characters is only the
  maximum allowance.
- Status: application commit `dc969997` was pushed to
  `codex/spotlight-rotation-continuity` and `main`, then deployed to the
  Render frontend on 2026-10-23.
- The existing platform-admin GSN Spotlight publisher now accepts one to ten
  pictures and/or short videos in one phone file choice. It prepares files
  sequentially, shows the accepted queue and progress, and lets the operator
  remove an item before review. The queue is browser-session memory until
  review, so the page truthfully tells the operator to keep it open.
- One shared official message and one selected destination set apply to the
  batch. Read-only review uploads each prepared item sequentially to managed
  GSN storage but publishes nothing. Every reviewed media item receives its own
  publication idempotency key and becomes one independent 24-hour GSN-HOUSE
  campaign when the batch is confirmed.
- Final publication is sequential and progress-visible. If a later item fails,
  already-published campaigns remain recorded, the draft locks against unsafe
  edits, and retry resumes from the next item without duplicating successful
  campaigns. Discard cleans every wholly unpublished uploaded item through the
  existing reference-safe backend route; referenced media is never deleted.
- The formerly silent disabled `Review campaign` action is now tappable before
  readiness and the same action area lists the exact missing destination,
  message, media, or preparation step.
- This is an operator-efficiency repair, not the global-audience architecture.
  The current pilot still stores explicit placements for at most 100 selected
  communities. Millions of destinations must later use a persisted
  global/country/region/free-tier audience rule evaluated during delivery,
  rather than creating millions of per-community attachments.
- Verification passed: targeted ESLint, the Admin GSN campaign contract audit,
  the complete protected-button freeze audit including phone visual checks,
  the 292-module production frontend build, and all 12 focused backend
  GSN-house campaign tests. The first two backend attempts reached 11 passing
  tests before Windows denied pytest temporary-directory access; the approved
  workspace-safe rerun completed all 12.
- Trigger Render Deploy workflow `40010973522` completed successfully on exact
  commit `dc969997`, including the public frontend marker check. Exact
  frontend deploy `dep-dbdr88c7hfos73dkao4g` reached `live`; an independent
  request to the public frontend returned HTTP 200. No API deployment was
  needed because this slice changed only the existing frontend orchestration,
  screen contract, audit, and handoff documentation.

## GSN house Spotlight multi-promotion pilot inventory - 2026-10-23

- Status: implemented, committed as application commit `6f452b7f`, pushed to
  `codex/spotlight-rotation-continuity` and `main`, and deployed to both Render
  services on 2026-10-23. The destination-discovery/default-eligibility
  correction is application commit `2244a72e`, also pushed to both branches
  and deployed to both Render services on 2026-10-23.
- The owner approved a simpler first-stage behaviour: automatic Spotlight
  movement only, with no new viewer next/previous, pause, or fast-forward
  controls. The shared community pilot rail now moves every five seconds while
  retaining its 30-second server refresh, so presentation changes do not create
  one API request every five seconds.
- The reserved GSN-HOUSE system publisher may now own overlapping active house
  promotions. The database partial unique index still enforces one active
  campaign for ordinary member/shop publishers. A new Alembic migration applies
  that narrow exception without changing member entitlements.
- The Command Centre may hold up to 100 active GSN promotions during this pilot,
  display the full active inventory, and target up to 100 selected active
  communities per promotion. Active free communities are eligible by default;
  they do not need a Community Domain record. A linked Community Domain may
  block delivery through inactive lifecycle, Spotlight-off policy, or an
  explicit central-advertising exclusion. The tested requested case is 60
  simultaneous active promotions. Name/code search remains operator-facing;
  clan ids remain internal transport keys.
- The authenticated Community Marketplace rail requests five active broadcasts
  at a time and advances a bounded offset on each 30-second refresh, wrapping to
  the beginning after the eligible inventory is exhausted. The 60-promotion
  regression proves consecutive five-item batches are disjoint; the handset
  does not load the full inventory at once.
- New GSN house promotions use a bounded 10,000 global delivery-round pilot
  safety ceiling instead of the member default of 10. This is operational
  campaign capacity, not a per-person impression count. Raising it requires a
  measured capacity gate; an effectively unlimited counter was explicitly
  rejected as unsafe. Existing GSN-only ten-round rows move to the same bounded
  ceiling when next evaluated without losing their consumed-round history.
- Operator language now separates issued presentation leases (`Issued by
  GSN`) from server-accepted qualifying visibility (`Seen`) and distinct
  viewer accounts (`People who saw it`). The screen no longer presents the
  technical round counter as though it were an impression count. Issuance is
  not claimed as proof that a handset received the response.
- Default free-community advertising, Community Domain exclusion and
  delivery-time revalidation, platform-admin-only access, 24-hour expiry,
  idempotency, reference-safe media cleanup, non-endorsement, and audited
  emergency stop remain intact.
- Verification passed: all 12 GSN inventory/publisher tests in one complete
  run; 40 combined GSN, pacing, and
  presentation tests in the non-media run; an explicit 60-active-promotion
  regression; the bounded-inventory rejection test; a clean fresh-database
  Alembic upgrade to `20261023_parallel_gsn_house`; all three relevant frontend
  audits; and the 292-module production frontend build.
- GitHub Backend Tests run `40002436058` passed on the exact application
  commit. Trigger Render Deploy run `40002968467` then completed successfully,
  including its public frontend marker and live API identity-contract checks.
  Exact frontend deploy `dep-dbdqckebv0ns73bobnr0` and exact API deploy
  `dep-dbdqdvrrjlhs7381mnqg` both reached `live`; the API pre-deploy migration
  completed before traffic moved. Independent read-only requests returned HTTP
  200 from the frontend and an `ok = true` response from `/health`. The authenticated
  broadcast route correctly rejected the unauthenticated diagnostic request,
  so that request is not evidence of populated member inventory.
- The correction for active communities without a Community Domain passed all
  12 focused GSN-house tests, 45 related Spotlight eligibility/presentation
  tests, the frontend admin audit, Python compilation, and the 292-module
  frontend production build. Independent GitHub Backend Tests run
  `40006633161` passed on exact commit `2244a72e`. Trigger Render Deploy run
  `40007197230` completed successfully on that commit, including its public
  frontend marker and live API identity-contract checks. Exact frontend deploy
  `dep-dbdqr18k84hc73ea9vng` and exact API deploy
  `dep-dbdqrofb9u1s73b7e2r0` reached `live`; independent requests returned HTTP
  200 from the frontend and `{ok:true,dev_mode:false}` from `/health`.
  Production data already identifies `Homeland isa` as active community code
  `GMFN-C-000008` with no Community Domain row, which now makes it eligible by
  default. The authenticated catalogue response still requires confirmation
  from a signed-in platform-admin session; do not describe the public health
  checks alone as proof of that private response.
- Still not implemented in this slice: country/region audience targeting,
  viewer-local peak/off-peak scheduling, configurable 60/40 allocation,
  independent CDN proof, pagination beyond the 100-item pilot, or 100/1,000
  concurrent-viewer load results. Do not claim those capabilities yet.

## GSN house Spotlight controlled publisher - 2026-10-23

- Status: implementation and local verification are complete and this section
  ships with the fix. Exact commit, workflow, and deploy identifiers belong in
  the deployment report for the publishing session.
- Added platform-admin-only preview and publish routes for one 24-hour
  GSN-authored house campaign:
  GET /marketplace/admin/gsn-house-campaigns,
  GET /marketplace/admin/gsn-house-campaigns/destinations,
  POST /marketplace/admin/gsn-house-campaigns/preview and
  POST /marketplace/admin/gsn-house-campaigns.
- Added platform-admin-only operational routes:
  POST /marketplace/admin/gsn-house-campaigns/{campaign_id}/stop and
  POST /marketplace/admin/gsn-house-campaigns/media/discard.
- The destination catalogue lets staff find all communities by visible name or
  code and returns the current eligibility/reason, including active free
  communities with no Community Domain row, so the staff screen does not
  require typing hidden community IDs.
- Registered and implemented the platform-admin-only screen
  /app/command-center/gsn-campaigns. Its Command Centre card is hidden from
  community admins and the route remains inside the inner platform-admin
  guard. The screen uses the official GSN-HOUSE publisher hero, named
  destination search, eligible/blocked rows, one message, one prepared picture
  or verified short video, read-only review, explicit non-endorsement
  confirmation, final publish, current status, compact campaign history,
  truthful recorded-delivery metrics, an audited emergency stop, and a
  compact result/governance boundary.
- Media upload can occur while review is prepared but cannot publish by
  itself. A reviewed draft receives one idempotency identity that is reused on
  retry. Editing the message, destination set, or media invalidates the
  review and confirmation. Discarded unpublished reviews call a reference-safe
  cleanup route: only managed unreferenced media can be deleted, while media
  referenced by a surviving record is retained.
- Destination selection now follows the owner-confirmed advertising model. An
  active free community is eligible by default and does not need a Community
  Domain row. A linked Community Domain blocks delivery when its lifecycle is
  inactive, its Spotlight feature is off, or its active
  domain.central_advertising policy explicitly contains
  allow_gsn_house_campaigns: false. Preview and publish return every eligible
  and excluded destination with a reason. Canonical delivery eligibility
  re-checks exclusion state, so a later exclusion stops future delivery in
  that destination without deleting campaign or audit history.
- GSN house publication reuses the canonical Spotlight campaign, placement,
  content-version, eligibility, presentation, and evidence machinery. A
  reserved non-login GSN-HOUSE system publisher keeps the institutional
  publisher separate from the accountable platform-admin actor.
- Public payloads identify the content class and campaign provenance, label
  the publisher Global Support Network, expose no member shop/contact/detail
  action, carry no member trust signal or community endorsement, and consume
  no member free/paid advertising entitlement.
- Operational reporting exposes placement counts, current destination-policy
  decisions, canonical delivery rounds, issued presentation leases,
  qualifying-impression events, and distinct qualified viewer accounts. The
  API and screen explicitly do not relabel these as playback, completion,
  sales, or verified-human reach.
- Emergency stop permanently withdraws the canonical campaign and all of its
  placements, invalidates pending presentation leases, records one deduplicated
  TrustEvent with the signed-in admin as actor and GSN-HOUSE as subject, and
  preserves campaign/report history. Retrying stop is idempotent.
- This remains a controlled immediate-publish path, not the complete
  central-advertising product. There is still no scheduler, advertiser
  billing/refund product, regional audience targeting, playback/completion
  analytics, or independent GSN market. The multi-promotion inventory and
  GSN-specific bounded capacity amendment are recorded in the newer handoff
  section above.
- Verification passed: 8 focused GSN-house tests, including one canonical
  campaign across two opted-in communities and two members; 286 surrounding Spotlight
  eligibility, presentation, and Community Domain tests; all 72 Marketplace
  Public Shop tests; Python compilation; Spotlight controls, system-feed, and
  presentation audits; the 292-module production frontend build; targeted
  ESLint; the focused GSN-house frontend contract audit; admin route-guard,
  raw-action, and mobile route-coverage audits; and the complete
  protected-button freeze audit.
- Deployment was authorised after the verified implementation. The publishing
  session must stage only the files named by this work package, promote the
  same commit to main, verify Render acceptance, and run safe live checks.

## Q4 Spotlight and Community Domain amendment register - 2026-10-23

- The product owner asked that the complete Spotlight, Community Domain,
  organisational publishing, central advertising, playback, repetition, and
  campaign-capacity findings be preserved before assessing further ideas.
- The durable working register is
  [`GSN_SPOTLIGHT_COMMUNITY_DOMAIN_AMENDMENT_REGISTER_2026-10-23.md`](GSN_SPOTLIGHT_COMMUNITY_DOMAIN_AMENDMENT_REGISTER_2026-10-23.md).
- It separates confirmed current behaviour, verified gaps, owner directions,
  trial proposals, open decisions, rejected interpretations, staged work, and
  later acceptance scenarios. It specifically preserves existing member
  entitlements, qualification accounting, payment controls, evidence integrity,
  Community Domain visibility, and frozen Spotlight surfaces until an explicit
  amendment is approved and tested.
- The register began as documentation only. The bounded GSN house backend
  foundation above now implements part of its selected-community Stage 7
  workflow without changing schema, billing, member entitlement, delivery
  accounting, frozen frontend surfaces, or deployment state.

## Foreground session and Spotlight sound continuity repair - 2026-10-22

- Status: owner approved production deployment on 2026-10-22 after the complete
  local verification below. This handoff section ships with the application fix;
  exact commit, workflow, and deploy identifiers belong in the deployment report.
- Authenticated `/app/*` routes now perform a fresh `/auth/me` check when the
  app regains focus, returns to the visible foreground, or comes back online.
  A 401/403 performs the shared full logout cleanup and routes to sign-in
  instead of leaving a stale authenticated shell.
- Public Shop `/shop/:gmfnId` now applies the same stale-session outcome when
  its protected community/Spotlight reads return 401: clear the local session,
  open forced sign-in, and preserve the Public Shop return location. Ordinary
  transient/network errors still keep the last valid Spotlight and use the
  existing bounded retry behavior.
- Login now distinguishes an ordinary expired background session from an
  interrupted Spotlight publish. Ordinary resume says the previous sign-in
  expired while GSN was closed; publish recovery keeps its media-reselection
  warning and return target.
- Public Shop owns the Spotlight sound preference above each rotating media
  frame. After one successful Sound on tap, later video items request sound
  automatically until the user taps Sound off. The per-item media key remains
  intact so repeated media URLs still re-report readiness and preserve frozen
  qualification/accounting behavior.
- Browser truth: a fresh page/app process still starts muted because phone
  browsers require an explicit user gesture before audible autoplay. If a
  browser rejects audible playback for a new item, GSN remains muted and shows
  the sound action instead of falsely claiming that audio is playing.
- Verification passed: production frontend build; focused ESLint with zero
  errors (two pre-existing `SpotlightMediaFrame` dependency warnings); entry
  auth, Spotlight controls, Spotlight presentation, Public Shop button,
  startup-root, and route-fallthrough audits; and the full 14-scenario mocked
  phone Spotlight suite. The new phone cases prove expired Public Shop sessions
  are fully cleared/redirected and Sound on survives a two-video rotation until
  manually turned off.

## Active app-feed freshness repair - 2026-10-21

- The owner correctly reported that new posts could remain invisible until a
  manual refresh, sign-out/sign-in, or a long wait. Source inspection confirmed
  inconsistent behavior: some live surfaces polled, several loaded only once,
  and some repeated reads could still receive a 15-second startup cache.
- Community Home notices and Marketplace notices now refresh every 15 seconds
  while visible. Marketplace demand signals, public shops/products, and
  DemandBox rows refresh every 30 seconds. All refresh immediately when the app
  regains focus or returns from the phone background.
- Dashboard, Notifications, the companion alert layer, DemandBox, and Spotlight
  refreshes can now explicitly bypass the startup cache. A successful Spotlight
  publish also invalidates its local broadcast cache immediately.
- This is bounded near-real-time polling, not a false claim of WhatsApp-style
  instant server push. The repository has browser-push support, but true
  sub-second in-app state synchronization would still require a production
  WebSocket or Server-Sent Events channel and its operating infrastructure.
- Background refresh updates data without repeatedly showing full-page loading
  states. Polling runs only on mounted live surfaces and visible documents to
  avoid reloading the whole application or generating needless hidden-tab load.
- Scope is data freshness only. Navigation, route contracts, and frozen Market
  Wisdom presentation were not changed.

## Dashboard completed-request Attention Guide repair - 2026-10-21

- Production evidence for user `13` showed no open DemandBox request: all
  matching requests were expired or cancelled. Join request notification `523`
  for request `20` had also been marked read at 10:38 UTC after the decision.
- Root cause: the dashboard treated the historical `approval_request`
  notification as an actionable item merely because its copy contained
  "approve", then mapped every generic act-now notification to the `demand`
  operating class. That produced the false "request still needs your answer" /
  "Open Demand" guide after the join request had been handled.
- The live pending-join-request collection is now the approval source of truth;
  historical approval notifications no longer keep the Attention Guide active.
  Generic act-now notifications also no longer masquerade as DemandBox work.
- Dashboard open-demand state now refreshes on focus, visibility return, and
  every 15 seconds, matching the existing join-request and notification refresh
  discipline so a closed, fulfilled, cancelled, or expired demand is removed
  without requiring a full reload.
- Scope is limited to dashboard attention classification and refresh behavior.
  The frozen Market Wisdom presentation was not changed.

## Spotlight visible-rotation reliability repair - 2026-10-19

- Status: application commit `573da206` was pushed unchanged to
  `codex/spotlight-rotation-continuity` and `main`. GitHub Render workflow
  `39293129304` completed successfully for that exact commit. Frontend deploy
  `dep-dbb52b2gjjms73d2akt0` reached `live`, then the workflow's second
  exact-commit request superseded it with current live deploy
  `dep-dbb52bc768vs73auuqa0`. API deploy `dep-dbb538qfngtc739utnpg` remains
  `live`. The workflow verified the public frontend build and live API
  contracts; an independent check returned HTTP 200 from the frontend and
  `{"ok":true,"dev_mode":false}` from `/health`.
- Immediate post-deploy monitoring found one live API instance, no error-level
  logs, and no HTTP 5xx after rollout. Memory settled near 279 MB of 512 MiB
  and CPU was low. This is a clean short observation window, not proof against
  a later phone-specific or traffic-dependent failure.
- Production evidence before the fix showed campaign `329` active and serving
  with valid media and a 2026-10-20 16:27:35 UTC authorization deadline, but
  still at zero of ten rounds. Viewer `13` had an issued presentation lease
  at 16:27:37 UTC that expired unqualified with no exposure. The viewer was
  eligible and correctly mapped on the owner's Public Shop route.
- Root cause was three-part: Public Shop requested a 30-second canonical lease
  during page load while the Spotlight rail was still below the viewport; the
  queue-wide interval could give a newly inserted item only the remainder of
  the previous item's dwell; and one expired unqualified lease permanently
  excluded that viewer from the campaign version.
- Public Shop now activates canonical selection only after the Spotlight rail
  is genuinely visible, keeps live Spotlight expanded on phone, and gives each
  media-settled active item its own complete visible dwell. Hidden, off-screen,
  focused, and interaction-paused time does not consume that dwell. Cached
  image/video readiness is reported reliably, and double-normalized Spotlight
  rows retain their WhatsApp field.
- The backend now allows exactly one same-viewer recovery after an expired
  unqualified lease. A second abandonment still blocks that viewer/campaign
  version. Neither attempt spends a round; qualification accounting remains
  unchanged.
- Verification passed: all 14 backend presentation-contract tests, seven
  transaction safeguards, the Spotlight presentation and Public Shop button
  audits, the complete protected-button freeze audit, the production frontend
  build, and all 11 mocked phone-browser Spotlight scenarios. Five
  PostgreSQL-only concurrency cases were collected but skipped because no
  external PostgreSQL test URL was present. The phone suite proves no
  canonical request occurs off-screen, visible ready media qualifies, every
  replay item keeps readable dwell, media failure remains uncounted, rejected
  qualification retries, and expired contact is removed.
- Frozen boundaries unchanged: ten global rounds, five-second pilot dwell,
  community eligibility, frequency caps, self-delivery exclusion, paid/free
  separation, and Shop Diary separation.

## Spotlight false short-duration rejection repair - 2026-10-19

- Status: application commit `d4a97502` was pushed unchanged to
  `codex/spotlight-rotation-continuity` and `main`. Direct Render API deploy
  `dep-dbb3sj0473hc73chpk2g` reached `live` from exact commit
  `d4a97502d872a3590bf5e81c67252ed340e71272` at 16:02:05 UTC. The live
  `/health` response was `{"ok":true,"dev_mode":false}`. Initial
  post-deploy memory was about 264 MB of 512 MiB with one live instance.
- The owner screenshot showed a clearly playable multi-second preview alongside
  `The video must be at least 1 second long.` Production logs independently
  confirmed `POST /marketplace/media/video` returned HTTP 400 at 15:52:24 UTC
  and no publication request followed. This was not a connection failure and
  not evidence that the member failed to press Publish.
- Root cause: lightweight source-container inspection can report zero or a
  sub-second duration for an otherwise decodable phone/social-media video.
  The API previously treated that single source metadata value as final and
  rejected the upload before FFmpeg could produce the standard GSN MP4.
- Source duration validation is now deferred only inside the normalisation
  path. Width, height, frame rate, aspect ratio, file ceiling, decoding, and
  processing checks remain active before/during preparation. The generated
  MP4 is then inspected normally and must still meet the unchanged one-second
  minimum; a genuinely 0.4-second output remains rejected.
- Verification passed: 14 focused media-quality tests, including unreliable
  source-duration recovery and genuine sub-second rejection; all 72
  Marketplace Public Shop tests; Python compilation; and scoped diff checks.
- The controlled real-phone retry succeeded. Production recorded video upload,
  publication, authoritative status refresh, and MP4 range playback as HTTP
  200/206 at 16:09 UTC. Campaigns `327` and `328` were then active and
  serving with six and three video-backed placements respectively; both had
  already recorded one qualified showing out of ten and had exact 24-hour
  authorization deadlines.
- Post-success monitoring showed one stable instance, no restart/OOM event and
  no HTTP 5xx after rollout. Memory rose during the two phone video workflows
  and then held flat near 326 MB, about 61% of the 512 MiB limit. The only
  error-level log family was the pre-existing trapped bcrypt version warning,
  not a Spotlight or media-processing failure. Continued observation remains
  appropriate because this short stable window is not proof against a slow
  leak. GitHub Backend Tests run `39281965910` was still queued at the prior
  handoff; direct Render deployment was used because API auto-deploy is
  disabled.

## Spotlight API memory containment - 2026-10-19

- Status: application commit `c7761bb8` was pushed to
  `codex/spotlight-rotation-continuity` and `main`. Render API deploy
  `dep-dbb3k4ks728c73a9jodg` first reached `live` from that exact commit at
  15:43:59 UTC. A second exact-commit deploy,
  `dep-dbb3kd93brkc73ba59d0`, had already been accepted and superseded it at
  15:47:14 UTC. The final live `/health` contract returned
  `{"ok":true,"dev_mode":false}`; Render recorded `server_available` and
  successful `deploy_ended` events with no new failure or OOM event. The API
  briefly closed a health connection only while the second instance was
  actively replacing the first.
- The owner-provided Render email was a real infrastructure failure, not merely
  confusing browser copy. Render recorded two `gmfn-api` out-of-memory kills
  against its 512 MiB limit at 12:46:44 UTC and 14:52:53 UTC. The second
  occurred immediately after an API rollout; the first had no completed
  request log, so it may have died during an in-flight request.
- The evidence does not prove that the reported video alone caused both kills.
  The one completed production video upload at 14:16:12 UTC returned 200 and
  the three following publish attempts returned the already-repaired 400 quota
  response. Nevertheless, FFmpeg previously sized decoder, filter, and x264
  thread pools from available CPUs while the Python API commonly sat around
  300-340 MB, leaving unsafe transient headroom on a 512 MiB service.
- Video inspection, audio probing, filtering, and H.264 encoding are now
  explicitly limited to one FFmpeg worker thread. This contains transient
  memory without lowering the approved hard-quality floor, forcing 720p,
  removing audio, changing the 10-second public clip, or changing the
  1280-pixel output cap.
- Production data inspection found no partial new Spotlight campaign from the
  failed attempts. Campaign 326 remains the historical withdrawn media-less
  row; no later campaign exists for that owner.
- Verification passed: all 12 media-quality/backend tests, including real
  `576x1296` normalization and the new decoder/filter/encoder thread-cap
  regression; all 72 Marketplace Public Shop tests; Python compilation; and
  scoped whitespace checks. After the final rollout settled, the new instance
  used about 260 MB of its 512 MiB limit, reported one live instance, and had
  no error-level logs.
- Residual truth: this is evidence-based containment, not proof that the whole
  API can never exceed 512 MiB. A single authenticated phone retry is still
  required. If OOM recurs with the thread cap, stop retries and either isolate
  video preparation into a worker or approve a larger instance after profiling;
  do not keep blaming the browser or silently raise media-quality rejection.
- GitHub Backend Tests run `39278746231` and Trigger Render Deploy run
  `39279689499` were still queued without runners at handoff time. The direct
  Render deploy was used because API auto-deploy is disabled and returned the
  exact deploy id above.

## Spotlight same-file phone-picker recovery - 2026-10-19

- Status: application commit `0a9de704` was pushed to
  `codex/spotlight-rotation-continuity` and `main`. GitHub Render workflow
  `39277028352` passed and verified the public frontend. Render frontend deploy
  `dep-dbb3af1124ks73eteik0` reached `live` from that exact commit.
- Fresh production evidence after the earlier quota repair showed no image,
  video, or publish request reaching the API from the reported retry. The
  current failure was therefore in the phone browser before upload rather than
  another API rejection.
- Root cause: mobile file inputs can suppress the change event when the same
  file is chosen again. That leaves the prior media error visible and never
  starts preparation. Some phone pickers can also return a selected video
  through the picture input or a selected picture through the video input.
- Both Spotlight picker actions now clear their native input before opening so
  the same file always triggers selection again. Shop Control also identifies
  the selected file from its supported extension and browser media type and
  routes it to the correct picture or video preparation path instead of showing
  a misleading format error from the wrong path.
- Server inspection remains authoritative. This repair changes phone selection
  and recovery only; it does not bypass decoding, video normalization, the
  practical hard-quality floor, the ten-second output limit, or media-backed
  publication requirements.
- Verification passed: Spotlight controls audit, media-quality audit, Shop
  Control inventory, full protected-button freeze, scoped whitespace check,
  and the 291-module production frontend build. Focused lint still reports four
  pre-existing unused destructured properties in the extracted Spotlight
  component; the repair did not widen into that unrelated cleanup.
- Unabated truth: automated checks prove the retry and routing contracts in
  source and the exact commit is live, but the affected physical phone must
  still choose the same video once more to prove its browser-specific behavior.

## Usable social-video quality correction - 2026-10-19

- Status: committed as `4a1ecef6`, pushed to the working branch and `main`,
  and deployed to both Render services from that exact commit.
- Real-device evidence from My family my pride showed that the shared media
  gate rejected a clear `576x1296` downloaded portrait solely because its
  short edge was below the former 720-pixel rule. That same file would then
  have failed the former 1.85:1 shape rule.
- Owner-approved behavior now treats 720p as guidance rather than a hard
  requirement. The authoritative hard-rejection floor is a 360-pixel short
  edge, 15 fps, and maximum 2.4:1 aspect ratio. This accepts the reported
  `576x1296` social portrait while still rejecting genuinely tiny, very
  choppy, extremely narrow/wide, unreadable, or unprocessable media.
- Server preparation remains mandatory and unchanged in purpose: inspect the
  real file, retain only the opening 10 seconds, cap the long edge without
  upscaling, re-encode to web-safe MP4/H.264, bound the result to 15 MB, and
  modestly normalise existing audio. It improves compatibility and consistency
  but does not recreate missing image detail or claim AI enhancement.
- Verification passed: all 11 focused FFmpeg/backend media-quality tests,
  including generated `576x1296` acceptance and normalization; media-quality
  audit; Spotlight controls audit; full protected-button freeze audit;
  production frontend build; focused lint; Python compilation; and scoped
  whitespace checks.
- GitHub Backend Tests run `39264309841` passed for `4a1ecef6`. Trigger Render
  Deploy run `39264321311` then confirmed frontend deploy
  `dep-dbb22m72d8hs73e7uk80` and API deploy `dep-dbb2403rjlhs73b4rshg` live,
  verified the public frontend build marker, and passed the live API identity
  contract checks.
- Unabated truth: the generated regression matches the reported dimensions and
  processing path, but the exact Sweetlove source file is not in the workspace.
  Retrying that file on the phone remains the final acceptance test after
  deployment.

## Spotlight video stale-iPhone recovery - 2026-10-19

- Status: deployed from application commit `10a900c6` on
  `codex/spotlight-rotation-continuity` and `main`. GitHub workflow
  `39255800176` completed successfully. Render reports frontend deploy
  `dep-dbb16dlttamc738s52dg` and API deploy
  `dep-dbb17nrncjis73aphbog` as live.
- Root cause: the affected installed iPhone shortcut was still running an old
  frontend bundle that allowed a Spotlight draft to reach Publish with no ready
  media. The current frontend correctly requires ready picture/video media, and
  the current backend correctly rejected the stale client's blank publish.
- `frontend/src/lib/pwaInstall.ts` now checks the deployed shell signature on
  installed iOS shortcuts and offers one explicit update/reload prompt instead
  of silently excluding iOS. It preserves the anti-reload-loop protections,
  does not reload without acceptance, and postpones prompting while a file is
  selected, an action is busy, or the page is hidden.
- The Marketplace Spotlight missing-media error now tells stale clients to
  close and reopen GSN, choose Add video, and wait for Video ready. Static
  frontend and backend regression assertions cover both recovery paths.
- Verification passed: frontend production build, focused PWA lint and syntax
  checks, Spotlight controls audit, media-quality audit, two focused backend
  tests, Python compilation, and scoped whitespace checking. The broad link
  audit remains blocked by an unrelated pre-existing Community Home expectation;
  the Web Push readiness audit remains blocked by unrelated existing manifest
  display-mode changes.
- Post-deploy verification passed: the exact frontend and API Render deploys
  reached `live`, the public frontend check passed, the live API contract audit
  passed, the main-branch backend test workflow passed, and the public main
  bundle contains the new iPhone update-prompt marker.
- Unabated truth: an already-running stale iPhone bundle cannot receive this
  new prompt until it is closed and reopened once. Automated checks do not
  prove Safari/iOS lifecycle behavior on the affected physical phone, so a
  real-device upload remains the final post-deploy acceptance test.

## Verified local live phone-verification foundation - 2026-10-19

- Status: implemented, verified, and committed locally in the OTP work commit;
  not pushed, deployed, or live-provider activated. Production remains deliberately
  `registration-only` with the phone-provider kill switch off until real
  Twilio Verify credentials, a Verify Service, funded Pipeline Credits, and a
  controlled-number test exist.
- One shared fail-closed service now owns public-entry and signed-in phone
  delivery. Twilio Verify is the first adapter. Every start/resend reserves an
  abuse-limited attempt, debits the `phone.sms_or_verify.delivery` Pipeline
  Credit gate, then calls the provider. GSN reports delivery only after a
  provider receipt and records ownership only after provider status
  `approved` with `valid=true`.
- New preview codes are HMAC-digested rather than stored in plaintext; live
  codes are never generated or stored locally. Preview and live checks share a
  five-attempt default. Live sends default to a 60-second cooldown, three sends
  per session, and five sends per phone/window. Provider responses are reduced
  to non-secret receipt/status fields.
- Signed-in start no longer overwrites `User.phone_e164` or leaves an old
  `phone_verified_at` attached to a new unconfirmed number. Candidate sessions
  bind to `owner_user_id`; the user phone changes only after confirmation.
  A start event is now `identity.phone_verification_started`, so TrustSlip and
  Identity Integrity do not present an unconfirmed candidate as recorded phone
  evidence.
- Public and signed-in resend routes and UI are present. Preview mode no longer
  auto-confirms itself. Live UI distinguishes provider-receipted delivery from
  ownership approval and exposes a rate-limited resend.
- Migration head is
  `20261019_phone_verification_provider_audit_v1`. The architectural and
  activation decision is recorded in
  `docs/GSN_PHONE_VERIFICATION_PROVIDER_DECISION_2026-10-19.md`.
- Verification: 82 focused backend tests passed after the final fail-closed
  tightening. The full backend run produced 1,503 passes, 16 skips, and 16
  Windows-temp setup errors with no assertion failures; the 16 blocked tests
  then passed under an escalated writable base temp, giving 1,519 unique
  backend passes and 16 skips. The 290-module frontend production build,
  entry/auth audit, member-entry audit, and complete protected-button freeze
  passed. `render.yaml` parsed successfully and Alembic reports the new single
  head.
- Render Blueprint guidance affected the rollout: secrets are represented only
  as `sync: false` keys, and the deployment guide warns that existing Render
  services must set them in the Dashboard because later Blueprint syncs ignore
  new `sync: false` prompts. The current Render documentation fetch returned
  no readable content in this environment, so the local bundled Render guidance
  and YAML parsing were used; Render CLI validation was unavailable.
- Follow-up route-boundary hardening now carries service cooldowns into a
  standard HTTP `Retry-After` header while preserving the structured
  `retry_after_seconds` response detail. Public and signed-in start, confirm,
  and resend boundaries all use the shared error-header mapping.
- Mocked-provider HTTP tests now prove the public and signed-in live-provider
  paths require a provider receipt, expose no preview code, and attach a
  signed-in phone only after provider confirmation. Separate ownership tests
  prove a signed-in member receives `403` before any provider confirm/resend
  call can run against another user's session. This remains local evidence;
  it does not prove real Twilio delivery.
- Verification for this follow-up passed 83 relevant backend tests across the
  phone service, new route suite, public entry, signed-in identity, and input
  boundary files. The isolated service/route pair passed 9 tests; Python
  compilation and scoped diff checks also passed.
- Activation-preflight review then found and closed a reporting gap: the admin
  API-readiness diagnostic could say phone delivery was `live_ready` while the
  global payment-operations switch was off, even though the mandatory Pipeline
  Credit debit would block every provider call. Phone readiness now also
  requires `GSN_PAYMENT_OPERATIONS_ENABLED=1` and otherwise reports
  `blocked_payment_operations_disabled`. This is diagnostic truth only; the
  switch remains off and no provider or payment operation was activated.
- Phone `live_ready` also now requires the configured Pipeline Credit account
  to exist, the configured cost to be a valid positive monetary amount, and
  the ledger balance to cover at least one attempt-not merely non-empty account
  and cost environment variables. Missing accounts, invalid costs, and
  insufficient balances retain an exact spend-gate status instead of being
  mislabeled ready.
- The combined phone, public-entry, signed-in identity, diagnostics, and
  Pipeline Credit regression band passed 115 tests after these preflight
  corrections.
- Product-owner decision: keep OTP attached to the shared Pipeline Credit
  boundary and do not introduce a phone-specific spend bypass. Live OTP should
  remain inactive until Pipeline Credit operations are formally activated and
  funded; `registration-only` is the intended state in the meantime.

## Verified local My GSN/Profile clarity and resilience batch - 2026-10-18

- Status: the implementation was committed as `45a8f383` (`Simplify My GSN
  and guard Profile loading`) and the complete wording batch was released from
  exact app commit `bab697155e74c355a8fef901b8b3901cf8695105` through Render
  deploy `dep-dbajl0c9v7es738pbt7g`. GitHub Actions run `39168144033`
  completed successfully and verified the public frontend asset graph.
- This resolves the Profile first-paint failure recorded in the Community Home
  batch below. The failure was a real blank-page crash, not a slow route:
  `/app/profile` redirected correctly, but the collapsed `My Pipeline Credits`
  section assumed every successful catalogue response contained `packs` and
  read the first item from an absent array.
- The Pipeline Credit component now validates balance, catalogue, and purchase
  payloads before using them. Incomplete or malformed responses produce safe
  unavailable/empty states while the rest of My GSN remains usable. Purchasing
  and spending remain paused for the free pilot; no provider, payment, route,
  permission, catalogue-authority, or activation rule changed.
- My GSN and its lower guide now replace internal ownership, handoff,
  orientation, footprint, source-page, queue, and protected-page wording with
  direct member instructions. Examples include `Open Notifications to see and
  act on every item`, `Use Shop Control to change products`, `Create or join a
  community to see it here`, and `Sign in to open your account`. The frozen
  phone structure, selected-community continuation, More disclosure, Settings,
  Companion controls, and all routes/actions remain unchanged.
- The app-tab first-paint audit now reports page URL, body text/HTML, and React
  page errors on future failures. This diagnostic change does not affect app
  runtime behavior.
- Verification passed the Pipeline Credit, surface-ownership,
  capability-mirror, and member-entry audits; the complete protected-button
  freeze suite; the 290-module production build; and the full real-browser
  app-tab first-paint suite. Profile rendered its first phone surface in
  1.791 seconds in that run, My GSN rendered in 1.333 seconds, the compatibility
  redirect settled on `/app/my-gmfn-and-i`, Settings/Companion states passed,
  and no horizontal overflow was found.

## Verified local Community Home novice wording batch - 2026-10-18

- Status: originally committed as `46bf3b8d` (`Simplify Community Home member
  wording`) and deployed as part of exact frontend app commit `bab69715`.
- `/app/community` and `/app/community/:clanId` retain the frozen
  selected-community identity hero, immediate Bulletin, actionable attention,
  five Community actions, conditional switcher, personalised Invite, and
  authority-gated Admin area. No route, action, permission, data call, count,
  disclosure, or mobile geometry changed.
- The no-community state now says `No communities yet` and explains directly
  that the member has not created or joined one. Its recovery actions now read
  `Create community`, `Set up Community Domain`, `Invite your first
  people`, and `Back to Dashboard`. The optional create/join/First Circle
  guide no longer exposes internal `lane`, `verification/work evidence`,
  or repeated-registration language.
- The selected-community hero now labels the signed-in position as `Your
  role`. Desktop destination explanations describe what the member will find
  in Marketplace, Manage shop, Finance, Support, and Trust. Attention and
  authorised administration use direct announcement language such as `Please
  confirm you saw this`, `Send announcement for review`, and
  `Announcements waiting for review`.
- Matching frozen specs, wording contracts, billboard expectations,
  first-paint text, and self-service inventory wording were updated. The older
  domain/admin browser smoke was corrected to open `Community actions`
  before Marketplace, and its switcher fixture now truthfully provides two
  ordinary communities. It also covers the rendered novice no-community
  surface and horizontal containment.
- Verification passed all three Community Home focused audits, the complete
  protected-button freeze suite, the 290-module production build,
  `smoke:community-home-simple-phone`, and the expanded
  `smoke:community-home-domain-list`. The latter covers route reconciliation,
  Marketplace handoff, ordinary-community switching, Community Domain admin
  gating, the novice empty state, and 390x844 containment.
- Remaining truth: the broader `audit:app-tab-first-paint` is not fully
  green. After its stale Marketplace phone-capitalisation expectation was
  corrected, it advanced to Profile and repeatedly timed out waiting for
  `[data-my-gsn-member-home="true"]`. No Profile application code changed in
  this batch, but that separate Profile audit failure has not yet been
  diagnosed. The generated empty-state screenshot exists locally; the image
  viewer itself was blocked by the Windows split-root sandbox, so visual
  inspection was not claimed.
- Phone OTP and Pipeline Credit were not changed or activated.

## Verified local Marketplace novice-first wording batch - 2026-10-18

- Status: originally committed as `31f7e847` (`Simplify Marketplace member
  wording`) and deployed as part of exact frontend app commit `bab69715`.
- `/app/marketplace` keeps the frozen selected-community, needs-first structure
  and the same actions, data, permissions, and routes. Its front wording now
  explains open requests, shops that may be able to help, possible matches,
  shops for other requests, and the member's recorded money in that community
  instead of exposing request-lifecycle, provider-connection, shop-face, local
  net-position, or scoped terminology.
- The no-community state now leads with `Choose a community to use Marketplace`
  and one primary `Choose community` action. Secondary choices now say `More
  things you can do`, `Links to share`, `Promote a shop`, and `Record a trade`.
  The task finder gives ordinary examples and uses `Show me where`.
- `May be able to help` remains deliberately neutral: it is still the existing
  DemandBox possible-match response in backend order, not GSN approval,
  recommendation, ranking, guarantee, or promised availability. Neutral Shops
  & Services discovery and Public Shop handoff are unchanged.
- Verification passed the 290-module production build, every Marketplace audit,
  and the complete protected-button freeze audit. The 390x844 Marketplace hero
  browser smoke passed selected-community/domain scope, revised phone wording,
  retired-wording absence, horizontal containment, and stat containment. The
  Marketplace lane-boundary browser smoke also completed successfully across
  marketing, trade, members, support chooser, and support-loan scenarios.
- Three stale audit assumptions were corrected while proving the batch: the
  line audit now distinguishes 93 native stable controls from the separate
  `Add request` workflow-plus control counted by the 94-action inventory; the
  money-lane audit now protects the current Needs/Add-request front instead of
  a removed `ask-for-something` control; and the broad action audit now expects
  the current `Shop Update` label and products-first visual contract. No app
  control was removed to make an audit pass.

## Verified local Public Shop wording batch - 2026-10-18

- Status: originally committed as `8bdbdd2f` (`Simplify Public Shop customer
  wording`) and deployed as part of exact frontend app commit `bab69715`.
- The Public Shop now presents product counts, focused products, and shared
  products as `shop item` / `shop items` instead of exposing the internal word
  `block`. Internal route parameters, anchors, product-slot contracts, and API
  data remain unchanged.
- Owner Spotlight states now use direct wording including `All showings used`,
  `Needs correction`, `No Spotlight saved`, and `Not showing`. Delivery-counter,
  presentation, placement, and cache terminology was removed from member-facing
  explanations. Spotlight timing, qualification, rotation, accounting,
  permissions, and expiry behavior did not change.
- Verification passed the 290-module production build, the Public Shop button
  inventory, broad link contracts, Spotlight presentation and system-feed
  audits, both Shop Diary audits, three-plus shortcuts, institutional proof
  surfaces, and the complete protected-button freeze audit. The 17-scenario
  real-browser phone smoke passed at 360, 390, and 430 pixels. Automated body
  checks confirmed the retired wording is absent in the relevant empty,
  focused-product, and live-Spotlight cases. This is local synthetic coverage,
  not an authenticated production write or a deployment claim.

## Deferred operational activation priorities after wording - 2026-10-18

- **Phone OTP is provider-capable but not live-provider activated.** The
  repository now contains a Twilio Verify adapter, Pipeline Credit spend gate,
  audit fields, rate limits, resend routes, and fail-closed UI. Production stays
  `registration-only` and the provider kill switch stays off until credentials,
  credits, account approval, country coverage, and a controlled handset test
  are proven. Local mocked-provider tests do not prove real SMS delivery.
- **Pipeline Credit purchasing and spending are not operationally activated.**
  The repository contains substantial ledger, catalogue, spend-gate,
  diagnostics, Stripe purchase, and expected bank-payment/top-up foundations,
  but the member surface explicitly keeps purchases and spending paused for
  the free pilot. Provider readiness and cost controls must pass before any
  paid operation is opened.
- The product owner's sequence is preserved: finish the wording/presentation
  cleanup first; then complete live phone OTP delivery and the GSN Pipeline
  Credit channel as separate, tested activation work. Existing community/bank
  transfer remains the current payment method. Do not invent another transfer
  engine or activate bank/provider verification as part of this wording batch.

## Current production baseline - 2026-10-18

- Production branch: `main`.
- Current verified frontend application commit:
  `bab697155e74c355a8fef901b8b3901cf8695105`.
- Frontend Render deploy `dep-dbajl0c9v7es738pbt7g` reached `live` on that
  exact commit. Trigger Render Deploy run `39168144033` completed successfully
  with `deploy_api=false` and verified the public frontend asset graph.
- Current verified API application commit remains
  `f25ed01b271480b1e8927c36c4bd17b018ab4afe`; API Render deploy
  `dep-dbahcvrncjis73djcrb0` remains the live API release because this
  frontend-only batch changed no backend files.
- Main-branch Backend Tests run `39156093134` completed successfully before
  deployment.
- Independent post-deploy requests returned HTTP 200 from the frontend index,
  `/app/profile`, and `/app/my-gmfn-and-i`. The deployed My GSN asset contains
  `See your identity, communities, shop, trust, and account in one place`,
  `Use Shop Control to change products`, and `Create or join a community to
  see it here`, proving the new member wording is being served publicly. The
  prior API release checks returned HTTP 200 from `/health` and
  `/marketplace/media/ping`; health reported
  `{"ok":true,"dev_mode":false}` and the media router reported active. The
  live frontend bundle contained the product-media visibility marker, and the
  live API rejected an unqualified `product_open` request with HTTP 422.
- The current frontend release adds the plain-language Shop owner presentation
  on top of focused exact-product management, ordinary Gallery/Diary task
  separation, visible phone result continuity, and an exact-product Public Shop
  continuation after successful saves. The API
  retains the prior qualification-time Spotlight delivery accounting,
  product-media attention, permanent-deletion, retention, and media-quality
  contracts.

## Deployed Shop Gallery plain-language cleanup - 2026-10-18

- Status: committed as `c3b8e1462fc516c0f3e42993e6954fd84809b1e4`,
  pushed unchanged to the working branch and `main`, deployed as frontend
  release `dep-dbaiir72d8hs73dtrsag`, and independently verified from the
  public frontend.
- The ordinary `/app/shop-control` Shop Gallery owner task now leads with
  `What do you want to change?` and three direct shortcuts: `Change shop
  picture`, `Write shop update`, and `Add more selling space`. The long
  billboard/block/capacity explanation was removed from this first decision
  surface.
- The Products & Services task now presents the existing numbered-slot system
  as `Your shop items` and `shop spaces`. Owners see `Add item`, `Shop item`,
  `Available`, `Ready to use`, and `Post item` instead of `block control`,
  `numbered blocks`, `Empty block`, and `Post product`. Full-capacity,
  missing-media, save, and delete results use the same plain language.
- The standalone `/app/shop-assets` Pictures & Products workbench now leads
  with `Manage your shop`, `At a glance`, and `Start here`. Its editor says
  `Add shop or Vault item`, saved content is grouped under `Your saved items`,
  and copy confirmations say `Shop link and message copied` rather than
  referring to a technical package.
- The existing paid-capacity destination is now presented as `More shop &
  community space`. It leads with `Choose what you need`, explains the
  bank-transfer confirmation in one short paragraph, shows the unchanged GBP
  1 / GBP 60 pricing plainly, and labels its choices as one more shop space,
  one more member place, ROSCA for one year, and meeting support. `ROSCA
  engine` and `Meeting pack engine` became `Run a ROSCA cycle` and `Plan a
  community meeting`; their routes and actions are unchanged.
- The exact-product task now says `This is the shop item you opened` and
  `Manage this shop item`. Exact product/block IDs are still carried in the
  route and backend contract, but the owner no longer has to interpret the
  internal word `block`.
- The six-slot data model, selected-slot persistence, routes, API calls,
  Marketplace Shops policy, exact-product Change/Delete flow, permanent
  deletion semantics, Shop Diary separation, Spotlight behavior, and frozen
  Market Wisdom area did not change. `block` remains an internal contract term
  and is still allowed in technical audits/docs.
- Verification passed the 290-module production build, Shop Assets slot audit,
  Shop Control button inventory, three-plus shortcut audit, institutional
  evidence-surface audit, and the complete protected-button freeze audit. The
  expanded 390x844 local phone flow passed and completed mocked Add/Save,
  exact-item return, focused Save/Delete, Diary separation, standalone
  Pictures & Products language, and the deeper paid-space language with no
  navigation business write. It writes three visual checkpoints:
  `shop-gallery-plain-language-390x844.png`,
  `shop-assets-plain-language-390x844.png`, and
  `shop-community-space-plain-language-390x844.png` under
  `frontend/screenshots/`. This is synthetic local interaction coverage, not
  an authenticated production write. Deployment was separately verified by
  Render and by the public route/asset checks recorded above.
- The broad `audit:link-contracts` command now passes after the stale Public
  Shop install-prompt and automatic Shop Update jump assertions were corrected
  in the audit-only follow-up recorded below.

## Public Shop visitor-link audit correction - 2026-10-18

- Status: test-contract correction committed as
  `551bd334f4f5d56e69ec6789c2a117ec35a90eda`. It changes no application bundle,
  backend route, data, permission, or runtime behavior and therefore requires
  no Render application deployment.
- Investigation proved that the three previously reported broad-link failures
  were stale audit expectations, not three live `ShopGalleryPage.tsx` defects.
  One demanded a Public Shop install prompt even though the current phone spec
  and frozen visual smoke require that unrelated prompt to stay off the visitor
  surface. Two demanded automatic root-link movement to Shop Update even though
  the current screen contract requires ordinary visits to keep shop identity
  and Products & Services first.
- `audit-link-contracts.mjs` now protects the current contract: no Public Shop
  install component, no root-link Shop Update jump, and automatic reveal only
  for explicit hash, product, block, or exact shared-update targets.
- The Shop Diary real-browser smoke still pointed its owner scenarios at the
  now-products-only Gallery Tools route. Those scenarios now use the dedicated
  `#shop-assets-diary` owner task while retaining the separate visitor deep-link
  scenarios.
- Verification passed the broad link-contract audit, both frozen Shop Diary
  audits, Public Shop button inventory, the complete protected-button freeze
  audit, and the 290-module production build. The 17-scenario phone smoke passed
  at 360/390/430 widths. Its ordinary 430px visitor case kept Products &
  Services before the closed `More from this shop` row, placed Shop Update
  farther down, and rendered no install prompt. The exact shared-update case
  alone opened and focused Shop Update; the live-Spotlight case opened the
  secondary row without using a Shop Update root jump.

## Deployed Shop Gallery task separation - 2026-10-18

- Status: committed, pushed to the working branch and `main`, deployed on
  frontend application commit `069606562baea9e345035e2d730e66281f367bb3`,
  and independently verified from the public frontend.
- Ordinary `Shop Gallery Tools` now presents one owner task at a time. Its
  default embedded surface shows Products & Services only. `Write diary
  update` opens Shop Diary only, and Shop billboard continues to use the
  separate Shop Details task. The standalone Pictures & Products route keeps
  its complete multi-section workbench.
- A real cross-feature defect was corrected: product Add/Edit/Save had been
  gated by Shop Diary policy. Product management now obeys Marketplace Shops
  policy only; a community may disable Shop Diary without disabling product
  management.
- A second ordinary-phone defect was corrected: a save, delete, or blocked
  quick-add could refresh the compact numbered-block disclosure closed and
  hide the result. The affected block now remains open, its local outcome
  stays visible, and focus returns to that result.
- Successful ordinary public-product saves now offer one
  `View product in public shop` action addressed to the exact saved product
  and block. Failed saves, deletes, and pending-review submissions do not
  receive that live-product continuation.
- Local verification passed the 290-module production build, Shop Assets slot
  audit, three-plus shortcut audit, both frozen Shop Diary audits, and Shop
  Control button inventory. The 390x844 mocked phone smoke proved Products
  and Diary never appear together in the embedded route, Shop Diary OFF still
  leaves `+ Add product` enabled, Diary publishing stays disabled, task
  navigation performs no business write, and an ordinary mocked product save
  reopens and focuses the visible block result before exposing the exact saved
  product Public Shop URL.
- No backend route, permission, schema, deletion rule, Marketplace behavior,
  Spotlight logic, or frozen Market Wisdom presentation changed. The
  authenticated save/delete browser coverage uses a synthetic local API; the
  public post-deploy check verifies the production code, not a live
  authenticated production write.

## Deployed exact-product usability cleanup - 2026-10-18

- Status: committed, pushed, deployed in frontend application commit
  `069606562baea9e345035e2d730e66281f367bb3`, and independently verified
  from the public frontend asset.
- The owner-only Public Shop product-management `+` still opens the existing
  Shop Gallery Tools workflow, but its focused route no longer places the
  generic Shop Gallery introduction, Shop billboard, Diary, or Marketplace
  capacity shortcuts ahead of the requested product.
- The desktop task header is labelled `Manage product`; the compact phone
  route goes directly to `Manage this public block`. Its visible Public Shop
  return resolves to the exact product/block. Successful saves expose
  `View updated product` beside the block result. Permanent-deletion success
  and failure now remain visible beside the affected block; success offers
  `Back to public shop`, while the emptied block keeps its existing re-upload
  action.
- Exact-product permissions, deletion semantics, media rules, backend routes,
  Marketplace behavior, and frozen Market Wisdom presentation did not change.
- Verification passed the Shop Assets slot audit, three-plus shortcut audit,
  Shop Control button inventory, 290-module production frontend build, and the
  complete protected-button freeze audit. The 390x844 phone smoke passed the
  owner/visitor boundary, exact return, no-overflow and no-write-on-open
  checks, then completed mocked Save and permanent Delete requests and
  verified both local outcome/return actions. This is strong local coverage,
  but not a live authenticated production save/delete.

## Spotlight qualification accounting and product-media attention - 2026-10-18

- Status: committed, pushed to the working branch and `main`, deployed on the exact application commit recorded above, and independently verified against the public frontend and API.
- Canonical Spotlight fetch now creates a bounded 30-second reservation without incrementing `consumed_delivery_rounds`. Only one current reservation per campaign version may exist globally. Accepted visible qualification consumes the round, records the canonical exposure, and marks the lease qualified in one transaction.
- An expired unqualified reservation consumes no round. The abandoning viewer cannot repeatedly reacquire that campaign version, while another eligible viewer may receive a later reservation. Qualified retries remain idempotent; replay, owner preview, replacement, withdrawal, expiry, and commit failure remain accounting-neutral.
- Public Shop product cards no longer record `product_open` merely because the card expanded. The media must remain at least 60% visible in an active tab for one continuous second. The analytics endpoint rejects product-open writes without that evidence and retains daily dedupe. Product media receives no Spotlight-style round allowance; this remains weak attention evidence, not buyer or sale proof.
- Verification: the broad Spotlight and targeted Marketplace attention suite passed 213 tests; the complete Public Shop backend suite passed 70 tests; and the focused pacing/presentation/concurrency collection passed 55 tests with five destructive PostgreSQL-only cases correctly skipped because no disposable database was configured. Python compilation, the Spotlight presentation contract audit, the 290-module production frontend build, the complete protected-button-freeze audit, and the nine-scenario 390x844 phone-browser Spotlight/Product-media smoke passed. The smoke proved no `product_open` write during the first 350 ms after expansion and exactly one write after the continuous one-second visible dwell. A custom caller can still forge generic product-attention fields because product attention is deliberately weak analytics rather than a paid canonical delivery ledger; Spotlight remains protected by its signed lease and server elapsed-time checks.

## Media Quality Gate v1 implementation - 2026-10-18

- Status: deployed and independently health-checked on the exact application commit recorded above.
- New product, Vault, Community Notice, and Spotlight videos now share one authenticated backend quality gate. The server inspects the real media, not client duration or file labels; rejects unreadable, sub-720-short-edge, sub-20-fps, extra-wide/tall, empty/too-short, oversized, and failed-transcode video; physically keeps only the opening 10 seconds; and writes a bounded MP4/H.264 output. Existing audio is encoded as AAC with modest loudness normalisation; silent product video remains valid.
- The implementation deliberately does not add AI enhancement, sharpening, invented detail, filters, or a video editor. The member receives preparation guidance and a specific corrective rejection. Measurable technical checks cannot guarantee subjectively good lighting, framing, speech, or selling quality.
- New pasted/external video links, direct local video PUT, and direct R2 video PUT can no longer bypass verification. Existing legacy video remains readable and may survive an unchanged edit; a new or changed video must be uploaded through the verified path. Shop Gallery Tools and Vault Control retain explicit Remove video actions.
- Focused backend verification passed 14 tests, including low-resolution and extreme-aspect rejection, false client-duration resistance, bounded oversize reading, physical trimming of a real 12-second audio/video file, H.264/AAC output inspection, verified-file enforcement, and closure of the legacy direct-upload route. The broader Marketplace, Spotlight lifecycle, Community Notice, and Vault regression run passed 128 tests. The media-quality, Shop Assets, Vault Control, Spotlight controls, and complete protected-button audits passed, and the frontend production build passed with 290 modules. The deployment workflow and independent HTTP checks recorded above passed. A real authenticated production video publish remains the final phone/pilot observation; the health and route checks do not execute a production transcode.

### Large-source preparation continuity correction

- Owner requirement: members must not need to know whether a selected phone video is 15 or 20 seconds, and an otherwise acceptable large source must be reduced by GSN instead of being rejected merely because it is larger than the published clip.
- The earlier gate correctly cut duration and compressed output, but had one real browser-parity gap: the backend applied the 15 MB published-output ceiling to the unprocessed source. A browser without the required local `MediaRecorder` / capture-stream support could therefore fail before the authoritative server could prepare the file.
- Source and output ceilings are now intentionally separate. The authenticated backend accepts a bounded source up to 100 MB, streams it to a temporary file rather than loading it into API memory, verifies the real media, keeps only the opening 10 seconds, and still requires the published MP4 output to be no larger than 15 MB. Partial source files are removed when the bounded limit is crossed.
- Supported phones still prepare a smaller clip locally first to reduce upload time. If that optional phone step is unavailable or fails, sources within the server ceiling fall back to the same verified backend pipeline; this does not restore an unverified publication bypass.
- The measurable quality rules remain unchanged: at least one second, 720-pixel short edge, 20 fps, aspect ratio no greater than 1.85:1, and a playable MP4/WebM/MOV source. No AI enhancement, upscaling, invented detail, or video-editor workflow was added.
- Verification: the focused media suite passed 10 tests, including a real source larger than the former 15 MB ceiling being physically reduced and returned below the published limit; the broader Marketplace/Public Shop/Spotlight/Vault/Community Notice run passed 131 tests; the media-quality audit and production frontend build (290 modules) passed; and the complete protected-button-freeze audit passed. A real phone upload near the new source ceiling remains a production-pilot observation because local tests cannot prove the member's network upload speed or Render request latency.
- Deployment: application commit `8f836f9a927e51279796c60c18ac6e4fc56c42ff` was pushed unchanged to the pilot branch and `main`. Backend Tests run `39148571993` passed; Trigger Render Deploy run `39148862403` completed successfully; frontend deploy `dep-dbafu7654i7c738r48og` and API deploy `dep-dbafvgrncjis73deb83g` both reached `live`. Independent post-deploy requests returned HTTP 200 from the frontend, `/health`, and `/marketplace/media/ping`.

## Deployed Public Shop product management and retention handoff - 2026-10-18

- Status: committed, pushed to the working branch and `main`, and deployed on
  the exact verified application commit recorded above.
- The owner explicitly superseded the 2026-10-17 single-plus Public Shop
  product-card rule. The existing card `+` / `?` remains the open/close
  control. When that exact product card is open, the exact signed-in shop owner
  now receives a separate 48px `+` after Close, Share, and Repost.
- The new inner `+` performs no product write and never opens or plays the
  media. It passes the exact product ID, numbered block, selected community,
  source, and return context to the existing Shop Gallery Tools lane.
- Visitors and signed-in non-owners never receive the inner management
  control. Closed owner cards do not show it, so the public media remains
  unobstructed.
- The owner destination selects and focuses the exact block, explains the
  immediate choice, and presents `Change media or details` and
  `Delete permanently` first. Change reveals and focuses the existing media
  editor; its controls now say `Add/Change picture` and
  `Add/Change video` according to actual media state.
- `Delete permanently` in Shop Gallery Tools and Vault Control requires exact
  current-shop-owner authority and confirmation. It permanently removes the
  product row and reposts, scrubs the attached Vault offer payload (media,
  caption, and owner note), revokes active Vault access links, withdraws and
  compacts any linked live Spotlight, explicitly detaches surviving evidence
  references, preserves minimal archived/link/exposure evidence, and clears
  stale frontend seed/cache state. There is no restore path; the owner must
  upload the item again if needed. Former sellers/admins do not inherit this
  irreversible owner authority, and the legacy `/archive` endpoint refuses
  instead of deleting.
- Managed media cleanup compares canonical object identity rather than raw URL
  strings, confines local/R2 targets to the marketplace namespace, and uses a
  durable bounded retry queue committed with the payload deletion. Shared,
  external, and unsafe paths are retained; failed storage calls remain queued.
  Completed task rows are removed so the retry queue stays lean.
- Expired Spotlight maintenance now uses a bounded compactor that removes
  delivery payload and unreferenced managed media without destroying campaign
  identity, fingerprints, version chronology, or exposure evidence.
- A new `payload_compacted_at` marker and migration make Spotlight compaction
  explicit and idempotent.
- Minimal audit and exposure evidence is preserved after payload compaction;
  expiry alone does not authorize deletion of trust or commercial history.
- The API runs bounded maintenance at startup and hourly, enabled by two
  nonsecret Render Blueprint environment variables and without a new service.
  It retries pending media cleanup first, compacts expired Spotlight payload,
  and logs production work/failures.
- Current verification: 25 focused backend product-deletion, canonical-media,
  R2, Spotlight-retention, and Vault tests passed; the broad Marketplace Public
  Shop and controlled-lifecycle run passed 78 tests; frontend TypeScript/Vite
  production build passed with 290 modules; the focused Shop Assets, Vault
  Control, three-plus, and action-response audits passed; and the complete
  protected-button freeze audit passed, including its browser visual stages.
  `render.yaml` parsed successfully and Alembic reports one head:
  `20261018_spotlight_payload_retention_v1`.
- Earlier plus-handoff verification: before the permanent-deletion and
  retention changes, the TypeScript/Vite production build (290 modules),
  focused audits, browser smokes, and 390x844 workflow smoke passed for the
  owner-only management handoff.

## Deployed exact-product Shop Gallery simplification - 2026-10-18

- Status: committed as `fae5be9577e3573b388d22bbb8464777147a1ccb`,
  pushed to the working branch and `main`, and deployed through frontend
  Render deploy `dep-dbaepg1124ks73ef6rcg`. Workflow run `39142897929`
  succeeded and an independent public request returned HTTP 200.
- The Public Shop inner product-management `+` still carries the exact product,
  block, community, and return context into Shop Gallery Tools.
- That route is now a focused task. It opens the requested block and shows
  Change media or details and Delete permanently first, while hiding the
  generic six-block chooser, quick Add, Copy, and Repost controls. Ordinary
  Shop Gallery Tools entry retains all of those capabilities.
- Choosing Change opens the existing editor with `Save changes` and
  `Close form`. The focused editor omits the unrelated Copy shop link action.
- Permanent deletion on the selected product is no longer visually disabled by
  the separate Shop Diary feature switch; backend exact-owner authorization and
  permanent-deletion safeguards remain unchanged.
- Verification: Shop Assets slot audit passed; three-plus shortcut audit
  passed; the TypeScript/Vite production build passed with 290 modules; and the
  real 390x844 browser smoke passed the exact-product selection, enabled
  Change/Delete choices, focused editor, no-overflow, owner/visitor boundary,
  return-context, and no-business-write checks. The complete protected-button
  freeze audit also passed, including Shop Control action inventory and mobile
  visual checks.

## Deployed Spotlight repair - 2026-10-18

- Production evidence confirmed that campaign `319` for shop `4` activated at
  `2026-10-17T00:17:45Z` and expired exactly 24 hours later at
  `2026-10-18T00:17:45Z` (`01:17:45` BST). The owner's approximately `08:56`
  BST screenshot was therefore correctly expired; it was not an early-expiry
  defect.
- The asymmetric rotation was real but was not a separate or broken shop
  channel. Viewer `13` had already reached two qualifying impressions on live
  campaigns `321` and `322`, while viewer `3` had not; campaign/community
  placement and self-delivery rules also made their eligible pools different.
  Repeated production opportunity requests returned HTTP 200, proving the
  phone refresh loop was running.
- Root defect: fresh selection suppressed viewer-capped campaigns while replay
  suppressed the same campaigns whenever global pacing said they were due.
  The endpoint could therefore return an empty rail for the more active viewer.
- Local repair permits a short tokenless due replay only when no fresh item was
  selected and the exact campaign was suppressed by that viewer's normal cap
  or exhausted DemandBox override. Lifecycle, exact route/membership, content
  version, availability, and prior qualified exposure are still revalidated.
  It creates no delivery round, presentation lease, exposure, or impression.
- Public Shop phone repair puts live Spotlight WhatsApp on a contained second
  action row, hides it without a live contact, prevents touch-retained focus
  from pausing rotation indefinitely, and prevents an expired owner status from
  reusing the shop hero as apparently live campaign media.
- Verification: 98 focused backend tests passed; TypeScript/Vite production
  build passed (290 modules); Spotlight presentation, system-feed, and Public
  Shop button audits passed; enhanced real-browser Spotlight smoke passed at
  390x844, including WhatsApp containment, expired-state honesty, touch-focus
  recovery, replay rotation, and no double counting; the full protected-button
  freeze audit also passed.
- The product owner explicitly authorized deployment. Commit
  `f02c0c51b563d468316622d50f953142b5f035ed` was pushed to
  `codex/spotlight-rotation-continuity`, promoted unchanged to `main`, and
  deployed to both Render services.

## Deployed Spotlight reliability hardening - 2026-10-18

- Exposure recording and lease qualification now commit atomically. A
  failure-injection regression proves a failed commit leaves no exposure and
  leaves the lease issued rather than falsely qualified.
- Qualification locks both the presentation lease and a stable viewer row
  before rechecking eligibility, serializing simultaneous cap decisions for
  the same viewer on PostgreSQL.
- Public Shop now prioritizes the API-selected fresh lease without interrupting
  the current five-second dwell, deduplicates presentations, removes canonical
  rows at their server expiry, and requests replenishment.
- Hidden tabs retain authoritative governed state rather than falling through
  to legacy broadcasts. Refresh generations prevent older overlapping
  responses from overwriting newer state.
- Canonical qualification remains retryable until the server accepts it;
  attention is recorded only after acceptance. Weighted rotation no longer
  creates consecutive identical items or a duplicate cycle boundary.
- Verification: 219 focused backend tests passed; TypeScript/Vite production
  build passed (290 modules); Spotlight presentation, system-feed, Public Shop
  button, and full protected-button freeze audits passed; the 390x844 browser
  smoke passed eight scenarios including fresh-over-replay priority, rejected
  qualification retry, exact expiry removal, WhatsApp removal, replay
  continuity, and no double counting.
- The remaining backend policy risk is that ten abandoned issuances can
  consume all global delivery rounds without an impression. The candidate
  cutoff, pacing-conflict fallback, replay TTL, and ignored-limit defects
  listed here were repaired by the following deployment.
- Changing when the ten global rounds are consumed is a frozen policy decision
  and requires product-owner approval. That policy was deliberately not
  changed in this reliability release.

## Deployed Spotlight candidate and pacing hardening - 2026-10-18

- Canonical Public Shop selection now sends the full eligible campaign set to
  diversity, frequency, and pacing rather than cutting it to 50 candidates
  first. A regression with 51 distinct owners proves a due campaign after the
  old boundary remains selectable.
- Bounded candidate-discovery calls now honor their limit and exclude expired
  campaign, placement, and opportunity rows before applying that bound. The
  canonical path is explicitly unbounded so it cannot hide a due campaign
  behind the generic discovery limit.
- A delivery-round conflict or compare-and-swap loss for the first selected
  campaign now rolls back that attempt inside a nested transaction and tries
  the next planned candidate. A failure-injection regression proves the first
  campaign is not consumed and the second can receive the sole lease.
- Presentation replay time-to-live and the route's advertised maximum stale
  time are now the same 30-second constant.
- Verification: 222 backend tests passed across presentation, exposure,
  frequency, diversity, candidate, eligibility, pacing, delivery, transaction
  safeguard, and Public Shop contracts. The TypeScript/Vite production build
  passed (290 modules), all three focused Spotlight/Public Shop audits passed,
  the eight-scenario real-browser Spotlight smoke passed, and the full
  protected-button freeze audit passed.
- The ten-round issuance-consumption policy was not changed. Ten abandoned
  issued leases can still consume all global delivery rounds without a
  qualified impression; changing that frozen policy still requires explicit
  product-owner approval.

## Production viewer audit and expired-renewal hardening - 2026-10-18

- A read-only Render/PostgreSQL audit used only campaign, placement,
  membership, pacing, lease, and exposure identifiers. No names, phone
  numbers, emails, Spotlight messages, credentials, or secrets were queried.
- The original owner campaign `319` expired at `2026-10-18T00:17:45Z`
  exactly as shown by the UI. Campaign `321` expired at
  `2026-10-18T08:13:17Z`. Runtime selection excludes both by their
  authoritative deadlines even though their persisted lifecycle labels had
  not yet been lazily changed from `active`/`serving`.
- At `2026-10-18T13:36:06Z`, viewer `13` had a capped but replay-eligible
  route to campaign `322`, plus a live, due, non-capped route to campaign
  `323`. Campaign `323` belongs to viewer `3`, is placed in communities
  `2`, `4`, and `8`, and remains authorized until
  `2026-10-19T08:12:17Z`.
- Viewer `3` had no non-self live campaign route at that time. This is
  expected: campaign `323` is their own campaign, and owners see their own
  Spotlight through authenticated owner inspection rather than delivery
  rotation.
- The production ledger contained zero new Spotlight leases or exposures
  between the prior API deployment at `2026-10-18T10:05:49Z` and the audit
  at `2026-10-18T13:34:45Z`. Therefore the deployed account-specific
  rotation correction was not yet exercised by a real account, and a real
  owner/visitor opening remains required evidence.
- The owner subsequently uploaded campaign `324` at
  `2026-10-18T13:44:30Z`. It is active across six direct-community
  placements and is authorized until `2026-10-19T13:44:30Z`; prior owner
  campaign `319` is now persistently labelled `expired`. The owner also
  reported that live rotation appeared correct and will continue monitoring.
- Production independently proves that viewer `13` received a governed
  campaign-`323` presentation lease at `2026-10-18T13:39:23Z`, closing
  the former blank-selection gap. That lease remained `issued`, with no
  qualifying exposure recorded, so selection/rotation continuity is proven
  but qualification completion for that observation is not yet proven.
- A post-observation API health review found no Spotlight, database,
  integrity-constraint, timeout, or HTTP 5xx errors. The sampled error-level
  entries were the known trapped bcrypt-version warning, not Spotlight
  request failures.
- A separate latent expiry defect was confirmed in the disabled-by-default
  member-credit writer: it ignored an expired campaign still labelled
  `active` but did not retire it before inserting the renewal, allowing the
  one-active-owner database constraint to reject a valid renewal. The service
  now retires expired active rows inside the same savepoint as the replacement
  activation; funding or activation failure rolls the cleanup back as well.
- Verification: the focused member-credit integration suite passed `7`
  tests; the broad Spotlight/Public Shop/member-credit suite passed `229`
  tests; Python compilation and scoped diff checks passed. The ten-round
  policy, frontend UX, auth, permissions, pricing, schema, and environment
  configuration were not changed.

## Active product truth

### Spotlight

- The owner-to-community Public Shop connection is repaired and deployed.
  Ordinary owner entry keeps the exact owner inspection item first, then merges
  eligible canonical Spotlight presentations from other members in the
  viewer's communities. Explicit Owner Preview remains pinned to the owner's
  own item.
- Candidate policy still excludes self-delivery, inactive or legacy-unlinked
  placements, held or expired campaigns, exhausted or not-due campaigns, and
  frequency-capped campaigns. A raw database count is therefore not the number
  of presentations a viewer is entitled to receive.
- The deployed correction fixes the
  remaining continuity gap: qualified, still-live campaigns may return as
  short-lived, revalidated, tokenless replays after fresh delivery rounds are
  exhausted. Replay still creates no delivery round, presentation lease,
  qualifying exposure, or owner-facing impression.
- The current reliability release keeps fresh governed leases ahead of replay,
  retries rejected qualification before recording attention, expires contact
  actions on the server deadline, and prevents weighted repeats from making
  the rail appear frozen.
- Public Shop timing is now count-aware: up to 24 unique queued items retain a
  five-second dwell; larger queues shorten gradually against a two-minute cycle
  target with a two-second floor. The backend still selects one fresh relevant
  opportunity at a time and returns at most four replays, rather than dumping
  a large raw inventory into the browser.
- Spotlight behavior remains owner-approved and frozen outside these explicit
  2026-10-17 continuity/timing corrections.

### Public Shop

- Production still has the 2026-10-17 single-plus product-card contract. The
  verified local continuation keeps that open/close `+` and adds one separate
  owner-only inner media-management `+` only after a card opens.
- Product controls and Spotlight presentation share the Public Shop surface.
  Preserve exact product-block links, visitor/owner separation, and Spotlight
  owner-preview separation.

### DemandBox

- The deployed owner-approved simplicity batch gives phone members
  two front-door choices (`Post a need`, `Ask a question`), three exposed
  queue filters (`All`, `For you`, `Yours`), one `More filters` disclosure,
  one `More options` form disclosure, and one-open-at-a-time request cards.
- No DemandBox capability was deliberately removed. All seven direct queue
  routes, private One person targeting, supply matches, copy/contact,
  fulfil/cancel, paging, and one-hop expanded search remain reachable.
- Relay policy administration is hidden from ordinary members and remains
  collapsed for authorised owners/admins under `Community search settings`.
- This batch changes only the DemandBox frontend, its focused audits/smoke,
  and documentation. Marketplace, backend routes, permissions, data models,
  Dashboard, Spotlight, and Market Wisdom are untouched.
- Governed `Expand search` is deployed. It appears only on the requester's
  own community-visible open request after a successful local supply check
  finds zero plausible matches.
- Expansion reuses explicit one-hop relay consent, origin outbound policy,
  target inbound policy, legitimate bridge checks, and plausible target-supply
  checks. Candidate communities and providers remain hidden until an
  authorised bridge accepts.
- The current feature is not a public, nearby, radius-based, paid, recommended,
  guaranteed, or network-wide search.
- A future 10/20-mile paid search remains unimplemented because location and
  provider consent, pricing, payment, refund, and discovery contracts have not
  been approved.

### Trust and evidence surfaces

- Loan Suggestions copied snapshots say `Suggested supporters visible`.
- Trust Evidence Pack exports already use the DB-aware safe event serializer.
  Behavioral tests confirm omission of raw loan, community, guarantor, actor,
  subject, phone, tracking, payment, metadata, and other private identifiers.
- The institutional proof audit was corrected to recognize that real serializer
  path; backend runtime behavior did not change.
- Market Wisdom on `/app/dashboard` remains frozen.

## Latest verification

- The deployed DemandBox simplicity batch passed the full TypeScript project
  check and a direct Vite production bundle (290 modules).
- The deployed Spotlight reliability release passes the TypeScript/Vite
  production build (290 modules), audit:spotlight-presentation-contract,
  audit:spotlight-system-feed, audit:shop-gallery-button-inventory, the full
  audit:protected-button-freeze, and the eight-scenario real-browser
  smoke:spotlight-owner-visibility.
- Focused Spotlight, Public Shop, and member-credit backend verification
  passes: 229 tests,
  including atomic rollback, presentation, exposure, frequency, diversity,
  eligibility, pacing, transaction-safeguard, and Public Shop contracts.
- `smoke:demand-box-simple-phone` passes at 390x844 and 360x780, including
  compact first surface, filters, one-open request cards, essential form,
  optional controls, private-person reveal, and horizontal overflow checks.
- `audit:demand-box-front-package`, `audit:demand-box-expand-search`,
  `audit:marketplace-demand-box-lane`, targeted ESLint, and the broad
  `audit:button-stability` pass for this local batch.
- `audit:protected-button-freeze` passes in full for this deployed repair.
- Frontend production build passed with 290 modules.
- `audit:proof-surfaces`, `audit:trust-actions`,
  `audit:demand-box-front-package`, and
  `audit:demand-box-expand-search` passed.
- Focused Trust Evidence Pack and institutional surface tests: 39 passed.
- Focused opportunity-relay backend tests: 25 passed.
- Current broad phone-surface, loan-action, tap-stability, and visual-route
  coverage audits pass.
- `audit:button-stability` now recognizes the approved current action
  contracts for Community Home, entry, My GSN, Notifications, Finance,
  Companion settings, Public Shop, Shop Control, and TrustSlip Verify.

## Button-stability aggregate reconciliation - 2026-10-17

- The broad aggregate had twelve stale expectations left behind by approved
  phone simplification, disclosure, action-ID, Public Shop product-rail, and
  Shop Control component-extraction changes.
- Every affected focused contract passed before the aggregate was changed.
  Only `frontend/tools/audit-button-stability.mjs` was reconciled; no page,
  component, route, permission, state transition, or visible product behavior
  changed.
- The aggregate now protects the current stable primitives, disclosure
  controls, CTA resolution, clamped geometry, product open/share/repost rail,
  and TrustSlip evidence controls without demanding removed UI.

## Documentation maintenance - 2026-10-17

- Recovered 56 historical lines that had expanded through 13-15 repeated
  UTF-8/Windows-1252 misconversions.
- The full history fell from 54,664,765 bytes (52.13 MiB) to about 10 MB before
  archival. No historical section was deliberately deleted.
- The active handoff is now this compact index, following the repository's
  existing handoff-size rule.

## Deployed Spotlight media, delivery, and Attention truth repair - 2026-10-19

- Runtime release commit `c93c295c2e12b0ef73ca3dd23304b46fb7d186cb`
  was pushed to `codex/spotlight-rotation-continuity`, promoted unchanged to
  `main`, and deployed to both Render services. Follow-up commit
  `cba38c572fdfe33fe184d1176dc0bfb3e6255979` only aligns the older opportunity-
  metadata test fixtures with the approved media-required contract.
- Production evidence showed that campaign `326` was created without an upload
  request or usable media, consumed one qualified round, and was later
  withdrawn. Current active campaigns `324` and `325` had media at audit time;
  the old media-less row was not rewritten or deleted.
- New direct free/paid Spotlight and correction replacement now require a
  ready image or verified video before any quota, campaign, entitlement, or
  paid-credit mutation. Managed image uploads are decoded and checked against
  their extension before persistence. Invalid/inactive shops or communities,
  unsupported direct scopes, and conflicting paid repost campaigns fail before
  mutation.
- Owner publishers retain their draft until the authoritative Spotlight status
  endpoint confirms the saved item, serving state, and media. Shop Control now
  reads that authoritative status instead of inferring current state from the
  latest twenty broadcasts. Media-preparation errors remain inline, and a
  successful retry clears stale publish failure text.
- Public Shop no longer treats an auth/network failure as an authoritative
  empty Spotlight feed. It retains only a still-current canonical item, shows a
  retry explanation, and retries. A presentation is qualified and counted only
  after the shared media frame reports that the image or video rendered; blank
  or terminally failed media remains uncounted. Stale or inactive reservation
  candidates are skipped so another valid candidate can be selected.
- The reported red Trust warning was a separate semantic defect. Starter Open
  Trust `D` with zero adverse evidence and thin-network CCI `D/E` are now
  neutral. Broadcast-created, product-created, and demand-posted notices are
  informational; generic unread volume and elapsed time alone cannot claim
  repeated evidence harm. Genuine approval, missed-focus, default, volatility,
  or adverse-evidence work remains actionable. Frozen Dashboard Market Wisdom
  presentation was not changed.
- Frozen delivery economics remain unchanged: ten global qualifying showings,
  two per viewer, the existing spacing window, self-delivery exclusion, and the
  current paid/free ordering are preserved.
- Verification: the backend Spotlight agent suite passed 156 relevant tests;
  an independent combined root run passed 109 focused backend tests (104 in the
  sandbox plus five temporary-directory tests outside it); focused Trust tests
  passed 6; Python compilation passed; Dashboard semantic/audit checks passed;
  Spotlight control, presentation, system-feed, and media-quality audits passed;
  the ten-scenario real-browser Spotlight smoke passed; and the frontend
  production build passed with 291 modules. GitHub's corrected full backend
  workflow passed `1538` tests with `16` skipped.
- GitHub Actions `Trigger Render Deploy` run `39247129815` completed
  successfully. Exact frontend deploy `dep-dbb06fgjgiss739pcfvg` and exact API
  deploy `dep-dbb07r67bikc73b84c5g` reached `live`; the public frontend marker
  and live API identity/public-verification contracts passed. The earlier
  backend workflow failure was only eight stale text-only test fixtures; no
  production code was relaxed, and the one-file correction rerun passed.
- Residual truth: remote HTTP image URLs are not fetched server-side because an
  unrestricted fetch would introduce SSRF risk; legacy product media inherited
  by Network Repost is not newly backfilled; mixed-community policy remains
  all-or-nothing; old media-less database history remains historical; and an
  authenticated owner/visitor production-phone replay is still required to
  prove the repaired Spotlight behavior against real member traffic.

## Live Spotlight visibility and invalid-slot repair - 2026-10-19

- Production inspection separated the two reported cases. Shop 5 / ?My family
  my pride Marketplace? had campaign 326, created at 09:40 UTC without saved
  image or video, withdrawn at 10:40 UTC, and then incorrectly counted against
  the owner?s later valid retry. Shop 4?s campaign 324 did contain video and
  received two qualifying impressions from other members, but its authorized
  24-hour window ended at 13:44 UTC; it was therefore no longer displayable.
- At 14:27 UTC there were no eligible placement rows in community 4 (?My family
  my pride?). The only globally eligible campaign was the ?Shoes? Spotlight in
  communities 6 and 8. This matched the report that one other media item was
  visible. Owners remain deliberately excluded from their own public delivery
  allocation; owner confirmation must use the authoritative Shop Control
  inspection/preview while another member account tests public delivery.
- Free daily quota counting now counts distinct publication/campaign runs
  rather than per-community placement rows and ignores legacy rows that contain
  neither an image nor a video. Current publish writes already reject such
  media-less rows. A valid Spotlight that is voluntarily withdrawn still
  consumes the daily free slot; the no-restoration policy was not weakened.
- The inaccurate error copy now says that the free Spotlight ?has already been
  used,? rather than claiming a withdrawn/expired Spotlight ?is already
  active.?
- Verification passed: all 72 Marketplace Public Shop tests, both Spotlight
  quota/system-feed audits, and the 291-module frontend production build.
  GitHub Backend Tests run 39271075963 passed on exact commit
  d0a4f8dcff561950c64e7a7488b36f6ea699c961.
- Render workflow 39271973173 explicitly deployed the API. Frontend deploy
  dep-dbb2qj9124ks73estocg and API deploy dep-dbb2rf4s728c73a7b2jg are live on
  exact commit d0a4f8dc; the post-restart API health check returned HTTP 200
  with dev_mode false.
- The historical campaign 326 row was not rewritten or deleted. After this
  deployment, that owner may select the verified video again and publish; the
  invalid media-less row no longer blocks today?s free run.

## Spotlight expired-session truth repair - 2026-10-19

- Production logs proved that the reported "could not connect this spotlight
  to your shop" incident was not a media, community-link, or broadcast-write
  failure. The affected phone received 401 Unauthorized twice from
  POST /marketplace/shops; no later broadcast publication request occurred.
  Other authenticated Spotlight/shop requests continued returning 200.
- Shop Control had already captured the real authentication error, but the
  publish caller overwrote it with a false generic shop-linkage message. The
  same overwrite could also turn a legitimate submitted_for_review result
  into an error.
- The forward repair preserves the exact shop-preparation result. A 401 now
  explains that sign-in expired, records the existing Spotlight recovery
  target, clears only the stale access token, and opens the forced sign-in
  flow. Sign-in explains that the phone media must be selected again because a
  browser cannot retain a local file across reauthentication.
- No backend authentication, shop/community contract, campaign schema,
  delivery economics, or frozen Dashboard Market Wisdom surface changed.
  Rolling back the visibility repair remains unsafe because it would restore
  off-screen presentation lease consumption without correcting expired
  sessions.
- Verification passed: audit:spotlight-controls,
  audit:spotlight-presentation-contract, targeted ESLint for the three
  changed frontend files, and the 291-module frontend production build.
- Release commit 21cd7ffc5a2c1cb663519f6557196b7fb41d1d9f was pushed to
  codex/spotlight-rotation-continuity and promoted unchanged to main. GitHub
  Render workflow 39297920335 completed successfully. Exact frontend deploy
  dep-dbb5i5d3t7ss73fef8dg reached live, and final frontend sign-in plus API
  health requests both returned HTTP 200.
- Residual truth: the separate complaint that Family Pride did not see another
  member's already-published Spotlight is not proven solved by this session
  repair. Production showed eligible campaigns and successful public
  opportunity requests, but the authenticated response payload was not
  captured. That replay/delivery path still requires a distinct eligible
  member phone test and request/qualification evidence.

## System-level Spotlight visibility continuity - 2026-10-19

- Status: implemented and verified locally on
  `codex/spotlight-rotation-continuity`; not pushed or deployed at the time of
  this note.
- Production read-only evidence identified the remaining system defect. A
  viewer could have active, route-eligible campaigns in shared communities yet
  receive an empty or incomplete rail because persistent pacing and that
  viewer's counted frequency cap were also being used as visibility filters.
  This explained the asymmetric report where one member could see Family Pride
  while Family Pride could not see the other member, and why some campaigns
  flashed once and then disappeared.
- The canonical Public Shop endpoint now separates counted delivery from live
  visibility. Fresh signed presentations and qualified same-viewer replays
  retain their existing accounting rules. Any remaining bounded response slots
  may contain short-lived, tokenless canonical visibility rows for otherwise
  eligible active campaigns. Those rows revalidate community route and active
  membership, self-exclusion, availability, lifecycle, placement, and content
  version, and they create no round, lease, exposure, or Marketplace attention
  event.
- Visibility discovery is deliberately memory-bounded: it scans no more than
  64 campaign identifiers at a time and rotates both the scan window and the
  bounded result window. This avoids turning continuity into another Render
  memory-pressure path while preventing a larger inventory from being
  permanently hidden.
- Public Shop no longer converts a canonical API/contract failure into a
  successful empty result. It preserves the last still-current row, shows an
  honest refresh explanation, and makes only three scheduled retries after the
  failed request. A genuine successful empty response retains the ordinary
  30-second empty cooldown.
- Frozen economics are unchanged: ten global counted qualifying showings, two
  counted showings per viewer, persistent spacing, self-delivery exclusion,
  lifecycle/media checks, paid/free ordering, and Public-Shop-only live
  presentation remain intact. The new visibility rows do not restore legacy
  fallback or permit cross-silo discovery.
- Verification passed: 238 distinct backend tests across presentation,
  pacing, frequency, candidate, eligibility, diversity, exposure, delivery,
  transaction, lifecycle, and Public Shop contracts; the focused 17-test
  presentation suite after the bounded-scan review; Python compilation; the
  291-module production frontend build; targeted ESLint; Spotlight controls,
  quota, system-feed, and presentation audits; the complete protected-button
  freeze audit; and the 12-scenario real-browser phone smoke. The added 503
  scenario proved four failed refresh requests leave the last valid Spotlight
  visible, stop retrying at the bound, and keep qualification/impression counts
  at exactly one.
- Remaining production truth: local and synthetic verification cannot prove
  the real Family Pride handset result. After deployment, test two distinct
  eligible member accounts in both directions and confirm the live endpoint
  returns all currently eligible campaign ids as fresh, replay, or non-counting
  visibility rows before declaring the pilot incident closed.

## Join Requests timeout repair - 2026-10-21

- A phone screenshot at 10:55 BST showed the authenticated Join Requests page
  aborting with the shared 30-second server-timeout message and all summary
  counts left at zero. Render logs confirmed that production accepted
  GET /clans/8/join-requests at 09:52:29 UTC but never logged its completion.
- Read-only production evidence isolated the multiplier: community 8 had 11
  historical join requests, 11 active memberships, and 7 pending-account
  memberships. Six of those pending accounts used the legacy hashed temporary
  password marker. List serialization recomputed reviewer eligibility for
  every request, repeatedly running the deliberately expensive legacy hash
  check. Community 13 showed the same smaller pattern and took 8-11 seconds.
- The backend now computes active membership count and reviewer eligibility
  once per community response and fetches all join-request votes in one query.
  Per-request admission mode, thresholds, counts, eligible reviewers, QR
  guardrails, permissions, and response shape remain unchanged. The frozen
  Join Requests phone layout and all frontend code were untouched.
- The reported community now performs about 7 expensive eligibility checks
  instead of about 77. A regression test requires the list endpoint to call
  reviewer enumeration once even when multiple requests are returned.
- Verification passed: all 80 join-request backend tests, Python compilation,
  scoped diff checks, and GitHub Backend Tests run 39582089963 on exact commit
  ed46fb8da04e0b3f4c26f697373c68f270489f12.
- Commit ed46fb8da04e0b3f4c26f697373c68f270489f12 was pushed to
  codex/spotlight-rotation-continuity and promoted unchanged to main. Corrected
  Render workflow run 39582356642 was dispatched with deploy_api=true and
  completed successfully. Exact API deploy dep-dbc8vcrrjlhs73b7nbcg reached
  live, and the public health check returned HTTP 200 with dev_mode false.
- Remaining production truth: the exact live code and health are verified, but
  no production credential was used to replay the private clan 8 endpoint.
  The affected member should tap Refresh once on Join Requests. Confirm the
  request card and non-zero summary appear, then inspect the new production
  request completion time before calling the handset incident fully closed.

## Join Requests current admin-authority alignment - 2026-10-21

- Production read-only evidence confirmed a real rule/action contradiction for
  clan 8 request 20. The request was created at 09:51 UTC from invite 173,
  whose snapshot was community_vote with voting_admin_override=false. The
  community setting was changed to community_vote with
  voting_admin_override=true at 10:16 UTC, then the handset sent POST
  /clans/8/join-requests/20/vote. That ordinary vote correctly left the request
  pending at one of four; no /admin-approve request reached the API.
- The page had mixed the current community setting with the request snapshot:
  it advertised the admin option globally while its first Approve button still
  recorded an ordinary vote. The backend admin endpoint also rejected the
  newly enabled current authority for an already-pending request.
- The backend now preserves the invite snapshot as audit history while also
  resolving current admin authority for pending requests. List items expose
  admin_approval_available, admin_approval_basis, and the viewer-specific
  reviewer_can_admin_approve flag. Admin approval records whether authority
  came from the request, its invite snapshot, the legacy rule, or the current
  community setting.
- The frozen Join Requests page now uses each request's effective authority.
  Its progress copy says an authorised admin can approve immediately without
  waiting for the remaining votes, and the primary button says Approve now as
  admin and calls /admin-approve. The duplicate fourth admin button was
  removed, leaving the existing compact three-action layout.
- Policy documentation now states the deliberate governance rule: current
  admin authority may finish an already-pending request without rewriting the
  original invite snapshot. A regression test covers request creation with the
  override off, enabling it afterward, per-item capability output, and
  immediate admin approval.
- Verification passed: all 81 join-request backend tests, the 291-module
  production frontend build, the frozen Community Join Requests layout audit,
  and scoped diff checks.
- Remaining production truth: request 20 is still pending and no production
  data was mutated during diagnosis. After this fix is deployed, the admin
  must refresh Join Requests and tap Approve now as admin. Only the resulting
  approved response and activation handoff will close the reported incident.

## Demand notification meaning and exact-request repair - 2026-10-22

- A pilot phone screenshot showed the Dashboard Attention Guide saying `A
  request still needs your answer` and `delay can change how people read your
  follow-through`, then opening the general DemandBox queue. The visible item
  was a community request such as `Dairy juice`; it was not Shop Diary work.
- Root cause was semantic, not visual. `demand_new` was broadcast to every
  eligible community member and treated as personal actionable work. A second
  synthetic Dashboard rule also promoted any high-urgency community demand to
  a personal Attention Guide obligation. Neither condition proved that the
  member had been asked or had promised to answer.
- General `demand_new` and requester-side `demand_posted` notices are now
  informational. Community-wide urgent demand remains visible as DemandBox
  context but cannot auto-open the personal Attention Guide. Only
  `demand_tagged` may become personal demand attention.
- New DemandBox notification links carry the exact `demand_id`. The existing
  DemandBox direct-link contract opens that one request card. Dashboard also
  recovers an exact request for historic tagged notices by matching the saved
  request title when the old URL lacks an id.
- A tagged popup now names the exact request when available, says that the
  member is not committed until they choose to answer, and labels the action
  `Open exact request`. Opening it marks the originating notification read;
  read, closed, missing, or expired tagged requests no longer count as live
  attention work.
- Shop Diary and the frozen Dashboard Market Wisdom presentation were not
  changed. DemandBox remains the request-lifecycle owner; Shop Diary remains
  the separate shop-owned activity-history surface.
- Verification passed: 22 focused Marketplace Request/Attention Spine tests,
  11 Notification Route/Web Push tests, Python compilation, targeted ESLint,
  Dashboard attention semantics, Dashboard action audit, DemandBox front
  package audit, Notifications inventory audit, the complete protected-button
  freeze audit, the 291-module frontend production build, and the DemandBox
  real-browser phone smoke at 390x844 and 360x780.
- One stale Notifications audit initially rejected the already-approved fresh
  bounded call `getMyNotifications(20, false, { fresh: true })`. Its assertion
  was reconciled to require that exact fresh 20-row contract; no Notifications
  page behavior changed.
- Remaining production truth: synthetic/local verification cannot prove the
  affected handset has refreshed its cached frontend or that the exact live
  Dairy-juice request is still open. After deployment, reload Dashboard: a
  general community request must not open Attention Guide; a newly tagged test
  request must show its title, open only its card, and stay retired afterward.

## API memory investigation and local containment patch - 2026-10-23

- Render confirmed two 512 MiB OOM kills on 19 October at 12:46:44 and
  14:52:53 UTC. The second killed an old draining instance during a rollout;
  sampled memory did not capture either fatal transient. No later OOM event was
  returned through 23 October after the one-thread FFmpeg containment commit.
- Long-lived instances still rose from about 265-276 MiB after startup to
  roughly 378-383 MiB. That proves limited headroom, but current metrics cannot
  distinguish a Python leak from native caches or allocator high-water memory.
- Retention did not cause the incidents: no retention log was found and all 342
  campaigns remain uncompacted. The live env value cannot be read directly, so
  the local Blueprint is now fail-safe disabled pending explicit approval for
  the first 25-campaign production batch.
- Local review patch removes expired keys from three unbounded rate-limit maps,
  scans 12 media-reference columns once per bounded deletion batch, delays
  future retention startup by five minutes, defaults retention/retry work to
  25 rows, and adds privacy-safe process/container/child RSS plus concurrency
  and background duration/row-count telemetry.
- Fifty media cleanup tasks improved from 651 SQL statements / 0.607 seconds to
  14 statements / 0.147 seconds. After 50,000 keys expired, the three retained
  maps fell from 50,001 entries each to one; current traced heaps were 1.8,
  2.5, and 2.5 MiB instead of 40.9, 44.3, and 11.3 MiB.
- A realistic local batch of 25 campaigns, 100 placements, 50 content versions,
  and 50 media candidates completed in 1.186 seconds with an 8.66 MiB traced
  Python-heap peak. Repeated health requests stabilized after 2,000 sequential
  and another 500 at concurrency 20.
- Verification passed: 26 focused cleanup, retention, rate-limit, upload, and
  real FFmpeg tests; 88 affected-route limiter tests; one additional real
  FFmpeg test with instrumentation enabled; Python compilation; and scoped diff
  checks. The first sandboxed
  video runs produced only pytest temporary-directory permission errors and
  were rerun successfully with an approved local temp path.
- Full evidence, ranked causes, exact file impact, rollback, and decision gates
  are in `docs/GSN_API_MEMORY_INVESTIGATION_2026-10-23.md`.
- Owner approved the controlled rollout. Commit
  `ac3844190d0ce403e0b72770bcf8aa023a24c274` was pushed to the working branch
  and `main`, Backend Tests passed, and `gmfn-api` Render deploy
  `dep-dbdouipsrm7s73cfq480` became live at 16:49:48 UTC. `/health` returned
  HTTP 200 and the protected GSN publisher API returned 401 without a token.
- Live startup telemetry reported 232.5 MiB process RSS / 256.0 MiB container
  memory against 512 MiB, Spotlight retention disabled, batch size 25, and no
  child processes. It also exposed production reconciliation as enabled even
  though `render.yaml` says `0`; the first run processed zero communities in
  485 ms. Disabling reconciliation and running the first Spotlight retention
  batch both still require separate owner approval.

## Compact Bank Console and executable next action - 2026-10-26

- `/app/command-center/bank-console` now opens with one deep-navy `What needs
  attention now` card, the selected community, four concise record counts, one
  evidence-led primary action, and one Refresh action.
- Manual intake, recent/unmatched/credit record lists, and expected-payment
  proof material now start closed behind `Record a missing bank event`, `Review
  bank records`, and `Expected payments and proof`. The previous exposed
  explanation blocks, duplicate statistic grid, and Today/Tomorrow cards were
  removed.
- The primary action now prioritises eligible submitted Community Domain proof,
  then unmatched bank events. `Review proof` reveals the existing protected
  proof controls. `Match records` is now a real button that calls the existing
  reconciliation handler instead of linking back to the same Bank Console
  route. Community selection and calm-state Loan Support handoffs keep their
  existing shared routes.
- No bank API payload, matching algorithm, expected-payment permission,
  Community Domain proof scope, stale-context guard, copied evidence paper,
  auth rule, or backend behavior changed. Reconciliation remains matching and
  review evidence, not settlement or proof that money moved.
- The compact Command Centre money row also restores the previously omitted
  `Support committed` figure; its trust audit now checks the compact wording.
- Verification passed: production frontend build, finance-action audit,
  trust-action audit, institutional evidence-surface audit, button-stability
  audit, admin route-guard audit, global action-debug-id audit, global
  raw-action audit, phone-surface simplicity audit, and mobile visual route
  coverage audit.
- A focused 390x844 Chromium check confirmed no horizontal overflow, the
  primary action in the first viewport, all three detail areas closed by
  default, proof review revealing only the expected-payment area, and preserved
  approve/reject actions. A second check confirmed `Match records` is a button,
  calls `/bank/reconcile` once, and does not navigate away.
- The broad Community Domain product-contract audit completed but remains red
  on two unrelated pre-existing policy assertions in backend Marketplace shop
  writes and Shop Assets policy guidance. It reported no Bank Console
  contract failure; those unrelated files were not changed in this batch.
- This batch is local only. It has not been pushed or deployed, as instructed.

## Compact Trust Command Centre - 2026-10-26

- `/app/command-center` now opens with the existing operator identity, one
  always-visible `What needs attention now` recommendation, its single primary
  action, and three compact live rows for system/readiness, trust/identity, and
  money/support.
- Every existing authorised Command Centre route remains available inside one
  closed `See all command tools` disclosure. Readiness worksheet/check/evidence
  material remains inside `Readiness and validation`; deeper summaries,
  operator work-path guidance, member/admin layer guidance, and the public GSN
  site action remain inside `More operator details`.
- The exposed command-rule card, duplicate `Where next` route list, and separate
  work-path/layer sections were removed. No API call, recommendation priority,
  route destination, authentication rule, role guard, backend behavior, or
  Dashboard Market Wisdom surface changed.
- The revised three-disclosure layout uses local UI state key
  `gmfn.commandCenter.sections.v3`, so existing browsers receive the new closed
  defaults instead of inheriting stale open state from the longer layout.
- Verification passed: production frontend build, admin/operations action
  audit, admin route-guard audit, button-stability audit, global action-debug-id
  audit, global raw-action audit, phone-surface simplicity audit, and mobile
  visual route-coverage audit. A focused 390x844 Chromium check confirmed no
  horizontal overflow, the required recommendation/tools/readiness/details
  order, three live signal rows, all three disclosures closed by default, the
  primary recommendation action inside the first viewport, and 11 authorised
  tool links after opening the tool disclosure.
- This batch is committed locally only. It has not been pushed or deployed, as
  instructed.

## Compact Cover About GSN & I guide - 2026-10-26

- The public `/guide` destination opened by Cover's `About GSN & I` action is
  now a compact pre-auth introduction: one Back control, a short outcome-led
  hero, three cards (`Buy and sell`, `Grow your shop`, and

  `Keep community trust visible`), one closed full-capability disclosure, and
  one bottom Continue action.
- The former featured-capability carousel, Previous/Next controls, technical
  category/tone chips, duplicate top Continue action, and conditional Collapse
  action were removed. The existing return-route state, stable Back/full-list/
  Continue action identities, iPhone home-screen guidance, and all 12 shared
  capabilities remain intact.
- No backend, authentication, route, shared capability registry, or signed-in
  My GSN behavior changed. The Cover button and its `/guide` route remain
  unchanged, and the public guide still has no bottom navigation.
- Verification passed: production frontend build, capability-mirror audit,
  entry/auth audit, entry-flow polish audit, entry copy/response audit, GSN
  visible-language audit, phone-surface simplicity audit, mobile visual route
  coverage audit, protected button sub-audits, button-stability audit, global
  action-debug-id audit, and raw-action audit.
- A 390x844 local Chromium check confirmed three outcome cards, a closed
  disclosure on first load, 12 cards after opening it, and no bottom nav. The
  full protected-button umbrella audit did not finish in the Windows sandbox:
  its three unrelated Vite visual harnesses first hit `spawn EPERM`, then the
  escalated rerun exceeded the 120-second command limit. Their surrounding
  contract checks passed, and the production build completed successfully.
- This batch is local only. It has not been pushed or deployed, as instructed.

## Commerce-first public guide and shared video sound editor - 2026-10-25

- The public `/guide` surface now leads with `Buy. Sell. Grow through trusted
  communities.` and presents buy/sell, promotion/discovery, and community
  organisation in that order. The complete governance, identity, finance,
  support, and continuity capability set remains available behind the same
  focused capability controls; no capability was deleted.
- One reusable `VideoSoundEditor` now serves Command Centre house campaigns,
  Community Notice video attachments, Shop items, Shop Control Spotlight,
  Subscription Spotlight, and Vault block videos. It supports a selected audio
  file or a microphone recording capped at ten seconds, audio preview,
  mix/replace choice, remove/reset, and explicit rights confirmation.
- No music catalogue was added. Popular/commercial music remains outside scope
  until licensing and rights management exist.
- The existing authenticated `/marketplace/media/video` route now accepts a
  bounded sound file only with `mix` or `replace` and a positive rights
  confirmation. FFmpeg performs the audio operation, loudness normalises the
  result, and rejects the operation unless the prepared MP4 is confirmed to
  contain audio. Existing video preparation and Natural Finish remain the
  single processing path.
- Verification passed: 21 focused backend media tests, the production
  frontend build, the media-quality audit, and the capability-mirror audit.
- Application commit `d6f11bcd32434c68f9805cb470efe08829225a2b`
  was pushed to the working branch and `main`. GitHub Actions run
  `40217206202` completed successfully for that exact revision. Render
  frontend deploy `dep-dbf3rrjsp5es73cgsm7g` and API deploy
  `dep-dbf3si8n74is73bevfm0` are live at the same revision. The public API
  health check returned HTTP 200, the live route bundles contained the new
  commerce and sound controls, and the post-start API error log was empty.

## Community advertising share and Clear Finish foundation - 2026-10-25

- GSN house advertising now has a separate accounting lifecycle rather than
  reusing the loan revenue-allocation model: campaign settlement draft,
  expected advertiser payment, reconciled receipt, finalized Spotlight
  delivery evidence, per-community earnings, beneficiary mandate, payout
  preparation, and externally completed payout recording.
- The default community pool is 500 basis points (5%) of distributable net
  advertising revenue. Distributable net deducts only tax, refunds,
  chargebacks, payment-processing fees, and campaign-specific delivery costs;
  general salaries, rent, and unrelated GSN overhead are explicitly excluded.
  The pool is split once across eligible paid communities in proportion to
  qualifying impressions, with exact integer-cent largest-remainder rounding.
- Paid-community eligibility is checked at each impression timestamp against
  the existing active `community_domain` entitlement. A later payment does not
  retroactively make earlier impressions eligible. Free communities retain
  delivery evidence but receive no allocation from this paid-community pool.
- Founder, operator, advertiser payer, and payout beneficiary remain separate
  authorities. A community owner/admin appoints a beneficiary; the beneficiary
  must accept using their own saved payout destination. This grants payout
  authority only and never grants ownership, operation, payer, or advertising-
  consent rights.
- Earnings accrue even when no beneficiary is ready. Payout preparation is
  blocked until the destination belongs to the accepted beneficiary, has
  phone-verified non-placeholder bank details, and uses the same currency as
  the earnings. Preparation snapshots the destination and creates an
  instruction only. GSN does not claim provider execution or bank-account
  ownership verification; a platform admin may record a payout as paid only
  after an external transfer and real transaction reference exist.
- Advertiser payment uses the existing expected-payment and bank-reconciliation
  spine. Advertising settlement confirmation additionally requires a fully
  paid expected balance and the matching canonical incoming bank event.
- The current activation knobs are
  `GSN_ADVERTISING_COMMUNITY_SHARE_BPS` (defaults to `500`),
  `GSN_ADVERTISING_SETTLEMENT_CLAN_ID`, the existing country settlement-bank
  configuration, and the existing `GSN_PAYMENT_OPERATIONS_ENABLED` safety
  gate. No real payment or payout was initiated in this work.
- Remaining truth: the complete accounting/admin API is connected, but there
  is no automatic payout-provider execution and no new revenue-share UI yet.
  Operations can use the authenticated API after the settlement community ID
  and bank configuration are approved. Currency conversion, tax/legal policy,
  payout thresholds, reversal recovery, and a provider-verified payout rail
  remain later controlled work; they are not disguised as a missing number.
- All current product-screen image uploads now use the authenticated image
  route. The dormant/legacy direct R2 presign remains explicitly outside the
  verified contract until a post-upload inspection worker exists. `GSN Clear
  Finish` corrects orientation, never upscales, caps images at 1920px/4 MB,
  preserves transparency, strips metadata, and applies only conservative
  non-generative tonal/colour/sharpness preparation.
- Every verified video now also receives conservative Clear Finish before its
  bounded MP4 is published. The existing optional branded `GSN Natural
  Finish`, sound editor, duration, size, Spotlight serving, rotation, pacing,
  expiry, payment, and entitlement behavior remain unchanged.
- Verification passed: 83 focused accounting/bank/payment/Spotlight/media
  integration tests, a final 38-test real-media/accounting regression run, the
  media-quality contract audit, Python compilation, the 293-module frontend
  production build, scoped diff checks, and a fresh Alembic upgrade -> previous
  revision -> head rehearsal ending at `20261025_ad_share`.
- This batch is local only. It has not been pushed or deployed because the
  repository freeze still requires an explicit owner batch-ready instruction.

## Active-session continuity and startup read cleanup - 2026-10-26

- A local browser trace confirmed why users can experience GSN as turning off
  during a deployment: the service worker used `skipWaiting()` and
  `clients.claim()`, while `pwaInstall.ts` responded to `controllerchange` by
  immediately reloading every active non-iPhone page. The same module also
  automatically reloaded an installed non-iPhone shell when it detected a new
  asset signature.
- Both automatic reload paths are removed. An open browser session now keeps
  running its current shell while the new worker activates in the background;
  the network-first navigation strategy serves the current shell on the next
  full navigation or reopen. The existing explicit iPhone `Update now?`
  confirmation remains unchanged, including its busy/file-selection guards.
- Dashboard startup no longer forces fresh reads on its first render. The
  15-second active polling, focus, and visibility refresh paths still request
  fresh server data, while the initial render shares the existing 15-second
  startup cache. Companion notification polling now applies its interval guard
  to focus/visibility bursts as well as timer polling.
- TrustSlip and unread-notification-count reads now use the shared startup
  cache. A successful notification `mark read` invalidates both the notice-list
  and unread-count caches, and explicit badge refreshes after user actions still
  bypass the cache. Changing the access token invalidates every authenticated
  startup-section cache and resets badge throttling, so a rapid account switch
  cannot reuse another account's cached response. Dashboard uses the same
  20-item notice query as guidance so those consumers coalesce.
- Measured warm Dashboard requests changed from five Marketplace reads, ten
  notification reads, two TrustSlip reads, and four unread-count reads to three
  intentional Marketplace query shapes, three total notification reads, one
  TrustSlip read, and one unread-count read. Each remaining exact request ran
  once. The Marketplace ceiling is now three because the July audit predates
  the September feature that separately includes the member's own DemandBox
  rows; the audit documents all three query shapes rather than calling them a
  duplicate.
- The Community Home first-paint audit now checks the selected community name,
  which is the approved phone identity, instead of requiring the hidden
  desktop-only `Community Home` label. Selector and required-text waits now run
  concurrently under one unchanged deadline instead of accidentally adding two
  separate seven-second waits.
- Verification passed: link contracts, PWA boot recovery, active-feed
  freshness, the complete protected-button/frozen-surface audit suite, scoped
  diff checks, and the 295-module production build.
- Remaining truth: the standalone cold-Vite timing audits are not green.
  Community Home rendered its usable identity at about 8.3 seconds against a
  7-second cold-development ceiling while its deliberately delayed domain read
  remained non-blocking. The latest Dashboard startup run met every request
  ceiling but measured 6.77 seconds for shell, 7.57 seconds for Dashboard, and
  11.52 seconds for the simulated 6.5-second auth retry against 6.5, 7.5, and
  9-second limits. These results vary materially because Vite cold-compiles
  large route modules; the thresholds were not relaxed to manufacture a pass.
  The Web Push readiness guard now protects that same intentional browser
  display contract instead of incorrectly requiring standalone mode. The
  notice-board phone-notification, link-contract, Web Push readiness, and PWA
  boot-recovery audits pass together.
- This batch is local only. It has not been pushed, promoted to `main`, sent to
  Render, or deployed because the owner explicitly requested milestone-based
  releases while pilot users are active.

## Production-build startup evidence - 2026-10-26

- The existing startup and app-tab first-paint audits used Vite's development
  server. Their cold runs therefore included on-demand TypeScript/JSX
  transformation and were not a reliable measurement of the files served to
  pilot users by Render. The development checks and their thresholds remain
  unchanged because they still protect request counts and non-blocking route
  behavior.
- Both audits now accept `--production-build`, backed by Vite preview of the
  already-built `dist` directory. Named package scripts make the production
  checks repeatable: `audit:startup-timing:production` and
  `audit:app-tab-first-paint:production`. They fail clearly if no production
  build exists and retain the same API mocks, artificial delays, selectors,
  and time ceilings as their development counterparts.
- The production startup audit passed: Dashboard shell 1.264 seconds,
  Dashboard content 1.371 seconds, and the deliberately slow 6.5-second auth
  retry 7.061 seconds. Every exact startup request still ran once and all
  request ceilings passed.
- The production first-paint audit passed all six authenticated surfaces while
  selected secondary calls were delayed by 21 seconds: Community Home 1.265
  seconds, Marketplace 1.225 seconds, Profile 1.756 seconds, My GSN 1.086
  seconds, Trust Passport 1.173 seconds, and TrustSlip Setup 1.140 seconds.
  Both settled My GSN/Profile navigation checks also passed.
- Conclusion: the remaining cold-Vite failures are development-tooling cost,
  not evidence of a production route bottleneck. No runtime component, route
  preload order, or frozen Market Wisdom behavior was changed to chase that
  false signal.
- This follow-up remains local only. Nothing was pushed, promoted, sent to
  Render, or deployed.

## Laptop GSN-ID sign-in lookalike recovery - 2026-10-26

- Pilot screenshots showed a generated member GSN ID copied on a laptop with
  `O` in place of `0` and `I` in place of `1`. The existing sign-in lookup was
  case- and prefix-tolerant but required every suffix character to match, so
  that visually plausible transcription could not find the active account.
- Generated member IDs use an eight-character hexadecimal suffix. The login
  identity lookup now tries all existing exact email, GSN-ID, and phone
  candidates first. Only when none exists, and only for a recognized member-ID
  prefix with exactly eight suffix characters, it may correct impossible
  generated-suffix lookalikes `O` to `0` and `I`/`L` to `1`.
- Exact lookup remains authoritative. A real legacy ID containing those letters
  wins before any generated-ID fallback, and the password for a different
  canonical-looking account cannot be used through that exact legacy ID. The
  password is never corrected or relaxed.
- The fallback is confined to sign-in. Email, phone, arbitrary/long legacy
  IDs, activation, and password-recovery claims keep their existing behavior.
- Sign-in's empty-field instruction now correctly asks for phone, email, or
  GSN ID rather than email alone. The failed-login message is shorter and gives
  one direct first step plus the activation path for a genuine first sign-in.
- Verification passed: both focused lookalike/exact-precedence tests, all 45
  backend entry/authentication tests, the frontend entry-copy audit, and the
  frontend entry/auth contract audit, the 295-module production build, and the
  complete protected-button/frozen-surface audit suite.
- This sign-in fix remains local only. Nothing was pushed, promoted, sent to
  Render, or deployed.

## Community ID mistaken for sign-in password - 2026-10-26

- A second review of the same laptop screenshot showed the member's Community
  ID in the password field. The earlier GSN-ID character correction was valid
  but was not, by itself, a complete explanation of that failed attempt.
- `/login` now recognizes `GMFN-C-...` and `GSN-C-...` values before making an
  authentication request. In the identity field it explains that a Community
  ID is not a member identity. In the password field it explains that a
  Community ID is not a password, clears the mistaken value, and points a
  member without a password to Help -> Activate membership.
- No new panel, button, or always-visible helper was added to the already busy
  entry surface. Valid phone, email, member GSN ID, and password submissions
  keep the existing path. The API and password rules are unchanged.
- A repeatable production-build browser check is available as
  `smoke:login-community-id-guard`. It fills both screenshot-shaped mistakes,
  checks the exact human correction, confirms the password field is cleared,
  and proves that neither mistake reaches `/auth/login`.
- Verification passed: entry-copy, entry/auth, and button-stability audits;
  the 295-module production build; the production-browser login guard smoke;
  and the complete protected-button/frozen-surface audit suite.
- This follow-up remains local only. Nothing was pushed, promoted, sent to
  Render, or deployed.

## Audit contract cleanup milestone deployment - 2026-10-26

- Four audit-contract cleanup commits were promoted from
  `codex/spotlight-rotation-continuity` to `main`, ending at application commit
  `0bea2a0d0b857a5bf11e61bf1b727a1076790fc3`. They align Marketplace trust
  guidance, Web Push manifest expectations, Companion notification caching,
  Identity Integrity, and TrustSlip boundary guards with the already-approved
  runtime behavior. No application runtime source, backend route, schema, or
  user-facing surface changed in this milestone.
- Verification passed before publication: Marketplace trust guidance, Web
  Push readiness, notice-board phone notifications, PWA boot recovery, Trust
  actions, active-feed freshness, Identity Integrity front package, Trust
  Passport / TrustSlip boundary, startup-root boundary, and the complete
  protected-button/frozen-surface suite.
- GitHub Actions `Trigger Render Deploy` run `40384861953` checked out the exact
  application commit, accepted the frontend deploy hook, and monitored Render
  deploy `dep-dbfqcvnavr4c73fl5c10` to `live`. The workflow then confirmed the
  deployed asset marker at `https://gmfn-frontend.onrender.com`.
- An independent no-cache request to `/cover?deploy_check=0bea2a0d` returned
  HTTP 200 and the GSN HTML title. The workflow correctly reported
  `Backend deploy needed: false`; `gmfn-api` was not redeployed.
- This handoff evidence is published separately with `[skip render]` so
  recording the completed deployment does not trigger another pilot-facing
  restart.

## Public Shop restored as the primary Shop destination - 2026-10-28

- The owner explicitly reversed the 2026-10-27 decision that made Shop Control
  the first mobile Shop destination. The five-anchor order remains `Shop ->
  Community Home -> Marketplace -> Dashboard -> Profile`, but `Shop` now opens
  the signed-in member's canonical `/shop/{GSN_ID}` Public Shop.
- Normal authenticated entry now uses the internal `/app/shop/me` resolver and
  then leaves the app shell for that same member-scoped Public Shop. Dashboard
  is used only as the safe fallback when a member GSN ID is unavailable.
  Explicit safe `next` targets, invite/task returns, remembered app tasks,
  publish recovery and session-expiry recovery retain higher priority.
- Shop Control remains unchanged as the separate owner-management workspace.
  It stays reachable through Menu, the signed-in Public Shop owner shortcuts,
  and contextual management handoffs. Its business actions, fields, routes,
  permissions and backend contracts were not changed. Dashboard Market Wisdom
  was not changed.
- Updated the frozen navigation, surface-ownership, canonical skeleton and
  screen-spec records plus the Dashboard, Marketplace, Notifications, Shop
  Control, link, surface-ownership, mobile visual-route and production-browser
  regression cages.
- Verification passed: 295-module production frontend build; entry/auth,
  route-fallthrough, button-stability, surface-ownership, Dashboard,
  Marketplace, Notifications and Shop Control audits; production-build app-tab
  browser proof; and the complete protected-button/frozen-surface suite. The
  browser proved the Shop href and both the Shop tap and bare `/app` destination
  resolve to `/shop/GMFN-U-63655DE6` in the audited signed-in scenario.
- Known pre-existing debt remains visible: `audit:link-contracts` is red on two
  stale Public Shop assertions for the old copy-link function shape and the old
  exact-product capacity expression. `ShopGalleryPage.tsx` and those two
  assertions were not changed by this navigation work; the new navigation
  assertions in the same audit pass. The checks were not weakened to create a
  false green result.
- Application commit `bb24a1416eff556dff6990a47aacfb972307e4d1` was
  pushed to `codex/spotlight-rotation-continuity` and promoted unchanged to
  `main`.
- GitHub Actions `Trigger Render Deploy` run `40767733932` checked out that
  exact commit. Render frontend deploy `dep-dbh63cvlk1mc73fc38p0` reached
  `live`, and the workflow confirmed the public frontend was serving the build
  marker. It reported `Backend deploy needed: false`; `gmfn-api` was not
  redeployed.
- This handoff evidence is published separately with `[skip render]` so
  recording the completed deployment does not trigger another pilot-facing
  restart.

## Public TrustSlip certificate face and progressive disclosure - 2026-10-28

- Receiver presentation now starts as a sealed TrustSlip envelope on public
  full/lite links. The envelope shows only the sender/holder, community context,
  and one `Open TrustSlip` action. The certificate report is not mounted until
  that action is used, so evidence and caution text cannot leak through the
  sealed surface. Authenticated holder, no-code/error and QR `/card` views bypass
  the envelope.
- Owner-approved correction: the phone public TrustSlip now presents as an
  evidence certificate instead of an exposed report. Its first face leads with
  an encouraging result, holder, community, record and status facts, one short
  support sentence, one next action, and a neutral purpose/community scope
  line.
- Caution-led wording is no longer shown on the first face. The complete formal
  boundary remains available under `Scope & limits`; evidence truth, privacy,
  and the non-credit/non-payment/non-universal-character boundaries were not
  removed or weakened.
- `Explore this TrustSlip` opens a chooser only. `Why this result`, `Evidence
  summary`, `Source and date`, `Recorded pattern`, and `Scope & limits` are
  separate disclosures. Opening one closes the previously open certificate
  detail, so no single action reveals the complete record.
- The shared Trust document disclosure component now supports an optional
  one-open-at-a-time group. Existing ungrouped disclosures keep their previous
  behavior. Stable TrustSlip disclosure IDs, public routes, API calls, evidence
  derivation and private-data redaction remain unchanged.
- Verification passed: 296-module production build, Public TrustSlip
  first-viewport audit, full public verification state/browser smoke, direct
  390x844 sealed-envelope visual inspection, and the complete
  protected-button/frozen-surface suite. The evidence-display boundary
  suite now accepts the certificate interaction but remains red on two unrelated
  historical handoff assertions absent from the committed baseline. The known
  Public Shop proof-surface copy-link assertion also remains unrelated debt.
- This batch has not been committed, pushed or deployed. The current freeze
  policy requires explicit owner approval before publishing routine batch work.


## Community Bulletin progressive disclosure - 2026-10-28

- The owner approved a phone-only Community Bulletin cleanup because opening
  one announcement exposed too many controls and facts at once.
- The default Bulletin now shows one meaningful timing status. The complete
  `Now`/`72h`/`Clear` counts remain reachable under `Announcement
  details`; no timing information was removed.
- `Open notice` now reveals the full message and a compact chooser. Respond,
  Contact, Share/QR, Attachment, Announcement details and authorised Admin
  records remain separate, and opening one closes the previously open section.
- Existing acknowledgement, availability, poll, WhatsApp contact, public
  share/QR, attachment and roll-call behavior is preserved. No backend route,
  API, schema, permission, desktop Bulletin or Dashboard Market Wisdom behavior
  changed.
- Verification passed: the 296-module production frontend build; focused
  Community Home phone, action-inventory and billboard audits; the complete
  protected-button/frozen-surface suite; and the 390x844 Community Home phone
  browser smoke. The smoke proves the default state, opened-message chooser,
  Respond, Share/QR and Announcement-details states, one-open-at-a-time
  behavior, full timing-count reachability, poll submission, post-publish
  sharing reachability and no horizontal overflow.
- The smoke generated review captures under `C:\tmp\gmfn-community-home`.
  The direct image-view tool was blocked by the Windows split-root sandbox, so
  the four key states were combined into a downscaled contact sheet and
  visually inspected through the conversation image channel. The default,
  opened, Respond and Announcement-details states remain orderly: the tested
  opened notice shows three closed choices, and selecting one does not expose
  the others.
- `smoke:community-home-domain-list` remains red because its separate
  no-community empty-state scenario cannot find the expected `Start here`
  text. This Bulletin change does not touch that path, but no pre-change
  baseline was recorded for that specific smoke, so the failure is unresolved
  rather than labelled pre-existing.
- This work was initially held as a local owner-directed cleanup batch. The
  deployment evidence recorded below supersedes that pre-deploy state.


## TrustSlip certificate and Community Bulletin deployment - 2026-10-28

- Application commit `c7158d324d96d6cc746cbf9bb52ccd97c3dc72c2`
  contains only the public TrustSlip receiver envelope/certificate progressive
  disclosure, the phone Community Bulletin progressive disclosure, their
  focused audits and browser smokes, and the matching frozen-contract records.
- The commit was pushed to `codex/spotlight-rotation-continuity` and promoted
  unchanged to `main`. Extensive unrelated worktree documents, screenshots,
  configuration, campaign files, Marketplace edits and workflow experiments
  were not staged.
- GitHub Actions `Trigger Render Deploy` run `40778922533` completed
  successfully for that exact commit. Render frontend deploy
  `dep-dbh79dvlk1mc73amskcg` reached `live`, and the workflow verified that
  the public frontend served the new TrustSlip bundle marker from
  `assets/TrustSlipVerifyPage-DHQViXtb.js`.
- The deployment was frontend-only. The workflow reported
  `Backend deploy needed: false`; no backend service was restarted.
- Release verification passed: 296-module production build, Public TrustSlip
  first-viewport audit, TrustSlip receiver-state browser smoke, Community Home
  phone and action-inventory audits, Community Home phone browser smoke, and
  the complete protected-button/frozen-surface suite.
- A broader evidence-display suite remains red on two handoff assertions that
  are already present in `HEAD` while their expected historical handoff
  sections are absent from `HEAD`. The TrustSlip-specific audit and browser
  smoke pass; this baseline documentation inconsistency was not concealed or
  expanded into the deployment batch.

## Public TrustSlip quick-decision correction - 2026-10-28

- Physical-phone owner review rated the deployed certificate presentation at
  25% because the opened receiver view still exposed a large report heading,
  four fact tiles, a report chooser and too much reading for a quick decision.
  This feedback is accepted as a product-contract failure, not a spacing bug.
- Public code/share deliveries now use the sealed receiver envelope even when
  opened inside the authenticated shell. The signed-in holder workspace with
  no receiver code/share token still bypasses the envelope, as do no-code,
  endpoint-error and QR-card states.
- The opened phone view now bypasses the legacy report tree and renders a
  dedicated quick-decision certificate with one result, person, community,
  recommendation and primary action. Record ID, source/date, reasoning and
  limits are absent from the first face, and the duplicate app return panel is
  suppressed for receiver deliveries.
- `Review evidence` opens a four-step reader: Why, Evidence, Source/date and
  Scope. Only the current numbered step is mounted; Back/Next never opens the
  complete record. Detailed redacted categories and record counts are reduced
  to an aggregate public-safe evidence-area signal on the phone surface.
- No backend, permission, evidence-derivation or public-request contract was
  changed. Desktop keeps the existing detailed public report in this scoped
  correction.
- Verification passed: 297-module production build, updated Public TrustSlip
  first-viewport audit and the complete Public TrustSlip state browser smoke,
  including current, minimal, expired, revoked, frozen, low-data, no-relay,
  endpoint-error, Decision Pack, redacted-evidence and no-evidence states.
- Application commit `3f56bc5fab5a4a8fcfc1ff2f6e51a37d4224ba02`
  was pushed to `codex/spotlight-rotation-continuity` and promoted unchanged to
  `main`.
- GitHub Actions `Trigger Render Deploy` run `40783060176` completed
  successfully. Render frontend deploy `dep-dbh7onnlk1mc73ao4pmg` reached
  `live`, and the public frontend served the new bundle marker from
  `assets/TrustSlipVerifyPage-CwMrLcns.js`.
- The deployment was frontend-only. The workflow reported
  `Backend deploy needed: false`; no backend service was restarted.
- The complete protected-button/frozen-surface suite was not green in this
  session: its dashboard visual subtest could not bind port 5173 because that
  port was already occupied, and it reported pre-existing duplicate-key
  Dashboard console errors. All TrustSlip-specific build, first-viewport,
  public/private boundary and browser-state checks passed.
- A 390x844 quick-decision screenshot was captured by the smoke, but the local
  image viewer was blocked by the Windows split-root sandbox. DOM, ARIA,
  interaction and overflow behavior were browser-verified; human visual review
  from this session is not claimed.

## Dashboard GSN ID Card entry and covered card actions - 2026-10-28

- Owner review identified the Dashboard ID number as too passive and the
  Identity Card follow-on controls as another exposed action stack.
- The Dashboard passport now labels the identity block `GSN ID Card`. The
  complete block is one accessible tap target and opens `/app/identity?view=card`
  directly; the visible GSN ID, issuer and active/not-issued state remain.
- The actual GSN Identity Card design, evidence tiles, QR and live status are
  unchanged. The four follow-on controls and the legal boundary are now absent
  on first arrival behind one `Use this ID card` control.
- Opening that control reveals only the compact Share/Finish, Refresh, Copy
  card and Copy verify link chooser. It does not open Identity Anchor tasks or
  any secondary evidence section; switching Card/Anchor closes the chooser.
- The former long exposed warning is reduced to one covered line: `GSN identity
  record - not a government ID or guarantee.` No backend, ID format,
  verification, sharing, permission or evidence contract changed.
- Verification passed: Dashboard action audit, Identity Integrity front-package
  audit, 297-module production frontend build, and the 390x844 Playwright phone
  audit. The browser audit proves Dashboard-to-card routing, closed-first action
  state, explicit open state, all four preserved actions, passive passport
  status tiles and the existing Edit photo tools rail.
- Human visual review is not claimed in this session. The browser verified the
  requested DOM, ARIA and interaction states; final physical-phone appearance
  remains the pilot owner's acceptance check.
- Application commit `fcc1f2432776319965517a3f0eb74b3d3df42ed7` was pushed
  to `codex/spotlight-rotation-continuity` and promoted unchanged to `main`.
- GitHub Actions `Trigger Render Deploy` run `40785243088` completed
  successfully. Exact Render frontend deploy `dep-dbh812ss728c73ag61f0`
  reached `live`, and the workflow verified the public frontend build marker.
- The deployment was frontend-only. The workflow reported
  `Backend deploy needed: false`; no backend service was restarted.

## Dashboard GSN ID Card-only correction - 2026-10-28

- The first Dashboard ID change opened the full Identity Integrity page with
  the Card tab selected. The owner rejected that behavior because the request
  was to open only the ID card, not the surrounding page.
- Dashboard now opens `/app/identity?view=card&display=card-only`. In this mode
  the GSN Identity Card and its one covered action control mount; PageTopNav,
  Evidence Meaning, Card/Anchor tabs, Identity Anchor tasks, readings,
  continuity, recovery, reasons, timeline, next steps and guides do not mount.
- Production build, both focused static audits and the 390x844 Playwright phone
  audit passed. The browser audit explicitly fails if tabs, Anchor tasks or any
  Identity Integrity secondary section appears in the card-only destination.
- Application commit `df217b56d5919add97688c41a83edddec6878b62` was pushed
  to the pilot branch and promoted unchanged to `main`.
- GitHub Actions run `40786484624` completed successfully. Exact Render
  frontend deploy `dep-dbh85sa9bars73autpm0` reached `live`, and the public
  frontend build marker was verified. `Backend deploy needed: false`.

## Profile status-first phone surface - 2026-10-29

- The canonical authenticated Profile remains `MyGMFNAndIPage`;
  `/app/profile` still redirects to `/app/my-gmfn-and-i`, and the deprecated
  unmounted `ProfilePage.tsx` was not revived.
- The default phone surface now starts with one compact member hero: saved
  photo or initials, display name, GSN ID, one bounded status and one primary
  action. The allowed statuses are `GSN ID preparing`, `Add your phone`,
  `Confirm your phone`, `Choose a community` and `Profile active`.
- These statuses are a presentation aggregate derived from existing GSN ID,
  canonical phone evidence and selected-community evidence. They are not a new
  backend status and do not claim universal identity verification, trust,
  approval or character.
- The primary action is evidence-aware: it opens Identity Integrity for GSN ID
  or phone setup, community selection when no community is available, or the
  selected Community Home for an active profile. The selected community stays
  visible without a duplicate second action.
- Alternate communities, Pipeline Credits, Shop/Trust, Settings, Help,
  official links and quiet activity now wait behind one closed
  `More profile details` row on phones. Opening that row does not
  automatically open its nested disclosures. Desktop keeps its richer identity
  grid and existing placement.
- No API, permission, account-write, membership, Pipeline Credit purchase or
  route contract changed. The approved status-first frozen-surface exception
  is recorded in the freeze policy, screen spec and screen registry.
- Verification passed: production frontend build (297 modules), surface
  ownership, capability mirror, member/entry action, Pipeline Credit and
  390x844 app-tab first-paint audits. The phone audit proves a 193px hero, one
  visible primary action, the complete closed surface within the first 844px,
  no horizontal overflow and covered details revealed only after `More`.
- The repository-wide protected-button suite passed every Profile/Trust/mobile
  visual check but remains red on unrelated Dashboard inventory drift already
  present outside this change: 42 versus 41 frozen `StableButton` instances
  and 52 versus 51 effective Dashboard action roots. Dashboard was not changed.
- Human visual review is not claimed in this session; browser geometry, DOM,
  ARIA, routing and disclosure behavior were verified. Physical-phone visual
  acceptance remains the product owner's check.
- Application commit `2b740b1a44cbeeff047b8e3abb27a091650391c5`
  was pushed to `codex/spotlight-rotation-continuity` and promoted unchanged
  to `main`.
- GitHub Actions `Trigger Render Deploy` run `40796076306` completed
  successfully. Exact Render frontend deploy
  `dep-dbh9e68m7kps73e8r49g` reached `live`, and the public frontend build
  marker was verified. `Backend deploy needed: false`.

## Dashboard Market Wisdom Shop Analytics - 2026-10-29

- The owner explicitly approved replacing the former small Market Wisdom
  commerce handoff row with one compact `Shop Analytics` card beneath the
  unchanged four-reading Market Wisdom presentation.
- The card reuses the existing owner-scoped `commerce_signal` returned by
  `GET /market-wisdom/recommendation`; it adds no fetch, API, database table or
  analytics engine.
- The only displayed seven-day counts are real `shop_visits_7d`,
  `product_opens_7d`, `spotlight_shop_clicks_7d` and `contact_taps_7d` evidence.
  Unsupported percentage changes, trend history, sales, enquiries and top-item
  claims from the reference image were intentionally not fabricated.
- The existing server-selected action label and validated owning route remain
  authoritative. Setup, Spotlight, DemandBox and detailed Shop Control analytics
  handoffs retain their prior behavior and stable Dashboard action ID.
- Verification passed: production build, focused ESLint, Market Wisdom contract
  audit, Dashboard action audit, Dashboard button inventory, Dashboard phone
  button audit and the complete protected-button/frozen-surface suite. The
  accepted Dashboard inventory remains 44 StableButtons, 3 disclosure controls,
  3 picture controls and 59 effective action roots.
- The protected suite still emitted a pre-existing duplicate React-key warning
  during its wider browser route sweep; every protected audit passed. No claim is
  made that this unrelated warning was repaired by the analytics change.
- Status: verified locally only. It has not been pushed or deployed because the
  owner did not request publication for this change.

## Community Home Phone Hierarchy Amendment - 2026-10-30

- The product owner approved the supplied photo-led Community Home mockup as an
  explicit amendment to the previously frozen phone layout.
- `/app/community` and `/app/community/:clanId` now use the selected community
  image when available, an approved market/community fallback otherwise, and an
  overlapping white identity card with truthful member count, membership state,
  role, Community ID Copy, Invite members, and Share actions.
- The phone Bulletin now uses the compact white-card presentation while retaining
  the complete notice, response, poll, QR/share, attachment, timing, and
  authorised roll-call engine behind the existing disclosures.
- Phone navigation now exposes Community Marketplace, Members, Support &
  Opportunities, and Community Events in a two-column grid. Members opens the
  existing membership overview rather than inventing a public directory;
  Community Events returns to Bulletin. Manage shop, Finance, and Trust remain
  under `More community tools`.
- Desktop behavior, route contracts, community selection reconciliation, and
  permission-gated Admin area behavior remain intact.
- Verification passed: production frontend build, all focused Community
  Home/invite audits, the rendered Community Home smoke at 320, 360, 390, and
  unfolded 884 pixel widths, and the complete protected-button/frozen-surface
  suite. The wider suite still emits the pre-existing duplicate React-key
  warning; all protected checks passed.
- This is a frontend-only change. The product owner requested publication after
  verification.

## Foldable Community Home continuity - 2026-10-30

- Confirmed the apparent "old app when unfolded" behavior was a responsive-layout split, not two deployed frontend versions: the authenticated shell and Community Home were making separate width decisions, and Community Home restored its older desktop markup above `980px`.
- `frontend/src/lib/responsiveLayout.ts` now keeps the compact authenticated presentation on touch-first, coarse/non-hovering devices through a `1366px` visual viewport while pointer-led desktop devices still switch above `980px`.
- `/app/community/:clanId` now uses that shared decision and resynchronises on window resize, orientation change, page restore, and visual-viewport resize, so opening or closing a foldable does not restore the older Community Home arrangement.
- Verification passed: foldable shell contract audit, all focused Community Home/invite audits, rendered Community Home smoke at `320`, `360`, `390`, `884`, and touch-first `1104px` widths, the complete protected-button/frozen-surface suite, and the 311-module production frontend build. The wider suite still emits the pre-existing duplicate React-key warning; every protected check passed.
- This is a frontend-only change. Publication was requested after verification.

## 2026-10-30 - Marketplace friendly photo-led phone frame
- Product-owner target: the latest supplied /app/marketplace frame supersedes the older abstract card presentation on phone.
- Implemented in frontend/src/pages/MarketplacePage.tsx: shared foldable-aware compact detection, photo-led selected-community identity, direct compact invite action, Needs / Demand with authorised + Add need, two-column image-led Shops & Services, three compact secondary actions, and a shorter suggested-next-step row.
- Added project asset frontend/src/assets/marketplace/marketplace-community-appliances-hero.jpg, generated for everyday household-appliance community commerce with no vault/luxury framing.
- Preserved route ownership: DemandBox owns need creation/lifecycle, Public Shop owns shop detail, existing support and link sections own their actions, and desktop retains the fuller workbench.
- Updated the screen spec, Marketplace blueprint amendment, front-package audit, button inventory (97 reviewed stable actions), and Marketplace hero smoke.
- Verified: npm run smoke:marketplace-hero at 390x844 and Chika/foldable 457x915; npm run audit:marketplace-front-package; npm run audit:marketplace-actions; npm run audit:marketplace-button-lines; npm.cmd run audit:protected-button-freeze; npm run build.
- Known unrelated warning: protected visual audits still report an existing duplicate React key 0; the full protected suite passes and this Marketplace change does not touch that source.

## Device shell freshness and foldable parity - 2026-10-30

- Confirmed that Render was already serving the newer Community Home and Marketplace code from commit 64415705; the reports were not evidence that the prior publication had failed.
- Found two independent client-side causes: some unfolded Android modes can misreport touch/pointer capabilities and select desktop markup, while ordinary long-lived browser tabs were excluded from the existing deployed-shell freshness check and could keep old React code indefinitely.
- frontend/src/lib/responsiveLayout.ts now treats Android/iOS/mobile user-agent signals as a fallback through the existing 1366px compact ceiling, while pointer-led desktop browsers retain the desktop presentation.
- Shell freshness now covers ordinary browser tabs and installed shortcuts, compares the same entry-script/stylesheet assets without false reloads, advances the PWA cache to gsn-pwa-shell-v21, and serves HTML, manifests, and sw.js with browser and Render CDN no-store; hashed assets remain immutable.
- Regression coverage now verifies an unfolded 1104px Android browser that falsely reports no touch, a current shell that stays in place, a stale ordinary tab that reloads, and production-server cache headers.
- Verification passed: foldable and PWA audits, PWA recovery smoke, rendered Community Home smoke, Marketplace hero smoke at phone/foldable widths, Marketplace front-package audit, icon protocol audit, protected-button/frozen-surface suite, production cache-header probe, and the 312-module production build. The protected suite still emits the pre-existing duplicate React-key warning; every protected check passed.
- This is a frontend-only fix for /app/community, /app/community/:clanId, /app/marketplace, and shared app-shell freshness. Publication was requested after verification.
- Post-deploy correction: an independent live probe proved that
  `gmfn-frontend` is configured in Render as a `static_site`, so its CDN ignored
  `frontend/server.mjs` and continued returning
  `public, max-age=0, s-maxage=300` with repeated `CF-Cache-Status: HIT`
  responses. The deployment workflow now preserves non-cache headers, replaces
  static-site Cache-Control rules with `/* = no-store, max-age=0` through the
  Render API, and fails deployment unless `/`, `/app/community`, and `/sw.js`
  live responses show browser-facing `no-store`; the separate build-marker
  check proves the current commit. Render static sites can still report
  `CF-Cache-Status: HIT` for Render's managed CDN delivery, which is distinct
  from allowing the phone browser to retain an old shell.

## 2026-11-01 TrustSlip V1 Stage A evidence integrity and safety

- Development branch: `codex/trustslip-v1-stage-a`. Stage B projection, V3 snapshot wiring, public presentation, migrations, deployment, and production activation remain unimplemented and unauthorised.
- Added a side-effect-free verifier in `gmfn_backend/app/services/trust_slips_services.py` that recomputes the existing canonical SHA-256 snapshot checksum, distinguishes verified, mismatch, legacy-missing-checksum, and unreadable states, and never mutates stored V2 snapshot bytes.
- Added `gmfn_backend/app/services/trust_slip_v1_evidence.py`, a current-evidence-only adapter for `general` and `shop_review`. It validates TrustSlip holder and identity-source attribution, uses subject/owner/participant filters, excludes the unscoped community-participation helper, and emits only aggregate allowlisted facts.
- Witness and counterparty counts below three are suppressed. Response breakdowns are also suppressed below three, private notes/identity values/contact details are never emitted, and only active eligible community members contribute to witness aggregates.
- TrustEvent memory is capped at 200 rows. Independent aggregate queries preserve older adverse/correction/lifecycle/review/trade-dispute signals. Stage A never authorises a favourable conclusion: sufficiency remains explicitly unevaluated for Stage B, and truncation/adverse presence are carried as blockers. Observed query bounds are exactly 8 SELECTs for `general` and 12 for `shop_review` with an active Shop.
- Current expiry, revocation, freezing, supersession, and dispute facts remain separate from immutable historical snapshot evidence. The adapter does not read or reconstruct historical snapshots and has no application call sites, so existing issuance, verification routes, QR codes, and frontend behaviour remain unchanged.
- Added focused checksum, legacy compatibility, holder isolation, identity attribution, privacy suppression, lifecycle separation, immutable snapshot, bounded-memory, bounded-query, and Shop ownership tests. Gate hardening now exercises the actual V2 snapshot writer, old adverse and unresolved trade evidence beyond the 200-event sample, and cross-holder Shop, commitment, witness, trade and counterparty isolation. Final verification: 10 focused Stage A tests passed; 67 existing TrustSlip boundary/display/lifecycle regression tests passed; combined run 77 passed with no skips or failures.
- Remaining risks before Stage B: the checksum verifier is deliberately not enforced or called yet; the evidence bundle has no projection/status decisions; evidence-specific wording and seven-outcome mapping remain Stage B work; no feature flag exists because nothing is wired into runtime behaviour.

## 2026-11-01 TrustSlip V1 Stage B backend shadow projection

- Development remains isolated on `codex/trustslip-v1-stage-a`. No files were staged, committed, pushed, merged, deployed, or activated in a live environment.
- Added `gmfn_backend/app/services/trust_slip_v1_projection.py`, a deterministic typed projection over the authorised Stage A bundle. It emits exactly eight ordered answers for only `general` and `shop_review` and uses only the approved seven outcomes: `supported_favourable`, `supported_adverse`, `mixed`, `insufficient`, `unavailable`, `private_review_required`, and `not_applicable`.
- The projector rejects unknown fields and arbitrary dictionaries, keeps recorded identity distinct from independent verification, prevents missing or truncated evidence from becoming favourable, preserves adverse/conflicting/unresolved facts, suppresses exact witness/counterparty counts below three, and serializes no identities, contact details, addresses, prices, transaction identifiers, or private notes.
- Added guarded V3 snapshot generation to new issue/reissue transactions only. `ensure_trust_slip_snapshot`, backfill paths, existing current-slip reads, historical V2 snapshots, verification codes, and QR links remain V2-compatible and do not create or reconstruct V1 projections.
- `GSN_TRUSTSLIP_V1_SNAPSHOT_WRITES_ENABLED` defaults to `false`. Enabled writes require at least one explicit recognised runtime environment, and every present recognised environment variable must contain the same non-blank approved local/development/test value. Missing, blank, whitespace-only, unknown, conflicting, production, live, and staging configurations fail closed; `PYTEST_RUNNING` never authorises V3. The Enugu laptop session was started with the flag explicitly `false`.
- V3 uses existing `snapshot_json` and the existing canonical checksum over the complete V3 payload; no model or migration changed. Any projection or environment-guard failure rolls back the complete issue/reissue transaction. Successful reissue leaves the superseded V2 snapshot bytes and checksum unchanged.
- Added projection, schema-allowlist, seven-outcome, deterministic JSON, privacy threshold, private-data rejection, V2 byte-compatibility, V3 checksum/tamper, production guard, explicit-environment agreement, blank/malformed configuration rejection, generic-ensure V2, issue/reissue rollback, and historical immutability tests. Final focused integrity verification passed 29 tests, and the final scoped regression command passed 117 tests with no skips or failures: `python -m pytest tests/test_trust_slip_v1_projection.py tests/test_trust_slip_v1_integrity.py tests/test_trust_slip_v1_evidence.py tests/test_trust_slip_boundary_controls.py tests/test_trust_slip_display_name_recovery.py -q`.
- Public TrustSlip routes and frontend presentation are unchanged. Dashboard, Community Home, Marketplace, Spotlight, DemandBox, Protected Trade, Trust Passport, database models, migrations, commerce taxonomy, and public discovery were not modified.
- Rollback is independently reversible: keep/remove the write flag (default false) to retain existing V2 behaviour; if code rollback is approved later, remove the guarded new-issue/reissue helper calls and the V3 projector without any data migration. Historical V3 test snapshots are local-only and no production records exist.

## 2026-11-03 - DemandBox human-first phone surface

- Owner trigger: the DemandBox member page still felt busy and machine-led. The
  approved direction was one natural first screen with a human face, plain
  language, two obvious actions, compact needs, and technical detail hidden
  until requested.
- Route affected: authenticated `/app/demand-box` only. The existing GSN app
  shell and frozen `Shop -> Community Home -> Marketplace -> Dashboard ->
  Profile` navigation remain unchanged.
- Presentation changed: the front door now reuses the approved human marketplace
  photo, leads with `Find what you need`, keeps `Post a need` and `Ask a
  question` side by side on phone, and shows the selected community plus
  `Yours`/`For you` counts in one compact context line.
- Queue changed: phone shows the three primary filters first, one compact request
  preview by default, and one `View more needs` action. Request cards now use a
  stable visual cue, human title/area/date language, and one `Open` action.
  Source, routing, GSN ID, contact-path, relay and term metadata remain preserved
  behind `Request details`.
- Preserved: all DemandBox API calls, selected-community permission checks,
  private one-person targeting, Ask Community mode, fulfil/cancel actions,
  contact/copy actions, supply matching, one-hop relay consent, pagination,
  direct queue links, backend lifecycle, Marketplace, Dashboard, Spotlight,
  TrustSlip and frozen navigation.
- Verification passed: focused ESLint; DemandBox front-package and expanded-search
  audits; mocked Playwright journeys at `390x844` and `360x780`; production
  build with 313 modules; protected-button freeze; Marketplace DemandBox
  ownership; surface ownership; and mobile tap stability.

## 2026-11-03 - Marketplace collapsed Shops & Services entry

- Owner trigger: the main Marketplace permanently exposed individual shop cards
  beneath `Shops & Services`, making two named businesses look favoured and
  repeating the directory entry point.
- Route affected: authenticated `/app/marketplace` only. The main page now keeps
  one neutral `Open directory` action and no permanent individual shop cards or
  duplicate phone `Browse shops` action.
- Directory preserved: the existing authorised `Shops & Services Directory`
  still uses selected-community scope, server-side search, privacy-aware contact
  readiness, neutral ordering, cursor pagination, and canonical Public Shop
  handoffs. Eligible service providers remain represented through their active
  Shop records; no separate unrestricted member roster was introduced.
- Request presentation: category, area, and urgency use readable labels;
  requester, community, posted time, and visibility context now sit behind an
  optional `Request details` disclosure. Raw `community_visible` wording is not
  shown to members.
- Preserved: Shop Gallery, DemandBox lifecycle, Spotlight, Public Shop, privacy
  permissions, selected-community discovery, frozen Dashboard, app navigation,
  backend routes, and database schema.
- Verification passed: Marketplace front, DemandBox ownership, department
  boundary and surface-ownership audits; 9 backend directory/privacy tests; the
  protected-button freeze; the 313-module production build; and a mocked mobile
  smoke at `390x844` plus `457x915` covering one collapsed entry, 21 eligible
  paginated directory results, private/inactive/out-of-community exclusion,
  request-detail disclosure, and Public Shop navigation.
- No migration, backend route, runtime configuration, or feature activation is
  included in this package. The broad Marketplace button-inventory audit remains
  stale against pre-existing source changes (its stored 94-action baseline sees
  99 current actions and several retired directory patterns); do not absorb that
  unrelated baseline drift into this focused Marketplace presentation commit.

## 2026-11-03 - Join-review success and stale Companion closure

- Owner trigger: preserve the original GSN habit of visibly confirming a
  completed action as successful, and stop Companion from repeatedly asking a
  reviewer to handle a join request after that reviewer has already acted or
  the request has been approved/rejected.
- Routes affected: community join review vote and admin-approval routes plus
  authenticated notification reads. No admission threshold, permission,
  invite, QR, activation, membership, or GSN-ID rule changed.
- Backend lifecycle changed: a reviewer's own unread `approval_request` notice
  is retired in the same transaction as their vote. When a request reaches a
  final approved/rejected state, all unread review notices for that exact
  request are retired. Notification actionability also returns false for a
  resolved request or a reviewer who already voted.
- Frontend guidance changed: join-review actions emit a workspace data-change
  signal, Companion rebuilds immediately with a fresh notification read, and
  both guidance and phone fallback ignore resolved or explicitly
  non-actionable review rows.
- Success response changed: join-review outcomes use the shared action-response
  helper and a visible live status card. A recorded vote says it was saved
  successfully; only a request that actually crosses the approval threshold
  says `Approval successful`, preserving governance truth.
- Verification passed: three focused backend lifecycle tests, focused ESLint,
  dashboard attention semantics, the action-response protocol audit, backend
  compileall, the complete protected-button freeze, and the 313-module
  production build. The broad link-contract audit still has unrelated
  pre-existing failures in `pwaInstall.ts` and `ShopGalleryPage.tsx`; this fix
  does not touch or conceal them.

## 2026-11-06 - DemandBox create-form premium phone refinement

- Owner trigger: enhance the authenticated DemandBox `Post a need` page toward the supplied premium phone reference while preserving the approved novice-first form and avoiding the reference image's duplicate navigation and excessive neon treatment.
- Route affected: authenticated `/app/demand-box` when the existing create work surface is open, including the `?mode=create` entry contract. The DemandBox landing surface, queue, opened-request cards, app shell, Marketplace, Dashboard, backend routes, permissions, and selected-community behavior remain unchanged.
- Presentation changed: the create surface now uses one compact navy/gold task hero, a clear selected-community Marketplace row, a calmer bounded white/blue form card, and a stronger single `Post need` action. The existing Need, Type, Area, Community/One person, and collapsed More options structure remains intact.
- Selection changed: Community and One person now expose truthful `aria-pressed` state and use the same visible selected treatment, so the active privacy route is no longer ambiguous.
- Preserved: request payloads, private matched-person requirement, optional explanation/contact/urgency/payment/proof/expiry/trust-credit/one-hop controls, relay consent, lifecycle, API contracts, and frozen Marketplace/Dashboard surfaces.
- Verification passed: focused ESLint; DemandBox front-package and expanded-search audits; Marketplace DemandBox ownership; mocked Playwright checks at `390x844` and `360x780` covering create-card content, privacy-state switching, optional-field disclosure, and horizontal geometry; the 313-module production build; and the complete protected-button freeze.
- Review truth: the collapsed create-card capture is `tmp/demand-box-create-enhanced.png`. Automated interaction and geometry passed, but the local image viewer could not open the capture because of the Windows sandbox wrapper, so physical-device visual approval remains an owner review step.

## 2026-11-10 - GSN ID Card controlled Opportunity Gateway

- Owner trigger: implement the approved audit direction that keeps the GSN ID Card compact while placing practical opportunity guidance below it and turning the QR destination into a privacy-controlled gateway.
- Owner route affected: authenticated `/app/identity?display=card-only`. The card itself is unchanged. A shared gateway now appears immediately below it with one visible `Manage my shop` action and a covered set of four existing destinations: community Marketplace, Demand Box, TrustSlip, and My Communities.
- Public route affected: `/t/:code/card`. The public card now exposes `Check this TrustSlip` and adds `Visit public shop` only after the existing unauthenticated public Shop endpoint returns `is_public_shop_face: true`. A missing, inactive, or private Shop produces no Shop link.
- Privacy preserved: the QR payload remains `/t/:code/card`; no owner/admin route is exposed to scanners; no private Shop fallback is used; public Shop visibility remains a backend decision; no community membership association, private evidence, contact detail, schema, migration, or permission contract was added.
- Reuse: added `IdentityOpportunityGateway` as the shared calm one-primary-action component. Owner secondary actions stay behind one disclosure; the public card shows at most two approved actions.
- Regression cage: added `audit:identity-opportunity-gateway` and updated the existing Identity Integrity guard from the old card-only line to the approved card-then-gateway structure.
- Verification passed: focused opportunity, Identity Integrity, public TrustSlip boundary, public first-viewport, global action/debug-ID, and public TrustSlip state smoke checks; `git diff --check`; and the production frontend build.
- Unrelated verification truth: the broad protected-button freeze still reports its pre-existing `MemberActivationPage` copy-pattern mismatch. Three of its visual subchecks also could not spawn Vite inside the restricted Windows sandbox. The affected-route audits, global action checks, production build, and separately elevated public TrustSlip smoke all passed.

## 2026-11-10 - Stage 1 privacy and community authorization

- Scope: implemented and verified on `codex/stage1-privacy-local-20261110` from baseline `45b556326392be33b794f32cf3c537f20a2e5964`. The owner subsequently authorized publication to the pilot deployment branch.
- DemandBox privacy: Market Wisdom commerce evidence and Shop Opportunity Engine counts now share exact protected-target visibility, active-community membership checks, open/non-expired filtering, and uncapped aggregation. Prefix-overlapping handles do not pass the exact recipient check.
- Authorization order: explicit and shop-inferred Market Wisdom community scopes are authorized before seed creation, community cooldown reads, recommendation commerce reads, exposure writes, or feedback writes. Unauthorized and nonexistent scopes return the same `Community not found.` response. General no-shop/no-community use remains valid.
- Analytics truth: inaccessible DemandBox evidence is returned as unavailable with a null count, not zero. Demand-derived guidance and conclusions are withheld while unrelated shop/admin analytics remain available. Platform-admin permission does not grant blanket protected-request visibility.
- Regression coverage: `test_market_wisdom_privacy_authorization.py` covers requester, exact recipient, same-community nonrecipient, cross-community outsider, prefix-overlapping handles, former member, unmatched target, expired/closed rows, 125-row uncapped counts, recommendation invariance, no-write authorization failures, general fallback, community mismatch, and owner-versus-admin Shop Analytics.
- Verification passed: 7 new privacy tests; 16 existing Market Wisdom and Shop Analytics tests; Python compile checks; Market Wisdom contract audit; `git diff --check`; and the frontend production build.
- Unrelated verification truth: the broad protected-button freeze still reports pre-existing findings in `MyGMFNAndIPage.tsx`, the Dashboard passport hitbox audit, Shop Control analytics visual expectations, and `MemberActivationPage.tsx`. No frozen UI source was changed for Stage 1.

# Community Home Pipeline Credit balance - 2026-11-12

- Product-owner amendment to the frozen `/app/community` surface: the selected-community identity hero now reads `/pipeline-credits/me-service-balance` and shows one compact `Your Pipeline Credits` fact for the signed-in member.
- The balance is the member's global customer-service Pipeline Credit account, not community money. A server-returned unopened account displays the truthful zero balance; a failed/unreadable request displays no invented value.
- Community Home adds no top-up, purchase, transfer, or spend action. The existing Bulletin order, route ownership, permissions, and protected button inventory remain unchanged.
- Regression coverage is recorded in `frontend/tools/audit-community-home-billboard.mjs`.

# Pipeline Credit balance placement correction - 2026-11-12

- Ruthless architecture correction: the global customer-service Pipeline Credit balance has been removed from `/app/community` because selected-community context could falsely imply community ownership.
- Dashboard Identity Passport is now the single primary balance surface on phone and desktop. It reads `/pipeline-credits/me-service-balance`, shows a truthful zero when loaded, hides on request failure, and adds no payment action.
- Dashboard Market Wisdom is untouched. Community Home's existing cash `Available now` exception, Bulletin order, routes, permissions, and button inventory remain unchanged.
- Regression coverage now requires the Dashboard ownership and forbids the balance from returning to Community Home.

# Public Shop Spotlight duplicate-refill backpressure - 2026-11-12

- Owner evidence: the 19m36s phone recording `WhatsApp Video 2026-11-12 at 09.27.04.mp4` rotated normally at the approved media-aware cadence until roughly 12m30s, then kept the Hand fan Spotlight visible for about seven minutes.
- Production evidence: Render API logs for the matching `08:55-09:16 UTC` session were normal before `09:08`, then rose to 96 requests in `09:08` and more than 100 requests per minute in `09:09-09:11`, almost entirely `200 OK` responses to the Public Shop Spotlight opportunity endpoint.
- Root cause: after the active card completed its dwell, a successful refill containing no appendable campaign was deduplicated by the client, but the elapsed rotation tick retried every 250ms. The server was reachable; this was a client backpressure defect, not a 5-10 second dwell-policy defect.
- Correction: successful empty responses and successful duplicate-only responses now share the existing 30-second refill cooldown. The last valid Spotlight remains visible, no fabricated campaign is inserted, and qualification/impression accounting is unchanged.
- Regression coverage: the Spotlight phone smoke now returns the same canonical campaign after the first dwell and proves the card remains visible, accounting remains single-counted, and only one refill request occurs before cooldown.

# Conditional member finance orientation - 2026-11-12

- Product-owner decision: do not add another permanent finance block to Community Home or Marketplace. Keep the existing Marketplace money position conditional until real money, support, or ROSCA context exists, and keep cumulative detail in Finance.
- My GSN/Profile now reads the existing cumulative `/pool/me/summary` contract only on the default member-home view. When available money, recorded pool value, and guarantee-held value are all zero, no finance card appears.
- When a real value exists, one compact `Finance across GSN` status appears inside the existing collapsed `More profile details` area on phone. It shows only server-backed available, recorded-pool, and held-for-support values and has one `Open Finance` action.
- The Profile summary does not calculate a net position, expose a ledger, present Pipeline Credits as money, or combine guarantor earnings across currencies. Finance remains the full cumulative money workspace.
- The existing contextual Marketplace `Your recorded money here` card remains conditional and now has one direct `Open Finance` exit so it is not a dead end. Community Home is unchanged.
- Verification passed: surface ownership, member-entry, Marketplace front-package, Finance action, Finance front-package, `git diff --check`, TypeScript, and the production frontend build. The broad Marketplace button-inventory and button-stability audits remain red on documented pre-existing baseline drift across extracted Marketplace, DemandBox, AppLayout, Shop, and Vault sources; this package does not rewrite those unrelated contracts.

# Multi-currency member finance orientation correction - 2026-11-12

- Owner correction: the conditional My GSN finance summary must not read only NGN when the existing money engine records other currencies.
- `GET /pool/me/summary` keeps its original single-currency response for compatibility and now accepts `include_all_currencies=true`. The additive `currency_summaries` list discovers the signed-in member's recorded Pool Event and Loan currencies across active communities and returns each currency separately. No FX conversion or cross-currency addition is performed.
- Guarantee-held amounts now join the related Loan and filter by that Loan's currency and the member's active communities. A GBP guarantee is no longer repeated or relabelled as NGN, USD, or another requested currency.
- My GSN uses the saved `preferredCurrency` only to place that currency first. It does not hide another positive currency. The compact card shows one row per positive currency with available and, when present, held-for-support amounts.
- The legacy `ClanMembership.personal_pool_balance` field has no currency metadata. It remains in the original compatibility response but is deliberately excluded from `currency_summaries` and the Profile card rather than being falsely assigned to a currency.
- Verification passed: 20 Marketplace/pool backend tests including new NGN+GBP and GBP+USD guarantee cases; backend compile; focused ESLint; surface-ownership, member-entry, Finance action and Finance front-package audits; TypeScript; `git diff --check`; and the 327-module production frontend build.
# GSN ID Card privacy-safe sharing - 2026-11-12

- Owner evidence from the Enugu pilot established that WhatsApp recipients distrust unknown links and that the automatic identity-share paragraph exposed phone/ID/photo evidence state, TrustSlip state/code, public-card and verification URLs, social identity and the member handle beneath the card image.
- Authenticated route affected: `/app/identity?view=card&display=card-only`. The live in-app landscape card and its deliberate QR remain unchanged.
- `Share card` now creates a fresh canvas PNG and sends only that file. The exported card removes the QR payload, raw live/verify URLs, TrustSlip state, membership-currentness signal and all phone/ID/photo evidence labels. It keeps the chosen public name/photo, GSN ID, official GSN references and the existing legal boundary.
- A browser that cannot share files downloads `gsn-identity-card.png`; it no longer falls back to copying or sharing the evidence paragraph or a link. Canvas regeneration does not carry source-photo EXIF/GPS metadata into the exported PNG.
- The covered `Copy card` action is now `Copy GSN ID` and copies only the stable GSN ID. The separate deliberate verification-link action remains covered and unchanged.
- Regression coverage: `frontend/tools/audit-identity-integrity-front-package.mjs` now requires file-only sharing, the privacy-safe exported-card fields, manual official-site guidance and the absence of the old metadata paragraph.
- Verification passed: the focused Identity Integrity audit, focused ESLint with only the repository's pre-existing redundant `Boolean(trustSlip?.phone_verified)` rule suppressed, `git diff --check`, TypeScript and the 327-module production frontend build.
- Broad protected-freeze truth: the suite still reports unrelated existing failures in My GSN smooth scrolling, Dashboard QR graphics detection, Shop Analytics mobile expectations and missing Pipeline Credit route coverage. The identity-specific source audit passes.
- Remaining physical check: test `Share card` once on the pilot Android/WhatsApp combination and confirm WhatsApp receives one picture with no generated caption. The source now sends no text or URL, but only the real target app can prove its final presentation.

# GSN ID Card live preview correction - 2026-11-12

- Owner review proved the image-only privacy correction removed essential reachability. A picture attachment cannot contain several tappable hyperlinks, so the corrected primary transport is one stable live-card URL with a generic GSN Open Graph preview rather than a misleading dead picture.
- `Share live card` now sends only `/id/:gmfnId` through the native share sheet. No phone/ID/photo evidence state, TrustSlip code, shop name, community, social handle, or verification paragraph is attached. Browsers without native sharing copy that same single URL.
- Production truth: Render serves the frontend as a static site, so route-specific `server.mjs` metadata is not used there. The live `/id/:gmfnId` response safely inherits the existing generic GSN Public Record Open Graph title/poster from the static shell; the shared hyperlink itself still targets the exact live ID route.
- The public ID gateway keeps TrustSlip verification and backend-approved public Shop/profile access, adds the official GSN website, and covers secondary destinations behind one disclosure. Private or inactive Shops still do not surface.
- The privacy-safe PNG remains available separately as `Save picture`. It intentionally remains non-interactive; recipients who need working destinations must receive the live preview.

# Invitation trust and first-task local review patch - 2026-11-12

- Scope is local review only. Nothing was committed, pushed, deployed, migrated, written to production data, sent to participants, or changed in DNS/Render configuration.
- `/start/join/:code` now combines the recognisable inviter, correct community, admission rule, truthful free joining cost, required consent and short join form on the first usable phone screen. The redundant preliminary `Continue` gate is removed. Existing-member sign-in/GSN ID access, saved-form recovery, manual-code recovery, invalid/expired handling and optional details remain.
- Action wording now follows the saved admission rule: `Accept invite and join` for instant admission and `Submit request for approval` for reviewed admission. The community QR repeats that same rule rather than always claiming approval is required.
- Activation remains the required password/security boundary. The completion state now reports active membership and prioritises the exact member-accessible Community Home route. Phone verification or recovery remains visible as the next security action; install, recruitment and Trust Passport setup are preserved under `Other setup`. The frozen Community Home screen and all owner/admin permission gates are unchanged.
- `POST /auth/activate-approved-member` now returns the destination community fields already returned by the parallel membership activation endpoint. This is additive and requires no schema change.
- Public invite preview lookup now requires the exact available invite (or exact valid legacy invite), validates active/revoked/expired/use-limit/community-code state, masks private-contact-shaped inviter names and returns neutral metadata for invalid or mismatched links. It does not fall back from an expired modern invite to a legacy code.
- Dynamic preview wording now follows the saved invitation admission mode. Preview HTML and card retrieval remain read-only; regression coverage proves no invite use, membership or join-request count changes after both requests.
- Current live truth from a read-only probe: generated links use `https://gmfn-frontend.onrender.com/start/join/{code}`. The Render frontend is still a `static_site`; its route returns the generic `GSN Public Record` Open Graph title. The separate API route returns dynamic invitation metadata and redirects to the exact frontend link, but production still says `Approval is required` until a later approved deployment.
- Smallest future branded arrangement: attach an approved GSN subdomain to the existing static frontend for the visible invitation destination. Route-specific Open Graph previews require the existing API preview route to be exposed behind an approved branded API/share hostname or an approved edge rewrite; a static SPA alone cannot emit per-invite metadata. This patch deliberately changes neither arrangement.
- Existing voice capability was not added to entry because the joining decision is already short and voice is not needed to complete it. No transcription, tutorial or onboarding subsystem was introduced.
- Review fixture: `npm run smoke:invitation-journey-review` covers instant admission through activation, approval pending with consent, existing-member reuse, required password activation plus follow-on phone security, and invalid/expired invitation handling at Pixel 5 dimensions. Screenshots are written to `frontend/screenshots/invitation-journey-review/`.
- Verification passed: 52 focused backend preview/activation tests, the entry/auth, member-entry, simple-invite and membership-admission audits, the Pixel 5 browser fixture with six screenshots, `git diff --check`, TypeScript and the 327-module production frontend build.

# GSN shared-preview anxiety wording correction - 2026-11-12

- Pilot video review confirmed that WhatsApp owns the native address row and its `Copy link` / `Open link` menu. GSN cannot cover, rename or remove that WhatsApp UI while preserving a clickable preview.
- The GSN-owned generic static preview no longer uses `GSN Public Record` or `Check the current GSN page before you act`, which field feedback identified as warning-style language that heightens link anxiety.
- The generic metadata now says `GSN` and `A GSN page has been shared with you.` The poster says `Welcome to GSN` and `Tap the card to continue` and no longer repeats the Render hostname inside the poster artwork.
- This remains one generic preview for every route on the current Render static-site deployment. Identity, privacy, admission, payment, permission and destination behavior are unchanged.

# Personalised GSN ID social preview - local implementation - 2026-11-12

- Scope is local only. Nothing was committed, pushed, deployed, migrated, written to production data, sent to participants, or changed in DNS/Render configuration.
- `Share live card` now shares the API-backed `/share/id/:gmfnId` gateway. WhatsApp and other preview crawlers receive a personalised 1200 x 630 GSN identity-card image and the simple title `Open my GSN card`; a human opening the gateway is immediately handed to the unchanged frontend `/id/:gmfnId` destination.
- The preview exposes only the member's public display name, member-chosen public profile portrait and GSN ID. It does not expose phone, identity-document data or image, TrustSlip code or status, community, shop, payment, admission or other evidence metadata.
- Portrait loading accepts only local `/uploads/profile/users/` files inside the configured uploads root. Private identity-upload paths, remote URLs and traversal paths are rejected; missing or rejected portraits use initials.
- Preview HTML and card retrieval are read-only and send `Cache-Control: no-store`. Tests prove retrieval does not create users or memberships and does not consume invitation uses. Unknown GSN IDs return `404` without a generic personalised card.
- The in-app QR and visible live-card destination remain the stable frontend `/id/:gmfnId` route. `Save picture` remains a separate privacy-safe non-interactive download. The retired metadata paragraph is not restored.
- WhatsApp owns its native address row and the `Copy link` / `Open link` menu. GSN still cannot rename or hide those controls while retaining a clickable preview; this change improves the GSN-owned image and wording rather than falsely claiming control of WhatsApp chrome.
- Review artifact: `tmp/identity-preview-review.png`. It uses initials because no valid local public portrait fixture was available; production cards use the saved public profile portrait when present.
- Verification passed: four focused identity-preview tests, 33 passing tests across the broader share-preview module with one unrelated sandbox temp-folder error in the pre-existing live-video cache test, backend compile, the Identity Integrity front-package audit, `git diff --check`, TypeScript and the 327-module production frontend build.
- Deployment dependency: frontend and backend must be released together with the frontend public API origin pointing to the deployed API. Existing WhatsApp preview caches may continue showing an older card until WhatsApp refreshes that URL.

# Invitation and personalised GSN ID deployment - 2026-11-12

- Commit `03651b82d532240f9577a0de27866089cdd1ab8a` was pushed to the working branch and promoted unchanged to `main`.
- GitHub Actions run `43313299154` deployed both `gmfn-frontend` and `gmfn-api` through the Render API and completed successfully. The workflow verified the frontend build marker, frontend no-store shell policy and live API identity contracts.
- Post-deploy HTTP verification passed for `GMFN-U-63655DE6`: the personalised preview returned `200` with `Cache-Control: no-store`, the preview title was `Open my GSN card`, the human target was the stable frontend `/id/:gmfnId` route, the card returned `200 image/png`, and the frontend ID route returned `200`.
- WhatsApp may temporarily retain an older preview for a previously shared URL because its preview cache is external to GSN. Its native `Copy link` and `Open link` controls remain outside GSN control.

# Public GSN ID first-visit action clarity - 2026-11-17

- Owner phone review showed that the closed `Shop, profile & GSN website` disclosure looked like ordinary text. A first-time visitor could not tell that it opened three useful destinations. The owner subsequently confirmed that the destinations should remain grouped, but the disclosure itself must look like a button.
- `/id/:gmfnId` now keeps `Check this TrustSlip` as the blue primary action and presents `Shop, profile & GSN website` as a full-width gold action with the same height and rounded geometry. Tapping it reveals the backend-approved `Shop & verification` action when available, `Personal profile`, and `GSN website` as recognisable secondary button rows.
- The public Shop action still appears only after the unauthenticated public-Shop endpoint returns `is_public_shop_face: true`. The profile route still fails closed when the member has not published professional details. No authenticated owner route, private evidence, permission, API, or schema changed.
- The route-local identity opportunity audit now requires the labelled gold disclosure button, the covered destination order, and the existing privacy gates.

# Sam McKinstrie post-meeting follow-up pack - 2026-11-16

- The post-meeting strategy now treats Sam as an RGU route-finder who needs enough business context to identify relevant colleagues, programmes and support, not only as a placement contact.
- `deliverables/GSN_SAM_POST_MEETING_FOLLOW_UP_2026-11-16.md` contains the Sam-focused message for the existing shared conversation and the full source copy for the decision brief. The message addresses Sam throughout, records the introduction and wider route-finding support he offered, asks him directly for the next action, and thanks Chris only in one closing sentence because Chris will already see the shared conversation.
- `deliverables/GSN_Executive_Follow_Up_For_Sam_McKinstrie_2026-11-16.docx` is the sendable four-page executive decision brief on GSN text letterhead. It addresses Sam directly as `you`, leads with the action requested from him, includes the working 12-month OGSM, separates the possible student routes, and accurately describes the unpublished working journal paper. Its clickable official links are `https://globalsupportnetwork.org/`, `https://gmfn-frontend.onrender.com/` and `hello@globalsupportnetwork.org`; the website and app both returned HTTP 200 during preparation.
- The pack does not claim product-market fit, repeatable revenue, confirmed placement terms, RGU endorsement or confirmed placement funding. The referenced one-month and up-to-one-year opportunities remain subject to Sam's confirmation of programme, duration, funding, supervision, IP, confidentiality, insurance and data-protection requirements.
- The final executive DOCX passed two LibreOffice render passes and page-by-page visual inspection. The second pass corrected cross-section numbering and removed an inherited title border. The final four pages have no clipping or overflow, and the official website, app and email are embedded as clickable hyperlinks. A content scan confirmed that no browser-session dump or authentication-token material entered either deliverable.
- No email or conversation message was sent, no file was uploaded, and no placement commitment was made. The recommended initial send is the Sam-addressed message in the existing conversation already visible to Chris, with the executive DOCX only. The theory of change, unpublished journal paper, white paper/RGU academic copy, business plan, pilot records and technical material should be supplied only when Sam or the colleague he introduces asks for a relevant item.

# Focused public-verification phone readiness correction - 2026-11-17

- Owner evidence: the supplied 22-second phone recording showed the `verification_request=1` Community Confirmation policy landing still exposing policy timing, Community ID Domain affiliation, member-witness records, responder administration and the privacy footer as one long workspace.
- Deployment diagnosis: this was not stale phone cache or a failed Render release. The live no-store frontend chunk contained both the 2026-11-07 compact manager front and the focused verification branch. The notification branch deliberately bypassed the default manager front and retained the older full policy stack.
- The focused phone route remains an administrator responder-readiness task; it is not redirected into an ordinary member response. It now keeps the public-request explanation, one request-routing control, the eligible responder list, one responder allow/pause control, and the existing inbox handoff.
- The focused phone route no longer visibly mounts instant-pulse administration, public-signal controls, minimum-answer settings, response/review timing, copied policy summaries, Community ID Domain affiliation, external registration, member-witness records or the duplicate privacy footer. Hidden affiliation, registration and member-witness data loads are also skipped on this compact route.
- Default manager settings, desktop verification focus, witness-focused routes, responder inbox decisions, notification routing, backend APIs, permissions, evidence meaning, privacy rules and TrustSlip boundaries remain unchanged.
- Regression coverage now exercises the exact 390 x 844 `/app/community-confirmations/policy?community_id=8&verification_request=1` path, proves the reduced visible lanes and hidden unrelated workload, checks relay controls and responder handoff, and checks horizontal overflow. The generated review capture is `tmp/gsn-phone-page-audit/after/community-confirmation-verification-request-390.png`.
- Verification passed: notification button inventory, phone-surface simplicity, Community Confirmation outcome boundary, focused ESLint, the expanded 390 x 844 browser smoke, `git diff --check`, TypeScript and the 327-module production frontend build. The first sandboxed browser/build attempts hit the known Windows `spawn EPERM`; both passed when rerun outside the sandbox.
- Published on 2026-11-17 as commit `59532848988c5fb1d1bccd465236a0b6f3e08e04` to `codex/public-shop-audio-fallback` and `main`. Manual GitHub Actions run `44045674599` completed successfully and Render accepted frontend deploy `dep-dbu0rv0jo6nc73fs7mrg`; the API deploy input remained `false`.
- Independent post-deploy verification returned HTTP 200 with `Cache-Control: no-store, max-age=0` and found both focused-readiness markers in the live `assets/CommunityConfirmationPolicyPage-GvGgzITZ.js` chunk. No backend code, migration, production data or API service was changed.

# One-question public community verification response - 2026-11-17

- Owner correction supersedes the earlier focused responder-readiness landing: a community-verification notification must open one simple community-level question, not policy settings or responder administration. Member-witness requests remain a separate flow.
- New notifications now open `/app/community-confirmations?community_id={id}&community_verification_request_id={event_id}` and present exactly `Yes, I can confirm`, `I'm not sure`, and `No, I cannot confirm`, followed by one explicit submit action. Existing `verification_request=1` notification links resolve to the same task.
- The backend stores the request and each invited responder's answer as audited TrustEvents, enforces that the signed-in responder received the request notification, prevents answer replacement, marks the notification read, and exposes no private member contacts. No schema migration was required.
- The recorded answer is one invited representative's community signal. It is not a whole-community vote, member witness, identity guarantee, payment instruction, credit decision, or authority to release goods or money.
- Notification and guidance routing no longer divert this request to the policy page. Default manager settings, desktop policy controls, review tools, relay policy, member-witness behavior, permissions, and TrustSlip boundaries remain unchanged.
- Verification passed: backend compile and focused relay test including legacy-link resolution and idempotent submission; notification, phone-simplicity, verification-boundary, and outcome-boundary audits; focused ESLint; the 390 x 844 browser flow including all three compact choices, submission, legacy routing, and horizontal overflow; `git diff --check`; TypeScript; and the production frontend build. The sandboxed browser/build attempts hit the known Windows `spawn EPERM` and passed outside the sandbox.
- Review capture: `tmp/gsn-phone-page-audit/after/community-confirmation-verification-request-390.png`. Commit `c7ad0d88d9c6f7609b797dedcaa18c0bb0759b10` was pushed to the working branch and `main`. GitHub Actions run `44051390752` completed successfully; Render deployed frontend `dep-dbu1epgn74is73f583n0` and API `dep-dbu1flh42hec73b9vkm0`. Independent live verification returned frontend HTTP 200 with `Cache-Control: no-store, max-age=0`, found the focused-task markers in `assets/CommunityConfirmationInboxPage-BhkCDKQS.js`, found both new API paths in live OpenAPI, and received HTTP 401 from the unauthenticated task read as required.

# Community Confirmation ordinary-phone root correction - 2026-11-17

- Owner review of the supplied 22-second 576 x 1296 phone recording proved the earlier correction was insufficient: the compact manager front was only cosmetic because the full policy, timing, affiliation, external-registration, member-witness, witness-strength, responder and privacy stack still mounted underneath it.
- Ordinary phone entry to `/app/community-confirmations/policy` now returns before that workspace. It shows one compact, high-contrast card explaining the notification flow, one `Open my requests` action, and one closed `Advanced administration` disclosure. The oversized empty navy frame was also removed from this short state.
- Policy, affiliation, external-registration and member-list API calls are skipped on ordinary phone entry. The canonical admin workspace remains available only after an authorised user deliberately opens the disclosure and chooses `Open advanced controls`, which enters `advanced=1`. Desktop behavior and focused member-witness routes remain unchanged.
- A phone opening a legacy policy URL with `verification_request=1` is immediately returned to the isolated one-question inbox task. Public verification, member witness and advanced administration remain separate flows.
- Regression coverage now asserts that every owner-reported label is absent from ordinary phone DOM, no hidden policy/member data calls occur, the compact frame stays at or below 390 px high, advanced data loads only after the explicit second action, and the full journey has no horizontal overflow at 390 x 844.
- Verification passed: focused ESLint, TypeScript, phone-simplicity audit, Marketplace member-row audit, notification inventory audit, Community Confirmation outcome-boundary audit, the expanded 390 x 844 browser smoke, `git diff --check`, and the production frontend build. Review capture: `tmp/community-confirmation-review/after-root-fix/community-confirmation-manager-390.png`. Commit `cc90d8a3898d1937bbf38e87bed145df512fa3b0` was pushed to the working branch and `main`. GitHub Actions run `44057110978` completed successfully and Render frontend deploy `dep-dbu20ae7bikc7382gtq0` became live; the API deploy input remained `false`. Independent live verification returned HTTP 200 with `Cache-Control: no-store, max-age=0` and found all six simple-front, advanced-gate and legacy-task-redirect markers in `assets/CommunityConfirmationPolicyPage-agHpTyE4.js`.

# Community verification focused-task copy reduction - 2026-11-17

- Owner screenshot review confirmed the isolated one-question route was live, but its expired state was still too large and wordy because it retained a helper paragraph, a large expiry explanation, and the full `What this answer means` card.
- The focused task now keeps only the question and decision. Pending answer rows show their three labels without meaning paragraphs, the submit action remains explicit, and the former meaning card is replaced by the single line `One person's answer. Not community approval.`
- An expired task now shows only the question, the existing `Expired` status, `Ask for a new request.`, and one `Done` action. It does not render radio choices, the general helper, expiry explanation, or policy/meaning disclosure.
- The compact answer rows are reduced from 58 px to 48 px minimum height and the phone question type is reduced from 23 px to 21 px. Backend rules, answer options, audited submission, privacy, permissions, notification routing, and member-witness behavior are unchanged.
- Focused ESLint and the phone-simplicity, notification-inventory, and Community Confirmation outcome-boundary audits passed. The expanded 390 x 844 browser smoke now exercises the exact expired state, proves the removed text is absent, enforces a card height no greater than 260 px, and checks horizontal overflow. Review capture: `tmp/community-confirmation-review/too-many-words-fix/community-confirmation-verification-expired-390.png`.
- Published on 2026-11-17 as commit `495f0feda0ec3134c4e4f31fbefabf64f75f4cb6` to `codex/public-shop-audio-fallback` and `main`. GitHub Actions run `44059783068` completed successfully and Render frontend deploy `dep-dbu28gd6e07s73bjftp0` became live; the API deploy input remained `false`. Independent verification returned HTTP 200 with `Cache-Control: no-store, max-age=0`, found the new short copy in `assets/CommunityConfirmationInboxPage-Be7JnxGZ.js`, and confirmed the old meaning-card title and expiry paragraph were absent.

# Action Inbox phone first-surface simplification - 2026-11-17

- Owner customer-discovery evidence confirmed that the phone Action Inbox still required too much reading and attention: the first task used a large heading, nested card, repeated icon, explanatory copy and oversized secondary groups.
- `/app/notifications` now opens on phone with one flat `Next` card, one short task label and one plain primary action. The task description, nested task frame, repeated navigation icon and large `What needs you now` heading are absent from the first surface.
- The secondary disclosure is now one compact closed `More` row. Opening it reveals the same four existing groups in 58 px rows; business rules, notification routing, permissions, read state and desktop behavior are unchanged.
- The phone disclosure storage key advanced to `gmfn.notifications.ui.v3`, so returning phones do not inherit the superseded expanded `Other items` state.
- Verification passed: focused ESLint, notification button inventory, phone-surface simplicity, the dedicated 390 x 844 Action Inbox browser smoke including stale-state reset and geometry limits, `git diff --check`, TypeScript and the 327-module production frontend build. The protected audit's Action Inbox stage passed; the aggregate remains red only for unrelated pre-existing route audits and a separate `MyGMFNAndIPage` smooth-scroll warning.
- Published as commit `f35ac6b4cdedbc2d3ea2f8cc7a0ef69247ef9d76` to `codex/public-shop-audio-fallback` and `main`. GitHub Actions run `44063636093` completed successfully and Render frontend deploy `dep-dbu2k3mc6qcc73evj470` became live; the API deploy input remained `false`. Independent verification returned HTTP 200 with `Cache-Control: no-store, max-age=0` and found the storage-v3, compact-focus and compact-More markers in `assets/NotificationsPage-BEGKvYnn.js`.

# Notification badge read-state correction - 2026-11-17

- Owner phone review confirmed the Menu badge remained at `99+` after most visible notifications had been reviewed. Diagnosis: the badge truthfully counted every unread database row and visually capped totals above 99, but Action Inbox only supported one-row-at-a-time read updates and had no bulk read path for the historic backlog.
- Opening an individual actionable notification continues to mark that exact row read before routing and refreshes the shared shell badge. No local-only count or fabricated cap was introduced.
- `POST /notifications/me/read-all` now marks every unread row belonging to the signed-in user read in one transaction, records `read_at`, returns the marked count and zero unread count, and does not touch another user's notifications.
- The compact phone `More` row now shows `Clear badge` only while unread rows remain. One tap calls the server bulk-read endpoint, updates the loaded Action Inbox rows, refreshes the shared Menu/launcher badge to zero, and then removes the clear action. Notification history and task destinations remain available.
- Verification passed: focused backend ownership/read-state test, focused ESLint, notification inventory, phone-surface simplicity, 390 x 844 browser smoke proving a real 125-row total displays as `99+` and clears to zero through exactly one server request, backend compilation, `git diff --check`, TypeScript and the 327-module production frontend build.
- Published as commit `cf44d8578b79540c878901d4dfdc775d66a5b3bf` to `codex/public-shop-audio-fallback` and `main`. GitHub Actions run `44066178073` completed successfully; Render frontend deploy `dep-dbu2rq0u01pc73dgnkb0` and API deploy `dep-dbu2smek1f9s73a5ilcg` became live. Independent verification returned frontend HTTP 200 with `Cache-Control: no-store, max-age=0`, found `Clear badge` and `notifications.clear-unread` in `assets/NotificationsPage-Du1qKwYW.js`, found `/notifications/me/read-all` in live OpenAPI, and received HTTP 401 from its unauthenticated call as required.

# Compact Community and Dashboard identity cards - 2026-11-17

- Owner supplied two phone references and approved an intentional amendment to the frozen Community Home and Dashboard identity presentations. Routes, APIs, permissions, source data, card order, and Market Wisdom are unchanged.
- `/app/community` and `/app/community/:clanId` now use the selected-community photo followed by one flat white panel with role, one-line name, member count, active status, `Invite members`, and `Share`. The repeated thumbnail and exposed Community ID/Copy row are removed from the phone first surface, reducing the route-local stable-action inventory from 42 to 41.
- `/app/dashboard` now shows `Welcome back`, the member name, trust tagline and portrait above three compact fact cells for GSN ID, Membership, and Pipeline Credits. The existing GSN ID Card and closed Identity & trust actions remain directly below with unchanged routes.
- Focused 390 x 844 renders passed with no horizontal overflow. Community identity measured 332 x 281 px with a 118 px photo; Dashboard identity measured 358 x 254 px with a bounded 71 px fact row.
- All focused Community Home and Dashboard source audits passed, including the intentional action-inventory update. The 327-module production frontend build passed. The aggregate protected suite passed both changed surfaces, then remained red on pre-existing unrelated My GSN smooth-scroll, Identity Card QR-graphics, Shop Control analytics, entry copy, join-entry, and mobile route-coverage checks.

# Text-first Demand Box and Sign In correction - 2026-11-17

- Owner phone review identified repeated decorative icons as visual noise: the Demand Box create form used icons beside its hero and text headings, while Sign In repeated ID/lock imagery inside fields and on the primary action.
- `/app/demand-box?mode=create` now uses a text-first hero and text-only headings for help type, short heading, area, visibility and More options. Choice and action icons remain only where they explain selected community, category, audience, voice recording or posting.
- `/login` now gives the identity field and password field their full available width and renders `Sign in to GSN` as text only. The password visibility eye, back control and GSN monument remain because they perform an action or carry product identity.
- Authentication, Demand Box submission, routes, permissions, data contracts and backend behavior are unchanged.
- Verification passed: focused Demand Box, Marketplace ownership, entry/auth and entry-flow audits; focused ESLint; `git diff --check`; the 327-module production frontend build; Demand Box phone smoke at 390 x 844 and 360 x 780; and the login phone smoke at 390 x 844. Captured phone output was visually inspected after both smokes passed.
- The aggregate button-stability audit remains red only for unrelated pre-existing AppLayout, Join Entry, Shop Access, Shop Gallery, Shop Assets and Vault Control patterns. The aggregate entry-copy audit remains red only for an unrelated pre-existing Member Activation pattern.

# TrustSlip founder-theory reconciliation audit - 2026-11-17

- Completed a read-only comparison of the founder reconciliation request against the Mission Protocol, September TrustSlip journal, active positioning records, Book Alignment Map, finance boundaries, Pipeline Credit protocol, current TrustSlip/Decision Pack implementation, and the Gary Hogan brief.
- Created `deliverables/GSN_TRUSTSLIP_FOUNDER_THEORY_RECONCILIATION_AUDIT_2026-11-17.md`. No implementation, schema, route, original journal, constitutional record, active positioning protocol, or Gary brief was changed.
- Confirmed Behavioural Placement and Behavioural Capital as documented research concepts. Found no repository or matching September-journal DOCX occurrence of `Capitalisation Threshold`, so it remains a founder-proposed reconciliation term awaiting approval rather than proven canonical history.
- Corrected the three-engine attribution to the 27 August ICA guide: `Community Value Maintenance`, `Verification And Trust Transport`, and `Opportunity Engine`. `Institutional Verification Bridge` is a separate composite capability.
- Confirmed purpose, recipient-question, scope, evidence-pointer, gap, boundary, verification, and human-decision support in the current implementation. No Behavioural Placement schema, Capitalisation Threshold evaluator, universal credit score, lender decision, or proof of external TrustSlip acceptance was found.
- Recommended founder approval before amending the Gary brief or canonical records. The supplied attachment also contained unrelated browser/authentication session material; none was copied into the repository, and the affected sessions should be revoked or signed out.

# Final Gary Hogan brief retained - 2026-11-17

- The founder supplied `C:\Users\chukwuma pc\Downloads\GSN_Brief_For_Gary_Hogan_Final_2026-11-17.pdf` and asked that the records be updated and the document kept.
- The exact PDF was preserved unchanged as `deliverables/GSN_Brief_For_Gary_Hogan_Final_2026-11-17.pdf`. Source and archived SHA-256 values match: `ECBC4B13E91A8CC7C1ED8BA853E126E89BF01D0EA86D4191E7BF60F86A901751`; 4 pages; 199,947 bytes.
- Full text extraction and four-page visual review found a clean, readable research-discussion brief with no clipping or broken layout. The final page contains working links to the GSN website, web app, live GSN ID card, live TrustSlip, Facebook and cited reference sources.
- The current source index, Gary amendment addendum and Founder Insight and Evidence Bank now identify this PDF as the first-use final Gary discussion brief. Earlier Gary drafts remain preserved historical records and were not deleted or overwritten.
- `Final` records founder document status only. It does not prove Gary/RGU/Interface endorsement, academic validation, funding eligibility, global uniqueness, adoption or measured economic impact.
- No application code, route, schema, production data, deployment, original constitutional record or earlier brief was changed.

# Join Requests focused phone decision - 2026-11-19

- Owner review of `WhatsApp Video 2026-11-19 at 12.36.31.mp4` confirmed `/app/community/:clanId/join-requests` was still too busy on phone: two large introduction/community panels, route actions, joining settings, three counters and history controls appeared before the person who needed an answer.
- Ordinary phone entry now returns a focused decision surface before the legacy workspace. It shows one compact community/rule strip, the exact pending person's name, phone and inviter, one Committee Voting progress line when applicable, then `Approve`, `Ignore for now`, and `Disapprove`.
- Notification links already included `request_id`, but the page previously ignored it. The route now sorts that request first and makes it active, so opening a notification leads to the intended person rather than whichever pending request happened to be first.
- Joining-setting names are restored to `Instant Join`, `Admin Approval`, and `Committee Voting` on phone and desktop. Phone settings, past decisions, refresh/navigation and the full workspace remain closed after the active decision. `Advanced view` enters the preserved `advanced=1` workspace.
- `Ignore for now` uses the existing neutral vote and reason. It retires that member's actionable review notification through the existing backend path and can be changed while the request remains pending. No vote values, thresholds, admin authority, QR guardrails, notification creation, activation handoff, route, API, permission, schema or desktop layout changed.
- Verification passed: TypeScript and the 328-module production frontend build; the dedicated Join Requests layout audit; the membership-admission-policy audit; and the new 390 x 844 browser smoke covering exact notification focus, the three decisions, closed secondary tools, alternate-request opening, restored setting names, and horizontal containment. Review captures: `tmp/join-requests-review/join-requests-focused-390.png` and `tmp/join-requests-review/join-requests-secondary-open-390.png`.
- The aggregate protected-button freeze suite reached and passed the changed Community Join Requests stage. It remains red on unrelated pre-existing My GSN smooth-scroll, raw entry controls, Member Activation copy, existing-community invite-line, mobile route-coverage, and sandboxed Vite/esbuild checks; none were changed in this task.
- Published as commits `4526b376` and `a551e5d7` to `codex/public-shop-audio-fallback` and `main`. GitHub Actions run `44530218953` completed successfully and Render frontend deploy `dep-dbvf8rlg1s2s73f2l8eg` became live; the API deploy input remained `false`. The workflow also confirmed the public URL served the deployed build and retained no-store shell caching. Independent verification returned HTTP 200 with `Cache-Control: no-store, max-age=0` and found `focused-decision`, `Ignore for now`, all three restored setting names, and `Advanced view` in `assets/CommunityJoinRequestsPage-BNQdBegi.js`.

# Answered join-request Attention Guide retirement - 2026-11-19

- Owner phone evidence confirmed the Dashboard Attention Guide kept reopening the same pending join request after the signed-in reviewer had already answered it.
- Backend review proved the answer was being saved correctly: each reviewer vote retires that reviewer's approval notification even when Committee Voting leaves the request globally pending. The focused neutral-vote regression passed unchanged.
- The recurrence was frontend-only. Join-review mutation calls left startup read caches intact, and Dashboard promoted any globally pending community request into a synthetic personal `NOW` item regardless of whether this reviewer had already voted.
- Every successful vote, pilot approval, or admin approval now clears the join-request, notification-list, and unread-count caches. Dashboard reconciles guidance copies with current notification state, excludes explicitly non-actionable approval rows, and keeps globally pending committee context in `watch` rather than personal actionable attention.
- Personal Dashboard guidance now counts only actionable approval rows belonging to the signed-in reviewer. Market Wisdom, vote values, thresholds, admin authority, routes, permissions, schemas, and backend behavior are unchanged.
- Verification passed: Dashboard attention semantics, Dashboard action audit, Join Requests layout audit, membership admission-policy audit, the 390 x 844 Join Requests browser smoke, TypeScript, the 328-module production build, focused backend neutral-vote retirement, and scoped `git diff --check`. The aggregate protected suite passed both changed stages and remained red only on unrelated pre-existing tap, raw-entry, Member Activation, invite-line, route-coverage, and sandboxed browser checks.
- Published as commit `caba627ec1cd29cd4b8a64a8253d3f60674cbd3f` to `codex/public-shop-audio-fallback` and `main`. GitHub Actions run `44536294368` completed successfully; Render frontend deploy `dep-dbvfq3jl550s739lbac0` became live and the API deploy input remained `false`. Independent verification returned HTTP 200 with `Cache-Control: no-store, max-age=0` and confirmed `assets/DashboardPage-9WVpmbbQ.js` keeps `synthetic-join-` in `watch` with `attentionActionable: false`, while the live entry bundle contains all three invalidated read-cache labels.
- Owner then requested the complete appropriate service deployment. GitHub Actions run `44537418366` redeployed the same exact commit to both Render application services: frontend deploy `dep-dbvft8m0tbcc73ek41o0` and API deploy `dep-dbvfu9ou01pc73do2isg` both became live. The workflow passed frontend public-build/cache checks, synchronized backend Web Push environment variables, and passed live API identity-contract verification. Independent checks returned frontend HTTP 200 with `Cache-Control: no-store, max-age=0`, API `/health` HTTP 200 with `{"ok":true,"dev_mode":false}`, and OpenAPI HTTP 200 with notification routes present. PostgreSQL remained managed infrastructure and was not restarted or altered.

# Public GSN ID one-button owner gateway - 2026-11-19

- Owner phone review requested one obvious button on the public GSN ID card that opens TrustSlip, the owner's published service/product Shop, GSN owner profile, website, and social channels.
- `/id/:gmfnId` now initially exposes one full-width gold `Open TrustSlip, shop & owner links` button. Opening it reveals `Check this TrustSlip` first, `Owner services & products` when available, `GSN owner profile`, `GSN website`, and official GSN LinkedIn, Facebook, and Instagram rows.
- Shop visibility still requires the existing unauthenticated backend `is_public_shop_face: true` decision. The profile route still fails closed when unpublished. No authenticated owner route or inferred personal social handle became public; the social rows use only the confirmed official GSN channels already present in the application.
- Verification passed: the focused identity-opportunity audit, public TrustSlip first-viewport audit, Identity Integrity front-package audit, public TrustSlip browser-state smoke, scoped `git diff --check`, TypeScript, and the 328-module production frontend build.
- Published as commit `1f1c7f3e7251912b640a97a934426473accf19ec` to `codex/public-shop-audio-fallback` and `main`. GitHub Actions run `44541195421` completed successfully and Render frontend deploy `dep-dbvg7ihsrm7s73ccmp90` became live; the backend deploy decision was correctly `false`. Independent verification returned HTTP 200 with `Cache-Control: no-store, max-age=0` and confirmed all seven destination labels in live asset `assets/TrustSlipVerifyPublicPaper-fptrTY8O.js`.

# Action-response and trust-action contract reconciliation - 2026-11-19

- Reproduced the separate `audit:action-response-protocol` and `audit:trust-actions` failures and classified each assertion against the current implementation instead of restoring superseded behavior.
- Updated action-response guards for current Join Requests result language, Notifications shared destination handling, and the Vault branded-link flow. The audit no longer requires retired direct bank-reference generation or brittle source ordering.
- Updated trust-action guards for authenticated private-evidence ownership, requester-side Member Witness focus, responder privacy, current Community Confirmation wording, Vault pilot fulfilment, and the current one-authorized-community TrustSlip privacy model.
- Fixed two genuine frontend contract defects: public Shop follow actions now expose an accessible `Shop follow controls` group label, and the public TrustSlip professional-profile micro-label no longer uses forbidden positive letter spacing.
- Fixed one genuine backend regression introduced during later privacy hardening: detailed public TrustSlip verification still exposes only the authorized primary community, but its public-safe option now again includes active-member count, eligible-response count, relay readiness, instant-pulse readiness, status, last-confirmation and plain-language guidance. No private contacts, wider community footprint, phone numbers or email addresses are exposed.
- Added backend regression coverage for the restored readiness keys and explicit private-contact exclusions. Verification passed: both targeted audits, 36 focused TrustSlip/member-verification backend tests, the complete protected-button freeze suite, `git diff --check`, TypeScript, and the 328-module production frontend build.
- Honest residuals: the protected suite passes but its browser stage logs an existing duplicate React key warning. Focused ESLint on the touched public TrustSlip paper also finds the pre-existing unused `publicIdentityPath`; the production TypeScript build passes, and neither unrelated warning was changed in this repair.

# Join search navigation and owner discovery control - 2026-11-19

- Owner phone evidence showed that `/join` had only a bottom `Leave join journey` link and no visible control back to the preceding Welcome gateway. The shared entry shell now supports the existing stable circular back control, and Find Community uses it to return explicitly to `/welcome`.
- Live API checks proved the search endpoint was healthy but returned zero results for every tested name because production had zero communities opted into search. This was a rollout/configuration gap, not a text-matching failure: the privacy migration correctly defaulted every existing community to `search_join_enabled=false`.
- Community owners can now open the existing `Joining setting` disclosure on Join Requests and separately choose whether people may find that community and ask to join. Search admission remains an independent contract with only `Committee Voting` or `Instant Join`; changing it does not alter invitation admission or expose another private community.
- The no-result message now explains the first useful actions: check the spelling or GSN community ID, then ask the owner to turn on public join requests. Invitation links continue to work while discovery is off.
- Verification passed: entry-flow, Join Requests layout, and membership-admission audits; the corrected-entry Pixel 5 journey; the 390 x 844 Join Requests smoke including a real mocked search-settings PATCH; 13 corrected-community-entry backend tests; TypeScript and the 328-module production build; and the complete protected-button freeze suite.
- Honest residual: this code does not silently bulk-publish existing communities. At least one authorised owner must deliberately enable `Allow people to search for this community and ask to join` before that community appears in public search. The protected suite still logs the unrelated pre-existing duplicate React key warning while passing.

# Simplified community join entry - 2026-11-19

- Owner phone review identified two unnecessary layers: the voluntary community-search screen repeated its purpose in a large hero and duplicate exit link, while recognised invitation traffic stopped at an extra `Open your invitation path` gateway before the real invite form.
- `/join` now keeps one compact task: `Find a community`, one short instruction, one name-or-GSN-ID field, one `Search` action, and the existing `Back to welcome` control. The duplicate `Leave join journey` footer is removed only from this screen.
- Recognised invitation intent now bypasses Welcome and opens the dedicated `/join/:code` invitation route directly. QR policy and other non-lane query context remain preserved; stale entry markers and code aliases are removed from the forwarded URL.
- Voluntary discovery and invitation entry remain separate contracts. A no-code Join choice still opens `/join`; a recognised code opens `/join/:code`. No search API, invitation API, admission rule, permission, schema, create-community route, or authenticated navigation changed.
- Verification passed: focused ESLint, entry-flow polish audit, entry copy/response audit, TypeScript and the 328-module production build, the complete Pixel 5 corrected-community-entry smoke covering direct invitation forwarding, search results, join request submission, gateway switching, identity creation, activation and community creation, and the broad protected-button freeze suite. The protected browser sweep still logs its unrelated pre-existing duplicate React-key warning while passing.

# Dashboard identity-reading action symbols - 2026-11-19

- Owner phone review marked the three unrelated decorative objects on the right edge of the expanded Dashboard `Identity & trust` reading rows.
- The duplicate shield, globe and certificate artwork is replaced with one consistent gold-white right chevron. The chevron now communicates the real behavior: each complete row opens its corresponding Trust, wider-identity or TrustSlip destination.
- The meaningful realistic 3D object on the left of each row remains unchanged. Row labels, values, descriptions, routes, pointer guards, hit areas, grid dimensions, neon frame and the frozen Market Wisdom section are unchanged.
- The Dashboard phone audit now requires the shared chevron and rejects restoration of the retired `endIcon` contract.
- Verification passed: focused ESLint, Dashboard phone-button, Dashboard action and Dashboard button-inventory audits, the Dashboard passport/hitbox browser audit at phone width, TypeScript and the 328-module production build, and the broad protected-button freeze suite. The protected browser sweep still logs its unrelated pre-existing duplicate React-key warning while passing.

# Simplified Welcome intent gateway - 2026-11-19

- Owner phone review showed the Welcome gateway repeated each choice and mixed a phone-install promotion into the decision between creating, finding and signing in.
- The screen now presents three concise choices only: `Create community` with the primary `Start` action, `Find a community`, and `Already a member? Sign in`.
- The repeated `No invitation needed` helper and the `Keep GSN nearby` installation card are removed from Welcome only. Installation guidance remains available on the established login and activation surfaces.
- Create-community, voluntary community discovery, existing-member sign-in and signed-in continuation routes are unchanged. No backend endpoint, admission rule, permission, schema, authenticated navigation or frozen Market Wisdom surface changed.
- Verification passed: entry-flow polish and entry copy/response audits, the complete Pixel 5 corrected-community-entry journey, TypeScript and the 328-module production build, and the broad protected-button freeze suite.
- Honest residuals: the separate broad link-contract audit remains red on six unrelated pre-existing PWA and Shop assertions. The protected suite passes but still logs the existing duplicate React-key warning.

# Universal active-community search - 2026-11-19

- Owner production review confirmed the Find Community screen still returned no results. Live API and Render Postgres checks proved the endpoint was healthy, but all 15 active non-default communities retained the earlier search_join_enabled=false rollout default.
- The product owner explicitly removed the discovery permission: every active, non-system community is now searchable by name or GSN community ID. Inactive, dormant, closed and internal default communities remain excluded.
- Search visibility no longer grants admission. Each community's separate search-request rule remains authoritative: verified requests either use Instant Join or Committee Voting, including the existing bounded admin override where configured.
- The owner-facing search visibility checkbox and hidden-state copy are removed. Owners still control what happens after a person asks to join.
- The legacy search_join_enabled field remains temporarily for backwards compatibility, always resolves true for active-community search contracts, and is normalised true for active production communities by migration 20261119_universal_clan_search.
- Verification passed: 14 corrected-entry backend/migration tests, both focused phone smokes, the production frontend build, and the full protected-button-freeze audit.

# Existing-account sign-in recovery - 2026-11-20

- Owner phone review showed an existing member entering the Create Community identity step and receiving a red `Phone number already registered` error above the full creation form.
- A registered phone or email now replaces that form with a calm existing-member state and one primary `Sign in` action. `Use different details` remains a quiet secondary escape for an accidental identifier.
- Sign In receives the identifier through private router state, prefills the existing username field, explains that the account already exists, and opens the normal authenticated destination. The creation draft is cleared before leaving so personal details do not remain on the shared entry screen.
- No account, password, authentication, activation, community-creation or admission rule changed.
- Verification passed: entry-flow polish, entry copy/response, the complete Pixel 5 entry smoke including registered-account recovery and prefilled Sign In, the production frontend build, and the full protected-button-freeze audit.

# Context-driven community entry lanes - 2026-11-20

- Owner review clarified that GSN must use known entry context instead of showing Create Community, community joining and Sign In together after intent is already known.
- Cover now sends known Create Community intent directly to `/create`, known invitation intent directly to `/join/:code`, and known existing-member intent directly to `/login?force=1`. Only an untagged general visit opens the compact Welcome intent gateway.
- Recognised invitation entry remains mode-aware: `instant_invite` approves membership immediately and sends a new identity to protected activation; `community_vote` stays pending; an admin can override voting only when the saved admission policy authorises it.
- Invitation forms now ask new people only for full name, phone and country. Existing-GSN-ID reuse asks only for the existing ID, full name and phone. Work, birth, residential and written-note fields are removed from the entry gate and are no longer submitted.
- Voluntary community search asks for community, identity and verified phone only. The optional joining note is removed from the screen and request payload. Every active, non-system community remains searchable; discovery still does not force admission, and inactive, dormant, closed or internal default communities remain excluded.
- Verification passed: focused ESLint, entry-flow, entry/auth, entry-copy and existing-community invite audits; the Pixel 5 corrected-entry journey including direct Cover invitation routing and a note-free search request; 13 corrected-community-entry backend tests covering instant, voting and bounded admin override; TypeScript; the 328-module production build; and the complete protected-button-freeze suite.
- Honest residual: the protected browser sweep passes but still logs the unrelated pre-existing duplicate React-key warning.

# Bounded Companion and stale join-review retirement - 2026-11-20

- Owner phone evidence showed one join review occupying three competing Dashboard layers: the blocking Attention Guide, the Action Inbox card, and the fixed Companion alert. The same `Pending join request` could return after the reviewer had already answered it.
- The backend root cause was a legacy fallback that treated approval notifications without an exact `request_id` as actionable forever. Legacy community-level review notices now follow the live pending queue, active membership and this reviewer's vote. When no personal review remains, the notification is marked read and returned as resolved/non-actionable.
- The phone Dashboard Attention Guide no longer opens automatically. It stays as a compact reminder until the member chooses to open it, so it cannot repeatedly cover the page or prevent normal scrolling.
- Dashboard no longer emits a second Companion toast for the same Action Inbox/guidance item. Special community confirmations and notice-board events remain eligible; ordinary actionable reminders continue on other screens.
- Companion repeat delivery is now bounded to at least two hours for every priority, and the configured daily limit also applies to urgent reminders. Dismissing a specific toast retains the existing 14-day suppression.
- Verification passed: 86 join-request backend tests, Dashboard action audit, Dashboard attention semantics, Companion interruption audit, TypeScript, the 328-module production build, and the complete protected-button-freeze suite.
- Honest residual: the protected browser sweep passes but still logs the unrelated pre-existing duplicate React-key warning.

# Shop Gallery mobile image-upload resilience - 2026-11-20

- Owner phone evidence showed a Shop Gallery item reaching the final Review step with its picture and details intact, then failing before publication with the generic browser/connection error.
- Code tracing found two concrete reliability gaps: Shop Gallery passed ordinary phone pictures through unchanged until they exceeded the full 10 MB server source ceiling, and the shared verified Marketplace image upload aborted after 60 seconds even though mobile transfer plus server image preparation could still be progressing.
- Shop Gallery now prepares pictures to the server's existing 4 MB published-image ceiling before upload. The authenticated `/marketplace/media/image` route remains authoritative and still decodes, verifies, normalises and bounds every image; no format, authentication, permission, product-schema or backend quality rule changed.
- Verified Marketplace image upload now allows up to three minutes for slow mobile transfer and server preparation. Recoverable network/timeout feedback no longer tells the member to reopen GSN and risk losing context; it confirms the current form remains open and asks the member to keep GSN open before retrying.
- Regression coverage in the media-quality audit now pins the 4 MB Shop Gallery preparation target, three-minute verified-image timeout and form-preserving recovery language.
- Verification passed: focused ESLint, media-quality and Shop Assets slot audits, TypeScript, the 328-module production build, both 390 px Shop Assets/public Shop Gallery browser smokes with no horizontal overflow, and the complete protected-button-freeze suite.
- Honest residual: the screenshots do not expose the failed request status or selected file size, and Render log access had no confirmed workspace in this session. The exact production request failure therefore remains unproven; the reported handset/file should be retried after deployment to confirm the live network path.
- The protected browser sweep passes but still logs the unrelated pre-existing duplicate React-key warning.

# 2026-11-20 Ã¢â‚¬â€ Brainstorming record reconciled with canonical commercial summary

- Reconciled the supplied `GSN Brainstorming Summary and Working Decision Record` against the existing commercial, Spotlight, financial-engine, and TrustSlip records.
- Added `docs/GSN_BRAINSTORMING_RECONCILIATION_AND_WORKING_DECISION_RECORD_2026-11-20.md` as the consolidated management record.
- Confirmed that the new record does not require a strategic reversal: GSN remains a community commerce and opportunity network with a promotion-led mixed-income direction and an evidence/TrustSlip foundation.
- Preserved settled Spotlight terms: GBP 0.50 per Pipeline Credit, 30 scheduled opportunities, 10/10/10 daypart allocation, scheduled opportunity as the purchased unit, no five-person target or ceiling, no purchase reset of viewer frequency, and ten seconds as a planning baseline.
- Added the record's useful clarifications: payer and participant separation, concentrated Scottish merchant-pilot recommendation, unresolved Demand Box charging, free-layer cost ownership, accounting boundaries, founder-effort costing, and external support-claim verification.
- Corrected overreach risks: promotion is a chosen experiment rather than proven revenue; Community Domain, institutional activation, embedded-first TrustSlip, overnight promotion, and candidate prices remain recommendations; public discovery does not force private or historic records public.
- No product behaviour, payment state, schema, forecast, external communication, or deployment changed.
- Security boundary: the supplied attachment included an unrelated session/account dump. It was excluded completely and no sensitive material was copied into the repository. The exposed session should be revoked by the product owner.

# 2026-11-20 Ã¢â‚¬â€ Public discovery, Spotlight and merchant-pilot current-revision audit

- Audited the supplied Public Discovery, Spotlight and Merchant Pilot Protocol against revision `cabbfb04048e418a86ef16390c32cfa685dead5c` without changing product behavior, payment state, environment, forecast, external communication or deployment.
- Added `docs/GSN_PUBLIC_DISCOVERY_SPOTLIGHT_MERCHANT_PILOT_CURRENT_REVISION_AUDIT_2026-11-20.md` with a preservation map, proposed decision defaults, minimal implementation sequence, test advertiser report, metric dictionary, negative purchase/remedy trace, Community Domain service sheet, Demand Box recommendation, Scottish pilot design and sponsor boundary.
- Confirmed the central gap: anonymous direct public-shop viewing and community-bound shop discovery exist, but global public shop/offer discovery does not. A new public projection must preserve the existing community directory and use explicit publication authority.
- Confirmed the commercial Spotlight chain is not connected: canonical `paid_spotlight.day` remains unconnected, current pacing defaults to 10 qualifying rounds rather than 30 scheduled opportunities, and current recognized-viewer frequency is two plus a bounded Demand Box exception rather than five with sixth suppression.
- Confirmed existing presentation integrity, exposure evidence, owner analytics, house-campaign reporting and advertising-settlement structures should be reused rather than rebuilt.
- Confirmed the current Community Domain package remains a six-month no-charge pilot and GBP 24/GBP 40 remain candidate prices. Demand Box currently keeps five-open-request/24-hour and 48-hour-expiry boundaries with no discovered per-reply charge.
- Release verdict: no paid public merchant offer is ready. The next decision is whether to authorize the narrow connection sequence and adopt the proposed timezone, dayparts, late-booking, legacy-publication and whole-credit pilot-remedy defaults.
- Security boundary: the new attachment again ended with an unrelated live session/account dump. It was excluded and not copied. The product owner should revoke the exposed session and remove unsafe copies.

# Public Shop real-product shelf continuity - 2026-11-20

- Owner phone evidence showed the signed-in Public Shop placing the first empty numbered `Add another product` card between real products. With an early gap, only four real items could appear before the large add card while later products were pushed below it or behind `Show more`.
- Products & Services now opens with the first six real products consecutively, independent of gaps in their numbered storage spaces. The progressive owner add card renders only after every real product; when more real products remain hidden, the add card remains behind `Show more` with them.
- The add card still targets the exact authoritative first-empty numbered space, still performs no write on open, advances after save, returns after permanent deletion, disappears at twelve occupied spaces, and remains owner-only. Product records, numbering, media, APIs, permissions and backend contracts are unchanged.
- Visitor and owner shelf continuity now use the same visual ordering rule. Visitors still receive only the passive coming-soon/shop-message card, and their `Show more` count still names only hidden real products; owners also count their hidden actionable card.
- Updated the frozen screen specification and freeze policy to supersede the earlier owner numbered-position presentation detail without changing the twelve-space capacity or exact write target.
- Verification passed: focused ESLint, Public Shop button inventory audit, the focused 390x844 progressive-shelf browser smoke, TypeScript and the 329-module production build, the isolated Dashboard passport guard, and the complete protected-button-freeze suite. The protected browser sweep still logs its unrelated pre-existing duplicate React-key warning while passing.

# 2026-11-20 Ã¢â‚¬â€ Corrected Public Discovery, Spotlight and Merchant Pilot implementation protocol

- Added `docs/GSN_PUBLIC_DISCOVERY_SPOTLIGHT_MERCHANT_PILOT_CORRECTED_IMPLEMENTATION_PROTOCOL_2026-11-20.md` as the sanitized version 1.1 implementation handoff.
- The protocol corrects commercial interpretation without rewriting the completed source audit: GBP 0.50 buys one Pipeline Credit and 30 genuine scheduled opportunities split 10/10/10; mere consideration is not supplied delivery; the five-view founder threshold is preserved; entitlement, genuine supply, impressions, shortfall and remedy remain separate evidence.
- The current task authorizes protocol preparation only. It does not authorize production code, public exposure, payment activation, merchant/sponsor contact, owner notices, deployment or forecast revision.
- Limited revision check: current checkout `87bc51b57a9a16da4f9bfc9518b25aff966a6f33` differs from audited code revision `cabbfb04048e418a86ef16390c32cfa685dead5c` only in the Public Shop shelf presentation among relevant paths. No audited discovery, payment, Pipeline Credit, Spotlight pacing/frequency, advertising-settlement, Community Domain or Demand Box backend owner changed.
- Corrected the commercial register so the 10/10/10 allocation remains settled while the exact `Europe/London` clock boundaries remain a proposed paid-pilot setting requiring resolution.
- Existing audit facts and no-release verdict remain valid: public cross-community shop/offer search and the complete canonical paid Spotlight chain are not implemented, and live payment remains unapproved.
- Security boundary: the supplied attachment contained a live account/session export after the protocol. It was excluded completely. The product owner should revoke the exposed session, remove unsafe copies and sign in again before treating the account as secure.

# 2026-11-20 Ã¢â‚¬â€ Public merchant discovery Slice 1 candidate

- Implemented the authorized public merchant discovery slice as a separate explicit publication authority. Legacy products receive no publication row and remain excluded until their owner confirms them product by product.
- Added anonymous `GET /marketplace/public-discovery`, owner preview and owner publication-state endpoints. Search fails closed unless both `GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED` and `GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED` are enabled.
- Added `/discover` outside the authenticated shell and `/app/shop-control/public-discovery` inside Shop Control. No pre-auth bottom navigation was introduced.
- Safe results exclude community membership, private contacts, exact locality, TrustSlip evidence, private requests, Vault content and administration data. Counts, suggestions and pagination are computed only after privacy and availability projection.
- Added migration `20261120_public_merchant_discovery` with no backfill: one explicit publication table and one privacy-minimised search-evidence table.
- Existing public-shop analytics now retain the `public-discovery` source for shop visits, qualified product opens and contact taps. No second analytics engine was added.
- Payments, Pipeline Credits, Spotlight, TrustSlip, direct public shop links and authenticated community Marketplace behavior were not changed.
- Defaults remain safe: the discovery gate is off; no environment was changed; no live indexing, owner notice, outreach, payment activation or deployment occurred.
- Verification passed: 11 combined shop-privacy/discovery tests, the production frontend build, route-fallthrough audit, Shop Control button inventory and Public Shop button inventory.
- Honest limits: the candidate scans at most 500 published authority rows before full projection; seller-response/purchase outcomes are not inferable and remain unimplemented; broader scale needs an indexed projection.
- Honest residual: the broad link-contract audit remains red on six unrelated existing assertions in PWA install, Shop Assets and older Public Shop link/copy focus behavior. The new route audit and both directly affected shop inventories pass.
- Full response examples, defaults, migration and rollback are recorded in `docs/GSN_PUBLIC_MERCHANT_DISCOVERY_SLICE_1_IMPLEMENTATION_REPORT_2026-11-20.md`.

# 2026-11-20 - Spotlight Slice 2 operational-theatre refinement

- Reconciled the safely extracted Command Centre detail from the later supplied protocol into repository protocol 1.3. The unrelated account/session export appended to that attachment was excluded completely and no credential or personal account data was copied into the repository.
- Extended only the feature-gated `GSN_SPOTLIGHT_SLICE2_SIMULATION_V1_ENABLED` path. Live `paid_spotlight.day` remains disconnected; no payment, credit debit, live booking, live capacity reservation, campaign activation, customer promise, deployment or production flag changed.
- `/app/command-center/gsn-campaigns` now provides simulation-only date, region and authoritative-timezone planning inputs; separate programme-type, funding and status filters; a programme tray; day/week views; a selected-programme inspector; and the existing equivalent accessible list.
- The board now states the overnight boundary truthfully: morning, afternoon and evening retain 10/10/10 allocation, while overnight has zero allocation and `no_active_allocation_policy`. The recorded IANA programme timezone is authoritative and browser/device timezone cannot rewrite it.
- Added a deterministic rejected-change proof: adding another community to a one-credit booking is rejected under the current test parameter, while entitlement, quote, live booking, live capacity and live credit remain unchanged.
- Corrected lifecycle language: `correction_hold` is retained as an existing correction authority but is not advertised as a general pause/resume control. Permanent `withdrawn` remains separate.
- Added C1-C11 operational-theatre acceptance checks to the corrected protocol. Unknown capacity is explicitly not unlimited, planned/reserved/supplied/impression/reach/shortfall concepts remain separate, and programme type is separate from funding classification.
- Verification passed: 5 focused Spotlight Slice 2 tests including DST/browser-timezone and rejected-change proofs; the connected 64-test discovery/Spotlight backend suite; the admin GSN campaign audit; Python compilation; scoped diff check; and the 331-module production frontend build.
- Honest residual: the board is a reviewable simulation, not a live scheduler. It does not persist schedule rearrangements, provide drag-and-drop, or expose a real general pause/resume operation. Exact live audience pricing, service clock, capacity/headroom, remedies, privacy aggregation and atomic funding-to-booking connection remain decisions.

# 2026-11-20 - Discovery and Spotlight Slice 2 bounded completion

- Preserved candidate `ec9eae347a35d04db1d366dc7d371d1d9c424867` and protocol 1.3 while completing only the authorised working-branch gaps. No deployment, production activation, real payment, outreach, owner notice or `main` promotion was performed.
- Public discovery now cancels stale responses with a monotonic request sequence, reports raw scanned authority rows separately from evaluated rows, and preserves truthful partial/zero-result wording. Historical evidence is explicitly marked coverage-unknown when records predate measurement; a focused migration test proves both historical and clean-install paths.
- Spotlight preview reservation is atomic across the whole programme, so a rejected programme retains no partial daypart capacity. Delivery state remains `shortfall_outstanding` until an idempotent remedy is actually applied.
- Added a test-only stateful rehearsal using canonical customer Pipeline Credit, pacing, exposure and frequency services. It proves 30/30 fulfilment, 29/30 shortfall, outstanding-to-applied remedy, idempotent remedy retry, fifth-view eligibility, sixth-view suppression, rejected reservation and fresh-session batch recovery.
- Connected the Command Centre validated review media, audience, service date, timezone, region, permitted windows and expiry to preview input. Per-item 10/10/10 allocation is displayed, and any changed draft input invalidates the old preview fingerprint.
- Verification: 14 focused discovery/Spotlight tests plus one historical migration test passed; admin GSN campaign, action-response and trust-action audits passed; production frontend build passed with 331 modules; Alembic has one head; Python compilation and diff checks passed.
- Honest residuals: the reference board remains a deterministic contract demonstration, not a persistent paid scheduler; live `paid_spotlight.day` remains disconnected; the absolute-window pacing authority must distinguish missed from supplied before a paid guarantee; the broad protected suite remains red only on the pre-existing missing mobile visual fixture for `/app/shop-control/public-discovery` and still logs the unrelated duplicate React-key warning.

# 2026-11-21 - Spotlight Slice 3 disabled commercial candidate

- Preserved baseline `8b582b614ee6e2843a5dfb375a117f7c74b92459` and connected `paid_spotlight.day` through existing Pipeline Credit, measured-capacity, Spotlight presentation, exposure, frequency and Command Centre authorities. No second wallet, scheduler, impression ledger or purchase route was introduced.
- Added additive commercial booking, capacity, allocation, individual opportunity, remedy and audit records. Existing Spotlight, Pipeline Credit, payment, privacy, discovery and historical campaign rows are not rewritten.
- Enforced the approved basic contract: active GBP policy of two credits per pound, one credit for thirty scheduled opportunities, fixed 10/10/10 allocation, no viewer/enquiry/sale guarantee and same-advert/day suppression after five qualifying views by a recognised person.
- Corrected the delivery boundary: candidate selection, lease issuance and elapsed schedule slots do not count as supply. Only a validated browser-visible presentation acknowledgement consumes a persisted obligation; the existing timed authority records qualifying impressions separately.
- Added measured regional capacity with atomic reservation, IANA/local-date scheduling, DST-safe UTC bounds, automatic due-booking reconciliation, traceable shortfall and idempotent Pipeline Credit remedy. The simulated 300 limit is not used.
- Extended the existing Command Centre board rather than redesigning it. It previews measured capacity/conflicts, invalidates stale previews, shows funding classification and separates purchased, reserved, supplied, missed, impressions and privacy-protected reach. Hold/resume remains distinct from permanent withdrawal.
- Corrected the missing mobile visual route fixture for `/app/shop-control/public-discovery`.
- Focused verification passed: 46 backend contracts, one Alembic head, Python compilation, the 331-module frontend build, admin campaign audit and all 61 mobile visual route fixtures.
- Release boundary preserved: no deployment, `main` promotion, real payment, production spending, public-discovery activation, outreach, owner notice or promotion.
- Honest blockers: merchant earned-revenue settlement is not connected because the existing settlement authority is house-only; real cash acquisition is disconnected; safe live headroom still needs production telemetry/PostgreSQL simultaneous-load evidence; delivery-cost, overhead and community-allocation policies remain unapproved.
- Complete trace, verification and rollback: `docs/GSN_SPOTLIGHT_SLICE3_IMPLEMENTATION_REPORT_2026-11-21.md`.

# 2026-11-21 - Spotlight Slice 3A delivery-integrity completion

- Preserved baseline `58506d0c60d27f773a1dd70099ab1bfaa309e9a4`, the existing `paid_spotlight.day` workflow and the Command Centre theatre. No second scheduler, wallet, impression ledger, settlement route or purchase route was added.
- Commercial serving now binds final presentation leases only to the currently due scheduled opportunity. Repeated presentations in one turn reuse it; future turns remain reserved; candidate consideration does not count; visible acknowledgement and qualifying impression remain separate evidence.
- Added exact booking/opportunity attribution for commercial presentations. Overlapping bookings no longer inherit campaign-wide impressions, and recognised reach is deduplicated within the booking report scope with the existing privacy threshold.
- Pipeline Credit restoration now creates a durable remaining-service obligation. Replacement bookings consume it FIFO, fulfillment closes it, withdrawal releases it, and original shortfall, restored credit, replacement service and cash refund remain distinct.
- Added non-posting settlement readiness for merchant-paid, sponsor-funded, gifted, waived and house activity. Cash confirmation and closed service obligations are required before revenue can be called earned; direct cost and community allocation remain unresolved rather than defaulting to zero.
- PostgreSQL simultaneous tests passed: exactly one buyer won final capacity, the loser had no debit or abandoned reservation, same-quote retries created one booking/debit, and remedy retries created one restoration/obligation. Final GitHub run `44850607912`, job `136680814165`: 6 passed with none skipped.
- Focused local verification passed: 36 backend contracts, one Alembic head, Command Centre audit, production frontend build and diff check.
- Two broad contracts were corrected after CI truthfully exposed stale pre-Slice-3 assertions: the expected Alembic head now names Slice 3A, and the Slice 2 reference board now records the canonical service as connected while retaining `live_customer_promise=false`. Final full repository job `136680814498` passed 1,850 tests with 30 skips and 2 warnings.
- Release boundary preserved: no deployment, payment activation, public-discovery activation, owner notice, outreach or `main` promotion.
- Honest blockers: real cash and settlement posting remain disabled; live headroom still needs production telemetry; direct-cost, community-allocation, cash-refund/customer-remedy and final live-service policies remain unapproved; historical records are preserved without fabricated exact-attribution backfill.
- Complete trace and rollback: `docs/GSN_SPOTLIGHT_SLICE3A_COMPLETION_REPORT_2026-11-21.md`.

# 2026-11-21 - Spotlight commercial release-readiness package

- Accepted tested revision `f243d2685b7c4732b40d3c8861e81d03ba55e0e6` and final candidate `29b06f02bde92652901dad5c4b9df01fcefd8133` as the disabled Slice 3A engineering baseline. No completed scheduling, credit, frequency, attribution, restoration or Command Centre behavior was reopened.
- Added `docs/GSN_SPOTLIGHT_COMMERCIAL_RELEASE_READINESS_2026-11-21.md` covering production-capacity measurement, draft commercial terms, cost and liability policy, payment and settlement integration, a bounded Aberdeen merchant pilot, release controls, rollback and a four-part decision register.
- Honest no-go finding: paid release remains blocked by absent production capacity evidence, a legacy cash-top-up conversion that does not implement two Pipeline Credits per GBP 1, disconnected acquisition checkout, and a persisted settlement authority that remains house-campaign-only.
- Additional safety findings: `GSN_PAYMENT_OPERATIONS_ENABLED` is broader than Spotlight and the paid-Spotlight flag is not a server-side pilot-cohort control. The package recommends a service-scoped payment gate and explicit cohort entitlement before any live pilot.
- Recommended capacity default is evidence-driven rather than invented: at least 14 consecutive observation days, conservative lower-tail supply, existing obligations deducted, 50% launch safety factor and initially no more than one paid package per community/day.
- Proposed pilot remains deliberately small: one Aberdeen community, up to five verified merchants, ten bookings, GBP 5 gross service value, a GBP 5 held remedy reserve, GBP 100 external-spend ceiling and 12 operator/support hours. These are launch recommendations, not observed demand or cost.
- No runtime code, schema, environment, payment state, production data, customer terms, outreach, deployment, public-discovery activation or `main` branch changed.

# 2026-11-21 - Spotlight Slice 4 disabled payment and settlement integration

- Preserved baseline 8047ac5884eb1e30683bc3c345f9bfecfc04203c and the completed Spotlight scheduling, delivery, frequency, reporting, Command Centre and Pipeline Credit authorities. No second wallet, scheduler, payment system or revenue ledger was added.
- Connected versioned acquisition packs to canonical expected-payment/bank reconciliation. Enforced packs preserve GBP 1 = 2 Pipeline Credits; GBP 8 allocates exactly 16 credits only after full confirmed payment. Partial, duplicate, overpayment, currency-mismatch and stale-pack behavior is focused-tested; legacy top-up history is not retroactively converted.
- Added cash-backing applications from reconciled acquisitions to paid Spotlight spends and extended the existing advertising settlement authority for merchant/sponsor bookings. Cash remains deferred until delivery and all restored-service obligations close; gifted, waived and house activity remains outside this customer-revenue path.
- Added community/global merchant/operator pilot entitlements at acquisition, reconciliation, quote, spend and booking boundaries. Added a Spotlight-specific payment gate beneath the existing global payment safety authority; both default disabled.
- Added measurement-only community/date/timezone telemetry over existing presentation and exposure records. It creates no paid commitment and explicitly refuses to equate candidate selection, elapsed time or repeated presentation with supplied paid turns.
- Added migration 20261121_spotlight_slice4_payments, focused Slice 4 service tests, a migration round-trip test and upgraded Slice 3 fixtures to use real reconciled cash backing.
- Verification passed: 36 focused Slice 4 and adjacent regression tests, the corrected single-head migration contract, Python compilation/application import, diff checks, and the complete backend repository suite with 1,857 passed and 30 skipped.
- Honest release status: no deployment, production flag, real payment, public-discovery activation, outreach, owner notice or main promotion. Capacity remains unmeasured. PostgreSQL Slice 4 migration/concurrency evidence is absent because no disposable PostgreSQL test URL is configured. Tax, costs, community allocation, cash-refund execution and final customer-remedy policy remain unresolved.
- Full implementation, telemetry, decision and rollback record: docs/GSN_SPOTLIGHT_SLICE4_IMPLEMENTATION_REPORT_2026-11-21.md.
# 2026-11-21 - Spotlight Slice 4A verification and isolation completion

- Preserved baseline `c6af3615301c37b17b72dd55071bd142b3473a70` and all completed Slice 1-4 authorities. No second wallet, scheduler, payment route or revenue ledger was introduced.
- Extended the established PostgreSQL concurrency workflow with six Slice 4A cases and a hard requirement of 12 passed, 0 skipped across the combined PostgreSQL gate. Coverage includes migration round-trip, pack constraints, confirmation/allocation races, simultaneous cash-backed spend, refund-versus-spend, entitlement revocation, settlement rollback and settlement idempotency.
- Corrected measurement boundaries to separate overnight 00:00-05:00 from morning, afternoon and evening. Overnight is explicitly excluded from sellable-capacity evidence; final leases, scheduled opportunities, genuine supply, visible presentation and qualifying impression remain separate counts.
- Added DST/local-date proof for 23-hour and 25-hour Europe/London dates and a 24-hour Africa/Lagos date. Measurement remains read-only and creates no paid obligation.
- Preserved the global payment emergency stop and proved the Spotlight-scoped gate cannot enable unrelated operations. Paid Spotlight still requires both gates plus active merchant/operator entitlement at acquisition, payment application, quote, spend and booking boundaries. Honest caveat: changing the global gate is intentionally broad and must be reviewed separately.
- Serialized expected-payment confirmation, aligned acquisition/refund/spend lock order and preserved confirmed late cash on an explicit permission hold. Safe retry allocates once; refund classification remains distinct from bank disbursement.
- Added explicit pending-policy statuses for processing cost, direct delivery cost and community allocation. Merchant/sponsor reports return unknown amounts while policy is pending; historical house settlement remains recorded.
- Local full backend verification passed outside the Windows restricted-token temp-directory defect: 1,861 passed and 36 infrastructure-dependent skips. Alembic has one head, `20261121_spotlight_slice4a_completion`. PostgreSQL acceptance is determined only by the candidate GitHub job reporting exactly 12 passed and zero skipped; local infrastructure skips do not count as evidence.
- Release boundary preserved: no deployment, live payment, production flags, public-discovery activation, owner notice, outreach or `main` promotion.
- Full implementation, gate matrix, telemetry examples, policy choices and rollback: `docs/GSN_SPOTLIGHT_SLICE4A_COMPLETION_REPORT_2026-11-21.md`.

# 2026-11-21 - Spotlight post-Slice 4A operational-readiness proposal

- Accepted exact tested candidate `3256ad8dfe18873cd70b64ea9496b1196541a2b4` without reopening completed payment, booking, settlement, reconciliation or concurrency work.
- Added `docs/GSN_SPOTLIGHT_POST_SLICE4A_OPERATIONAL_READINESS_2026-11-21.md`, defining the smallest measurement-only production proposal: backend-only deployment, current Alembic head, all financial/commercial/write/discovery flags explicitly off, one admin-only daily aggregate report and no acquisition, entitlement, booking or capacity seeds.
- Recorded the honest boundary that viewer-triggered leases and visible/qualifying presentations are evidence inputs, not automatically sellable capacity or supplied paid opportunities. Fourteen valid local days, separated into overnight/morning/afternoon/evening, are required before a separate capacity decision.
- Defined daily evidence files, hashes, report columns, quality checks, named operator roles, stop conditions, deployment and conservative rollback. A dedicated measurement-route flag does not exist; immediate access control is admin-session revocation plus application rollback.
- Identified remaining commercial, accounting, privacy, advertising-recognition and customer-contract decisions. No deployment, environment change, migration execution, payment activation, customer-term publication, outreach, public-discovery activation or `main` promotion was performed.

# 2026-11-21 - Spotlight measurement-only executable release ticket

- Accepted documentation revision `10fe20e5c0eed81371eab992ea9d675d9e28ca09` and preserved technical baseline `3256ad8dfe18873cd70b64ea9496b1196541a2b4`; completed Spotlight commercial implementation was not reopened.
- Added `docs/GSN_SPOTLIGHT_MEASUREMENT_ONLY_RELEASE_TICKET_2026-11-21.md` with exact production identities, deployment revision, six-revision migration path, backup gate, smoke tests, fourteen-day procedure, application-first rollback, interpretation boundaries and a genuine-blocker-only GO/NO-GO checklist.
- Corrected the earlier environment proposal: only paid Spotlight, paid commercial workflow and public discovery must be false/absent. The broad global payment gate and existing member-credit, lifecycle, reconciliation and retention controls must be preserved byte-for-byte because forcing them off could interrupt unrelated or established GSN functions.
- Read-only Render inspection found production app revision `f12bd162dc33934b6b008c6ca92e605ec0ddd168`, deploy `dep-dc00avui0phs73bbedj0`, and database revision `20261119_universal_clan_search`. Runtime environment values were not exposed, so a named operator's Render Dashboard attestation remains a genuine blocker.
- Added focused route proof in `gmfn_backend/tests/test_spotlight_measurement_release_route.py`: non-admin access is rejected; authorised output is aggregate, versioned, four-daypart, privacy-protected and read-only. The route/payment-isolation selection passed `5 passed, 7 deselected`.
- Rehearsed the old production application against the candidate schema in a disposable database: health returned `200` and the historical house-settlement query succeeded. Rollback remains application-first; automatic schema downgrade is not authorised.
- Added a fourteen-day CSV evidence register and daily report template under `docs/templates/`. The documents explicitly prevent observed leases, presentations or impressions from being represented as genuinely supplied paid scheduling opportunities.
- No deployment, production environment change, payment activity, paid booking, customer publication, merchant contact, public-discovery activation or `main` promotion occurred. Ticket remains NO-GO until its eight named blockers are closed under separate authorisation.

# 2026-11-21 - Command Centre official publisher mobile polish

- Enhanced the existing platform-admin route `/app/command-center/gsn-campaigns` without changing its backend, permission, publication, exclusion, schedule, payment or audit contracts.
- Reworked the phone-first hierarchy around the approved reference: compact Official Publisher hero, explicit GSN-HOUSE authorship, current audience/media/delivery summary and a three-step Audience / Message / Schedule progress strip.
- Moved the primary preparation journey ahead of inventory and simulation detail: choose communities, prepare the announcement, then use the single `Review and publish` action. Existing review-before-publish, batch recovery and idempotent publication behavior is unchanged.
- Kept campaign operations, the protocol 1.3 programme board and governance available after the primary workflow rather than allowing them to dominate the first surface.
- Added route-scoped responsive CSS with compact cards, stable mobile fields, navy/gold/cyan styling and 390px handling. No shared design system or frozen Dashboard Market Wisdom styling changed.
- Updated the focused publisher audit to lock the new hierarchy and responsive stylesheet. Verification passed: focused campaign audit, TypeScript no-emit check, production frontend build, protected-button freeze audit and diff check.
- Honest limitation: the authenticated admin route was not exercised as a phone screenshot in this pass; source, type, contract and production-build verification all passed.

# 2026-11-21 - Shop Reel sound recovery

- Investigated the Shop Reel audio path end to end. The backend audio renderer and rights checks were intact; the focused media-quality tests passed with 9 tests and no product-code failure.
- Corrected the frontend defect that trapped a prepared reel in its ready state and hid the source/sound controls. A ready reel now has an explicit `Edit Reel or sound` action, and choosing a new picture or video clears the stale prepared result before rebuilding.
- Corrected prepared-picture precedence so a newly created picture reel replaces any older cached video reel rather than allowing the previous reel URL to remain authoritative.
- Added a strict completion check: when sound is requested, the frontend accepts the prepared reel only when the server confirms both that sound was added and that the output contains an audio stream. A silent output is rejected with a clear retry message instead of being reported as successful.
- Updated the focused media-quality and Shop Control action-inventory audits. Verification passed: media-quality audit, button inventory, TypeScript check, production frontend build and diff check.
- No backend route, schema, permission, payment, Spotlight scheduling or public-discovery behavior changed. Browser previews may still begin muted because of autoplay policy; the audio remains embedded and can be enabled with the existing sound control.

# 2026-11-21 - Public Shop Spotlight rotation fairness and anti-hang

- Reproduced both pilot defects on the Public Shop Spotlight rail: ordinary owner inspection was reinserted by focus/periodic refresh after it had already played, and a consumed final item remained painted when a duplicate or failed canonical refill entered cooldown.
- Gave each ordinary owner-inspection content version one local occurrence. Refreshes no longer push the same owner placement back ahead of other members, while an explicitly authorised owner Preview remains available and changed owner content can enter as a new occurrence.
- Prefetch now begins while a lone canonical occurrence is still active. Once its visible dwell is consumed, the rail removes it before requesting the next occurrence; duplicate, empty or failed refills can no longer make stale media appear frozen.
- Refill filtering now rejects campaign ids already seen in the current fair pass, preserving canonical no-repeat behavior and single qualification/impression accounting.
- Added focused browser regressions for owner refresh fairness, duplicate-refill cooldown, bounded refresh failure and presentation expiry. The observed owner sequence advanced through Visitor eligible Spotlight, Community Spotlight 2 and Community Spotlight 3 without owner re-entry.
- Verification passed: TypeScript no-emit, Spotlight system-feed audit, Spotlight presentation-contract audit, four focused Playwright scenarios, production frontend build, protected-button freeze audit and diff check.
- Honest unrelated test status: the legacy owner-reopen full-suite scenario currently stops before rotation because its helper waits for a hidden More summary. That stale fixture was not rewritten as part of this bounded rotation fix.
- No backend selector, payment, settlement, capacity, permission, database or public-discovery contract changed.

# 2026-11-21 - Spotlight owner-reopen smoke fixture correction

- Resolved the legacy owner-reopen limitation recorded above. The production route was already correct: normal phone shops use the visible compact Spotlight action, while the nested summary is intentionally reserved for shared Shop Update presentation.
- Updated the Playwright helper to use the compact action when the Spotlight disclosure is closed, retain the shared-update summary as fallback and reuse an already-open disclosure without waiting on a hidden control.
- Removed the obsolete resume assertion that demanded an already-consumed owner inspection be reinserted after visibility refresh. The scenario now verifies owner-status revalidation and governed member delivery without undoing the fairness fix.
- The complete owner-reopen scenario now passes with 11 owner-status reads, five canonical calls, four qualifying presentations, four impressions, no legacy feed calls and ordered visibility windows 0 through 4.
- The adjacent owner-refresh fairness scenario still passes without owner reinsertion. TypeScript and both Spotlight contract audits pass.
- No production source, backend, route, permission, payment, database or UI behavior changed; this correction is limited to the focused smoke fixture and its static audit guard.

# 2026-11-21 - Command Centre community selector scale correction

- Corrected `/app/command-center/gsn-campaigns` after phone review showed that community destinations were rendered as oversized cards and the route silently stopped at the first 100 records.
- Added bounded server-side pagination to the existing platform-admin destination catalogue. The page now requests 20 communities at a time, exposes truthful match and current-page eligibility counts, and supports Previous/Next navigation without loading the whole directory.
- Replaced destination cards with compact selectable rows in a bounded scroll area. The mobile 48px field rule now excludes checkboxes, preventing each row from being inflated by field styling.
- Selections persist across searches and pages. The selected audience is kept behind one compact disclosure with per-community removal, so selecting many destinations does not create a second giant card wall.
- Added stale-response protection so a slower earlier search cannot replace a newer page or query result.
- Preserved the existing 100-community publication cap, backend eligibility recheck, blocked-community reasons, Community Domain exclusions, review-before-publish flow, schedule, payment and audit contracts.
- Added backend pagination coverage plus a 2,005-community regression proving a 20-row first page and a bounded final page. Verification passed: 19 house-campaign tests, focused Command Centre audit, TypeScript no-emit, production frontend build and the complete protected-button freeze audit.
- No migration was required. The frontend and API must deploy from the same revision because the compact chooser consumes the new pagination metadata.
# Community Bulletin visible create and compact voice - 2026-11-21

- Community Home now exposes one obvious circular `+` in the Bulletin header for members already authorised to post or submit an announcement for review. It opens the existing composer directly and performs no write on open.
- The duplicate announcement-creation row was removed from the collapsed Admin area, where ordinary members could not find it and eligible non-admin members could not reach it.
- On phone, published Bulletin voice uses the existing shared waveform as its compact visual representation, retaining speaker attribution, duration and the quiet sender-only permanent-delete path without another large audio card.
- No backend route, selected-community policy, review authority, voice storage, notice expiry, public-link behavior or playback contract changed. Focused guards are `frontend/tools/audit-community-home-phone-buttons.mjs`, `frontend/tools/audit-audio-wave-player.mjs`, and `frontend/tools/smoke-community-home-simple-phone.mjs`.
- The Community Home phone smoke now uses rolling active announcement dates instead of a fixture that expired on 3 November 2026. The smoke, focused audits, full protected-button freeze and production build pass.

# Community Bulletin plus contrast and removed-voice correction - 2026-11-21

- Corrected the phone Bulletin create control after pilot evidence showed that the circular action was present but its shared neon styling left the `+` effectively white on white. The protected action now has an explicit navy-blue background, white `+`, gold border and 42px minimum tap target.
- Added a browser-level computed-style assertion so the Community Home smoke fails if the `+` is missing, loses its dark gradient, loses its white foreground or drops below 42px.
- Strengthened the shared live-audio waveform contrast and exposed a testable waveform-graph marker. Live Community Bulletin recordings still use the real shared audio player and load the protected recording only when the member taps play.
- A permanently deleted recording cannot truthfully remain playable. On phone it now renders as a compact crossed waveform with `Recording removed` instead of the previous large blank explanation card; the written notice and attribution remain.
- Verification passed: Community Home phone-button audit, audio-waveform audit, Community Home button inventory, production frontend build, real 390px Community Home smoke and the complete protected-button freeze audit.

# Community Bulletin hero waveform emphasis - 2026-11-21

- Promoted the Community Bulletin waveform from a small supporting mark to the central voice-message visual. The shared audio signal now has a reusable 44px hero mode with all waveform bars, stronger cyan-to-navy contrast and a taller live-player graph.
- On phone, a deleted recording now places a centered waveform up to 220px wide above the short removal explanation. The red cross remains unmistakable so the prominent visual cannot be confused with playable audio.
- Extended the real 390px Community Home smoke with a deleted-voice fixture. The test requires the waveform to be at least 180px wide, 44px high and centred within three pixels of its card.
- Verification passed: focused waveform, Community Home phone and button-inventory audits; production frontend build; exact 390px phone smoke; and the complete protected-button freeze audit.

# Demand Box hero waveform parity - 2026-11-21

- Applied the approved Community Bulletin waveform emphasis to the existing Demand Box protected voice-note surface without changing demand creation, protected audio retrieval, sender deletion, reply privacy or retained-history contracts.
- Live Demand Box voice notes use the shared dominant waveform player. Permanently deleted notes now show the same centred hero waveform up to 220px wide with a clear red strike and short `Recording removed` explanation.
- Extended the Demand Box package audit and real phone deletion smoke. After an actual mocked permanent delete, the smoke requires the retained waveform to be at least 180px wide, 44px high and centred within three pixels of its card.
- Verification passed: shared waveform audit, Demand Box front-package audit, production frontend build, Demand Box phone smoke at 390x844 and 360x780, and the complete protected-button freeze audit.

# Demand Box composer hero waveform - 2026-11-21

- Promoted the voice waveform inside the compact Demand Box `Post a need` composer so it is the central recording visual rather than a small megaphone beside the Record button.
- The phone composer now shows a centred 44px shared waveform up to 220px wide, a clear ready/recording status, and one full-width Record or Stop recording action beneath it.
- Kept the enhancement scoped through the optional `heroWaveform` recorder contract. Community notices, private replies and Shop recorders retain their existing presentation, while the 60-second limit, microphone handling, file creation and submission lock remain unchanged.
- Separated the Record and Stop stable-button identities after the phone smoke exposed that the shared 360ms tap guard could reject an immediate Stop when React reused the same button instance.
- Added static and browser guards for the scoped hero contract, minimum 180px waveform width, 44px height, three-pixel centring tolerance and visible ready-to-recording transition.
- Verification passed: shared audio audit, Demand Box package audit, production frontend build, Demand Box phone smoke at 390x844 and 360x780, and the complete protected-button freeze audit. The protected audit still reports the unrelated pre-existing duplicate React key console warnings while passing all contracts.
# GSN house promotion pilot inventory raised to 300 - 2026-11-22

- The owner explicitly approved raising the bounded GSN-house active-promotion pilot inventory from `100` to `300`.
- Historical truth: the previous October change raised the limit from one active house promotion to 100; no committed change above 100 existed before this work.
- `GSN_HOUSE_PILOT_ACTIVE_INVENTORY_LIMIT` now controls both the publication guard and the operator-facing limit message. The message no longer hardcodes 100, so focused tests can verify configured limits truthfully.
- The operations endpoint now reports the true active and historical totals independently of the returned page, with `active_offset`, `history_offset`, next/previous offsets, and 20-at-a-time Command Centre browsing.
- Command Centre shows used, total and remaining pilot inventory. It does not render or fully report all 300 campaigns at once.
- This is an inventory safety ceiling, not evidence that 300 simultaneous campaigns can meet any paid delivery promise. Existing delivery, pacing, community-policy, expiry and emergency-stop authorities remain unchanged.
- Focused verification: `19 passed` in `gmfn_backend/tests/test_gsn_house_spotlight.py`; `audit:admin-gsn-house-campaign` passed; the production frontend build passed.
- The broad `audit:protected-button-freeze` completed all listed checks except the unrelated `dashboard passive passport hitboxes` browser fixture, which timed out during `page.goto(.../app/dashboard)` after its Vite/HMR test server reported an invalid port-0 WebSocket. The GSN publisher contract was not implicated; existing duplicate React-key browser warnings also remain outside this change.

# Command Centre promotion workspace compaction - 2026-11-22

- Reworked `/app/command-center/gsn-campaigns` into three compact operator workspaces: `Audience`, `Campaign`, and `Monitor`. Only one is exposed at a time, so the route no longer opens the audience, campaign form, programme board, live operations, and governance material as one long page.
- Shortened the hero to a promotion-command identity and retained only the live audience, media, and delivery summary needed to orient the operator.
- Added truthful audience shortcuts for the complete paginated directory, selecting eligible communities on the current page, and clearing the retained selection. Selections continue across searches and pages.
- Limited the selected-community disclosure to twelve rendered rows plus a remaining count, preventing a large audience from creating another giant DOM list.
- Preserved the existing backend publication maximum of 100 communities per batch. `All communities` browses the full server-paginated directory; it does not falsely claim that the present explicit-id contract can atomically publish to 2,000 communities.
- Did not invent Africa/Europe/Americas targeting from community names. Community Domain country data is optional and the current publication contract has no authoritative regional audience scope; that needs a separate backend contract before a regional shortcut can be truthful and safe.
- Verification passed: focused Admin GSN campaign audit, TypeScript through the production build, the production Vite build, and the complete protected-button freeze audit. The broad audit still emitted the known unrelated duplicate React-key browser warnings while passing every protected contract.

# DemandBox compact match-row correction - 2026-11-22

- Founder-approved presentation-only correction replaced the three oversized DemandBox supply-match cards with compact rows. Matching scores, eligibility, backend/API contracts, community permissions, Shop destinations, Spotlight, Shop Diary and TrustSlip behavior are unchanged.
- Each row now shows the listing title, Shop name, one concise evidence sentence and a compact 44px View action. Existing listing destinations and the non-owner source-context boundary remain exact.
- The original request, private text/voice reply surface, Ask Community and governed wider search remain present and visually dominant. No extra match-expansion action was added.
- Real phone measurements: the match panel is 414px high at 360px and 390px, and 364px at 430px, versus the rejected baseline of approximately 817px. Normal row heights are 85/85/100px at 360/390, with the 100px row using approved natural growth for its wrapped Shop name; at 430 they are 85/78/78px.
- The phone smoke now guards horizontal overflow, clipped wording, compact action geometry, exact destinations, request-title dominance, long listing/Shop names, enlarged match text and full-page internal-scroll capture.
- Founder-review evidence is local at tmp/demandbox-compact-review/demandbox-full-page-390.png (390x2067) and tmp/demandbox-compact-review/demandbox-match-panel-390.png (332x415). These screenshots are review artifacts and are not committed.
- Verification passed: DemandBox phone smoke at 360/390/430, DemandBox front-package audit, DemandBox expanded-search audit, Community Home button inventory, Community Home phone-button audit, production frontend build and the complete protected-button freeze suite.
- The protected suite still emits the pre-existing duplicate React key 0 browser warnings and Babel large-file notes outside this DemandBox correction; all protected contracts passed.
- No push, merge, migration, production deployment or environment change was performed.
## Enugu CDW adoption pilot candidate â€” 23 November 2026

- Isolated branch: `codex/enugu-cdw-adoption-pilot`; based on `origin/main` plus the accepted DemandBox relevance and compact-row commits.
- Added authenticated requester-only **Ask seller** handoff from a reliable DemandBox match, preserving validated demand/product/Shop context in a prepared WhatsApp draft.
- Added optional **View Shop**, **Back to request**, and three responder-only editable text helpers while preserving ordinary private text and voice.
- Backend contact projection reuses existing DemandBox exact-match and Shop privacy authorities; no contact, agreement, notification, trade, TrustSlip, payment, delivery, or analytics record is created.
- No migration/config/feature-flag change. Alembic remains `20261121_spotlight_slice4a_completion`; frozen taxonomy repair is absent.
- Passing evidence: 32 focused matching/handoff tests; 106 DemandBox/Shop/privacy/voice regressions; frontend build; DemandBox 360/390/430 mobile smoke; DemandBox, Marketplace, Shop, Spotlight, mobile-tap, Dashboard, and Shop Control protected checks.
- Honest exception: unchanged Trust infrastructure visual sweep timed out twice waiting for `networkidle` on `/app/dashboard`; no Trust assertion failed and no Trust file changed.
- Notification retry integrity defect remains separate: response commit precedes notification creation and the duplicate-response retry path can return before recreating a failed notification.
- Full scope, smoke plan, rollback, and Enugu checklist: `docs/GSN_ENUGU_CDW_ADOPTION_PILOT_RELEASE_CANDIDATE_2026-11-23.md`.
- Not pushed, merged, or deployed. Founder must approve the exact final SHA before release.

# DemandBox Phase 1B conversation-first presentation - 2026-11-23

- Phase 1B keeps the approved Phase 1A unified `Post a need` entry and makes the existing opened-request private conversation visually primary through `DemandResponsePanel` and the existing `DemandBoxPage` response zone.
- The compact surface now waits for the existing server-authorised response-list call before showing the conversation heading, thread or composer. Any load failure fails closed to a short unavailable state while the request and matching actions remain available.
- Existing text, protected voice, editable seller quick replies, separate owner responder threads, lifecycle actions, matches and details are unchanged in authority and destination.
- Local candidate branch: `codex/demand-box-phase1-release-verified`. No push, merge or deployment was performed. Screenshots are ignored local evidence under `frontend/screenshots/phase1-demandbox-phase1b/`.
# DemandBox need coverage and pilot quota correction - 2026-11-23

- Expanded the existing DemandBox category guidance with `Personal care`, `Home services`, and `Work & business`, while retaining the stable backend `General` value as the user-facing `Other need` fallback.
- Added truthful guidance that matching uses the requester's words in the heading, description, area and voice-supported request context; the category is not a provider, availability or qualification claim.
- Changed the example heading to `I need a hairdresser` so the intended free-form matching path is visible to novice users.
- Raised the bounded per-user open-request window from 5 to 20 in 24 hours so the supervised pilot can create enough varied test requests. The 21st request remains rejected with the actual configured limit in the message.
- Changed files are limited to `frontend/src/pages/DemandBoxPage.tsx`, `frontend/tools/smoke-demand-box-simple-phone.mjs`, `gmfn_backend/app/api/routes/marketplace_requests.py`, and `gmfn_backend/tests/test_marketplace_requests.py`. No schema, migration, matching engine, permission or taxonomy changes were made.
- Verification passed: full `tests/test_marketplace_requests.py` (`21 passed`), `audit:demand-box-front-package`, production frontend build, and DemandBox simple-phone smoke at 390x844, 360x780 and 430x932.
- The broad protected-button suite still reports unrelated pre-existing browser visual failures caused by Windows `spawn EPERM` while starting Vite/esbuild fixtures; no DemandBox assertion failed. No push, merge or deployment was performed.

## DemandBox copy simplification - 2026-11-23

- Shortened opened-request explanations and compact labels without changing routes, actions, permissions, matching, voice or privacy behavior.
- Compact wording now uses Details, Privacy, Chat, Call, No matches yet, and shorter relay/search boundaries.
- Changed files: frontend/src/components/DemandResponsePanel.tsx, frontend/src/pages/DemandBoxPage.tsx, frontend/tools/audit-demand-box-front-package.mjs, frontend/tools/smoke-demand-box-simple-phone.mjs.
- Verification: DemandBox front-package audit passed; mobile smoke passed at 360x780, 390x844 and 430x932; frontend production build passed. The smoke test required normal process-launch permissions because restricted Windows execution returned spawn EPERM.
- No backend, schema, migration, taxonomy, payment or Phase 2 changes.

# DemandBox posting form compaction - 2026-11-23

- Replaced the nine-card need-type wall in the existing `Post a need` composer with one accessible selector containing all governed categories, including `Other need`.
- Moved written details out of `More options` and onto the primary composer beside the existing `Write your need` field and 60-second voice recorder. The same `description` payload and existing request/voice APIs remain in use.
- Shortened the create hero to `What do you need?` and `Write it or record a voice note.`; community visibility, protected one-person routing, area, optional settings and private response infrastructure are unchanged.
- Changed files: `frontend/src/pages/DemandBoxPage.tsx`, `frontend/tools/audit-demand-box-front-package.mjs`, `frontend/tools/smoke-demand-box-simple-phone.mjs`. No backend, schema, migration, taxonomy, matching or payment changes.
- Verification: DemandBox front-package audit passed; production frontend build passed; simple-phone smoke passed at 390x844, 360x780 and 430x932. Restricted Windows build/smoke processes required the approved elevated path because esbuild otherwise returned `spawn EPERM`.
- Pending release action: this focused frontend correction is local on `codex/demand-box-phase1-release-verified`; commit/push/main promotion and Render frontend deployment require the active pilot release protocol.
# DemandBox composer simplification - 2026-11-23

- Unified the primary request inputs into one `Add your need` expandable text area; the first line remains the API title and following lines remain the request detail without changing backend contracts.
- Reduced `Close` and `Change community` to compact controls and kept the selected community as the single visible context card.
- Reduced community visibility choices to compact 48px controls; community and one-person permissions are unchanged.
- Updated the focused front-package audit and phone smoke labels. Verified with `npm run audit:demand-box-front-package`, `npm run build`, and `node tools/smoke-demand-box-simple-phone.mjs` at 360px, 390px, and 430px.
# DemandBox form controls - 2026-11-23

- Replaced separate primary `Write your need` and `Add details` controls with one `Add your need` expandable field. The first line maps to the existing title payload and subsequent lines to the existing description payload; no API or schema contract changed.
- Compactified the `Close` and `Change community` controls and reduced Community/One person visibility controls to 48px while preserving the existing permissions and selected-community context.
- Focused checks: `npm run audit:demand-box-front-package`, `npm run build`, and `node tools/smoke-demand-box-simple-phone.mjs` passed at 360px, 390px, and 430px.


# DemandBox responder thread compaction - 2026-11-23

- Reused the existing response rows and privacy-filtered endpoint; owner view now groups replies into compact responder rows with a count and latest preview.
- Selecting a responder row uses the existing private pair filter so only that requester/responder exchange is rendered.
- The responder list is bounded and scrollable so many responders do not expand the whole page.
- No backend, schema, migration, expiry, TrustSlip, or messaging semantics changed.
- Verification: DemandBox package audit, production build, and phone smoke at 360/390/430.

# DemandBox WhatsApp contact consolidation - 2026-11-23

- Replaced separate DemandBox Chat and Call actions with one WhatsApp action using the existing approved WhatsApp chat path; users can place a WhatsApp call from that conversation when needed.
- Updated the focused DemandBox package audit and phone smoke assertion; no backend, permission, schema, TrustSlip, or messaging semantics changed.
- Current request and response contracts support text and protected voice. They do not yet persist or authorize photo/video/link attachments for DemandBox requests or private replies. Do not surface fake attachment controls or encode public media URLs into protected requests.
- Verification: DemandBox package audit passed, frontend production build passed, and phone smoke passed at 360x780, 390x844, and 430x932.

# DemandBox protected media attachments - 2026-11-23

- Added additive `demand_media_attachments` persistence for optional request and private-response photos, short videos, and external links; TrustSlip remains separate.
- Request media is owner-created and community-access checked; response media is author-created and limited to the request owner/responder pair. Stored files are served through authenticated, no-store routes.
- Added closed `More options` controls to the existing request and private-response surfaces. Text, voice, WhatsApp, quick replies, request lifecycle and existing privacy rules remain unchanged.
- Attachment upload failures do not retry the request/reply submission, preventing duplicate records. Photos require matching file signatures; videos are ffmpeg-validated and limited to 30 seconds.
- Verification: backend media plus DemandBox voice/response tests `7 passed`; frontend DemandBox audit passed; production build passed; phone smoke passed at 360x780, 390x844 and 430x932; Alembic head is `20261123_demand_media`.
- Release note: this includes a backend migration and API routes, so it requires coordinated API and frontend deployment. No production deployment was performed in this worktree.

# DemandBox responder thread open-on-click correction - 2026-11-23

- Owner view no longer auto-opens the first private responder conversation. The existing responder row must be selected before its private exchange and reply composer render.
- Responder rows now show the existing consented responder portrait when available, otherwise a privacy-safe initials fallback. No new identity data or permission path was added.
- The existing pair-filtered response endpoint, message privacy boundary, voice notes, editable quick replies and responder isolation remain unchanged.
- The compact composer now uses Chat for written need details, a direct Tap to record voice waveform, and a single Privacy disclosure on mobile; requester WhatsApp-number input and redundant mobile Details metadata were removed without changing contact authority.
- Changed files: frontend/src/components/DemandResponsePanel.tsx, frontend/src/components/VoiceNoteRecorder.tsx, frontend/src/pages/DemandBoxPage.tsx, frontend/tools/audit-demand-box-front-package.mjs, frontend/tools/smoke-demand-box-simple-phone.mjs.
- Verification passed: DemandBox front-package audit, TypeScript/build, and isolated phone smoke at 360x780, 390x844 and 430x932. No API, schema, migration, taxonomy or deployment changes were made.
- Local only: no commit, push, main promotion or Render deployment was performed for this correction.
- Standard private-reply voice capture now uses one compact radio-wave control labelled ?Record a voice message?; the existing recorder, preview, delete and send behavior is unchanged.

# DemandBox compact Post a need surface - 2026-11-23

- Reduced the mobile create-card padding and hero height, shortened the guidance to `Write or record.`, and tightened category and chat spacing.
- Combined the selected-community display and change-community control into one compact collapsed disclosure row; removed the duplicate selected-community card.
- Preserved request fields, audience controls, optional media, voice recording, submission behavior, permissions, APIs and backend contracts.
- Updated the focused front-package audit and phone smoke expectations for the approved copy and compact community control.
- Local follow-up only: no commit, push, main promotion or Render deployment was performed.

# DemandBox responder toggle and voice continuation - 2026-11-23

- Selecting the active private responder row now toggles that conversation closed; selecting another row still switches threads.
- The private reply composer keeps the existing recorder and now labels the optional action `+ Voice note` with the radio-wave control.
- Added smoke coverage for close/reopen behavior and the voice continuation action; no backend, permission, schema, media, notification or TrustSlip behavior changed.
- Verification: TypeScript, front-package audit, production build, and phone smoke passed at 360x780, 390x844 and 430x932.
- Local only: no commit, push, main promotion or Render deployment was performed.

# DemandBox request detail and thread context - 2026-11-23
- The request title remains the primary heading; written details, protected voice detail and permitted request media now render together in one request-detail surface.
- Removed the duplicate standalone request voice/media presentation while preserving the existing protected player, deletion controls and media permissions.
- Each opened private responder thread shows compact request context, keeps requester/responder exchanges separate, and can be toggled closed and reopened.
- The existing reply composer now exposes the continuation action as `+ Voice note`; text, protected voice, quick replies and privacy boundaries remain unchanged.
- Verification: `npx tsc -b --pretty false`, DemandBox front-package audit, `npm run build`, and the simple-phone smoke at 360x780, 390x844 and 430x932 passed. Smoke measured the compact match panel at 414px/414px/376px respectively.
- Local only; no commit, push or deployment performed.

# Shop product-to-seller handoff - 2026-11-23

- Added a compact product-level seller-contact control to the opened public Shop product card for non-owners.
- Reused the existing approved Shop WhatsApp/privacy projection and fallback copy path; the prepared message includes product title, listed price when available, Shop context and the product link.
- The action records the existing marketplace attention event with source `public_shop_product_contact`.
- No backend route, permission, schema, migration, payment, messaging, delivery or Protected Trade behavior changed.
- This is only an enquiry handoff. It does not imply stock, agreement, payment, fulfilment or a verified sale.
- The existing Protected Trade service remains the authoritative non-custodial evidence rail, but direct Shop-to-Trade creation is not added because it would create evidence before seller agreement.
- Verification: TypeScript and `git diff --check` passed. Build and focused marketplace audits remain to be run.
- Local only: no commit, push, main promotion or deployment performed for this Shop change.

# Shop product enquiry verification - 2026-11-23

- Focused Marketplace audits pass, including the updated Public Shop action inventory: 27 stable action templates with the product-level `ask-seller` action explicitly ordered and checked.
- Frontend production build passes with TypeScript and Vite after rerunning with process-spawn permission; the initial sandbox-only `esbuild spawn EPERM` was environmental.
- The local candidate remains based on `de1fe9dbe55b2f1ad1d6d2009b33b63ccae3fe15` and has not been pushed, promoted to `main`, deployed, or connected to production.
- Known unrelated baseline failures remain outside this change: the Shop evidence-boundary audit and Marketplace trade-evidence lane audit. They were not altered.

# Shop product-to-DemandBox continuity - 2026-11-23

- Added a server-validated product enquiry endpoint that reuses the protected DemandBox request and existing private response engine.
- The request carries compact product and Shop context, preserves the existing View Shop destination, and remains hidden from unauthorised users.
- Repeated taps or retries for an open product enquiry return the existing request, including retries with a different client key; no duplicate active enquiry is created.
- Shop contact keeps the existing WhatsApp fallback when native enquiry creation is unavailable.
- No cart, payment, agreement, fulfilment, verified-sale or Protected Trade record is created automatically. Existing trade handoff remains limited to authorised DemandBox supply matches.
- Verification: `tests/test_marketplace_requests.py` 22 passed; focused product-enquiry test passed; frontend TypeScript/Vite build passed. No production push or deployment performed.

# Shop enquiry to Protected Trade continuation - 2026-11-23

- DemandBox supply matches now expose a guarded `Continue to protected trade` action for the request owner when a validated demand, product and Shop context is present.
- The action reuses the existing Marketplace Trade Evidence route and carries `trade_source=demand_supply_match`, the demand/product/Shop identifiers, community context and match reason codes.
- No Protected Trade record is created by the DemandBox link. The existing backend handoff revalidates requester authority, product/Shop visibility, relevance and community or relay permission before an explicit trade-record action.
- Non-owners and malformed match rows do not receive the continuation action; existing Ask seller, View Shop, WhatsApp fallback and private response permissions remain unchanged.
- Verification: focused DemandBox/product-enquiry and Protected Trade tests `37 passed`; frontend TypeScript/Vite production build and Marketplace/Shop action audits passed.
- Local release candidate only; no push, merge, production migration or deployment performed.

# Shop product save control - 2026-11-23

- Added an authenticated per-user Save product control to visitor-facing public Shop product cards; owners cannot save their own products.
- Added the additive `marketplace_product_saves` model/migration, idempotent save/unsave routes, saved-product listing, and `product_saved`/`product_unsaved` analytics events and summaries.
- Save is a private buyer utility, not a public Like count or social interaction; Shop contact, WhatsApp fallback, permissions and owner controls remain unchanged.
- Verification: focused product-save tests passed 3/3; migration upgrade exercised successfully; Python compilation and `git diff --check` passed. Production deployment and migration were not performed.

# Shop opened-product discovery surface - 2026-11-24

- Opened public Shop products now expose compact shop/declared marketplace context, the existing private Save control, Follow shop using the existing follow authority, Ask seller, and the existing share chooser.
- Closed product cards remain compact; opened media remains the prominent viewing surface. Owner management controls and owner Share remain separate from visitor actions.
- Location is limited to existing declared marketplace/community context; no exact browser location or new public likes/counts were added.
- Updated the protected Shop action inventories for the approved visitor actions. Verification: Shop gallery inventory, share/tag actions, Shop Diary Phase 1/2 audits and the frontend production build pass.
- The marketplace evidence-boundary audit still reports its unrelated pre-existing Community Proof expectation; it was not changed.
- Local only: no commit, push, main promotion or deployment performed.

# Shop opened-product vertical action rail - 2026-11-24
- Opened visitor product cards now keep Save, Ask seller, Share, and close/open controls in a vertical media-side rail rather than crowding the bottom dock.
- Closed cards and owner-management actions remain unchanged. No backend, schema, privacy, sharing, follow, or transaction behavior changed.
- Verification: Shop gallery inventory, share/tag actions, Shop Diary Phase 1/2 audits, `git diff --check`, and frontend production build pass.
- Local only: no commit, push, main promotion, or deployment performed for this refinement.

<<<<<<< HEAD

# Public Shop opened-product 120% focus proportion - 2026-11-24

- Opening one visitor product makes only that card span the complete Products & Services shelf width. Closed paired cards remain unchanged.
- The opened visitor card grows by exactly 20% over its former height: 430 to 516 pixels on compact phones and 380 to 456 pixels on wider layouts.
- The complete former opened height is reserved for media. The added 86/76-pixel lower strip contains product name, concise description, exact seller currency/price, safe declared city/area and the existing Shop Follow state.
- The existing visitor action rail stays beside the media in the approved order. Exact-owner geometry, owner controls and owner-only paid Repost remain unchanged; Spotlight is outside this change.
- No backend route, schema, migration, publication, privacy, permission, payment, trade or recommendation behavior changed.
# DemandBox mobile match-card layout correction - 2026-11-24

- Corrected the opened-request Possible matches layout that allowed the action column to crush listing and Shop text into a one-character-wide column on mobile.
- Compact phone rows now give match context the full row width, place multiple actions in an equal-width row underneath, and keep a lone Shop action compact and right-aligned. Desktop keeps the existing two-column presentation.
- No matching score, candidate eligibility, route, permission, privacy, Shop destination or Protected Trade behavior changed.
- Verification: frontend production build passed; DemandBox phone smoke passed at 360, 390 and 430 pixels with match text widths of 258, 288 and 328 pixels and panel heights of 526, 526 and 490 pixels; DemandBox front-package and marketplace lane audits passed; git diff --check passed.
- The broad protected-button audit still reports unrelated baseline raw-input findings and missing backend files in the frontend-only sparse checkout; this correction did not weaken those checks.
=======
# Native Shop seller conversation handoff - 2026-11-24

- Product-level Ask seller now creates or reuses one protected buyer-to-Shop-owner DemandBox thread and opens that private conversation directly instead of returning the buyer to a second matching step.
- The Shop owner receives the existing DemandBox notification, while an unrelated user remains unable to read the request or thread. Retries reuse the same request, response, activity and notification.
- The DemandBox response payload now carries the authorised recipient display identity so the buyer sees the actual seller rather than a generic member label; a sole thread opens automatically.
- City was not invented: current Shop/product records expose marketplace/community context but no owner-published public city field. Exact residential location remains prohibited, and taxonomy-dependent locality remains outside this fix.
- Verification: marketplace request module `22 passed`; DemandBox front-package audit passed; DemandBox phone smoke passed at 360px, 390px and 430px; Shop gallery inventory passed; frontend production build passed. The broad protected-button suite still reports pre-existing raw-action violations untouched by this diff.
>>>>>>> c61d6fc9 (Connect shop enquiries to seller conversations)

# Shop media stability and ten-second looping - 2026-11-24

- Closed two-column Shop product videos now remain still instead of autoplaying simultaneously; only the opened product autoplays and loops, with the existing controls available to pause it.
- Shared Spotlight presentation dwell is now 10 seconds, matching the existing 10-second video limit, so a clip is not rotated away halfway through.
- No backend, schema, permission, privacy, transaction, or owner-control behavior changed.
- Verification: focused Shop and Spotlight presentation audits pass; the frontend production build passes. The broad protected suite still reports unrelated pre-existing raw-action violations in untouched DemandBox and voice components.

# Shop product voice visitor action - 2026-11-24

- Active product/service voice notes now appear to visitors as a compact microphone action in the opened product media-side rail, after See similar products.
- Playback remains deliberate and uses the existing public voice authority; deleted or unavailable notes are not exposed.
- Shop owners retain a compact listen action, while the former large voice-note overlay no longer blocks product media or product information.
- No backend, schema, visibility, lifecycle, privacy, payment, trade or owner-management contract changed.
- Verification: Shop gallery inventory, Shop Diary Phase 1 and audio waveform audits pass; `git diff --check` passes. The isolated checkout could not run the full frontend build because dependencies are not installed locally; GitHub CI is required for full build evidence.

# Demand Box complete journey simplification - 2026-11-26

- Isolated branch: `codex/demand-box-complete-journey-20261126`; baseline `ba0c735748c0d65f3832a1c8b33333d8497fd2a9`.
- Demand Box now exposes two primary request tabs: `All requests` and `My requests`. Relevance remains prioritised inside All, with Relevant, Tagged, Questions, Urgent and Need types retained under filters. Compact request search remains on the entrance.
- Open requests now flow from request details to possible matches, an in-place Ask Seller card, Protected Trade and View shop, then a collapsible integrated conversation and the existing Fulfilled, Cancel and Copy actions.
- Ask Seller uses the existing server-validated demand/product/shop handoff. GSN private chat is primary; authorised WhatsApp is an explicit alternative and never opens automatically. The existing invitation route appears only if the backend identifies a non-GSN seller.
- Private conversations now poll the existing response API while visible, refresh on focus/reconnection, preserve drafts and active recording state, de-duplicate messages, keep chronological left/right bubbles, acknowledge durable unread state per peer and show a new-message control instead of forcing scroll while older history is being read.
- The compact composer keeps text, voice, photo, video, document and link attachments; microphone changes to Send when content is ready. Protected Trade reuses the existing validated route and no separate transaction engine was added.
- Backend additions are limited to durable response `read_at` state, unread summary/read acknowledgement, validated request-owner initiation to the matched active shop owner, and private document attachment validation. Migration: `20261126_add_demand_response_read_state`; historical responses are backfilled as read.
- Verification: complete affected backend files `41 passed`; Demand Box front-package audit passed; expanded-search audit passed; Python compilation, Node syntax checks, Alembic single-head check and `git diff --check` passed.
- Blockers: this isolated worktree has no `node_modules`, so TypeScript/Vite build and Playwright phone smoke could not execute without an unauthorised dependency installation. The broad protected-button suite also retains pre-existing raw controls in `VoiceNoteRecorder.tsx`, a pre-existing Marketplace tap audit failure, and Playwright-dependent audits unavailable without dependencies.
- Storage after implementation remained above the mandatory threshold. No dependency installation, production data write, migration execution against production, push, merge or deployment was performed at this checkpoint.
- The inherited conflict markers earlier in this document were preserved and not resolved by this work.

# DemandBox Trade Records progression - 2026-11-26

- User-facing product copy is `Trade Record` / `Trade Records`; `protected_trade` remains only the internal route, model and event contract.
- The responder phrases remain collapsed under one `Preset messages` control, and the idle voice action uses a microphone.
- One collapsed `Trade Records` control sits inside the private conversation. The seller issues the demand/product/Shop-linked agreement with item, quantity, amount, currency, payment timing and terms. The buyer accepts or requests amendment; an amendment reissues the same record rather than creating a duplicate.
- Only the newest agreement card is actionable. Older agreement cards are visibly superseded so the buyer cannot accept obsolete terms.
- After acceptance, the seller explicitly sends the compact saved bank-details card plus one generated `GSNTP` payment code. The same copyable code is visible to buyer and seller, stored on the Trade Record and printed on its evidence paper. The full Finance page is never attached.
- The code generator is used only for shared payment identification and evidence in this flow. Trade Record payments remain excluded from bank reconciliation; no reconciliation or Pipeline Credit application was connected.
- The buyer records payment sent and the seller acknowledges receipt. Explicit deferred-credit terms may proceed under the existing Trade Record evidence rules.
- Dispatch and tracking belong inside Merchant Verification. Trade Records do not expose a separate tracking stage.
- Focused verification: `41 passed` across `test_protected_trades.py` and `test_demand_supply_intelligence_service.py`; Python compilation, DemandBox front-package audit, audit/smoke Node syntax and `git diff --check` pass.
- Frontend production build remains blocked because this worktree has no installed `tsc`/`node_modules`. No commit, push, main promotion or deployment is claimed at this checkpoint.
# DemandBox seller-direct payment reference - 2026-11-26

- The seller—not the community—receives the buyer's transfer directly into the seller's saved account. The buyer cannot generate or retrieve the seller's payment instruction through the endpoint.
- A seller-only internal `protected_trade` endpoint reuses the established code generator to create one idempotent bank-safe `GSNTP` reference tied to the Trade Record, demand, item, buyer and seller. It snapshots only the seller account fields needed for the transfer.
- The conversation sends one compact payment-details message and renders it for both parties as a compact card containing item, exact amount/currency, account name/number, bank, optional sort code and the shared copyable payment code.
- The generated code is persisted in the Trade Record metadata and evidence paper for later identification. Per the owner's correction, this flow uses the generator only and does not connect the seller-direct payment to GSN bank reconciliation or Pipeline Credits.
- This remains non-custodial: GSN does not hold the money. The seller acknowledges receipt in the Trade Record after the buyer records payment sent.
- Verification is included in the final Trade Records progression section. Local only: no commit, push, main promotion or deployment was performed for this seller-direct payment change.
# DemandBox seller bank-card full-page escape correction - 2026-11-26

- The supplied 16:53 video shows the pre-deploy `Add account details` plus `Manage` flow leaving the conversation for the complete Finance task and payout snapshot. The video predates the 17:34 seller-reference deployment, but the deployed panel still kept a nearby `Manage account` escape that could reproduce the wrong journey.
- The seller trade panel now exposes one normal payment action: `Send seller bank details + code`. It calls the existing seller-only Protected Trade reference endpoint and sends only the compact in-chat bank-details card; it does not attach the Finance page.
- The payout-details route is hidden during the normal send journey. `Add seller account details` appears only after the send endpoint reports that the seller account is missing or incomplete. Before a linked Protected Trade exists, the seller sees a waiting explanation instead of a Finance-page action.
- No backend route, payment record, reference format, reconciliation rule, schema, migration, buyer authority or historical message was changed.
- Verification: DemandBox front-package audit, Node syntax check and `git diff --check` pass. This isolated worktree has no frontend dependencies, so the full TypeScript/Vite build must run in GitHub CI before the correction is called deployed.
# Marketplace compact Demand Box enhancement - 2026-11-26

- Replaced the crowded phone `Needs / Demand` presentation with the approved compact `Demand Box` card while retaining the existing desktop workbench.
- The `Post a need` action now sits inline with the Demand Box identity. `All requests` and `My requests` are real links into the existing DemandBox queues.
- Marketplace phone view shows one highlighted request, optional request image or deterministic Demand Box icon, concise matched Shop/product context, and one action row: `Open shop`, `Buy now`, `Chat`.
- `Open shop` retains the canonical public Shop path. `Buy now` carries the matched product/request context into that Shop path. `Chat` deep-links to the selected DemandBox request and opens its existing private conversation focus; no parallel chat system was added.
- Request description, poster/community/date/visibility details, and additional records are no longer exposed as nested cards on the Marketplace phone surface. Desktop retains the existing optional Request details disclosure.
- Mobile shows one request and compact counts for further requests or provider matches. Hidden requests and providers remain available in DemandBox; match order, permissions, selected-community scope and backend contracts are unchanged.
- Verification: Marketplace front-package audit and DemandBox front-package audit pass; Marketplace phone smoke syntax passes. Full TypeScript/Vite build and Playwright phone execution remain blocked because this isolated worktree has no installed frontend dependencies.
- The broad Marketplace button-inventory audit remains red on this branch because its stored native/stable-action counts and inline Trade Evidence/Directory expectations predate the extracted components and seller-only Trade Records changes. This enhancement adds the explicitly audited queue and request actions but does not reset that broad baseline.
- No commit, push, main promotion or deployment was performed for this enhancement.

# DemandBox release deployment correction - 2026-11-26

- Release commit `7e5b7c8a6aba8d87cd963d25907f16f7abc8356e` was pushed to the feature branch and `main`, then manual GitHub Actions run `45882510294` targeted that exact SHA.
- Render accepted frontend deploy `dep-dc48biijnfac73brjbcg`, but its build failed before publication. The workflow stopped before starting the API deploy, so neither a successful frontend release nor an API release is claimed for that attempt.
- Sanitized Render build-log run `45882804728` identified the exact TypeScript error: `DemandPaymentDetailsCard.tsx` imported `SecondaryButton` from nonexistent `StableAction` instead of the established `StableButton` module.
- The import was corrected without changing Trade Record behavior, payment authority, generated-code scope, reconciliation exclusions, routes, schemas or migrations. A corrected commit must pass the deployment workflow before this release is called deployed.

# DemandBox product-enquiry row cleanup - 2026-11-26

- Removed the redundant `Conversations / Private messages` and `Request options / Fulfil, cancel or copy` summary rows from compact matched-product enquiry cards.
- The existing `Send message` button remains the single direct phone entry into the private buyer-seller conversation. Once selected, the conversation opens in place without reintroducing a second Conversations summary.
- The cleanup is intentionally scoped to matched-product enquiries. Ordinary requests retain their Conversations and Request options disclosures because those rows remain their only compact chat and lifecycle-action entry points.
- Desktop DemandBox presentation, backend routes, unread state, request lifecycle actions, Trade Records and seller-direct payment behavior are unchanged.
# DemandBox compact request metadata removal - 2026-11-26

- Removed the marked compact Request options explanation block containing private/community forwarding guidance, Source, Need type, area/terms badges and the GSN guarantee disclaimer.
- Compact Request options still contains the existing Fulfilled, Cancel and Copy request actions where authorised. Conversation access and product-enquiry direct messaging are unchanged.
- Desktop request details and backend privacy/permission enforcement are unchanged; this is presentation cleanup only.
# DemandBox Possible match progression cleanup - 2026-11-26

- Replaced the compact matched-product `Send message` card action with `Possible match`. The action now opens and scrolls to the existing Possible matches panel instead of bypassing the agreed match -> Ask seller -> conversation journey.
- Removed the three owner-marked match helper texts: `Check each listing before agreeing.`, each per-match community/availability evidence sentence, and the final community-connection disclaimer.
- The Possible matches summary still retains `Availability not confirmed`; listing identity, View shop, Ask seller, validated seller handoff, private conversation and Trade Records remain unchanged.
- Ordinary-request conversation access, desktop behavior and backend matching/permission rules are unchanged.
# DemandBox conversation-owned Trade Record sequence - 2026-11-26

- Trade Record / invoice creation and progression now remain inside the matched private DemandBox conversation. The former conversation links that reopened the oversized standalone Marketplace Trade Evidence form were removed.
- The normal Marketplace front surface no longer exposes `Record a trade`; trade/delivery/negotiation guidance now sends the member to DemandBox. The historical Trade Records archive still exists for explicit Shop Control context and was not deleted.
- The staged conversation order is now explicit: `1 Agreement`, `2 Payment` (or agreed credit), then `3 Dispatch`. The seller issues the agreement; the buyer accepts or requests changes.
- For pay-now trades, the backend no longer accepts `payment.claimed` directly after agreement. The seller must first send direct seller bank details with the generated payment code, which moves the record to `payment_instructed`.
- The generated code refreshes into the same Trade Record agreement card, so buyer and seller see the same linked evidence code. The buyer's `I have paid` action appears only after that code exists.
- Dispatch and tracking unlock only after the seller acknowledges payment, or immediately after both sides accept explicit deferred-credit terms. The seller then opens the existing Merchant Verification dispatch/tracking rail.
- Payment remains direct to the seller and non-custodial. This change uses the existing code generator only; it does not add or alter GSN bank reconciliation, Pipeline Credit, escrow or money custody.
- Verification: protected-trade backend tests `8 passed`; DemandBox front-package audit passed; Marketplace front-package audit passed; Python compilation, audit-script Node syntax and `git diff --check` passed.
- Local production build remains unavailable because neither the isolated worktree nor root frontend has `node_modules`/`tsc`. The broad Marketplace Trade Evidence and button-inventory audits remain red on known extracted-component/baseline expectations; the removed general trade launcher is intentionally absent. GitHub deployment CI must provide final TypeScript/Vite build evidence.

# Marketplace Trade Records archive made read-only - 2026-11-26

- The explicit Shop Control `Trade Records` destination remains available for historical retrieval, but it is now a read-only archive rather than a second transaction editor.
- Removed archive-side Trade Record creation, outcome-confirmation buttons, amendment/event-note inputs and manual update recording. New agreements and live progression remain inside the matched private DemandBox conversation.
- The archive now exposes only saved-record selection, record/payment/release/receipt/issue status, agreement terms and amount, the existing private evidence paper, event history, refresh and copy-paper actions.
- Backend protected-trade APIs, stored records, generated payment codes, seller-direct payment rules, Merchant Verification tracking and DemandBox conversation behavior are unchanged.
- Verification: Marketplace front-package audit and all changed audit-script syntax checks pass; `git diff --check` passes. The broad Marketplace button-inventory and trusted-trade audits retain unrelated pre-existing extraction/baseline failures and were not dishonestly rebased. Full TypeScript/Vite build still requires deployment CI because this worktree has no installed frontend dependencies.
# DemandBox product-card Buy now and GSN Chat - 2026-11-26

- The compact matched-product description card keeps `Possible match` and now adds `Buy now` and `Chat` in one bounded three-action row.
- Both new actions resolve the seller through the existing authenticated demand/product/Shop seller-contact authority. No seller id is guessed and no parallel messaging or checkout engine was created.
- `Chat` mounts the existing complete GSN private conversation with its real-time messages, attachments, voice, preset responses and participant boundary.
- `Buy now` mounts that same GSN conversation and opens its existing conversation-owned `Trade Records` control. It does not charge the buyer, bypass seller-issued agreement, or expose the historical archive editor.
- The seller, demand, product and Shop association remains attached to the conversation. Trade Records continue to govern agreement, direct seller payment plus generated evidence code, and Merchant Verification dispatch/tracking.
- Verification: DemandBox front-package audit passed; audit and phone-smoke scripts pass Node syntax checks; `git diff --check` passed. Full TypeScript/Vite build and Playwright execution remain locally unavailable because neither the isolated worktree nor root frontend has `node_modules`, `tsc` or Playwright installed.

# DemandBox Trade Record continuation recovery - 2026-11-27

- Isolated acceptance on candidate `ec81b629803abf92e88a948d93695b3af89beb98` found a genuine partial continuation fault after the buyer accepted Trade Record `GSN-TRADE-20261127225636-DA5F6D41`. The protected-trade event persisted once as `terms.agreed`, but the follow-up private response failed because the request owner did not send the selected seller `recipient_user_id`.
- The same missing recipient context affected the buyer's later `payment.claimed` conversation update. The correction routes buyer Trade Record decisions and payment reports to the selected private seller thread while preserving the validated demand/product/Shop association.
- Trade decision and payment-stage conversation updates now use stable action-specific response identities and one bounded retry. If the event was already saved after an uncertain result, the client recognises the matching persisted trade state and completes the same conversation update instead of creating another event or Trade Record.
- The observed acceptance remains valid and singular in the isolated database. No historical request, conversation, Trade Record, notification or production data was deleted or rewritten. The older Shop-origin Delivery record and newer Community DemandBox Collection record remain distinct test journeys.
- Focused verification passes: DemandBox front-package audit, TypeScript compilation, Vite production build and `git diff --check`. Manual continuation reached the seller's idempotent bank-details and shared payment-code action; payment reporting, seller acknowledgement and fulfilment remain deferred to the next acceptance session.
- No backend contract, schema, migration, provider integration or production data rewrite is included in this correction.

# Commerce release candidate readiness - 2026-11-27

- Deployment candidate is the commerce-only branch `codex/commerce-release-20261127`, based on production baseline `b4caf88c`. It includes the completed Spotlight, Shop-origin purchase, Community DemandBox matched-product, private conversation, prepared Trade Record and continuation corrections through `016adc2c` before this release-evidence commit.
- Suspended Market Wisdom / AI implementation commit `a43fda11df4e7b2c54aa05064bde697d9006131c` is deliberately excluded. No database migration, provider activation, Pipeline Credit charge or AI deployment is part of this release.
- Manual isolated acceptance confirmed: Spotlight video review and one publication; Shop and Community DemandBox product-specific requests; correct private buyer-seller conversation; seller-visible in-app request; prepared agreement; buyer acceptance; official private GSN transaction/dispatch record; and idempotent seller bank-details plus shared payment-code resend. Payment reporting, seller receipt acknowledgement and final fulfilment were not completed and remain next-session acceptance work.
- Focused backend verification passed `133` tests across marketplace requests, public Shop and Demand/Supply intelligence. Frontend DemandBox, authenticated-return, public Shop, Shop gallery, Spotlight presentation, premium-media, controls and video-preparation checks passed; production TypeScript/Vite build passed.
- The three previously blocked Playwright checks pass on this exact candidate: Dashboard passport hitboxes, Shop Control analytics mobile visual and Trust infrastructure mobile visual.
- The broad protected-button freeze still reports the same baseline static findings already present on `origin/main`: smooth post-action DemandBox scroll calls, Marketplace fixed-card overscroll, DemandBox raw reveal expectation and raw `VoiceNoteRecorder` buttons. Today's Shop Control stale pattern was corrected to assert the real invariant: choosing a video cannot advance to Preview; only the explicit review action can.
- Spotlight presentation audit labels were reconciled with the current passing smoke contract: a still-authorised frame remains visible during bounded transient retry, duplicate refill does not replay or duplicate accounting, and accounting remains one qualification plus one impression.
- No production release is claimed by this record. Push, exact-SHA promotion to `main`, GitHub deploy-trigger verification and Render live verification must occur after the release-evidence commit is sealed.

## Release-gate authentication test correction - 2026-11-28

- Main push `3a5d9ab1e47f8e8fb05f1cbf13d0782bf1fecb70` was not sent to Render because GitHub backend run `46088034816` correctly failed the successful-jobs-first gate: PostgreSQL concurrency passed, while the full suite reported `1 failed, 1894 passed, 36 skipped`.
- The only failure was the new two-user reauthentication acceptance test. The protected route already required `get_current_user`; the test removed its override and then encountered the intentional development-mode seeded-user fallback, so its supposed signed-out request returned `200` instead of `401`.
- The test now installs an explicit unauthenticated dependency for the signed-out step, then restores the authorised buyer before checking recovery of the same transaction. No production authentication, route, permission or commerce behavior changed.
- Verification after correction: exact failed test `1 passed`; focused commerce backend suite `133 passed`. The successor must pass the complete GitHub gate before any Render trigger.

# GSN AI live-provider acceptance - 2026-11-29

- Starting candidate: `202b76f40e00f52bc324748086925e6c143b0679`; production baseline: `d95453c7ea89f29235ac4511ff6a2d9cd99f81e7`.
- Four authorised provider submissions were consumed: one `.opus` HTTP 400, the same audio successfully transcribed in a supported container, and two successful bounded text responses. No fifth live call is authorised or claimed.
- Actual text usage was 260 input and 204 output tokens, calculated at USD 0.00256. Successful voice cost is approximately USD 0.000971. Failed-request billing remains unknown.
- WhatsApp Ogg Opus uploads are now relabelled as `.ogg` / `audio/ogg` without changing audio bytes. Focused coverage proves unchanged multipart bytes.
- Real Spotlight optional wording preserved GBP 15 and the size enquiry. Reviewed deterministic coaching remains the source of demonstration advice; the model does not inspect media.
- Real Shop Update wording preserved price, conditions and the no-guarantee statement. Neither result publishes automatically or charges a member.
- The deployment workflow now has an explicit GitHub-controlled public-AI switch, fail-closed Render kill switch and bounded settings: 3/member/day, 25/global/day and 100 total pilot submissions.
- Full evidence and activation settings: `docs/AI_LIVE_PROVIDER_ACCEPTANCE_2026-11-29.md`.
- Remaining truth: physical-phone browser microphone acceptance, provider-dashboard automatic-top-up state and provider organisation retention settings are not independently proven by the repository.

# Global authenticated GSN personal assistant - 2026-11-29

- Preserved starting candidate: `31445c7729d2ed12fa0ed6e3afceadf676777f57` on `codex/spotlight-ai-final-acceptance-20261129`.
- Added one authenticated-shell GSN-logo launcher named `Ask GSN` in `AppLayout`; no pre-auth screen or new route/page is introduced. The compact circular interaction is informed by the founder's Messenger reference but keeps GSN navy/gold identity and stable GSN controls. Voice entry remains available through the microphone inside the opened assistant.
- The panel asks what the member wants to do, preserves recent messages and the editable draft in member-scoped session storage, accepts typed or optional voice input and uses the existing deterministic `NextActionGuide` matcher plus canonical route registry. Another member signing into the same browser tab cannot inherit that history.
- `I want to send my TrustSlip` resolves to the existing TrustSlip purpose-selection anchor. The member must select `Take me there`; navigation performs no sharing or other write, and the destination keeps its own permissions and confirmations.
- Voice transcription reuses the existing provider/attempt/allowance engine. Migration `20261129_global_assistant_scope` permits a user-scoped attempt without inventing a Shop; a supplied community is revalidated and Spotlight remains Shop-scoped.
- Focused evidence: AI/voice suite `16 passed`; migration suite `3 passed`; global-assistant, existing voice/chat, Trust action and TrustSlip first-viewport audits passed; Python compilation and TypeScript/Vite production build passed. Dashboard, Shop Control analytics and Trust mobile visual checks passed when rerun in the authorised browser environment. The broad protected-button freeze retains its documented Demand Box, Marketplace and raw `VoiceNoteRecorder` baseline failures.
- Remaining acceptance: physical-phone launcher geometry, browser microphone permission and real spoken navigation have not been manually accepted. No provider setting, member charge, production data, push, merge or deployment is changed by this batch.

# Spotlight mobile composer, portrait media and sign-in continuity - 2026-11-29

- Isolated branch `codex/spotlight-auth-continuity-20261129` starts from `b1a11e9a7d179c6a4e6d6391a601f0398a344ae7`. Production and the primary dirty worktree were not changed.
- Free Spotlight now opens with one compact, truthful media-first area and then the established product link, item, price/detail and customer-contact fields. Guided coaching, product creation/return, correction handling, video options, Natural Finish, sound, required review, final publish and the separate Shop Reel remain intact. No sample fish image or other fabricated owner media was added.
- Spotlight's short-edge floor is 540 pixels. The exact reported 570 x 1280 class prepares successfully; 320 x 640 remains rejected. Generic marketplace media rules are unchanged, and delayed/unsupported browser metadata still defers to authoritative server preparation.
- Hidden phones receive the privacy cover immediately. A valid route and token survive a short return for up to ten minutes; after the grace period, or on an actual invalid server session, GSN clears authentication and uses the existing safe sign-in continuation. Global JWT lifetime remains 60 minutes.
- Sign-in fields now expose stable `username` and `current-password` autocomplete contracts. The phone/browser may offer to remember credentials; GSN never stores the raw password and cannot force a device password manager to save it.
- Passing evidence: backend media-quality tests `33 passed`; entry/auth, media-quality, Spotlight completion, video-preparation and Shop Control inventory audits passed; TypeScript/Vite production build passed.
- Broad protected-button freeze remains red only on unchanged baseline findings in Demand Box/Marketplace smooth-scroll and raw VoiceNoteRecorder actions, plus a Dashboard browser timeout. The focused Spotlight owner-visibility smoke stopped earlier on its unchanged delayed-video readiness scenario (`qualifyCalls: 0`); it did not reach the new background-return check, so that browser scenario remains unproved rather than falsely called passed.
- Remaining acceptance: retry the founder's original video if it becomes available, run physical-phone password-manager and ten-minute app-switch checks, and rerun the full Spotlight visibility smoke in a stable browser fixture. No push, merge or deployment is authorised or performed.

# Demand Box two-phone conversation and seller bank readiness - 2026-11-30

- Confirmed a real two-phone navigation defect: every new private Demand Box reply created an Open reply notification, but the action URL omitted focus=conversation. The recipient was taken to the request card rather than the exact private exchange.
- New private-reply notifications now retain the exact demand_id and add focus=conversation. The existing Demand Box route, participant permissions, unread/read state and response storage are unchanged.
- Product-linked sellers now see Check seller account details inside the existing collapsed Trade Records control before agreement/payment reaches the bank-details handoff. This links to the existing server-backed Bank / Wallet Details page; no second payment or account system was introduced.
- Bank details restored only from browser local storage are now labelled Only on this phone and show a direct warning that Save details is required before server-backed Trade Records can use them. Saving still uses the established withdrawal-destination upsert and remains explicit.
- Scope truth: ordinary Demand Box chat remains conversation only. Agreement, direct-seller bank details, shared payment code, buyer payment report, seller acknowledgement and Merchant Verification dispatch exist only when the request is linked to a validated Shop product.
- Verification passed: private reply/deep-link backend regression 1 passed; existing two-user purchase plus seller payment-reference regressions 2 passed; Demand Box and Payout Details protocol audits; Demand Box phone smoke at 360x780, 390x844 and 430x932; TypeScript/Vite production build; git diff --check.
- Restoring lockfile dependencies for local verification reported 17 advisories (1 low, 3 moderate, 13 high). No dependency or lockfile change is included in this fix. Physical two-phone acceptance on Render remains required after deployment.

# Public Shop Spotlight edge-to-edge rail correction - 2026-11-30

- The earlier rail removal was incomplete. Although the explicit neon pseudo-rails and stage borders were gone, compact Public Shop still exposed its 10px page padding beside Spotlight, and the shared media frame still painted a blue gradient or blurred poster behind contained portrait media.
- Compact Spotlight now deliberately breaks out of the Public Shop phone padding and reaches the complete viewport width at 360px, 390px and 430px. The media stage remains object-fit contain, so supplied media is neither cropped nor stretched.
- Public Shop active and preloaded Spotlight frames now suppress the shared decorative backdrop and explicitly use neutral black for unused media space. Other SpotlightMediaFrame consumers retain their existing backdrop by default.
- Immersive Spotlight explicitly cancels the compact negative margin and occupies the exact viewport from all four edges. The joined action dock remains neutral charcoal; existing media controls and action rims remain unchanged.
- Focused verification passed: Public Shop action inventory audit; phone geometry smoke at 360x780, 390x844 and 430x932 with exact left/right viewport alignment and black media-frame background; immersive open/close and viewport geometry smoke; TypeScript/Vite production build; git diff --check.
- No Spotlight timing, serving, exposure accounting, routes, permissions, media bytes or backend contracts changed.

# Public Shop Spotlight screen-fill and true fullscreen - 2026-11-30

- The founder explicitly replaced the earlier Public Shop `contain` rule after physical-phone review showed unavoidable black side space around portrait media. Public Shop Spotlight now uses centred `object-fit: cover`, accepting controlled edge crop when source and phone aspect ratios differ while never stretching or recolouring the medium.
- Normal Spotlight continues to occupy the complete phone width. Fullscreen now gives the media screen the exact `100dvw` by `100dvh` viewport instead of reserving 64/72 pixels for the action dock.
- The existing commercial action row remains available in fullscreen as a bounded translucent overlay near the bottom, so it no longer reduces media height. Existing right-side media controls remain over the media.
- Public Shop active and preloaded handoff media use the same cover rule and continue to suppress the shared decorative backdrop. Other `SpotlightMediaFrame` consumers are unchanged.
- Verification passed: Public Shop action inventory audit; Chromium phone geometry at 360x780, 390x844 and 430x932 with exact viewport width and visible `object-fit: cover`; fullscreen open/close with exact viewport-edge geometry and overlaid action row; TypeScript/Vite production build; `git diff --check`.
- No Spotlight timing, rotation, serving, exposure accounting, actions, media bytes, routes, permissions or backend contracts changed. Controlled edge crop is the deliberate trade-off required to fill differing phone and source aspect ratios.
# GSN Personal Assistant mentor-card presentation - 2026-11-30

- The authenticated assistant now uses the approved GSN robot as a visible mentor identity, with `Your GSN Mentor`, a deep-navy institutional card and a restrained violet/cyan light edge. The movable closed launcher and authenticated-only mounting remain unchanged.
- The open panel now presents only three truthful primary paths: onboarding guidance, the existing Shop Reel flow and the existing invite flow. The authenticated panel no longer promotes sign-up as a primary shortcut and does not expose an unnamed fake `Create` action; all reviewed navigation intents remain available through the shared composer and deterministic route matcher.
- The purpose statement, mentor shortcuts, recent task messages, voice/text composer and `Finish and clear` form one hierarchy. Microphone recording, explicit send, temporary task history, `Take me there` confirmation and destination permissions are unchanged.
- Scope is presentation-only in `GsnPersonalAssistant`; no backend route, AI provider rule, authentication contract, write action, payment action or persisted assistant history was added.
- Verification passed: global personal-assistant audit; TypeScript/Vite production build; authenticated Playwright phone checks at 360x780, 390x844 and 430x932 confirming viewport containment, the loaded mentor image, exactly three real primary paths, the unified composer and the finish action; and `git diff --check`.
## 2026-11-30 - GSN Mentor intent and platform-knowledge correction

### Confirmed root cause

- Authenticated typed Mentor questions were not sent to OpenAI. The frontend answered locally.
- Feature teaching ran only when the question began with a narrow explanation prefix such as `what is` or `explain`.
- Navigation and feature matching depended on exact or near-exact stored words, so ordinary outcome requests such as `post a short video`, Nigerian-English/Pidgin phrasing, and small spelling errors often fell through.
- Voice remains the only Personal Assistant provider call: the existing bounded transcription endpoint returns words, then the same local resolver handles them.

### Implemented correction

- Added `frontend/src/components/GsnMentorKnowledge.ts` as the reviewed 24-feature member-facing knowledge and intent layer.
- Added ordinary outcome phrases, controlled Nigerian-English/Pidgin normalisation, bounded typo tolerance, current-page relevance, simple unknown guidance and explicit ambiguity results.
- Added live knowledge for Protected sales, Keep GSN nearby, Loan Support, Action Inbox and Help Desk; corrected Market Wisdom's user-facing mentor name to Legacy inside the Mentor knowledge layer.
- Wired `GsnPersonalAssistant.tsx` to the resolver for every typed or transcribed request instead of gating feature teaching behind explanation prefixes.
- Added clarification buttons for Reel vs Spotlight vs full Shop and Marketplace browsing vs posting a need. Selecting a choice explains it and still requires the existing `Take me there` navigation confirmation.
- Passed the already-authorised shell role and current route as relevance context only. Destination permissions remain unchanged.
- Added `docs/GSN_MENTOR_KNOWLEDGE_ENGINE.md` and made Mentor knowledge/acceptance updates part of the feature-completion contract in `docs/SCREEN_SPECS.md`.

### Safety and cost boundary

- No text-model endpoint, new OpenAI call, fine-tuning, schema, migration, payment, publication or transaction write was added.
- Existing voice allowances, provider kill switches, retry/idempotency rules and membership validation remain unchanged.
- Text guidance is deterministic and non-metered. It is materially more tolerant but is not general semantic AI; future feature language must be maintained in the reviewed inventory.
- Admin command-centre tools are intentionally outside this ordinary-member inventory.

### Acceptance evidence

- `npm run audit:global-personal-assistant` - passed.
- `npm run smoke:gsn-mentor-intent` - passed on an isolated Vite/Playwright phone viewport.
- Smoke includes direct Reel intent, ambiguous short video, general commercial visibility, tomato advertising, shoe-seller search, generator repair, phone shortcut help, Nigerian-English/Pidgin wording, a misspelled `creat a Reel`, and clarification-option selection.
- Final combined validation passed immediately before commit: `npm run audit:global-personal-assistant`, `npm run smoke:gsn-mentor-intent`, and `npm run build`.

## 2026-11-30 - Android participant shortcut clarification

- Participant video confirmed that Chrome displayed `Install and create shortcut`, marked `Install` as `This app cannot be installed`, and offered `Create shortcut`. The participant correctly chose the second option.
- This is consistent with the current pilot safety contract: both manifests deliberately use `display: browser`, so GSN does not request a browser-generated WebAPK while the Play Protect / old-target-SDK path remains unverified.
- The actual usability defect was the GSN helper copy. It referred to `Add page to home screen`, `Bookmark`, and a possible Play Protect block instead of the exact Chrome choices shown on the participant's phone.
- Android instructions now say to open `Install and create shortcut`, choose `Create shortcut`, tap `Add` / `Add to Desktop`, then return to the phone home screen and swipe through its pages. They explicitly state that a browser shortcut does not appear in the `All Apps` list.
- Native WebAPK install remains intentionally disabled. This correction improves pilot guidance without changing the manifest display mode, service worker, entry route, authentication, launcher artwork, or app data.

## 2026-12-01 - Android home-shortcut resilience

- The participant video confirms shortcut creation succeeded: the participant selected `Create shortcut`, accepted the phone's `Add to Desktop` action, and then searched in the Android `All Apps` drawer. Browser-created shortcuts appear on a home-screen page, not in `All Apps` or the installed-app list.
- The founder's two GSN icons on one phone expose a second real issue. Browser shortcuts can be created repeatedly and can preserve the page that was open when each shortcut was made, so two icons can open different GSN entry pages even on the same device.
- Every shared GSN shortcut action now moves first to the canonical `/cover?source=pwa` entry and reopens the compact instructions there. This prevents new shortcuts from being created from Sign In, activation, or another deep page and avoids saving user-specific setup data in the URL.
- Android guidance now covers varied browser and launcher labels: `Install and create shortcut`, `Add to Home screen`, `Add page to`, `Create shortcut`, `Add`, and `Add to Desktop`. After the browser/system menu returns, the panel explicitly tells the participant to press Home and swipe through home-screen pages rather than search `All Apps`.
- The same panel explains duplicate cleanup: long-press and remove the older or wrong GSN icon, then keep the fresh icon. Removing a browser shortcut does not remove the member's GSN account.
- Native WebAPK installation remains deliberately disabled through manifest `display: browser`. This is the safe pilot trade-off: it avoids the previously unverified Android package/Play Protect path, but GSN cannot force every launcher to place or deduplicate browser shortcuts.
- Verification passed: focused Android shortcut contract audit, Login-to-Cover phone-browser smoke, PWA boot-recovery audit and smoke, entry/auth and entry-flow audits, TypeScript/Vite production build, and `git diff --check`. The broad link-contract audit still has nine unrelated pre-existing failures outside this fix and is not represented as passing.
## 2026-12-01 - Mobile bottom rail and Personal Assistant drag stability

- The authenticated mobile tab rail was still participating in the flex-column flow. On Android browser viewport/address-bar changes, the shell could finish above the visible screen, leaving a blank strip below the rail and raising it over Dashboard content.
- The rail is now fixed to the visible viewport bottom and full viewport width. Authenticated main content reserves the rail height plus the safe-area inset, so the final content remains reachable without sitting behind the rail.
- The GSN Personal Assistant launcher drag started on a parent wrapper, but the shared StableButton deliberately stops pointer propagation. Dragging therefore worked only when a touch happened to reach the wrapper, which explains the intermittent physical-phone behaviour.
- Drag start now runs in capture phase, and global move/up/cancel listeners also run in capture phase. This preserves normal tap-to-open while ensuring the button cannot swallow drag start or release. The launcher clamps against visualViewport, snaps to the nearest side, saves its final position and remains movable on repeated drags even when pointer capture is unavailable.
- Verification passed: authenticated mobile tab rail audit; global Personal Assistant audit; Dashboard button inventory audit; production TypeScript/Vite build; and the Playwright phone smoke with pointer capture deliberately disabled, exact visible-bottom rail geometry, reserved content height, two consecutive launcher drags, no accidental panel opening and saved final launcher position.
- This work is local only. It has not been committed, pushed, promoted to main or deployed because the product owner requires explicit deployment approval.

## 2026-12-01 - Concise text/voice journeys and phone-first task reduction

- Added one reusable `UnifiedVoiceTextComposer` that keeps written input, microphone recording, optional attachments/details and the continue action in one familiar composer. It reuses the existing bounded `VoiceNoteRecorder`; no new recording service, API provider or backend write contract was introduced.
- Community announcements now use that shared composer. Photo/video, document, poll and existing supported announcement settings remain behind the paperclip/review flow; unsupported Event or Location behaviour was not invented. Final publication still requires the existing explicit `Post notice` action.
- DemandBox create now starts with one job: say or type what is needed. The default community audience is visible in one compact row; need type, area, one-person privacy, urgency, payment, proof, attachments, expiry, portrait consent, trust-credit discussion and one-hop relay remain available under `Add details`. Empty need type truthfully falls back to the existing General classification. A real narrow-phone overflow caused by the expanded details row was found and fixed.
- Mobile Loan Support now exposes one request form with amount, duration, repayment plan and purpose. Explanations, agreement preview and support-window detail are progressively disclosed. The established loan draft, supporter, repayment and backend contracts remain unchanged.
- Mobile guarantor review now presents one pending request at a time with `Record support`, `Decline` and collapsed request details/history. It explicitly states that a response does not release money. The existing guarantor decision endpoint and permissions remain unchanged.
- The Finance phone front door was reduced below the project's 300px hero limit: currency context is compact, the long explanatory paragraph is hidden on phone, and four summary facts occupy one row. One primary `Review money` action and one collapsed secondary-task chooser remain. Finance records, currency separation and non-bank boundary copy are unchanged.
- Shop, Spotlight and Private Vault purchase continuations were traced rather than broadly redesigned. Their existing concise confirmation -> private DemandBox conversation -> Trade Record sequence and protected access contracts passed focused audits, so changing them would have added transaction risk without evidence of a simpler safe contract.
- Passing evidence: DemandBox browser smoke at 360x780, 390x844 and 430x932 including text, voice, private visibility and no horizontal overflow; Loan Support phone smoke; Finance phone smoke at 360x780 and 390x844; announcement-composer, DemandBox front package, Marketplace Support, loans actions, phone simplicity, Marketplace actions, Marketplace DemandBox ownership, Finance front package, Finance actions and Vault integrity audits; production TypeScript/Vite build (354 modules); and `git diff --check`.
- Unabated truth: this is a focused simplification of the highest-risk journeys, not proof that every screen in the application is now equally simple. Physical-phone acceptance is still required for announcement recording, DemandBox voice/privacy, Loan Support, guarantor decisions and Finance on low-end Android devices. No backend schema, payment custody, transaction permission, push, merge or deployment was changed. Work remains local on `codex/app-wide-concise-journeys-20261201` until the product owner explicitly requests deployment.

## 2026-12-01 - Legacy share single-link and sharp shop preview

- Legacy native sharing now sends the Products & Services address only through the Web Share `url` field. The message text says `Click the shop card to open Products & Services` and no longer repeats the raw address, preventing WhatsApp from showing the same destination as both a preview card and a second visible link.
- Clipboard and direct-WhatsApp fallbacks still include exactly one raw address because those paths cannot open a destination that is absent from the copied text.
- The public shop preview card now uses the approved storefront artwork across the full 1200x630 Open Graph canvas instead of enlarging a small poster inside dark side panels. A restrained sharpness pass improves legibility without changing the approved artwork.
- Preview cache version advanced from `open-shop-v3` to `open-shop-v4` so WhatsApp requests the corrected card rather than retaining the previous cached image.
- Passing evidence: five focused backend preview tests, Market Wisdom contract audit, share-tag actions audit, TypeScript/Vite production build (354 modules), and `git diff --check`.
- Unabated truth: the approved source poster is 430x414, so software sharpening cannot create genuine high-resolution detail. The full-bleed render is materially clearer, but a true HD source asset is required for perfect large-screen sharpness.
- This work is local only on `codex/legacy-single-link-sharp-preview-20261201`. It has not been committed, pushed, promoted to `main`, or deployed because deployment requires explicit product-owner approval.

## 2026-12-01 - DemandBox compact-form alignment correction

- The DemandBox create card, shared voice/text composer, default community row and `Add details` disclosure are now explicitly bounded to the available phone width with `min-width: 0`, `max-width: 100%` and border-box sizing.
- The long community name and the disclosure badge now use mobile-safe two-column grids. The community name truncates inside its own column, while `Change` and `Optional` remain fully visible instead of being pushed beyond the right edge.
- The shared voice/text composer now owns a full-width, shrinkable box and textarea contract, preventing its intrinsic content from widening the DemandBox grid.
- The phone smoke now checks the composer, community row and details summary before expansion and fails if any row sits outside the form or develops horizontal scroll.
- Verification passed at 360x780, 390x844 and 430x932, plus the DemandBox front-package audit, TypeScript/Vite production build (354 modules), and `git diff --check`.
- This alignment correction is local only. It has not been committed, pushed, promoted to `main`, or deployed because deployment requires explicit product-owner approval.

## 2026-12-01 - Marketplace phone Demand Box alignment and concision

- The Marketplace Demand Box header no longer lets the inline `Post a need` action squeeze the title into broken fragments such as `Deman / d Box`. The icon/title area now uses a bounded mobile grid, a slightly smaller fixed-line title, and a narrower action footprint while preserving the existing canonical DemandBox route.
- The inactive `My requests` queue tab now has explicit dark navy text and strong weight instead of inheriting an unreadable pale/white action colour on the light tab background.
- Extra provider matches no longer expand into another stack of cards on the phone front. They use one compact count handoff to the full DemandBox queue; desktop keeps the existing provider-match detail.
- `More things you can do` is now a closed phone disclosure. Its existing `Support members` and `Share a resource` actions remain available after tap, reducing the first-surface page length without deleting or merging workflows.
- The Marketplace phone smoke now verifies an intact non-overflowing Demand Box title, readable inactive-tab colour, and a closed secondary-tools disclosure. Its stale match fixture was corrected to mock the real `/supply-matches` endpoint so the existing Open shop / Buy now / Chat row is genuinely exercised.
- Verification passed: Marketplace front-package audit, the new 390x844 and 457x915 layout/contrast/disclosure smoke assertions, TypeScript/Vite production build (354 modules), and `git diff --check`.
- Unabated truth: the broader `smoke:marketplace-hero` script proceeds through these corrected phone checks but still fails later in its pre-existing Pillar-of-Hope directory scenario because the transient empty-directory text disappears after the directory state refreshes. The unrelated broad button-stability audit also has existing pattern failures across several untouched files. Neither is represented as fully passing.
- This work is local only. It has not been committed, pushed, promoted to `main`, or deployed because deployment requires explicit product-owner approval.

## 2026-12-01 - GSN Mentor layered knowledge registry

- Added `docs/GSN_MENTOR_KNOWLEDGE_REGISTRY.md` as the canonical editorial source for deeper Mentor knowledge. It separates mission and founder intent, live product behavior, public-safe research, commercial truth, roadmap concepts and team-only material instead of treating every document as equally authoritative.
- Defined the source-precedence rule: verified routes and the current feature inventory decide what a member can do today; mission and philosophy decide why GSN exists; current approved public briefs explain connected features; research may deepen definitions and safeguards but cannot create proof of adoption, impact, endorsement or live capability.
- Added approved simple-English foundation knowledge, the connected GSN journey, detailed guidance for high-use features, all 31 current inventory statuses, explicit planned/future labels, and boundaries for TrustSlip, GSN ID, Finance, loans and ROSCA.
- Recorded a real inventory gap: live frontend workflows exist for Finance, Loan Support, Focus Commitments and ROSCA, but those capabilities are not standalone entries in the current 31-item canonical feature inventory. The registry allows only the verified behavior while requiring inventory reconciliation.
- Added a team-only exclusion register covering participant data, confidential correspondence, funding material, private records, security internals, unmeasured claims and superseded trust-score language.
- Updated `docs/GSN_MENTOR_KNOWLEDGE_ENGINE.md` to name the registry as the governance source and state the unabated truth: the current deterministic Mentor does not yet consume the Markdown registry automatically. A reviewed adapter is still required, and internal originals must not be bundled into the browser.
- No frontend runtime, backend route, schema, permission, provider call, model spending, commit, push, main promotion or deployment was changed in this registry phase.

## 2026-12-01 - Marketplace Demand Box approved concise replacement

- Replaced only the compact Demand Box block inside `/app/marketplace` with the product-owner-approved hierarchy: a large `Demand Box` title, one plain-language sentence, one full-width green `Post a need` action, underline-style `All requests` / `My requests` navigation, and a calm compact request/empty-state area.
- Removed the competing Demand Box header icon, plus symbol and pill-tab treatment from the phone presentation. Existing DemandBox routes, visibility permissions, request loading, provider matches and desktop layout remain unchanged.
- The empty state now says `No open requests yet` and `Be the first to post a need in this community.` with one faint GSN watermark, matching the approved reference without inventing new behavior.
- Updated the Marketplace phone smoke contract to require the new copy, stacked full-width primary action and readable inactive tab. Verification passed at 390x844 and 457x915 with no horizontal overflow, and the production TypeScript/Vite build passed (355 modules).
- Unabated truth: the smoke fixture contains an active request, so automated browser coverage proves the populated state and the empty-state copy is code-reviewed rather than separately browser-captured in this change. Physical-phone acceptance is still required after deployment.
- This work is committed only after verification and remains undeployed until the product owner explicitly requests deployment.

## 2026-12-01 - Dashboard bottom-rail gap correction

- The large pale gap below the final Dashboard TrustSlip card was measured rather than estimated. At the fully scrolled phone position, the final card ended 26.9px above the fixed mobile navigation rail.
- Root cause: the shared shell correctly reserves 108px for the fixed rail, while the Dashboard route added another 12px of bottom padding. With the measured 93px rail, the combined clearance produced a visible 27px gap.
- Corrected only the Dashboard phone wrapper with a 20px negative bottom margin. The shared fixed navigation, its 108px safety reservation, safe-area handling, route order and Market Wisdom/Legacy presentation remain unchanged.
- Playwright geometry after the correction measured a 6.9px card-to-rail clearance, so the final TrustSlip card remains fully visible and tappable without the conspicuous blank band.
- Added a Dashboard phone audit assertion for this route-local clearance. Dashboard phone, Dashboard inventory and authenticated mobile rail audits pass. The production TypeScript/Vite build passes (356 modules).
- The broad protected-button audit still reports unrelated pre-existing failures in DemandBox/Spotlight smooth scrolling, Marketplace overscroll, raw VoiceNoteRecorder buttons and port-5173 visual checks; this fix did not touch those files and they are not represented as passing.
- This correction is not deployed. Deployment still requires the product owner's explicit request.

## 2026-12-01 — Customer journey simplicity trace and focused commerce continuation

- Added `docs/GSN_END_TO_END_JOURNEY_SIMPLICITY_TRACE_2026-12-01.md` to map Spotlight, Shop, Vault, Community Marketplace and Demand Box entry paths through agreement, payment, delivery, completion, referral and interruption recovery.
- Confirmed the existing canonical commerce spine uses protected Demand Box requests, private conversations, Trade Records, coded direct-seller payment instructions and Merchant Verification.
- Changed `frontend/src/pages/DemandBoxPage.tsx` so `focus=conversation` renders only the exact transaction instead of the general front door, filters, unrelated requests and history.
- Changed `frontend/src/pages/ShopGalleryPage.tsx` so Spotlight sign-in preserves the source advert, in-app enquiry/purchase opens the exact conversation, and authenticated failures no longer silently switch to WhatsApp.
- Extended the Demand Box and Spotlight audits to guard the focused handoff and explicit-channel boundary.
- Remaining truth: completion actions exist but are not yet one obvious final step inside the private conversation; referral is currently sharing rather than a verified post-completion recommendation workflow.
- Deployment was not requested for this change. Do not promote or deploy it without the product owner’s explicit instruction.

## 2026-12-01 — Commerce completion and referral gap map

- Added `docs/GSN_COMMERCE_COMPLETION_AND_REFERRAL_GAP_MAP_2026-12-01.md` after tracing the protected sale from private Demand Box conversation through Trade Record agreement, payment, dispatch, release, receipt, evidence outcome and sharing.
- Corrected the earlier broad assessment: product-linked private conversations already implement agreement, seller payment details and code, buyer payment claim and seller payment acknowledgement. Protected release, receipt, not-received, dispute and close events also exist.
- The main remaining UX gap begins after payment/dispatch: dispatch leaves the private conversation for Merchant Verification, while release and buyer receipt actions are derived and presented elsewhere in Marketplace rather than as one obvious conversation continuation.
- Identified a separate P0 coverage gap for unlisted goods/services. The conversation enables its Trade Record journey only when request, matched product and matched Shop IDs are all present, although informal service offers are central to the intended audience.
- Mapped a no-new-page target: one role-aware `CommerceNextActionCard` inside the existing private conversation, reusing current protected-trade state transitions and exposing only one primary action at a time.
- Defined the safe referral boundary: after mutually confirmed receipt, first reuse optional Shop/product sharing. Do not infer endorsement, create an automatic rating, or describe sharing as a recommendation.
- Added two-phone, low-end Android, interruption, duplicate-tap, wrong-account, deferred-credit, not-received and dispute acceptance requirements.
- Documentation only. No frontend, backend, schema, permission, payment, TrustSlip, notification, commit, push, main promotion or deployment changed in this gap-mapping phase.

## 2026-12-01 - Unlisted goods and services protected handoff contract

- Traced the next P0 commerce gap after completion/referral: ordinary Demand Box responders can exchange private text, voice and media, and generic Trade Records can exist without a Shop/product, but the conversation cannot securely connect those capabilities.
- Added `docs/GSN_UNLISTED_GOODS_SERVICES_PROTECTED_HANDOFF_2026-12-01.md` with the minimum safe bridge. The seller must point to a saved seller-authored response; the server derives the request owner, seller and community and requires a real owner-to-seller reply before allowing an official agreement.
- The contract explicitly rejects fake products, client-selected buyer IDs, one-way unsolicited agreements and weakening the existing matched-product checks.
- Recommended a nullable unique `source_demand_response_id` on the Trade Record so concurrent taps cannot create duplicates and the exact source conversation remains auditable.
- The target UX stays in the same private thread, reuses the current protected agreement/payment/completion lifecycle and exposes one `Make this agreement official` action only after both parties have spoken.
- Documentation only. No runtime code, migration, route, permission, payment, commit, push, main promotion or deployment changed in this contract phase.

## 2026-12-01 - Unlisted Demand Box protected Trade Record implementation

- Implemented the approved bridge from a two-way private Demand Box conversation into the existing protected Trade Record lifecycle without requiring a fake Shop or product.
- Added nullable, indexed and unique `source_demand_response_id` persistence with a restricted foreign key to the exact saved private response. The Alembic migration is `20261201_trade_demand_response`.
- The backend now rejects mixed listed/unlisted source identifiers, one-way conversations, wrong buyers, request owners pretending to be sellers, closed requests, unrelated responders and former community members. It derives seller, buyer, request and community server-side and treats repeat submissions as the same Trade Record.
- The private conversation now exposes the protected agreement entry only after both parties have spoken. Listed Shop/product matches retain their existing path; unlisted work leaves quantity and amount blank rather than inventing commercial facts.
- Reused the existing agreement, payment, completion and evidence lifecycle. No payment, TrustSlip or permission boundary was weakened.
- Validation passed: the focused unlisted Demand Box backend test, all eight protected-trade backend tests, the Demand Box front-package audit, and the full production TypeScript/Vite build.
- Unabated truth: this closes the secure conversation-to-record handoff, not the separate completion/referral UX gap. That still needs the role-aware final conversation action mapped in the commerce gap document.
- This implementation is not deployed. Deployment still requires the product owner's explicit request.

## 2026-12-01 - Protected-trade conversation notice recovery

- Corrected a split-write failure in the Demand Box private transaction conversation. A protected-trade event can save successfully even when its matching explanatory chat notice fails; the old message incorrectly told the person to retry the same transaction action after the lifecycle had already advanced.
- The frontend now preserves the server-owned Trade Record event, stores only the missing conversation notice in a bounded seven-day browser queue, and tells the person not to repeat the payment, release, receipt or other transaction action.
- Reopening the same request and trade shows one `Update conversation` recovery action. It retries only the missing notice with the original stable response identity and cannot call the protected-trade event endpoint.
- Added focused Demand Box source-audit coverage that requires the bounded queue, notice-only retry and truthful warning, and rejects both an event call inside the repair function and the old `retry the same action` instruction.
- Verification passed: `npm.cmd run audit:demand-box-front-package`, TypeScript/Vite production build (356 modules), and `git diff --check`.
- Unabated truth: the pending notice queue is local to the same browser and does not move between phones. The canonical Trade Record event remains server-owned and will synchronize, but two-phone, interrupted-network and low-end Android proof is still pending.
- This correction is not deployed. Deployment still requires the product owner's explicit request.

## 2026-12-01 - Exact-sale return after seller account setup

- Closed the Demand Box payment-instruction detour that previously sent a seller to Payout Details without enough context to return to the same sale.
- The missing-details action now carries only the current positive Demand Box request ID and community context. Payout Details validates the `demand-trade` intent and reconstructs the internal Demand Box route; it never accepts an arbitrary return URL.
- After the seller account details are saved successfully on the server, the primary action changes to `Return to this sale`. It reopens the exact private conversation and expands its Trade Records. A failed or local-only save does not expose the return action.
- Editing or clearing the payout details resets the completion state, so stale saved confirmation cannot return the seller with unsaved changes.
- Added focused Demand Box and Payout Details audit guards for the sale identity handoff, safe route reconstruction, server-save boundary and exact-conversation restoration.
- Verification passed: `npm.cmd run audit:demand-box-front-package`, `npm.cmd run audit:payout-details-protocol`, TypeScript/Vite production build (356 modules), and `git diff --check`.
- Unabated truth: code-level continuity is now present, but the seller-to-Payout-Details-to-same-sale journey still needs physical two-phone and low-end Android proof after deployment.
- This correction is not deployed. Deployment still requires the product owner's explicit request.

## 2026-12-01 - Truthful protected-trade final outcome

- Corrected the private Demand Box conversation so raw `received` or `closed` lifecycle status can no longer claim that both sides completed.
- Added one shared evidence-based outcome presenter for buyer and seller views. `MUTUALLY_CONFIRMED` shows mutual completion; not-received, dispute and cancellation show their distinct truthful states; requester-only receipt and legacy final statuses show that completion is not mutually confirmed.
- Updated the compact reopened-transaction stage label so one-sided receipt says `Completion evidence needs checking` and closure without mutual evidence says `Closed without mutual completion`.
- Kept the optional Shop/product share finish gated by the existing derived `MUTUALLY_CONFIRMED` value. No rating, endorsement, TrustSlip, payment, schema or permission behavior changed.
- Added a Demand Box source-audit guard that requires evidence-derived final presentation and forbids the old `mutuallyConfirmed || status === received` fallback.
- Verification passed: `npm.cmd run audit:demand-box-front-package`, TypeScript/Vite production build (356 modules), and `git diff --check`.
- Unabated truth: code now distinguishes lifecycle status from mutual evidence, but old inconsistent records and refresh behavior still need two-phone and low-end Android proof after deployment.
- This correction is not deployed. Deployment still requires the product owner's explicit request.

## 2026-12-01 - Public buyer continuity first implementation slice

- Implemented the first reversible frontend slice from the public buyer and Entrepreneur Market implementation map without changing the protected Cover or Welcome choices.
- `/discover` now gives a zero-result buyer one `Ask your community for this` action. It stores the search words in an expiring 30-minute session draft and restores them in `/app/demand-box?mode=create&source=public-discovery` for review. Nothing is posted automatically.
- Public Shop and Spotlight seller enquiries now preserve the exact product, Shop, community, safe note and stable request identity through sign-in. Private free text is not placed in the URL.
- Returning from sign-in reopens the exact item and asks the buyer to confirm `Continue seller enquiry`; authentication alone never sends a message. A resumed in-app failure does not silently switch to WhatsApp or copied contact information.
- Updated the Public Shop stable-action inventory from 44 to 46 for the explicit close/continue controls, and added `audit:public-buyer-continuity` to guard expiry, exact-item restoration, no-auto-send and no-fallback behavior.
- Verification passed: `npm run audit:public-buyer-continuity`, `npm run audit:entry-flow-polish`, `npm run audit:demand-box-front-package`, `npm run audit:shop-gallery-button-inventory`, production TypeScript/Vite build, and `git diff --check`.
- The broad protected-button audit still reports unrelated pre-existing failures in DemandBox/Spotlight smooth scrolling, Marketplace overscroll, raw VoiceNoteRecorder buttons and visual checks. This slice does not add those patterns and does not represent that broad audit as passing.
- Unabated truth: this is not the Entrepreneur Market, institution directory or certificate-verification system. It closes only the public-search-to-Demand-Box draft and signed-out seller-enquiry continuity gaps. Physical two-phone and low-end Android proof remains pending.
- This work is not deployed. Deployment still requires the product owner's explicit request.

## 2026-12-02 - Public Shop and Spotlight purchase continuity

- Completed the next reversible WP3 frontend slice. Ordinary Public Shop purchase/quote actions and product-linked Spotlight purchase/quote actions now preserve the exact private intent through sign-in for no more than 30 minutes.
- Centralised Shop and Spotlight purchase drafts in frontend/src/lib/publicBuyerContinuation.ts. Drafts carry the exact product, Shop, community, commercial action, fulfilment choice, stable retry identity and creation time; Spotlight also carries the exact campaign and broadcast identity.
- Return from sign-in revalidates the exact active Shop product or Spotlight advert and reopens the existing write-free confirmation. Authentication alone never calls the purchase-intention API. Expired, malformed, inactive, mismatched or owner-conflicting drafts are discarded rather than converted to another offer.
- Explicit confirmation remains the only write boundary. An uncertain API failure keeps the buyer's choices for retry; successful creation and deliberate close clear the draft. Existing private Demand Box conversation, Trade Record, permissions, payment and Spotlight-serving contracts remain unchanged.
- Updated the public-buyer continuity and Public Shop inventory audits. Verification passed: npm run audit:public-buyer-continuity, npm run audit:shop-gallery-button-inventory, npm run audit:entry-flow-polish, production TypeScript/Vite build, and git diff --check.
- Unabated truth: source and build verification are complete, but physical two-phone, interruption and low-end Android acceptance are still pending. This does not implement the Entrepreneur Market, institution directory or certificate verification.
- This work is not deployed. Deployment still requires the product owner's explicit request.

## 2026-12-02 - Deployment preparation for commerce-continuity bundle

- Prepared branch `codex/commerce-completion-gap-map-20261201` for deployment without promoting or deploying it. The branch is a broad 19-commit bundle ahead of `origin/main`, not an isolated one-feature release.
- Deployment scope includes both `frontend/` and `gmfn_backend/` plus two additive Alembic migrations: `20261201_trade_demand_response` and `20261202_entrepreneur_market_identity`. The Render workflow must therefore be dispatched with `deploy_api=true`; the manual workflow cannot infer backend scope from a push diff.
- The private Entrepreneur Market foundation remains disabled unless `GSN_ENTREPRENEUR_MARKET_FOUNDATION_V1_ENABLED` is explicitly enabled. Do not enable it during this rollout. If it is enabled later, configure `GSN_ENTREPRENEUR_MARKET_REFERENCE_PEPPER`; production currently has `GMFN_SECRET_KEY` as a protected fallback.
- Corrected deployment-gate drift found during preparation: the Spotlight continuity audit now recognises the dedicated exact-advert return helper on Windows, the audit is available through npm, direct `Depends(require_admin)` dependencies count as an admin guard, and the migration contract expects the current Alembic head.
- Local validation passed: 71 focused backend tests, 14 CI-contract/migration/Entrepreneur Market tests, five frontend release audits and the production TypeScript/Vite build. A complete local backend run exceeded the seven-minute command limit without reporting a failure; the new pushed commit's GitHub `Backend Tests` workflow remains the final required gate.
- Rollout sequence: commit and push this preparation fix; require green GitHub backend CI; promote that exact commit to `main`; dispatch `Trigger Render Deploy` with `deploy_api=true` and `api_plan=keep`; require both frontend and API deploys to report the exact commit live; then test sign-in return, Demand Box conversation, payout return and protected-trade creation on production.
- Rollback sequence: redeploy the previous known-good `main` commit for both frontend and API. Do not downgrade the production database during an application rollback; both new schema changes are additive and the older application can ignore the nullable protected-trade column and private Entrepreneur Market tables.
- This preparation is not a deployment. No `main` promotion or Render action has been triggered.

## 2026-12-03 - Public discovery handoff and support destination

- Promoted the verified public discovery enquiry handoff and corrected the pre-auth support destination to `support@globalsupportnetwork.org`; the shared fallback and production example now agree.
- The public discovery path remains an enquiry handoff, not anonymous payment or full two-way chat. Seller ownership, notification navigation, pause persistence and stale-offer rejection remain enforced.
- Campaign assets remain on `globalsupportnetwork.org`; forwarding into the founder Gmail mailbox is external configuration and still requires a real delivery test.

## 2026-12-04 — Legacy mentor voice playback refinement

- Updated `frontend/src/pages/DashboardPage.tsx` so Legacy prefers available natural English mentor voices, deprioritises Microsoft George when alternatives exist, uses a steadier 0.92 speech rate, full volume, and a slightly lowered pitch.
- Split long Legacy audio sections into sentence-sized browser speech units so mobile playback is less likely to sound rushed or distorted.
- This is a generic GSN elder-business-mentor treatment, not an imitation of Pete Edochie, Arnold Schwarzenegger, Barack Obama, or Robert De Niro.
- Browser speech synthesis remains device-dependent; a consistent licensed voice would require a later audio-service decision.
- Main-branch release preparation only; no API or database changes are included.

## 2026-12-04 — Legacy decision case integration

- Ported the approved first Legacy decision case, `The Door You Cannot Open`, onto the current `origin/main` codebase without merging the stale divergent feature branch.
- Added nullable Market Wisdom case fields (`story`, `case_status`, `decision_prompt`, `decision_choices_json`, `outcome`, `mechanism`, `proof_next_week`) and idempotent migrations `20261204_market_wisdom_decision_case`, `20261205_market_wisdom_story`, and merge revision `20261207_merge_market_wisdom_story_whatsapp`.
- The backend seed now publishes the synthetic Route 3 case with the story, decision choices, local-test outcome, business principle, next-week check, source and evidence limits. The public API and admin create/update schemas expose the new fields.
- The Dashboard mapper and `/app/dashboard` Legacy surface now show only a compact case status/source row by default. The story, decision, optional choices, and outcome remain inside a closed dropdown; `See what happened` reveals outcome, mechanism, principle and next-week check.
- Legacy audio includes the story and decision choices so the full spoken lesson does not omit the case context.
- Validation passed: frontend `npm run build`, frontend `npx tsc -b --pretty false`, backend `python -m py_compile`, Alembic `heads` (`20261207_merge_market_wisdom_story_whatsapp`), and `git diff --check`.
- `pytest` could not run because the command is not installed in this environment. No disposable database or production deployment was touched.
- The case is a synthetic local pilot test; it does not prove real buyer behaviour, seller response, completed sales, or willingness to pay.

## 2026-12-04 — Backend CI telemetry compatibility

- Pinned `gmfn_backend/requirements.txt` to `fastapi>=0.142.3,<0.143.0` because CI resolved FastAPI 0.142.2 and failed request handling in FastAPI native telemetry when OpenTelemetry logging was present.
- The upstream FastAPI fix is released in 0.142.3; this is a dependency compatibility correction, not a test suppression or application workaround.
- Local targeted validation passed: `python -m pytest -q tests/test_market_wisdom_engine.py` (`30 passed`), backend syntax compilation, and `git diff --check`.
- The previous backend CI run failed broadly on the telemetry TypeError, and the previous API Render deploy timed out in `update_in_progress`; rerun CI and deployment after this pin before claiming production health.

## 2026-12-04 — Backend dependency compatibility

- Pinned `gmfn_backend/requirements.txt` to `fastapi>=0.141.1,<0.142.0` because FastAPI 0.142 introduced native OpenTelemetry request telemetry that is not used by this app and is incompatible with the current OpenTelemetry logger API resolved in CI.
- Local targeted validation passed: `python -m pytest -q tests/test_market_wisdom_engine.py` (`30 passed`), backend syntax compilation, and `git diff --check`.
- The first CI rerun with the 0.142.3+ pin still failed before application tests could run because FastAPI 0.142.4 invoked `get_logger` with the incompatible signature. A new CI run is required before deployment; the prior Render API deployment timed out and must not be treated as deployed.

- The next CI run resolved the telemetry failure and exposed one stale migration-head assertion: the repository's current single Alembic head is 20261207_merge_market_wisdom_story_whatsapp, so the commerce taxonomy migration test was updated to assert that merged head.

## 2026-12-04 - Added financial-inclusion acceptance lens

- Added a non-negotiable inclusion test to `docs/GSN_FEATURE_VALUE_STANDARD_2026-12-04.md` and `docs/GSN_LEGACY_OUTCOME_AUDIT_2026-12-04.md`.
- The standard now evaluates movement from point zero to first useful action, visible proof, trusted exchange, repeat opportunity, and a stronger position.
- The wording explicitly avoids promising income, credit, customers, approval, or fame. No runtime or deployment behavior changed.
## 2026-12-04 - Audited Legacy for appropriate enhancement

Added an appropriate-enhancement audit to `docs/GSN_LEGACY_OUTCOME_AUDIT_2026-12-04.md`. The audit confirms that Legacy's compact first view and closed decision case are directionally correct, while the real gap is proof of changed capability: the current `proof_next_week` is guidance text, not captured evidence. The recommended next step is one bounded evidence-return loop tested with people outside the GSN team; do not add a course catalogue, score engine, subscription logic, or more visible controls yet. No runtime, schema, deployment, or production changes were made in this audit pass.
## 4 December 2026 — Legacy objective evidence boundary

Implemented the smallest no-new-button improvement for Legacy decision cases. Added optional `completion_boundary` to the Market Wisdom model, API inputs, governed seed/update flow, and migration `gmfn_backend/alembic/versions/20261208_market_wisdom_completion_boundary.py`. The existing Legacy reveal and audio now label the evidence check as **Bring back next week** and show **Done when** when the case defines it. The synthetic seller-handoff case now states the exact completion evidence: identify the stuck point, test the repair, and check whether a new person passes unaided.

Validation: frontend `npm run build` passed; backend Python compile passed; `git diff --check` and literal-newline marker checks passed. This work is local only; it has not been committed, migrated against a live database, or deployed. The remaining product proof is still an outside-user/week-later evidence loop, not another control on the screen.
## 4 December 2026 — Legacy inclusion wording

Tightened the existing synthetic case copy rather than adding controls. The action now says to use one existing promotion and an ordinary phone, not to buy more traffic, and to record the first blocked handoff. The next-week check asks for three facts and accepts **not enough evidence** when no one tried it. Backend compile and diff checks passed. No commit or deployment performed.
## 4 December 2026 — TrustSlip evidence and community decision corrections

- Added privacy-safe evidence_records to the existing scoped TrustSlip Decision Pack categories. Each record is limited to a plain fact label, recorded date, coarse scope, source state, and GSN platform record provenance; private metadata is not exposed.
- Removed the unsupported public employment conclusion “Suitable for employment screening”. The paper now tells the recipient to review recorded work evidence and states that the TrustSlip is not a hiring decision.
- Replaced configured-category counts and activity over-interpretation with recorded-fact language, explicit scope/date cues, and honest missing-state wording.
- Moved the community confirmation decision controls directly below Decision Summary. The existing decision contract remains unchanged: deferred is still “Ask for evidence”, explicitly not an objection; closed or expired requests show no decision buttons. The lower section now contains saved decision history and request-status controls.
- Validation passed: frontend npm run build, backend python -m py_compile app/services/trust_slip_decision_packs.py, and git diff --check.
- This work is local only. No database migration, commit, push, Render deployment, or live account verification was performed. The public outcome page still cannot show private subject identity/facts from a public token unless the authorized inbox payload supplies them; that is an intentional privacy boundary, not evidence that those facts exist publicly.

## 2026-12-05 - Demand Box chat and notification improvements

- Added an accessible compact emoji picker beside the Demand Box composer. It inserts at the cursor or replaces selected draft text; emoji remain ordinary message content and do not trigger sales actions.
- Added scoped conversation activity storage and endpoints in `gmfn_backend/app/api/routes/demand_box_interactions.py` with migration `gmfn_backend/alembic/versions/20261209_marketplace_conversation_activity.py`. Activity is limited to an authorized existing conversation, expires automatically, and is not a message/history/notification record.
- Demand Box now publishes throttled typing/activity signals, polls the other participant, shows only truthful scoped labels (`Typing`, `In this chat`, `Offline`, or `Presence unavailable`), and cleans up on close/background/unmount. The current implementation uses a 2-second typing throttle, 5-second typing expiry, 90-second active expiry, and 30-second heartbeat.
- Repeated unread `demand_response` notifications now update one unread notification for the exact conversation instead of creating a pileup. Opening the conversation and marking its responses read also clears only the matching notification action URL.
- Reduced the protected voice player to a compact row while preserving the existing recording, playback, retry, download, and delete behavior.
- WhatsApp fallback was inspected rather than falsely declared repaired: the existing Meta template worker, opt-in/verified-phone checks, five-minute default grace period, cancellation on read, retry states, and webhook status reconciliation remain in place. Real provider submission/delivery was not tested because production credentials and a permitted recipient were not available.
- Validation: `python -m pytest -q gmfn_backend/tests/test_demand_box_voice_and_responses.py gmfn_backend/tests/test_notifications_read_state.py gmfn_backend/tests/test_notification_route_truth.py gmfn_backend/tests/test_whatsapp_notification_fallback.py` passed (`13 passed`); `npm run build` passed; backend `compileall` and `git diff --check` passed.
- No commit, push, migration against production, or deployment was performed. Physical two-account phone verification and real WhatsApp delivery remain open.

## 2026-12-05 - Release verification for chat and notification work

- Rechecked the focused backend suite after the final voice-contract correction: the migration-aware disposable SQLite harness passed all 13 focused tests covering Demand Box responses, notification read state/route truth, and WhatsApp fallback state transitions.
- Migration check passed with `20261209_marketplace_conversation_activity` as the Alembic head. No production database was migrated locally.
- Frontend `npm run audit:demand-box-front-package`, `npm run audit:audio-wave-player`, and `npm run build` passed. The compact voice row keeps the existing `hero-live` contract and recording playback.
- The repository has no signed-in main-app Playwright suite. The available Route 3 script is a public buyer-discovery simulation, not the requested two-account chat acceptance test; it failed before exercising the flow because it requires a Vite/dev-server context. No physical phone test was performed.
- WhatsApp diagnosis is exact: automatic fallback queue/worker/provider code exists, but this environment has no WhatsApp provider configuration (`GSN_WHATSAPP_ACCESS_TOKEN`, `GSN_WHATSAPP_PHONE_NUMBER_ID`, `GSN_WHATSAPP_TEMPLATE_NAME`, `GSN_WHATSAPP_TEMPLATE_LANGUAGE`, `GSN_WHATSAPP_GRAPH_VERSION`, and public app URL) and no authorised test recipient. Therefore provider acceptance and delivery remain unverified; the manual link is not the whole implementation, but automatic sending cannot run here.
- Release scope is local until commit/push/deployment verification completes. The payment continuation (`Buy now -> complete payment request with generated reference -> buyer reports payment -> seller confirms receipt -> fulfilment and documents addendum`) remains a separate next correction and is not established by this release.

## 2026-12-05 - Private conversation payment continuation (local only)

- Added a hidden-by-default `Continue this sale` block to the existing `+` tray in `frontend/src/components/DemandResponsePanel.tsx`.
- Buyers can request the seller's payment details from the exact private conversation. Sellers can send or resend the existing saved payment reference. The existing buyer-paid, seller-confirmed, receipt-confirmed, and agreement-card actions are available from the same tray when their current Trade Record state permits them.
- All actions reuse the existing Protected Trade and conversation contracts. The backend remains the source of truth for role, ownership, agreement, payment stage, idempotency, and saved payout snapshot. No duplicate sale or parallel payment record is created.
- The seller's payment details continue to use the existing immutable payout snapshot and payment reference. No bank account number is added to notifications or WhatsApp messages.
- No standalone prepared-invoice record or delivery/service-agreement selector exists in this conversation route. I did not invent one; invoice/document continuation remains a separate gap to map against the existing Trade Record and fulfilment contracts.
- Validation: frontend `npm run build` passed; focused backend tests passed (`18 passed`); backend `compileall` and `git diff --check` passed.
- This work is local only. No commit, push, migration against production, or deployment was performed. No physical two-account phone test was performed.

## 2026-12-05 - Payment continuation completion pass

- Refined the existing private-conversation payment tray without adding a new route or backend contract. Buyer and seller copy now names the payment request, keeps buyer payment reporting separate from seller receipt confirmation, and shows the next fulfilment action from the agreement (`delivery`, `collection`, or service/handover).
- Stage-specific confirmations now appear at the point of execution: buyer payment reports remain awaiting seller confirmation; seller receipt confirmation exposes the next fulfilment step; release and receipt actions describe their recorded outcome.
- Reused the existing protected-trade payment reference, saved payout snapshot, Trade Record, idempotency key and attachment/document entry points. Repeated payment-request attempts do not create a second logical obligation.
- The current payout model permits one saved destination per seller (`user_id` unique); no multi-account selector was invented. The conversation route also has no separate invoice, delivery-agreement, or service-agreement entity, so the existing Trade Record and generic attachment flow remain the supported document path.
- Validation after this pass: frontend production build, focused protected-trade/Demand Box backend suite (`18 passed`), backend compileall and `git diff --check` passed. This does not substitute for a physical two-account phone test.
- Release state: changes are ready to commit from the detached `92f7c75e` baseline. WhatsApp provider acceptance/delivery and physical-phone checks remain unverified because the runtime provider credentials and authorised test recipient are unavailable.

## 2026-12-05 - Payment continuation release evidence

- Commit `19941a3de292253ea2cd6f27b32017d06ff742dd` was pushed to `codex/payment-fulfilment-continuation-20261205` and promoted to `main` from the `92f7c75e` baseline.
- GitHub Actions `Trigger Render Deploy` run `47566419314` completed successfully for that exact SHA. Render frontend deploy id: `dep-dca7bptg1s2s73aq6gt0`.
- The workflow confirmed the exact Render deploy became `live`, the public URL served the current build marker, and shell responses retained `Cache-Control: no-store, max-age=0`. This was a frontend-only release; backend deploy and production migration were intentionally skipped.
- No physical two-account phone journey was performed. The focused automated backend suite validates the protected-trade lifecycle, but it is not evidence of a live buyer/seller exchange on two devices.
- WhatsApp remains incomplete at runtime: automatic fallback code exists, but provider credentials and an authorised recipient were not available for provider acceptance or delivery confirmation.

## 2026-12-05 - Buy now and payment continuation completion pass

- Renamed the private agreement-card acceptance action to `Buy now`; the public Spotlight `Request to buy` wording is unchanged. The existing protected-trade acceptance event now records a deterministic `AGR-...` agreement version derived from the accepted Trade Record terms.
- Payment references now retain that agreement version in the expected-payment and Trade Record metadata. Existing saved payout snapshots, seller ownership checks, idempotency keys, and retry behavior remain the source of truth; no second sale or payment obligation is created by repeated sends.
- The existing compact `+` tray now calls the seller action `Send payment request` and adds `Send Trade Record summary`. The summary is sent only in the authorized private conversation and includes the trade reference, agreement version, parties, item, quantity, amount, fulfilment, terms, and current stage. It intentionally excludes bank details and does not create an invoice, sale, payment confirmation, or receipt.
- The full authoritative `GsnTradeRecordDocument` remains available in the private transaction disclosure with its existing print/save/share controls. A standalone prepared invoice, delivery agreement, or service agreement entity/generator is not present in this route; inventing one would be unsafe, so that is the precise remaining document-capability gap.
- Validation: frontend `npm run build` passed; focused protected-trade and Demand Box tests passed (`18 passed`); backend `compileall` and `git diff --check` passed. No new migration was required.
- No physical-phone test or live two-account browser exchange was performed in this pass. The automated disposable-database lifecycle proves the recorded agreement version and existing payment/receipt transitions, not live-device rendering or real payment receipt.

## 2026-12-05 - Buy now payment continuation release evidence

- Commit `00aca2f96fe2b8fb34601ab37a874a9a5d7c4437` was pushed to `codex/payment-fulfilment-continuation-20261205` and promoted to `main`.
- GitHub Actions `Trigger Render deploy` run `47569033384` completed successfully for that exact SHA: https://github.com/chumanwafor216-svg/gmfn-mvp/actions/runs/47569033384
- Render reported the frontend deploy `dep-dca7olm8bjmc73975qmg` live and the API deploy `dep-dca7ph0jo6nc73afdup0` live. Public frontend shell and live API identity-contract checks passed. No new migration was required for this correction.
- The deployed result is not evidence of a physical two-account phone exchange or real payment settlement. Standalone invoice/service-agreement generation remains unavailable in this route; the deployed supported path is the existing authoritative Trade Record plus private summary sharing.

## 2026-12-05 - Prepared Trade Record connection

- Added a collapsed `Prepared records` chooser to the existing private conversation `+` tray in `frontend/src/components/DemandResponsePanel.tsx`.
- The chooser exposes the one canonical prepared item currently available in this route: the authorised GSN Trade Record covering agreement, payment and fulfilment. It provides a compact preview, opens the existing full `GsnTradeRecordDocument`, and sends the existing stable Trade Record summary to the same private conversation.
- Sharing uses the existing idempotent conversation key and does not create another sale, invoice, receipt, or payment confirmation. Existing permissions and conversation context are preserved; photo/file attachments remain alongside it.
- Precise document boundary: this route has no separate invoice, delivery agreement, collection agreement, or service agreement generator/entity. The Trade Record is not presented as any of those documents. No unsafe substitute was invented.
- Validation: frontend production build passed; protected-trade suite passed 13 tests; DemandBox voice/response suite passed 5 tests after running with normal temp-directory access; `git diff --check` passed.
- Automated backend coverage confirms one saved payout destination, stable payment reference/idempotency, buyer payment report, seller receipt confirmation, and fulfilment transition. No physical two-account phone journey was performed.
- WhatsApp remains blocked at runtime for real provider testing by missing provider configuration and an authorised test recipient; the automatic fallback code exists but provider acceptance/delivery is unverified.
## 2026-12-05 - Agreement-bound payment and prepared-record corrections

- Starting point confirmed: detached `55563593693f2d21da0ee7ecf457c8ac8a1bb2d0`, also referenced by `origin/main` and `origin/codex/payment-fulfilment-continuation-20261205` at inspection time.
- Buyer `terms.agreed` now carries the displayed agreement version. The backend derives the canonical version from the Trade Record, rejects stale buyer acceptance with a conflict, and the panel reopens the current agreement for review. Seller authorization errors remain seller authorization errors.
- `not_requested` no longer creates a Dispatch Record title. The prepared-record summary and full document use one canonical Trade Record snapshot, including negotiated or multi-item totals. `Preview full record` opens the actual private `GsnTradeRecordDocument`, including its inner disclosure.
- Payment request review is now a reversible preview. Preview/cancel creates no instruction event and does not move the Trade Record stage. The server creates or reuses one expected payment and reference; final Send records the instruction once, and retries reuse it.
- The ordinary conversation now presents the single available Trade Record directly without the old implementation-only prepared-record wording. Separate invoice, delivery/collection agreement, and service-agreement generators/entities remain unavailable in this route; the Trade Record is not mislabeled as one.
- Validation completed: `18 passed, 22 deselected` for the focused backend suite; correction source audit passed; frontend `npm run build` passed after an elevated rerun because the sandbox blocked esbuild with `spawn EPERM`; `git diff --check` passed. No migration was required because this correction uses existing Trade Record metadata and payment services.
- The backend two-account integration test completed agreement, payment reference, buyer payment report, seller receipt confirmation, and fulfilment transition against disposable test state. This is automated backend evidence, not a live browser/device result.
- Live two-browser acceptance remains unperformed: no authenticated buyer and seller browser sessions or authorised disposable browser credentials were available, and no local frontend/backend servers were running at verification time. Physical-phone acceptance is also unverified. Do not describe either as passed.
- Real invoice/agreement generation and real WhatsApp delivery remain separate outstanding capabilities; no provider acceptance or delivery was claimed.

## 2026-12-05 - Five protected-trade source corrections

- Reconfirmed the local release baseline before editing: `9ec98b558f04a4abb135af1862ab6ed00f3b7fcc` was the current checked-out release tip; the older review reference `55563593` was not the active HEAD.
- Corrected the direct protected-trade service path so `terms.agreed` requires the buyer to provide the displayed agreement version, not merely a matching version when one happens to be supplied. Existing tests were updated to pass the canonical displayed version.
- Added/strengthened focused regressions for all five findings: missing or stale agreement acceptance, no Dispatch Record before release evidence, canonical negotiated total in prepared/payment previews, actual full-record opening, and reversible payment-preview cancellation with stable references.
- Validation: `18 passed, 22 deselected`; `node tools/audit-protected-trade-corrections.mjs` passed with all five findings covered; frontend `npm run build` passed; backend `compileall` and `git diff --check` passed.
- At the time of this note the correction was uncommitted; the release evidence below supersedes that status. Live two-browser, physical-phone, real invoice/agreement generation, and WhatsApp provider delivery remain separately unverified.

## 2026-12-05 - Five protected-trade corrections release evidence

- Commit `3cad8cc040475520098ad67dae12648e1f895b32` was pushed to `codex/payment-fulfilment-continuation-20261205` and promoted to `main`.
- GitHub Actions `Trigger Render deploy` run `47580360176` completed successfully for that exact SHA: https://github.com/chumanwafor216-svg/gmfn-mvp/actions/runs/47580360176.
- Render frontend verification passed for `https://gmfn-frontend.onrender.com`; the backend deploy `dep-dca9hpbrjlhs7397s76g` became `live`, and live API identity/public-contract verification passed at `https://gmfn-api.onrender.com`.
- No migration was required. This release proves source corrections and automated/disposable backend behavior; it does not prove a live two-browser exchange, physical-phone behavior, real invoice/agreement generation, or WhatsApp provider delivery.

## 2026-12-05 - Agreement-version and payment-review integration repairs

- Current release baseline confirmed before editing: detached `e348f12c`, which contains the prior protected-trade release evidence and is also the inspected `origin/main` tip. The requested `9ec98b55` behavior is therefore continued from the newer release-evidence commit, not reset.
- Agreement cards now preserve the canonical server `agreement_version` through Trade Record conversion and serialization. Reissued agreements are re-fetched from the server; frontend recovery only treats an idempotent accepted event as complete when the accepted version matches the current version. Backend action fingerprints include the agreement version, so retries are version-specific while stale acceptance remains rejected.
- Payment review is visible from both the open `+` tray path and the Trade Records entry path. The review can be cancelled before Send, and the existing payment reference/obligation remains stable across same-version retries.
- Regression coverage now includes agreement creation, V1 amendment to V2, stale-card rejection, same-version retry idempotency, legacy-card parsing/review fallback, and the corrected migration-head assertion.
- Validation: focused backend suite passed `19 passed`; `node tools/audit-protected-trade-corrections.mjs` passed; frontend `npm run build` passed (`tsc -b` and Vite, 359 modules); `git diff --check` passed. The first backend run hit Windows temp-directory permissions, then passed with an elevated disposable temp directory; this was an environment restriction, not a test failure.
- Live two-browser acceptance, physical-phone acceptance, real invoice/agreement generation, and WhatsApp provider acceptance/delivery remain unperformed and are not claimed by this release.

## 2026-12-05 - Agreement/payment integration regression coverage

- Added an executable Playwright regression at `frontend/tools/test-protected-trade-integrations.mjs`. It exercises the actual frontend card conversion seam: canonical V2 Trade Record -> agreement message serialization -> parsing -> Buy now payload, plus legacy-card fallback parsing.
- The same regression opens payment review from both entry points with the `+` tray initially closed where applicable. It verifies preview-before-Send, cancellation without a send, and stable payment reference reuse.
- Extracted the shared `agreementFromProtectedTrade` mapping into `frontend/src/lib/protectedTradeAgreementMessage.ts` so the production component and the regression cover the same conversion logic rather than duplicating a manually supplied version.
- Validation: frontend integration regression passed; focused backend agreement/payment/migration suite passed `19 passed`; correction audit passed; production frontend build passed; syntax and `git diff --check` passed. The migration head is already `20261209_marketplace_conversation_activity` and taxonomy checks remain separate.
- This is local executable browser coverage with synthetic API fixtures, not a live two-account browser session or physical-phone test. Real WhatsApp provider acceptance/delivery and live Render verification remain unverified until the release is published and the required authorised recipient/runtime access is available.

## 2026-12-05 - Agreement/payment integration release evidence

- Commit `de31cc4ec9f929986d6814800f7e699bbd26cb26` was pushed to `codex/payment-fulfilment-continuation-20261205` and promoted to `main`.
- GitHub Actions `Trigger Render Deploy` run `47587034457` completed successfully for that exact SHA. Render frontend deploy id: `dep-dcaajlojo6nc73and7u0`; the public shell and cache-policy checks passed. The workflow correctly skipped backend deployment because this correction changed no backend files or migrations.
- Live two-browser, physical-phone, real invoice/agreement generation, and WhatsApp provider acceptance/delivery remain unverified. The local browser regression uses synthetic API fixtures and must not be represented as live-account evidence.

## 2026-12-06 - WhatsApp fallback completion pass

- Corrected the public discovery enquiry path: after the enquiry and in-app notification commit, the owner notification now enters the existing WhatsApp fallback queue. WhatsApp remains delayed and best-effort; a provider failure cannot undo the saved enquiry.
- Added conversation-episode deduplication. Multiple unread Demand notifications for the same demand_id now share one active WhatsApp fallback delivery until the in-app conversation is read or the delivery is otherwise closed. Separate conversations remain separate.
- Enabling WhatsApp Demand alerts now backfills eligible existing unread Demand notifications for a verified phone, so a user does not need to wait for a new notification after opting in.
- Added regressions for one-reminder burst behavior and opt-in backfill. The existing tests still cover verification/opt-in gating, provider-not-configured retry, read cancellation, provider send recording, and webhook status ordering.
- Validation: focused WhatsApp suite passed 6 passed; changed Python files compile; git diff --check passed.
- Local runtime truth: whatsapp_runtime_status() reports configured: False, missing access_token, graph_version, phone_number_id, public_app_url, template_language, and template_name; the fallback loop is disabled. No provider request, WhatsApp acceptance, or confirmed delivery was performed.
- Remaining exact blocker: configure the Meta Cloud API credentials/template/public URL and enable the worker, then use an authorized consenting verified recipient to test provider acceptance and webhook-confirmed delivery. Manual wa.me links are separate and are not automatic offline reminders.

## 2026-12-06 - WhatsApp fallback acceptance checks
- Preserved the existing delayed Meta WhatsApp fallback and separate manual `wa.me` links; no alternate notification mechanism was introduced.
- Corrected dispatch-time eligibility: a queued reminder is cancelled if the recipient has opted out or is no longer phone-verified before dispatch.
- Corrected worker recovery: a `sending` row older than the bounded `GSN_WHATSAPP_SENDING_RECOVERY_SECONDS` window (default 600 seconds) is eligible for recovery after a worker restart.
- Added regression coverage for exact conversation grouping and separation, repeated enqueue dedupe, opt-out cancellation, provider failure ending in `failed` rather than delivered, and stale `sending` recovery.
- Validation: focused WhatsApp fallback suite `9 passed`; broader notification/public-discovery suite `29 passed`; Python `compileall` passed; `git diff --check` passed.
- Public guest enquiry coverage confirms the selected seller receives the in-app notification and queued fallback without exposing phone, WhatsApp handle, private community, or private inventory data. Manual links remain feature-specific and are not automatic reminders.
- No deployment was performed. Runtime status remains unconfigured: Meta access token, phone number ID, approved template name/language, Graph version, and public app URL are missing locally; the fallback loop is disabled. A Meta-authorised test recipient and confirmed worker runtime are still required before release/provider acceptance.
- Deterministic duplicate calls and same-conversation bursts are covered. Enqueue now serializes on the recipient row on transactional databases before checking the active episode, while the SQLite test harness cannot prove cross-process lock behavior; production concurrency still requires the normal PostgreSQL-backed worker check.

## 2026-12-06 - WhatsApp fallback race and recovery checks

- Replaced the dispatcher�s read-then-write claim with a conditional database update. A worker may send only after it atomically changes a due `queued` row, or an expired `sending` row, to `sending`; a competing worker therefore observes zero affected rows and does not call Meta for the same delivery.
- Added a local SQLite transaction-lock fallback for the recipient-row enqueue critical section. Production PostgreSQL still uses the recipient row lock; the local disposable test now exercises concurrent same-conversation enqueue attempts rather than relying only on sequential calls.
- Added a post-claim eligibility check and committed cancellation paths. A notification read or WhatsApp opt-out already committed before the provider call cancels the claimed row. Provider-not-configured state is also persisted rather than left only in the session.
- Added executable regressions for two workers claiming one reminder, concurrent enqueue attempts for one recipient/conversation, a worker crash after claim followed by stale-row recovery, read/opt-out cancellation, provider failure/retry exhaustion, and no duplicate provider call.
- Validation: focused WhatsApp fallback suite passed `12 passed`; broader notification/public-discovery suite passed `32 passed`; Python `compileall` passed; `git diff --check` passed.
- No deployment was performed. Runtime remains unconfigured: `access_token`, `graph_version`, `phone_number_id`, `public_app_url`, `template_language`, and `template_name` are missing; the fallback loop is disabled. No Meta request or real delivery was claimed.
- Remaining reliability boundary: if a worker or network fails after Meta accepts a message but before the provider id is recorded, internal row claiming cannot prove whether Meta sent it. A provider-supported idempotency key or reconciliation endpoint is still required to guarantee no duplicate external send in that narrow crash window. Manual `wa.me` links remain separate from automatic reminders.

## 2026-12-06 � General member chat

- Added authenticated `/app/chat` for member-to-member private chat by GSN/GMFN ID, with recipient accept/decline consent and optional community membership binding from Community Home.
- Reused the existing request/response conversation storage while marking these threads as `general_chat`; they are excluded from DemandBox summaries and use direct-chat notification routing.
- Added SQLite-safe migration `20261210_general_chat` for conversation kind, recipient and consent state, plus focused backend coverage for ID aliasing, duplicate prevention, consent gating, messaging and private-thread access.
- Added the Community Home entry point, authenticated route registration, API helpers and screen registry entry. The new first version is text-only; existing media/voice backend capabilities are not exposed in this page yet.
- Validation: focused backend test passed (`1 passed`), frontend production build passed, Python compilation passed, and the remaining diff check is being rerun after EOF cleanup.
- Not deployed and not committed in this task. Live phone, WhatsApp and cross-device acceptance remain unverified.

## 2026-12-06 � General member chat safety gate

- Hardened authenticated member-to-member chat with recipient consent, participant-only access, optional same-community membership checks, block/report/terminate controls, and status-aware send protection.
- Deduplicated unread direct-message notifications by recipient, conversation and action URL; direct threads remain excluded from DemandBox unread counts. Fixed the unread-summary query to join the conversation table explicitly.
- Added SQLite-safe general-chat migrations `20261210_general_chat` and `20261211_general_chat_safety`; rollback regression confirms existing rows survive while the safety column is removed.
- Added focused regressions for consent, duplicate request prevention, private access, community isolation, moderation, termination, notification dedupe/read state, authentication, migration rollback, DemandBox unread behavior, and Protected Sales compatibility.
- Validation: `test_general_chat.py` passed `6 passed`; migration/DemandBox/Protected Sales/correction suite passed `24 passed`; notification suite passed `13 passed`; Python compilation passed; `git diff --check` passed; frontend production build passed.
- No commit, push, or deployment was performed. Live authenticated two-account acceptance, physical-phone checks, and real WhatsApp provider delivery remain unverified. Current exact WhatsApp blocker remains missing Meta credentials/template/public callback configuration, worker runtime verification, and an authorized recipient; manual WhatsApp links remain separate from automatic reminders.


## 2026-12-07 - Reusable local acceptance environment

- Added local-only reusable acceptance infrastructure under tools/local-acceptance/. It is separate from General Member Chat product functionality and pins startup to baseline 5f378de96012cba4f12bd6598d4cdc50840945dd.
- The scripts create a persistent local PostgreSQL container, apply migrations, seed synthetic accounts, and start the API and Vite frontend. Runtime credentials and logs stay outside version control.
- Automatic WhatsApp, external payments, production databases, and provider integrations are disabled by the harness.
- No browser, physical-phone, commit, push, or deployment evidence is claimed by the local harness.

## 2026-12-07 � Community-first floating General Chat

- Added the authenticated-shell floating General Chat launcher as a separate control from the GSN Personal Assistant. It reuses the selected community from the existing URL/local-storage selection state; with no selected community it opens Community Home's existing selector.
- The launcher deep-links to the existing Marketplace member directory for the selected community. The directory now focuses on member name/GSN ID search, active membership status, optional Shop Gallery action, and consent-protected chat action. No second directory, chat store, or community selector was introduced.
- Member chat actions reuse `/app/chat` and the existing direct-chat API. Existing chats are selected directly; new requests remain pending until recipient consent. Existing block, report, terminate, community-isolation, and notification `chat_id` routing remain unchanged.
- Validation: frontend `npm run build` passed (`tsc -b` and Vite, 361 modules); `git diff --check` passed. Real-browser and physical-phone acceptance remain intentionally deferred by the founder. Automatic WhatsApp delivery remains disabled.
- Release status: feature is locally validated but not yet committed, pushed, promoted to `main`, or deployed in this handoff entry.

## 2026-12-07 — General Chat reference layout and full composer

- Reworked `/app/chat` into the approved community-first directory layout: selected-community header, Members/My Chats tabs, name-only member search, compact active/inactive rows, Shop Gallery action only when available, chat bubble action, member-detail GSN ID disclosure, and global GSN ID entry.
- The floating launcher now uses the separate overlapping chat-bubble icon and opens the canonical `/app/chat` directory for the authoritative selected community. The AI Mentor and five-button navigation remain unchanged.
- Reused the existing direct-chat consent/privacy controls and existing demand response media contracts for text, image/video/document/link attachments, and voice notes. Incoming `chat_id` notification links still select the exact conversation.
- Validation: frontend `npm run build` passed (`tsc -b` and Vite, 361 modules); real-browser and physical-phone acceptance remain deferred as explicitly requested. Automatic WhatsApp delivery remains disabled.

## 2026-12-07 - General Chat community picker and conversation polish

- Replaced the Chat community header redirect with an inline picker populated only from listMyClans(). Selecting a community writes the existing global selected-clan state, updates the URL, and reloads the same authoritative member directory; no chat-specific community state was added.
- Made request and accepted states explicit in the UI, including Sending, Request pending, and Active conversation labels. Existing accepted direct chats continue to open without sending a new consent request.
- Elevated the existing Chat Controls actions (end, block, report) with truthful guidance. No unsupported mood, mute, or fake conversation controls were introduced because the repository has no corresponding API contract.
- Added the existing GSN watermark component behind the conversation thread while preserving fixed-width left/right message alignment and the existing text, attachment, and voice-note composer.
- Validation: frontend npm run build passed (tsc -b and Vite, 361 modules); git diff --check passed. Real-browser and physical-phone acceptance remain deferred by the founder. Automatic WhatsApp delivery remains disabled.
- Release status: this change is ready for the established frontend-only release workflow after the final commit.

## 2026-12-07 - Colorful General Chat visual pass

- Applied the supplied GSN private-chat visual direction to `/app/chat`: richer navy/blue backdrop, gold community accent, blue glow, colorful tabs and member rows, gold avatar treatment, pending status panel, blue Chat Controls surface, and brighter GSN-watermarked message thread.
- Preserved the shared community picker, consent-protected chat behavior, existing composer attachments and voice notes, member directory, privacy controls, and automatic WhatsApp disabled state.
- Validation: frontend `npm run build` passed (`tsc -b` and Vite, 361 modules); `git diff --check` passed. Real-browser and physical-phone acceptance remain deferred by the founder.
- Release status: ready for established frontend-only deployment.

## 2026-12-07 - Draggable General Chat launcher

- Updated the globally mounted General Chat floating launcher to match the GSN Mentor launcher interaction: users can press and drag it to a clearer position, it clamps inside the visible viewport, avoids the mobile bottom rail safe area, snaps to the nearest side, and remembers the chosen position locally.
- Preserved the existing shared community resolution and General Chat navigation; dragging suppresses the follow-up click so a move cannot accidentally open Chat.
- Validation: frontend `npm run build` passed (`tsc -b` and Vite, 361 modules); `git diff --check` passed.

## 2026-12-07 - General Chat adopts shared messaging infrastructure

- General Chat `/app/chat` now delegates accepted-conversation rendering and composition to `frontend/src/components/DemandResponsePanel.tsx`, the established DemandBox/Protected Sales messaging surface. The page retains only member discovery, direct-chat consent lifecycle, pending/active grouping, blocking, reporting, and termination.
- Direct-chat list responses now include the peer profile image URL and the current user's unread response count. The shared panel adds the existing GSN watermark and truthful persisted-message states (`Sent`/`Read`) without introducing a second delivery engine.
- Protected Sales transaction controls remain conditional on transaction context; General Chat does not receive payment, invoice, agreement, delivery, or evidence controls. Backend authorization remains participant- and `conversation_kind`-scoped.
- Validation: `frontend/npm run build` passed; `gmfn_backend/python -m pytest -q tests/test_general_chat.py tests/test_protected_trades.py` passed (20 tests); `frontend/npm run test:protected-trade-integrations` passed after elevated retry because the sandbox blocked Vite/esbuild worker spawn.
- Known limits: the existing implementation uses polling rather than WebSockets, has `Sent`/`Read` rather than a separate device-delivery receipt, and physical two-phone/browser acceptance was not performed in this environment. No commit, push, promotion, or deployment was made.

## 2026-12-07 - General Chat release security gate

- Closed the shared messaging authorization gap found during release audit: every DemandBox response, read, activity, media, and voice route now requires a General Chat conversation to have `direct_status=accepted` after participant authorization. Pending, declined, blocked, and terminated conversations cannot use the inherited messaging infrastructure or retrieve private attachments.
- Added regression coverage for pending, declined, and blocked text, link attachment, and voice-note attempts in `gmfn_backend/tests/test_general_chat.py`.
- Validation: `gmfn_backend/python -m pytest -q tests/test_general_chat.py tests/test_protected_trades.py tests/test_demand_box_media.py tests/test_demand_box_voice_and_responses.py` passed (29 tests); `frontend/npm run build` passed; `frontend/npm run test:protected-trade-integrations` passed; `git diff --check` passed.
- Release approval received from the product owner. Physical two-phone acceptance remains a separate founder-owned acceptance item and is not claimed here.

## 2026-12-07 � Owner shop visibility control

- Added an owner-only `Shop visible` / `Shop hidden` control to the existing Public Shop `Shop options` grid beside Followers and Shop analytics. It uses the existing `/settings/me` `showShopPublic` contract; visitors and non-owners do not receive the control.
- Preserved default-on behavior in the backend privacy authority when a user has no settings row yet. Existing explicit opt-outs remain off, and the authenticated owner can reopen a hidden shop to turn visibility back on without exposing it to other viewers.
- Validation: frontend `npm run build` passed; focused privacy suite passed `8`; combined shop privacy/public-shop regression suite passed `82`; `git diff --check` passed.
- This batch is locally validated only. No push, promotion, Render deployment, or physical-device acceptance is claimed.

## 2026-12-07 — Legacy daily lesson rotation correction (local, not deployed)

- Founder reported that Legacy remained on `The Door You Cannot Open` for three days.
- Root cause: `get_daily_market_wisdom()` always selected the first approved entry with a non-empty `case_status`, so the first decision case permanently overrode the daily rotation.
- Corrected the backend selector to preserve the reviewed-context schedule while rotating all approved entries by the UTC day seed. Decision cases remain available as lessons but no longer pin the dashboard indefinitely.
- Added `test_daily_rotation_does_not_pin_the_first_decision_case` to protect the regression.
- Validation passed: `31` focused Market Wisdom backend tests, Python syntax compilation, and `git diff --check`.
- Scope is local only. No database migration, push, main promotion, Render deployment, or live acceptance was performed.
## 2026-12-07 - General Chat focused conversation correction (local, not deployed)
- Reused `DemandResponsePanel` as the shared messaging surface and added a presentation-only `focused` mode; commercial DemandBox/Protected Sales mode remains the default.
- General Chat now opens an accepted chat by exact `chat_id` in a full-height one-person conversation shell with back-to-My-Chats, Chat Controls, profile/status header, fixed shared composer, attachments, voice notes, emoji, read state, watermark, and no global floating controls over the conversation.
- Pending, declined, and blocked requests remain in the My Chats list and cannot enter the focused message surface; the backend consent gate covers text, media, and voice-note endpoints.
- Validation: `python -m pytest tests/test_general_chat.py -q` passed 8 tests; `npm run build` passed; focused source audit passed 16 checks; `git diff --check` passed.
- Not pushed, promoted, or deployed. Founder-owned physical two-phone acceptance remains outstanding; do not claim full acceptance or live release status until that test is completed.
## 2026-12-07 - Unified invoice and nine-option conversation attachment release

- General Chat and commercial chat continue to use the shared `DemandResponsePanel`; no second messaging engine, WebSocket layer, voice-call layer, or video-call layer was introduced.
- The shared attachment tray now presents Photos, Camera, Media, Documents, Links, Location (explicitly unavailable in this release), Bank details, Invoice, and TrustSlip. No separate Agreement attachment option is exposed.
- `GsnTradeRecordDocument` now presents each existing `ProtectedTradeRecord` as `Invoice & Transaction Agreement`, with a per-record invoice reference, version, product/quantity/price/currency, delivery, payment terms, conditions, sign-off state, and separate payment/delivery/completion event states. Existing agreement events and preserved versions remain authoritative.
- TrustSlip sharing reuses the authorised current TrustSlip and public decision-pack share invitation. The conversation receives only the public verification link; private conversation, bank details, and protected transaction records are excluded.
- Authorization remains enforced by the existing backend consent/participant gates. Pending, declined, blocked, and terminated General Chat contacts cannot use inherited text, media, or voice endpoints.
- Validation: frontend build passed; focused General Chat source audit passed 21 checks; frontend Protected Trade integration regressions passed; backend General Chat, Protected Sales, correction, and DemandBox voice/response regressions passed 29 tests; no `git diff --check` errors.
- Release status at handoff: implementation validated locally, not yet committed, pushed, promoted, or deployed in this entry. Location sharing remains unsupported. Screenshots and founder physical two-phone acceptance remain outstanding and are not claimed.

## 2026-12-07 - Unified invoice release evidence

- Commit `f63a9f12e04ee7ab0943ef1a6019735953ac04ff` was pushed to `release/general-member-chat-20261206` and promoted to `main`.
- GitHub Actions `Trigger Render Deploy` run `47935604949` completed successfully for that exact SHA. Render frontend deploy id `dep-dcbj9956e07s73b71lng` reached `live` for `https://gmfn-frontend.onrender.com`; the workflow's frontend shell/cache verification passed.
- Backend deployment was skipped because this batch changed no backend files. The live API identity/public verification contract audit passed against `https://gmfn-api.onrender.com`; the backend remains on its previously deployed release and was not changed by this batch.
- This is deployment evidence, not full product acceptance. No screenshots were captured in this environment, and founder physical two-phone acceptance remains outstanding. Location sharing is explicitly unsupported in this release.

## 2026-12-07 - Release evidence correction

- The first deploy run used `deploy_api=false`, but the cumulative promoted commit also contained earlier backend changes. I did not leave that mismatch unresolved.
- A second API-enabled `Trigger Render Deploy` run `47936755112` targeted the same exact `f63a9f12e04ee7ab0943ef1a6019735953ac04ff`, reused frontend deploy `dep-dcbj9956e07s73b71lng`, and deployed backend Render id `dep-dcbjcm8n74is7394slgg` to `live`.
- The API-enabled run completed successfully; live API identity/public verification contracts passed. The earlier frontend-only run `47935604949` remains part of the deployment history, while the final frontend/backend live state is evidenced by run `47936755112`.

## 2026-12-07 - Shared mobile message composer correction (local, not deployed)

- Refactored the shared `DemandResponsePanel` composer used by General Chat, DemandBox, and Protected Sales into one mobile-safe flex row: attachment `+` remains left, the message input takes the remaining width, emoji is embedded inside the input, and send/microphone remains right.
- Removed the message textarea resize handle, added controlled auto-height growth up to the existing 110px limit, removed the focused conversation thread's fixed `100%` height conflict, and made the composer sticky with safe-area keyboard spacing.
- Confirmed the existing Trade Records actions remain inside the expanded attachment menu; no new messaging or transaction infrastructure was added.
- Added 25-check focused General Chat source coverage and 390px Playwright assertions for composer width, viewport containment, embedded emoji, sticky positioning, disabled manual resize, and multiline growth.
- Validation: frontend `npm run build` passed (`tsc -b` and Vite, 361 modules); focused audit passed 25 checks; narrow-mobile Protected Sales integration regression passed; `git diff --check` passed.
- Scope is local only. No commit, push, main promotion, Render deployment, screenshots, or founder physical two-phone acceptance is claimed. Existing unrelated untracked artifacts were left untouched.

## 2026-12-07 - Shared mobile composer release evidence

- Commit `eb9a0771ae057b7ec357844e3c95103a988d203f` was pushed to `release/general-member-chat-20261206` and promoted to `main`.
- GitHub Actions `Trigger Render Deploy` run `47939942569` completed successfully for that exact SHA with `deploy_api=true`.
- Render frontend deploy `dep-dcbjl2on74is7395r9ag` reached `live`; the workflow verified the public frontend build and shell cache policy. The live lazy-loaded bundle `/assets/DemandResponsePanel-Dnl5uJJx.js` contains the shared composer and attachment-menu markers.
- Render backend deploy `dep-dcbjm40n74is7395vck0` reached `live`; the workflow's live API identity/public verification passed after the normal startup retry.
- This is deployment evidence, not full product acceptance. Physical two-phone founder testing remains outstanding.

## 2026-12-08 - Mentor General Chat knowledge correction (local, not deployed)

- Updated the reviewed Mentor capability layer so General Chat is a distinct live-but-bounded member conversation capability, rather than describing all chat as Demand Box-only.
- Mentor guidance now explains exact member-to-member navigation, accepted versus pending requests, separate active-chat grouping, shared composer capabilities, and the consent boundary for text, attachments and voice notes.
- Added deterministic `general-chat` intent signals, `/app/chat` context recognition, and a confirmed `Open General Chat` navigation action. Native video calling remains explicitly planned and unsupported.
- Updated `docs/GSN_CAPABILITY_LAYER_AND_MENTOR_DISCLOSURE_PROTOCOL_2026-12-01.md` and `docs/GSN_MENTOR_KNOWLEDGE_REGISTRY.md`; runtime registry version is `2026-12-08.1`.
- Validation passed: frontend production build, `node tools/smoke-gsn-mentor-intent-knowledge.mjs` on the 390px phone viewport, `node tools/audit-general-chat-focused.mjs` with 25 checks, and `git diff --check`.
- The broad `audit-global-personal-assistant.mjs` remains a pre-existing baseline failure because it expects the missing `data-gsn-assistant-primary-paths="true"` marker; it was not changed as part of this focused update.
- Scope is local only. No commit, push, promotion, deployment, or founder two-phone acceptance is claimed.


## 2026-12-08 - WhatsApp fallback extended to accepted General Chat (local, not deployed)

- Reused the existing fail-closed Meta WhatsApp notification fallback; no new transport, WebSocket, voice call, video call, or parallel notification engine was introduced.
- Added `direct_chat_message` to the existing opted-in delayed fallback allowlist. This is emitted only after the shared General Chat authorisation path accepts the conversation and a message is successfully recorded.
- Pending chat requests, declined chats, blocked contacts, and unauthorised attachment/voice-note paths remain outside the fallback allowlist and cannot use WhatsApp delivery to bypass consent.
- Updated the settings label and `docs/WHATSAPP_DEMAND_FALLBACK_RUNBOOK.md` to describe DemandBox plus accepted General Chat alerts.
- Validation: `python -m pytest tests/test_whatsapp_notification_fallback.py tests/test_general_chat.py -q` -> 21 passed; `git diff --check` passed.
- Live truth: no provider credentials, approved Meta template, worker enablement, or real phone delivery was verified in this session. No commit, push, promote, or deploy has been performed for this batch.
## 2026-12-09 - DemandBox one-click offer conversation simplification (local, not deployed)

- Compact DemandBox request previews now open from the request message/title as well as the existing `Open request` action. The shared mobile open key remains authoritative, and keyboard activation is supported.
- Opening a compact request immediately focuses its private conversation while keeping the offer/request content visible above the reply composer. Possible matches, expanded search, and Request options stay out of this focused one-page path until the user leaves it.
- Removed the repeated visible compact privacy notice; the same privacy boundary remains available to assistive technology through the conversation label. Embedded compact conversations now use a plain white, page-scrollable presentation without the extra wallpaper/watermark or nested capped scroll surface.
- Files changed: `frontend/src/pages/DemandBoxPage.tsx`, `frontend/src/components/DemandResponsePanel.tsx`.
- Validation: frontend `npm.cmd run build` passed; `node tools/audit-general-chat-focused.mjs` passed 25 checks; `git diff --check` passed. The broader DemandBox package audit still reports existing protected-trade/document pattern failures outside this UX change.
- Scope is local only. No commit, push, main promotion, Render deployment, or screenshot/physical acceptance is claimed.

## 2026-12-09 - DemandBox conversation photo picker repair (local, not deployed)
- User reported that pictures selected from the DemandBox conversation were not being added.
- Root cause addressed: the hidden file input was opened through `setTimeout`, which can lose the mobile tap gesture and prevent the photo picker from opening reliably.
- `frontend/src/components/DemandResponsePanel.tsx` now keeps the file input mounted while the attachment tray is open, clears stale selections before each pick, configures the accepted file types, applies camera capture directly, and opens the picker synchronously from the tap.
- JPG, PNG, and WebP are offered for photo uploads because the backend validates those formats; unsupported gallery formats are no longer presented as valid photo choices.
- Validation: `npm.cmd run build` passed with the elevated local build path; `node tools/audit-general-chat-focused.mjs` passed 25 checks; `git diff --check` passed.
- No commit, push, promotion, or deployment was performed.
## 2026-12-09 - Demand Box reference conversation presentation

- Updated the existing authenticated Demand Box conversation surface only; no route, backend API, permission, Trade Record, payment, TrustSlip, or location-sharing contract changed.
- `frontend/src/components/DemandResponsePanel.tsx` now presents the expanded `Share or attach` tray as the supplied mobile tile grid: Photos, Camera, Media, Documents, Links, Location, Bank details, Invoice, Trade Records, Start Agreement, and TrustSlip. Existing upload/link/payment/invoice/TrustSlip handlers remain authoritative. Location remains visibly disabled because the product does not support location sharing in this release.
- The new `Trade Records` tile opens the existing collapsed Trade Records lane. `Start Agreement` opens the existing protected Trade Record preparation path; it does not create an agreement on tap.
- `frontend/src/pages/DemandBoxPage.tsx` now gives direct compact conversation links (`/app/demand-box?demand_id={id}&focus=conversation`) a Demand Box header with Menu/Tools handoffs, one prominent `View Shop` action when a real product Shop path exists, and an honest Conversation/Details switch. Details shows only saved request facts and does not claim availability, price confirmation, delivery, or payment completion.
- Validation passed: `npm run build` (361 modules), `node tools/audit-general-chat-focused.mjs` (25 checks), and `git diff --check`. The first two sandboxed Vite runs hit Windows `esbuild` `EPERM`; the same build passed with the required process-spawn escalation.
- Unabated truth: `node tools/audit-demand-box-front-package.mjs` still reports nine failures in existing protected-trade/document contract patterns, including deferred-credit copy, transaction-document evidence wording, and the old attachment-support regex. The visual change did not remove those live handlers, but that broad audit is not clean and no claim of full Demand Box audit completion is made.
- Work remains local and uncommitted. Existing unrelated worktree changes were not staged or altered.
## 2026-12-09 - Focused conversation scroll boundary repair (local, not deployed)

- Fixed the focused `DemandResponsePanel` scroll ownership. When the panel is both focused and embedded/compact, the message thread now uses its own vertical scroll region instead of visible overflow, so the composer no longer moves through or overlays messages.
- Direct compact Demand Box conversations now render the existing shared panel in focused presentation mode inside a bounded flex host (`min(68dvh, 760px)`). The request hero, `View Shop`, Conversation/Details switch, thread, and composer remain part of one route without changing backend contracts or permissions.
- Affected routes: `/app/chat?chat_id={id}` for the shared focused-chat fix and `/app/demand-box?demand_id={id}&focus=conversation` for the bounded Demand Box presentation. The supplied recording was on the generic `/app/chat` route; it is not proof that the Demand Box route was opened.
- Validation passed: `node tools/audit-general-chat-focused.mjs` (25 checks), frontend `npm run build` (361 modules), and `git diff --check`. The first sandboxed build hit the known Windows `esbuild` `EPERM`; the same build passed through the approved elevated process-spawn path.
- Work remains local and uncommitted. No commit, push, promotion, deployment, or physical-phone acceptance is claimed.
## 2026-12-09 - Conversation attachment package correction (local, not deployed)

- Fixed the reported TrustSlip behavior in the shared `/app/chat` and Demand Box conversation panel. Sharing a TrustSlip now stores a typed conversation envelope marker and renders a green `GSN TrustSlip` card with its code, authorised public link, and explicit privacy boundary instead of exposing the raw preparation transcript as the visible message.
- Added `GSN ID card` to the attachment tray. It opens the existing card-only identity route `/app/identity?view=card&display=card-only`; it does not invent or copy an identity attachment into chat.
- Fixed silent no-op feedback for general private chats. Bank details now clearly explain that they are protected and require an accepted Trade Record. Invoice, Trade Records, and Start Agreement explain that they require a Demand Box request or Shop item and do not create unsupported business records from a general chat.
- Existing accepted-Trade-Record payment details and protected agreement handlers remain unchanged. Location sharing remains visibly unsupported in this release; Photos, Camera, and Media continue using the existing attachment API.
- Validation passed: `node tools/audit-general-chat-focused.mjs` (26 checks), frontend `npm run build` (`tsc -b` and Vite, 363 modules), and `git diff --check`.
- Unabated truth: this batch is local and uncommitted. It has not been pushed, promoted, deployed, or physically tested on two phones. Existing unrelated worktree changes remain untouched.
## 2026-12-09 - Four-origin protected sales provenance (local, not deployed)

- Confirmed that Demand Box, Shop product/service, Spotlight, and Vault purchase actions all use the same `createMarketplacePurchaseIntention` contract and reopen the same focused Demand Box conversation. Spotlight and Vault are not separate protected-trade engines; their validated source and product context converge into the shared path.
- Passed the persisted `commercial_intent.origin_source` through `DemandBoxPage` into `DemandResponsePanel`, then into new protected Trade Record metadata as `origin_source`. The resulting record can remain one unified protected sale while retaining whether it began in Shop, Spotlight, Vault, Demand Box, or business demand.
- The agreement/invoice boundary remains one record: `Start Agreement` prepares the protected Trade Record and, after explicit confirmation, sends the structured invoice/agreement card into the conversation. The `Invoice` attachment action opens the existing saved document; it does not create a second invoice.
- Deliberate boundary: GSN does not infer mutual agreement from arbitrary free-text chat. Parties must review and explicitly confirm the structured terms before the protected record, payment details, or fulfilment stages become active.
- Validation passed: focused General Chat audit (26 checks), TypeScript project build, direct Vite production bundle, and `git diff --check`.
- This batch remains local and uncommitted. No push, promotion, Render deployment, or two-phone acceptance is claimed.
## 2026-12-09 - Conversation attachment completion and unified record correction (local, not deployed)

- `GSN ID card` is now a touch-to-share attachment: tapping it posts a structured identity-card package into the current conversation and does not navigate away. The card can still open the existing card-only identity view from inside the message.
- `Location` now requests browser location permission and posts a conversation card with rounded approximate coordinates and an Open approximate map link. Exact addresses and live location are deliberately not shared; delivery addresses remain a separate fulfilment concern.
- Removed the duplicate `Trade Records` attachment tile. `Invoice & Trade Record` is the single protected commercial record; `Invoice` remains an explicit user action that opens/prepares the reviewed record rather than silently generating one.
- Bank details now reuse the saved account/payment-detail handlers only after an accepted unified record. Before acceptance, the user is directed back to the invoice/agreement steps and no bank details are exposed.
- Focused private chats can now enter the protected agreement flow with explicit item/service, quantity, final amount, currency, and terms. General-chat records carry the conversation request id and explicit participants so they can be matched without a Demand Box or Shop source.
- Refreshed the TrustSlip conversation card as a clearer green verification envelope with a reference, public-link action, and privacy boundary. The public card still excludes private conversation, bank details, and protected transaction records.
- Validation passed: `node tools/audit-general-chat-focused.mjs` (29 checks), frontend `tsc -b`, direct Vite production build, and `git diff --check`.
- Unabated truth: no two-account live practice or physical-device acceptance was performed in this batch. Location still depends on browser permission, bank details still require a saved account and accepted record, and the batch remains local/uncommitted/not deployed. Existing unrelated worktree changes remain untouched.

## 2026-12-09 - Clarified attachment contract integration check (local, not deployed)

- Confirmed the existing structured GSN ID Card is reused and shared directly into the conversation with no confirmation screen, navigation requirement, or private identity-record payload.
- Confirmed bank details remain the member's own receiving-account details for direct participant payment. Existing accepted-Trade-Record gating, saved-account infrastructure, payment reference reuse, and separate payment-status actions remain intact; sharing details does not mark payment as paid and GSN does not hold money.
- Confirmed TrustSlip remains a separate structured public-verification attachment, while the Invoice & Transaction Agreement remains the single protected commercial document/record.
- Added explicit non-custodial bank-detail guidance to the attachment surface without adding a new user step.
- Integration validation passed: `npm.cmd run test:protected-trade-integrations`, `node tools/audit-general-chat-focused.mjs` (29 checks), `npm.cmd run build` (TypeScript plus Vite, 367 modules), and `git diff --check`.
- Deployment readiness: code is locally validated and ready for the normal approved deployment batch. No commit, push, promotion, Render deployment, or physical two-account acceptance was performed in this check.

## 2026-12-09 - Admin Tools mobile simplification (local, not deployed)

- Reviewed `WhatsApp Video 2026-12-09 at 15.32.39.mp4` against `AdminGsnHouseCampaignPage` at `/app/command-center/gsn-campaigns`.
- Removed the page-level duplicate phone back control; the authenticated shell remains the single return path while desktop still retains the Command Centre link.
- Added a mobile-only review layout class so official message and publication facts stack into one readable column instead of competing side by side on narrow phones.
- No campaign fields, API calls, publication rules, permissions, records, or delivery controls changed.
- Validation passed: `node tools/audit-admin-gsn-house-campaign.mjs`, `npm.cmd run audit:phone-surface-simplicity`, `npm.cmd run build`, and `git diff --check` for the scoped files.
- This is local work only; no commit, push, promotion, or deployment was performed. Physical acceptance testing remains outstanding.

## 2026-12-09 - Attachment availability and card polish follow-up (local, not deployed)

- Confirmed the shared attachment tray already supports Photos, Camera, Media, Documents, Links, GSN ID card, Location, Bank details, Invoice, Start Agreement, and TrustSlip in the reused chat surface.
- Gated Invoice, Start Agreement, and bank-detail actions now keep the tray open when the action cannot proceed, leaving the reason visible instead of silently closing the tray. Existing protected-record and accepted-agreement gates remain unchanged.
- Polished the structured GSN ID Card and approximate Location conversation cards without changing their message payloads, privacy boundaries, or navigation behavior.
- No translation feature was added because the repository has no approved translation contract/API; the referenced word appeared to be voice-transcription noise rather than an implemented attachment requirement.
- Validation passed: General Chat focused audit (29 checks), protected-trade integration regressions, frontend TypeScript/Vite build, and scoped `git diff --check`.
- Unabated truth: bank details are still not shareable from an ordinary general chat; they require saved receiving-account details and an accepted protected record. No commit, push, promotion, deployment, production smoke test, or physical two-phone acceptance was performed.

## 2026-12-09 - General Chat commercial role correction (local, not deployed)

- Accepted General Chat participants can now start a new protected transaction from the shared `Invoice & Agreement` attachment. A transaction-specific selector records `I am buying` or `I am selling`; conversation ownership no longer assigns the commercial role.
- Buyer-led General Chat records use the existing `ProtectedTradeRecord` with `terms.proposed` / `awaiting_seller_review`. Only the verified seller participant can review, amend, and reissue the final agreement; the normal buyer acceptance, payment, fulfilment, and evidence sequence then continues.
- Seller-led General Chat records retain seller authority for issuing the agreement and sharing receiving-account details. Backend checks the accepted/open conversation, exact two participants, selected role, role metadata, community, and absence of Shop/DemandBox handoff fields. Unauthorized role changes and impersonation are rejected.
- Completed or cancelled General Chat records remain stored and are excluded only from the active conversation match, allowing a later transaction in the same conversation with reversed roles. DemandBox/Protected Sales continue through their existing seller-issued path.
- Consolidated the attachment tray to one `Invoice & Agreement` option and removed stale split-flow copy. The generated document retains `Invoice & Transaction Agreement` as its full title. Translation remains outside scope.
- Validation passed: `python -m pytest tests/test_protected_trades.py -q` (14 passed), `python -m pytest tests/test_general_chat.py -q` (8 passed), `node tools/audit-general-chat-focused.mjs` (29 checks), `npm.cmd run test:protected-trade-integrations`, `npm.cmd run build`, and `git diff --check`.
- Unabated truth: the role matrix is code/test validated, but no physical two-account/two-phone acceptance, production smoke test, commit, push, promotion, or deployment was performed. Existing records were not migrated or modified by this batch; unrelated worktree changes remain un-staged.

## 2026-12-09 - Focused General Chat visual density and bank-role guard follow-up (local, not deployed)

- Reduced the focused `/app/chat` identity block to a compact agreement-status strip. The private-chat conversation name and counterparty summary no longer consume the message viewport; the full transaction identity remains available in non-focused DemandBox/commercial presentation.
- Moved the collapsed `Invoice & Agreement` control above the focused composer, shortened its focused label, and made its status scan as `Agreement not started` instead of hanging below the input with the message list pushed upward. The underlying unified agreement and protected-record behavior is unchanged.
- Corrected three stale shared-panel role guards so General Chat payment-detail preparation/sending uses the transaction-specific seller role and payment-detail requests use the transaction-specific buyer role. DemandBox behavior retains its prior owner-based mapping through the derived role flags.
- Added a focused-only compact presentation for sent and removed voice-note cards and tightened the compact audio player dimensions. Other voice-note contexts retain their non-focused presentation.
- Validation passed: `node tools/audit-general-chat-focused.mjs` (29 checks), TypeScript project check, elevated frontend `npm run build` (367 modules), and `git diff --check`.
- Unabated truth: this follow-up is local and uncommitted, not deployed, and not physically accepted on two accounts/two phones. The screenshot was the basis for the layout correction; browser/device visual confirmation is still required.
- Existing unrelated worktree changes remain untouched and unstaged.

## 2026-12-09 - Institutional credential presentation review (local, not deployed)

- Reused the existing GSN Identity Integrity / GSN ID Card identity and the existing TrustSlip public verification boundaries; no alternate credential payload, route, permission, or verification mechanism was introduced.
- Refined `frontend/src/components/IdentityCardConversationCard.tsx` and `frontend/src/components/TrustSlipConversationCard.tsx` to use the existing `GSNBrandMark`, `TrustPaperIcon`, and `TrustPaperWatermark` institutional marks. The cards remain conversation attachments with the same links and privacy exclusions.
- Removed the unsupported `VERIFIED LINK` presentation claim from the TrustSlip conversation card; the card now says `Public link` and keeps the authorised public-verification wording.
- Added the Institutional Credential and Document Presentation Standard to `docs/GSN_PRODUCTION_POLISH_STANDARD.md`, the active publish protocol in `docs/PROJECT_PROTOCOL.md`, and the Render release guide in `docs/DEPLOYMENT_RENDER.md`. The gate requires reuse, mobile/desktop/download/print/share checks, accuracy/privacy checks, visual evidence, and founder approval before deployment.
- Local visual review evidence: `docs/credential-presentation-evidence/credential-presentation-side-by-side.png` and its source board HTML. This is source-derived comparison evidence, not a live production capture; download, print, external-share, and physical-phone rendering remain unproven.
- Validation: `npm run build` passed; `audit-identity-integrity-front-package.mjs` passed; `audit-general-chat-focused.mjs` passed (29 checks); `git diff --check` passed. The broad institutional proof audit still reports six pre-existing unrelated Shop/Marketplace/Vault failures, and `audit-trust-actions.mjs` still reports one pre-existing TrustSlip Decision Pack expectation failure.
- No commit, push, promotion, Render trigger, production deploy, or database change occurred. Founder visual approval is still required before any credential presentation release.
## 2026-12-09 - Credential consistency correction and baseline audit register (local, not deployed)

- Corrected the shared GSN ID Card route locally: `/id/:gmfnId` now uses the existing authoritative landscape GSN ID Card renderer extracted into `frontend/src/components/GsnLandscapeIdentityCard.tsx`; `IdentityIntegrityPage` reuses that same renderer rather than maintaining a second design.
- Kept the public identity/status summary available at `/id/:gmfnId/profile`. The card route receives only public-safe identity/status fields from the existing TrustSlip verification record; bank details, private identity verification records, protected transaction data and private Trust Passport fields are not passed to the card renderer.
- TrustSlip conversation attachment and public verification remain on the established TrustSlip paper route and components. No second TrustSlip credential engine was introduced. The shared renderer refactor preserves the original card data attributes, QR/link behavior, institutional marks and download/action hooks.
- Registered seven separate baseline audit findings as `ISS-008` through `ISS-014` in `docs/gsn-user-guide/GSN_DOCUMENTATION_ISSUE_REGISTER.md`, `.csv`, and `.json`. Each record includes root cause, genuine-defect versus expectation assessment, user/privacy/security/institutional impact, reusable functionality, correction and acceptance criteria. These findings are not fixed in this credential batch.
- High-severity findings are `ISS-008`, `ISS-010`, `ISS-011`, `ISS-012`, and `ISS-014`. The existing `ISS-001` remains a separate earlier Decision Pack QR/public-link issue.
- Validation: frontend `npm run build` passed after the shared-renderer extraction. No commit, push, promotion, deployment or production smoke test was performed. Founder visual approval is still required.
- Unabated truth: the local browser evidence must be recaptured after this route change to prove that an actual `/id/:gmfnId` render now shows the landscape card. The existing pre-change evidence is not sufficient for this correction.
- Follow-up consistency correction: the landscape card’s visible QR now targets the existing `/id/:gmfnId/profile` verification summary, while the conversation/share URL remains `/id/:gmfnId` and opens the landscape card. The focused Identity Integrity audit was updated to inspect the extracted shared renderer and passed.
- Final validation after this follow-up: frontend `npm run build`, `node tools/audit-identity-integrity-front-package.mjs`, and `git diff --check` passed.

## 2026-12-09 - Downloaded credential verification QR correction (local, not deployed)

- Investigated the historical no-QR decision in commit de791e7ff: it removed the old metadata paragraph and live/private status payload from standalone images, but it also removed the public verification capability. No legitimate security requirement requires removing the public QR.
- Corrected the existing download renderer without creating a new credential engine. The standalone PNG now serializes the already-rendered authoritative QR, verifies its DOM value equals identityCardVerificationUrl, and fails rather than downloading a decorative placeholder if the public QR is unavailable.
- The QR contains only the existing public verification destination /id/:gmfnId/profile; private identity records, authentication tokens, bank details, chat and transaction data remain outside the image and QR.
- The downloaded PNG keeps the static GSN Identity Reference wording and tells the recipient to scan for current status, preserving the distinction between the static document and live verification/revocation state.
- Actual browser capture: docs/credential-presentation-evidence/actual/12-downloaded-gsn-id-card.png at 1600x1320; browser DOM reported QR value https://gmfn-frontend.onrender.com/id/DEMO-MEMBER-A/profile. A rendered preview was displayed for founder review.
- Physical second-device scanning was not performed because no physical device is connected to this environment. Programmatic QR decoding dependencies are also unavailable; this remains an explicit acceptance gate, not a passed test.
- Focused identity audit passed. Production build and git diff --check remain to be rerun after this correction. No commit, push, promotion, deployment or founder approval occurred.

## 2026-12-09 - Focused Demand Box agreement presentation polish (local, not deployed)

- Tightened the focused DemandBox/General Chat agreement presentation in `frontend/src/components/DemandResponsePanel.tsx` to match the supplied mobile reference: compact two-line `Invoice & Transaction Agreement` disclosure, smaller role/action controls, reduced helper copy, and a concise prepared-summary card.
- Added a softer navy/white/gold focused surface and reused the existing `GsnFaintWatermarkField` behind the agreement panel. Non-focused transaction behavior and the unified ProtectedTradeRecord flow remain unchanged.
- Validation passed: frontend `npm.cmd run build` (`tsc -b` plus Vite, 368 modules) and `git diff --check`.
- Unabated truth: no browser/device screenshot was captured in this pass, and no commit, push, promotion, or deployment occurred. Existing unrelated worktree changes remain untouched and unstaged.
## 2026-12-09 - Focused agreement form correction (local, pending deployment)

- Corrected the focused General Chat invoice editor in `frontend/src/components/DemandResponsePanel.tsx`: the existing GSN watermark now sits behind a raised content layer, the duplicate `Prepare invoice` action hides while the editor is open, the focused role label is compact, and General Chat no longer derives a commercial item title from the private conversation title.
- ProtectedTradeRecord creation, role selection, acceptance, payment and fulfilment rules are unchanged.
- Validation passed: `node tools/audit-general-chat-focused.mjs` (29 checks), frontend `npm.cmd run build` (368 modules), and `git diff --check`.
- Deployment is pending the exact-SHA release procedure; unrelated Admin/audit/temp work remains local-only.
## 2026-12-09 - Focused conversation scrolling and compact controls (local, pending deployment)
- Reduced focused composer controls and attachment tiles so the attachment sheet no longer dominates the mobile conversation surface.
- Made the focused conversation zone the scroll owner and kept the attachment sheet bounded and touch-scrollable; message, agreement, payment and attachment business rules are unchanged.
- Validation passed: node tools/audit-general-chat-focused.mjs (29 checks), npm.cmd run build (368 modules), and git diff --check.
- This is a new local correction after deployment 6e81eb91; it is not committed, pushed, promoted or deployed. Unrelated worktree changes remain local-only.
## 2026-12-09 - Route-wide mobile interaction defect audit (local, not deployed)

- Reviewed shared layout, General Chat, DemandBox, Marketplace, Dashboard, Clans, Shop Gallery, Public Discovery and Spotlight surfaces for the same scroll/tap/oversized-control pattern.
- Confirmed audit findings: smooth post-action `scrollIntoView` remains in `DemandResponsePanel.tsx` (962, 1144, 1186), `DemandBoxPage.tsx` (2391, 3355), `PublicDiscoveryControlPage.tsx` (55-58), and `shopControl/SpotlightGuidedAssistant.tsx` (198); these can move the tapped control under the finger. `DemandBoxPage.tsx:3355` also remains outside the shared no-jump reveal helper.
- Confirmed a Marketplace audit finding: `MarketplacePage.tsx:3310-3318` gives fixed-height share-message cards an `overscrollBehavior` through the shared style, although the cards are not scroll surfaces. The saved-items list at `MarketplacePage.tsx:10502-10504` is an intentional bounded list and is not classified as the same defect.
- Confirmed route-wide audit coverage gap: `/app/chat` is missing from the mobile visual route registry. Playwright visual audits could not launch in this environment (`spawn EPERM`), so no claim of full rendered-page verification is made.
- Raw-action audit findings in `DemandResponsePanel.tsx`, `GeneralChatPage.tsx`, `EmojiPicker.tsx`, `VoiceNoteRecorder.tsx`, and marketplace member controls indicate shared stable-button contract drift. They are consistency/audit issues, not individually proven visual defects in this pass.
- Intentional bounded overlays were not classified as page-scroll defects: `AppLayout.tsx` drawer/actions panels, `CommunityNoticeModal.tsx`, `GsnPersonalAssistant.tsx`, Clans QR/invite modals, Dashboard attention panels, and Shop Gallery purchase dialogs.
- No fixes, commit, push, promotion, deployment or database change were performed for this audit. The focused conversation correction remains local and separate.
## 2026-12-09 - Cross-page mobile reveal correction (local, not deployed)

- Replaced confirmed smooth post-action `scrollIntoView` calls with the existing `revealElementWithoutJump` helper in `DemandResponsePanel.tsx`, `DemandBoxPage.tsx`, `PublicDiscoveryControlPage.tsx`, and `shopControl/SpotlightGuidedAssistant.tsx`.
- Added `/app/chat` to the existing mobile visual sweep route list; no new route or product behavior was introduced.
- Corrected the Marketplace tap-stability audit�s scope so it checks only `joinShareMessageCardStyle`; the saved-items list�s intentional bounded overscroll remains unchanged.
- Validation passed: mobile tap stability, mobile visual route coverage (62 route keys), focused General Chat, phone surface simplicity, authenticated mobile tab rail, TypeScript project check, audit script syntax, and `git diff --check`.
- Full Vite build was attempted but could not start esbuild in this environment (`spawn EPERM`). No browser visual sweep, commit, push, promotion or deployment occurred. Existing focused conversation polish and unrelated worktree changes remain local and unstaged.
- Correction to the earlier audit note: `MarketplacePage.tsx:3310-3318` did not contain `overscrollBehavior`; the original audit regex incorrectly matched the later saved-items list. No Marketplace runtime code was changed.

## 2026-12-10 - Focused DemandBox composer overlap correction (local, not deployed)

- Fixed the focused DemandBox/General Chat layout so the message thread is the only scrollable region; the composer now remains a normal bottom flex child instead of a sticky overlay that could cover messages and block taps.
- Fixed the focused DemandBox conversation zone to clip its own overflow and preserve the fixed chat-pane boundary. No message, agreement, payment, or attachment business rules changed.
- Added phone-smoke geometry assertions covering composer overlap, composer escape, and outer-pane scrolling.
- Validation: frontend `npm run build` passed; `git diff --check` passed. The focused phone smoke runner is blocked in this environment by `esbuild` `spawn EPERM`; the existing DemandBox front-package audit reports unrelated pre-existing contract failures.
- No commit, push, promotion, deployment, or database change occurred. A real phone check remains required before release.
## 2026-12-10 - Invite preview billboard default

- Valid GSN community invite cards now always use the approved Shop billboard artwork, even when the inviter has no active Shop record. This matches the product-owner decision that GSN invites are marketplace-facing and prevents the generic caricature card from appearing.
- The frontend invite metadata and image fallback now use `frontend/public/branding/gsn-shop-entrance-approved-poster.jpg` instead of the dashboard marketplace image.
- Focused verification passed: `python -m pytest -q tests/test_share_preview.py -k "join"` (`6 passed`), `node --check frontend/server.mjs`, and `git diff --check`.
- Unabated truth: this changes the invite artwork only. It does not create or link a real Shop record, and this new batch has not been committed, pushed, promoted to `main`, or deployed.

## 2026-12-10 - Spotlight expiry bridge no longer covers media

- Root cause confirmed: when the current Spotlight expired and no replacement was ready, `ShopGalleryPage` rendered a full-screen neutral bridge over the media stage. This was a safety state, not proof that phone media had been deleted.
- The neutral bridge is now a small, non-blocking status strip with `pointerEvents: none`; the last media frame remains visible while GSN checks for a successor. The existing expiry, no-impression, and disabled-engagement safeguards remain unchanged.
- Updated `frontend/tools/smoke-spotlight-owner-visibility.mjs` to verify the bridge is small and non-blocking rather than full-screen.
- Verification passed: `npm run audit:spotlight-presentation-contract`, `npm run build`, `node --check frontend/tools/smoke-spotlight-owner-visibility.mjs`, and `git diff --check`. The full browser smoke timed out after 184 seconds and is not represented as passing.
- This correction is local only. It has not been committed, pushed, promoted to `main`, or deployed.

## 2026-12-10 - Reusable open marketplace invite policy (local, not deployed)

- Added the `open_marketplace` QR policy for Marketplace invite tools. Its `ClanInvite` records are non-expiring and unlimited-use through the existing reusable QR contract; the existing `market_access` dues/permit review policy is unchanged.
- Marketplace `SimpleCommunityInviteCard` now requests the open marketplace policy and labels the result as reusable/no expiry. It reports the real community admission mode instead of promising instant entry when the community still requires approval.
- Instant welcome remains an explicit community setting: the community must use `instant_invite`. Account setup and later verification are still required; this is not anonymous access. Revocation and domain invite controls remain active.
- Updated the related invite audit contract and added a backend regression test for `open_marketplace` expiry, unlimited uses, and instant mode.
- Validation passed: focused backend pytest (`2 passed`), `npm run build`, `npm run audit:simple-community-invite`, `npm run audit:existing-community-invite-line`, `npm run audit:membership-admission-policy`, and `git diff --check`.
- No database mutation, commit, push, promotion, or deployment was performed. The unrelated WhatsApp/admin/temp worktree changes remain untouched.
## 2026-12-12 - Public Demand operational recovery (scoped candidate)

- The existing public entrance is `/discover`, backed by `GET /marketplace/public-discovery`; selected published products support anonymous guest enquiries through the existing gateway. No new service, endpoint, provider, or database path was introduced.
- The authenticated backend is healthy in production, but the live public-discovery endpoint returns the intentional fail-closed `503 PUBLIC_DISCOVERY_NOT_READY`. The readiness contract requires both `GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED` and `GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED`; neither flag is declared in the current repository Render blueprint, so activation must remain a deliberate operator/configuration action after publication, privacy, and authorised test-data checks.
- The isolated candidate adds a visible unauthenticated `Find products and services` entry from the Welcome gateway and updates the existing Mentor marketplace guidance to explain the public route. It does not change the approved privacy boundary or create anonymous protected Demand Box records.
- Verification: the public-discovery/privacy backend suite passed (`16 passed`); public-buyer continuity, entry-auth, and route-fallthrough audits passed; the isolated production build passed; and the preserved Route 3 local simulation passed. These are implementation/synthetic results, not customer or physical acceptance.
- The current no-result path preserves the demand draft and routes a signed-out visitor to the existing sign-in boundary before protected Demand Box posting. An anonymous unmatched-demand record is not part of the current production contract. Guest enquiry notification exists for a selected published seller, but a public guest-to-protected-conversation response route is not implemented; neither gap is being claimed as resolved.
- Release status: PR #24 merged as `ef5bf223f2ac26360294ba01c4b7221582092974` and the frontend-only Render deployment `dep-dce9otifngtc73cbpjk0` reached live through workflow `48909710334`; backend deployment was intentionally skipped because no backend files changed. Live probes returned `/discover` 200, API `/health` 200 with `dev_mode=false`, and public discovery 503 `PUBLIC_DISCOVERY_NOT_READY`. The live Welcome chunk contains the unauthenticated public-discovery button and the public-discovery chunk retains the existing search/no-result handoff. Physical/customer acceptance, authorised published test data, and deliberate production flag activation remain outstanding. Primary dirty-worktree changes and historical candidates remain untouched.
## 2026-12-12 - Public Demand bounded recovery implementation

- The isolated candidate extends the existing `/marketplace/public-discovery` gateway only. It reuses the existing published-product projection, `MarketplacePublicDiscoveryEnquiry` table, seller owner inbox, in-app notification, Web Push and WhatsApp fallback paths; no parallel marketplace, DemandBox or notification engine was introduced.
- Public readiness remains deliberately fail-closed until both existing runtime flags are enabled: `GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED` and `GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED`. Both are required by `public_discovery_ready()`; the current Render blueprint does not declare either flag, so no production activation was inferred or performed.
- Operator procedure after authorised publication/test-data review: in the Render Dashboard open the `gmfn-api` service, add both flags with value `true` under Environment, save/redeploy the backend, then verify `/marketplace/public-discovery` is `200` and that only deliberately published, privacy-eligible offers appear. Do not enable either flag until shop-owner publication confirmation, product/shop active state, privacy authority, access-control and authorised test data are verified. No credential or private contact information is required in this procedure.
- Available-product discovery retains the existing anonymous search and selected-offer guest enquiry. The owner inbox now gives the authorised merchant explicit phone/WhatsApp response actions using the buyer-supplied contact; the UI states that this is an external reply and that private GSN conversation access still requires authentication.
- Unmatched demand now collects only need/category, quantity, area, name, contact and optional detail. It routes to up to five distinct owners whose published projections are grounded by category/area (or an existing query overlap), using the same enquiry and notification records. If no authorised published recipient exists, the API returns `409 PUBLIC_DEMAND_NO_RECIPIENT` without storing the buyer contact and preserves the protected signed-in DemandBox fallback.
- Evidence: focused public-discovery backend suite `9 passed`; isolated frontend `npm run build` passed. These are local synthetic/runtime checks only. The live API still returns `503 PUBLIC_DISCOVERY_NOT_READY`, so production activation, authorised merchant data, end-to-end buyer/seller response and physical/customer acceptance remain outstanding.
## 2026-12-12 - Task 12 received-image viewer candidate (local, not deployed)

- Based on authoritative deployed main merge `0889242b6fee352f709419aa687160de7fb5ec28`; primary dirty worktree was not modified. General Chat and DemandBox both reuse the existing `DemandResponsePanel` -> `ProtectedDemandMedia` path, so the candidate adds no backend route, attachment engine, cache, credential, or migration change.
- The shared protected image path now opens a successfully authenticated received image in a body-level accessible full-screen viewer. It starts fit-to-screen, supports double-tap/double-click zoom and restore, pinch zoom, pan, visible zoom/reset/close controls, Escape, browser/Android back, and conversation scroll restoration. Non-image attachments retain their existing video/document/link behavior; Task 13's no-store media fetch, truthful failure state, Retry control, per-message photo consent, and object-URL cleanup remain in place.
- Final review found and corrected one real cleanup defect: unmounting an open attachment during a conversation change could call `history.back()` against a newer route state. Viewer history now carries a unique token and cleanup only removes that exact viewer entry; it cannot undo a newer conversation navigation. Focused touch-capable Playwright coverage in `frontend/tools/smoke-task12-image-viewer.mjs` verifies this unmount case as well as authenticated protected-media requests, truthful access failure and Retry visibility, attachment identity, fit scale, double-tap, synthetic pinch/pan pointer handling, close/back behavior, and scroll restoration. The fixture is local and does not connect to production.
- Validation so far: frontend `tsc -b && vite build` passed (370 modules), repository engineering preflight passed, `git diff --check` passed, and the focused Task 12 browser regression passed. The broad inherited General Chat and DemandBox audit failures remain separate and were not changed. Physical phone acceptance, protected PR review, deployment, and live user acceptance remain outstanding.
## 2026-12-12 - Tasks 10/11 scoped investigation and watermark correction

- The shared `DemandResponsePanel` remains the single General Chat and DemandBox message renderer. It already reuses the protected attachment, voice-note, consent, receipt, transaction and composer systems.
- Task 10 is blocked at the persistence contract, not at UI discovery: `marketplace_request_responses` has no reaction storage, the response schemas expose no reaction state, and the existing route set has no authorized add/change/remove reaction endpoint. A client-only reaction would not survive refresh or synchronize between participants and was not implemented.
- Task 11 is independently implemented through the existing `GsnFaintWatermarkField`. Conversation threads now use a responsive six-row/four-column field of 24 small staggered official GSN marks at 4.6%–5.8% opacity. The field remains `pointerEvents: none`, behind message content, and the existing panel/composer/announcement watermark contracts are unchanged.
- Focused validation added: `frontend/tools/audit-task11-conversation-watermark.mjs`. Physical Android readability and touch acceptance remain separate from local/browser evidence.

## 2026-12-12 - Task 10 persistent reaction contract candidate (isolated, not deployed)

- Based on deployed `main` merge `2626b84795f5265851b711c9bd2bc84fe571bf56` in isolated candidate `feat/task10-reactions-20261212`. The primary dirty worktree and deployed Task 11 watermark implementation remain untouched.
- Added the minimal additive Alembic revision `20261212_message_response_reactions`, model, and API contract. `marketplace_request_response_reactions` references the existing `marketplace_request_responses` and `users` identities, enforces one row per `(response_id, user_id)`, and supports idempotent authenticated `PUT` replacement and `DELETE` removal. Reaction summaries (`emoji`, `count`, `reacted_by_me`) are returned by the existing authorized response retrieval/create flow.
- Mutation reuses the existing DemandBox/General Chat access check and additionally requires the authenticated user to be the message author or recipient. No notification, identity, attachment, transaction, watermark, role, credential, or production data path was changed.
- The shared `DemandResponsePanel` now supports mobile long-press and desktop context/click selection, selected-message highlighting, four quick reactions plus the existing `EmojiPicker`, truthful `Saving…`/error feedback, authoritative server-response replacement, and removal of the current member's reaction. Both General Chat and DemandBox inherit the behavior through the existing shared renderer.
- Focused evidence: `gmfn_backend/tests/test_message_reactions.py` passed `4 passed`; isolated frontend `npm.cmd run build` passed (`tsc -b` plus Vite, 370 modules); `frontend/tools/audit-task10-reactions.mjs` passed 19 checks; preserved Task 11 watermark audit passed; preserved Task 13 reliability audit passed; repository engineering preflight and `git diff --check` passed. A fresh disposable SQLite database completed Alembic upgrade to `20261212_message_response_reactions`, downgrade to `20261211_message_receipts`, and re-upgrade; final table and head were verified.
- Migration rollback is additive but intentionally discards reaction rows when the reaction table is dropped; existing message, attachment, identity, transaction, and watermark data remain. A production logical export/PITR recovery point and explicit migration approval remain mandatory before production execution. No production database, role, credential, deployment, merge, or readiness flag was modified.

## 2026-12-12 - Task 10 candidate CI correction and release gate

- The first candidate commit `2db77f0556cbdb16ee78a5fe26f36e7c9368c2ef` exposed one genuine inherited CI contract failure: `tests/test_commerce_taxonomy_migration.py` still expected the former head `20261211_message_receipts`. The additive reaction migration correctly advanced the authoritative head, so the test constant was corrected to `20261212_message_response_reactions` in `48b9466a458f9fc1c32b4337185436744c4daba9`.
- PR #34 (`https://github.com/chumanwafor216-svg/gmfn-mvp/pull/34`) remains draft and unmerged. On corrective SHA `48b9466a458f9fc1c32b4337185436744c4daba9`, GitHub repository preflight passed, PostgreSQL concurrency/authority/no-skips passed, and the full backend suite passed (`2013 passed, 36 skipped`). The earlier failed run was `2db77f05` only and is superseded by the corrective head.
- No production migration, role change, credential change, merge, deployment, taxonomy publication, readiness activation, or Task 11 alteration occurred. Production remains gated on explicit migration approval and recovery acceptance.

## 2026-12-12 - Recorded Product Inspection implementation slice (isolated, not deployed)

- Reconciled candidate is authoritative `main` at `08db289d0f8218d0d4c1072e57a45cb99ba8df6a`; primary dirty worktree and shared Git object store remain untouched.
- Added an additive inspection-attempt and inspection-event model tied to existing `MarketplaceRequest`, `MarketplaceRequestResponse`, `MarketplaceProduct`, `ProtectedTradeRecord`, and `User` identities. The lifecycle is `requested` -> `submitted` -> `accepted`/`rejected`; recording availability is separate. The migration is `20261212_recorded_product_inspection`, after `20261212_message_response_reactions`, and its downgrade is intentionally prohibited because it would delete commercial evidence.
- Added protected buyer/seller endpoints for idempotent requests, browser-`MediaRecorder`-identified submissions, buyer decisions, participant-only playback, SHA-256 recording evidence, no-store delivery, 25 MB/60-second limits, and retention configuration. The backend remains fail-closed unless `GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED=true` and a bounded `GMFN_RECORDED_INSPECTION_RETENTION_DAYS` value (1-90) are both supplied.
- Added an opt-in frontend capture/review surface behind `VITE_RECORDED_PRODUCT_INSPECTION_ENABLED=true`. It uses browser camera/microphone capture only, has no imported-video picker, stops at 60 seconds, releases media tracks, and reuses the protected conversation surface. It is not visible in the default production configuration.
- Focused backend validation passed: `tests/test_recorded_product_inspections.py` and `tests/test_message_reactions.py` (`7 passed`) against the candidate migration graph. Alembic reported `20261212_recorded_product_inspection` as the sole head. Frontend TypeScript validation could not complete because the available dependency tree is incomplete when resolved against the isolated candidate (`react`, `react-router-dom`, and JSX runtime types are unavailable); no dependency installation was performed due the 2 GiB reserve.
- Production migration, storage/retention policy activation, role or credential changes, deployment, physical acceptance, and Public Demand activation remain outstanding and were not performed.
## 2026-12-13 - Recorded Product Inspection lifecycle and acceptance evidence

- The exact protected-trade mobile-composer failure was reproduced independently
  on authoritative baseline `08db289d0f8218d0d4c1072e57a45cb99ba8df6a` and the
  Recorded Product Inspection candidate. Both fail at the inherited assertion
  `Mobile composer is not sticky above the conversation viewport`; the candidate
  only adds an opt-in inspection panel and does not change composer positioning.
  This is an inherited application/test-contract limitation, not an inspection
  regression, and the assertion was not weakened.
- The inspection lifecycle now sends submitted, accepted, and repeat-request
  outcomes through the existing `protected_sales_inspection` notification and
  DemandBox action route. The existing Companion phone-trigger path includes
  this kind, while the Action Inbox remains the backend source of truth.
- Expiry is now separated from deletion: access becomes `access_expired`, the
  existing retention loop physically unlinks private inspection media, and the
  retained inspection row, SHA-256 and event history records `deletion_confirmed`
  or retryable `deletion_failed`. `preservation_hold` is excluded from cleanup;
  no evidence row is deleted.
- Focused validation passed: inspection lifecycle and contract suite `6 passed`,
  adjacent conversation/trade suite `20 passed`, inspection/reaction suite `9
  passed`, frontend `tsc -b && vite build` passed with 371 modules, and
  repository preflight passed. The candidate-local frontend dependency junction
  was removed after the build. No production database, credentials, roles,
  deployment, merge, or readiness flag was changed.
- Remaining acceptance evidence is physical: use two authorised phones to
  request, record, review, reject/request another, accept, and observe the
  Companion/notification route in both the protected conversation and DemandBox.
  Production remains disabled until the founder separately approves the
  additive migration, retention configuration, recovery/rollback gate, and
  protected release.
## 2026-12-13 - Recorded Product Inspection role-separated application access correction

- The RPI migration now resolves the preserved application role from `GSN_APPLICATION_DATABASE_ROLE` or, when that override is absent, the username in the runtime `DATABASE_URL`. It validates the identifier and applies PostgreSQL-only grants, so SQLite/disposable non-PostgreSQL environments do not receive production-specific SQL.
- The migration grants the application identity only `SELECT, INSERT, UPDATE` on `recorded_product_inspections`, `SELECT, INSERT` on `recorded_product_inspection_events`, and `USAGE, SELECT` on their generated ID sequences. It does not grant application ownership, `DELETE`, schema `CREATE`, migration authority, or taxonomy publication authority.
- Before the RPI revision, the restricted provisioning step must grant `REFERENCES` on `public.marketplace_requests`, `public.marketplace_request_responses`, `public.marketplace_products`, `public.protected_trade_records`, and `public.users` to `gsn_migrator`. These are required for the new foreign keys and are not granted by the RPI migration itself.
- The reusable PostgreSQL 18.7 rehearsal is `gmfn_backend/gate3/test_recorded_product_inspection_roles.py`. It reproduces the relevant production shape: `gmfn` remains non-superuser with `CREATEDB/CREATEROLE`, `gsn_migrator` is restricted, parent ownership is held by `gmfn`, RPI tables are owned by `gsn_migrator`, and application writes/state transitions/events/retention-state updates run through `gmfn`. It also proves repeat-safe Alembic execution and row preservation without downgrade.
- Focused evidence after the correction: disposable PostgreSQL 18.7 role rehearsal `1 passed`; existing RPI and Alembic execution-path suites `11 passed`; repository engineering preflight passed; `git diff --check` passed. This is local evidence only and does not represent production role creation or migration execution.
- The existing protected Render workflow can create the export/PITR recovery evidence, but no repository workflow provisions production roles or the migration secret. The authorized Render administrative session must therefore use its protected database operator route: verify current owners/grants as `gmfn`, create/alter the restricted roles, apply the five `REFERENCES` grants, store only the generated `GSN_MIGRATION_DATABASE_URL` as a Render secret, verify `current_user=gsn_migrator` and `pg_has_role(..., 'SET')`, and then allow the protected migration deployment to run. Keep the application `DATABASE_URL` unchanged.
