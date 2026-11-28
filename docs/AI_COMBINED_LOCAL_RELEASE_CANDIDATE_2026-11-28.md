# GSN Combined Local AI Release Candidate

Date: 28 November 2026

Branch: `codex/ai-assistance-20261128`

Preserved commerce base: `8d3a4f7894a82c3986025113b4c84b4d468f41bf`

Status: Local candidate only. Production remains unchanged.

## Included commerce foundation

The candidate preserves the completed Spotlight, Public Shop, products/services,
community Demand Box and Vault continuations. Each reuses the existing protected
request, private conversation, prepared Trade Record, direct-seller payment
reporting and fulfilment lifecycle. No commerce schema, permission or route was
replaced by the assistance work.

## Included AI and guidance work

### Part A — deterministic Market Wisdom

- coherent observation, reviewed lesson, reflection and action selection
- exact exposure and content-version feedback binding
- reversible replacement, bounded suppression and reviewed fallback
- existing five readings, timing, analytics handoff and permissions preserved

Commits:
- `883eda915feca63242a0671380f9081771d6e8a0`
- `36c7d67b`

### Part B — optional Shop Update writing assistance

- backend-only fake provider
- exact original preservation and explicit apply/restore
- newer-edit protection
- ownership and community validation
- durable attempt, concurrent allowance reservation and duplicate identity
- bounded retries, truthful unknown outcomes, expiry and private cleanup
- no member charge or Pipeline Credit deduction

Commit:
- `a1957495f94b5378c7b2370cfacac723c0fc1d36`

### Bounded existing-system integrations

- explain/guide/navigate separation in the existing next-action component
- existing-route personal guidance for Spotlight, Shop and Demand Box
- obstacle-aware replanning through the existing Focus event note
- investigation-oriented Shop Analytics explanation
- read-only Community Domain intention/settings comparison
- truthful native sharing and Shop Assets publication-state wording

## Exact candidate files relative to the commerce base

- `docs/FREEZE_POLICY.md`
- `docs/GSN_PHILOSOPHY_AND_DECISION_REGISTER_CURRENT.md`
- `docs/SCREEN_SPECS.md`
- `docs/HANDOFF_NOTES.md`
- `docs/AI_LIVE_PROVIDER_ACTIVATION_PACKAGE_2026-11-28.md`
- `docs/AI_COMBINED_LOCAL_RELEASE_CANDIDATE_2026-11-28.md`
- `frontend/package.json`
- `frontend/src/components/NextActionGuide.tsx`
- `frontend/src/components/SocialTagShareButton.tsx`
- `frontend/src/components/dashboard/DashboardMarketWisdomFeedback.tsx`
- `frontend/src/lib/api.ts`
- `frontend/src/pages/CommunityDomainDashboardPage.tsx`
- `frontend/src/pages/DashboardPage.tsx`
- `frontend/src/pages/MyGMFNAndIPage.tsx`
- `frontend/src/pages/ShopAssetsPage.tsx`
- `frontend/src/pages/ShopControlPage.tsx`
- `frontend/src/pages/communityDomainDashboard/SetupIntelligenceCards.tsx`
- `frontend/src/pages/communityDomainDashboard/SetupOverviewPanel.tsx`
- `frontend/tools/audit-bounded-assistant-integrations.mjs`
- `frontend/tools/audit-dashboard-button-inventory.mjs`
- `frontend/tools/audit-market-wisdom-contracts.mjs`
- `frontend/tools/audit-shop-update-writing-assistance.mjs`
- `gmfn_backend/alembic/versions/20261128_ai_assistance_attempts.py`
- `gmfn_backend/app/api/routes/daily_insight.py`
- `gmfn_backend/app/api/routes/shop_diary.py`
- `gmfn_backend/app/db/models.py`
- `gmfn_backend/app/schemas/shop_diary.py`
- `gmfn_backend/app/services/ai_writing_assistance_service.py`
- `gmfn_backend/app/services/daily_insight_service.py`
- `gmfn_backend/tests/test_ai_writing_assistance.py`
- `gmfn_backend/tests/test_market_wisdom_engine.py`
- `gmfn_backend/tests/test_market_wisdom_privacy_authorization.py`

## Verification

Passed:

- 40 focused backend tests across Market Wisdom, writing assistance and Shop
  diary preservation
- bounded-assistance integration audit
- Market Wisdom contract audit
- Shop Update writing-assistance audit
- share-tag action audit
- Dashboard action/button inventory
- isolated SQLite migration upgrade and rollback
- TypeScript/Vite production build with 340 transformed modules
- `git diff --check`

Separated evidence:

- the broad Community Domain static audit timed out; the focused bounded Domain
  audit passed
- broad protected-button failures in Demand Box, Marketplace and
  `VoiceNoteRecorder` are byte-for-byte unchanged from the preserved commerce
  base
- visual audits blocked by the execution environment remain blocked, not passed

Not performed:

- real provider evaluation
- voice transcription
- direct external publication
- physical-device acceptance for these assistance additions
- production database migration
- production deployment

## Current capability limits

- The provider is fake. No live adapter or secret exists in this candidate.
- The application has member/global daily limits but no total-pilot cap.
- Market Wisdom is deterministic and reviewed; it does not retrieve current
  external facts or ask a live model to interpret private activity.
- Voice notes are not transcribed.
- Native share-sheet return does not establish external submission, delivery or
  publication.
- Community Domain assistance is read-only.
- Focus obstacle notes are member-entered and are not verified outcomes.

## Conditional rollout

1. Keep both AI feature flags off in production.
2. Review this candidate and the provider activation package.
3. If separately approved, run the migration first in the target non-production
   database and verify upgrade/rollback.
4. Add and evaluate the live adapter plus total-pilot cap in a successor.
5. Deploy with flags off, then enable only for named pilot accounts.
6. Do not combine direct social publication or transcription with that first
   activation.

## Rollback

Application rollback:

- disable `GMFN_AI_ASSISTANCE_ENABLED`
- disable `GMFN_AI_SHOP_UPDATE_ENABLED`
- ordinary Shop Update and commerce journeys continue

Code rollback:

- revert the bounded assistance commits back to
  `8d3a4f7894a82c3986025113b4c84b4d468f41bf`
- do not revert the preserved commerce work

Database rollback:

- downgrade `20261128_ai_assistance_attempts` only when no retained attempt
  evidence is required
- never downgrade merely to disable the feature; the flags are the safer first
  rollback

No push, merge, migration or deployment is authorised by this release record.
