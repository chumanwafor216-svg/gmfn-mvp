# GSN Mentor Live Directory WP10 Implementation — 2026-12-02

## Status

Implemented on the feature branch only. Not deployed.

This is a bounded WP10 slice. It grounds a specific provider/institution search intent in the existing anonymous Entrepreneur Market directory and adds truthful institution-certificate guidance. It does not create a new directory screen or certificate-request screen.

## Route and user affected

- Authenticated members using the floating GSN Personal Assistant.
- Read-only anonymous backend dependency: `GET /marketplace/public-discovery/directory`.
- Zero-result or unavailable-search continuation: existing authenticated `/app/demand-box` route, opened only after the member confirms.

## Behaviour implemented

1. A specific supported request such as “Find a caterer” is recognised as a live directory-search intent.
2. The Mentor calls the existing anonymous public-directory endpoint without sending the member token or community header.
3. At most three current published result summaries are shown with public geography and summary text.
4. Results are described as publication records ordered by publication time, not quality. The Mentor states that GSN does not endorse or guarantee a listed provider or institution.
5. A zero-result answer says only that this current search found no published match. It explicitly does not claim that no provider exists anywhere, and offers the existing Demand Box route.
6. A disabled, unavailable or failed directory call produces no invented result. It states that no provider was searched or confirmed and offers Demand Box.
7. Existing product/seller questions such as “Where can I find somebody selling shoes?” retain the Marketplace-versus-Demand Box clarification instead of being forced into the entrepreneur/institution directory.
8. Institution-certificate questions now explain the required information, the connected institution's authority, possible scoped responses, review relationship and no-guarantee boundary.

## Institution certificate limitation

The backend institution-verification workflow exists, but this repository has no approved or registered frontend member request screen for it. WP10 therefore does not expose a `Take me there` action and does not substitute Community Verification, TrustSlip or merchant verification.

The implementation-map acceptance item “opens the request path” remains incomplete until the institution-verification screen is separately specified, registered and implemented. Claiming completion now would be false.

## Files changed

- `frontend/src/lib/api.ts`
- `frontend/src/components/GsnMentorKnowledge.ts`
- `frontend/src/components/GsnMentorPublicRegistry.ts`
- `frontend/src/components/GsnPersonalAssistant.tsx`
- `frontend/tools/smoke-gsn-mentor-intent-knowledge.mjs`
- `frontend/tools/audit-global-personal-assistant.mjs`
- `docs/GSN_PUBLIC_BUYER_ENTREPRENEUR_MARKET_IMPLEMENTATION_MAP_2026-12-01.md`
- `docs/HANDOFF_NOTES.md`
- this implementation record

## Data, privacy and commercial boundary

- No migration or schema change.
- No private authority reference, certificate evidence or officer detail is requested or exposed by the Mentor.
- No fee, sponsored placement, Pipeline Credit, order, settlement, commission or financial effect was added.
- The directory remains behind the existing default-off backend foundation and public-directory gates.
- When those gates are off, the Mentor follows the truthful unavailable-search path.

## Phone-parity risk

Low to moderate. The existing compact Assistant panel is preserved, but live answers can contain up to three result summaries. The smoke uses the existing 390×844 phone viewport and confirms the fixed bottom rail, movable launcher and new intent paths. Physical low-end Android proof remains WP11 work.

## Validation

- `npm.cmd run smoke:gsn-mentor-intent` — passed, including:
  - live caterer result;
  - truthful zero-result plumber handoff;
  - expected 503/unavailable electrician handoff;
  - certificate authority and required-information explanation;
  - no unrelated certificate navigation;
  - certificate no-guarantee statement;
  - existing Mentor intent regressions.
- `npm.cmd run build` — passed; TypeScript and Vite production build completed with 357 transformed modules.
- `npm.cmd run audit:bounded-assistant-integrations` — passed.
- `npm.cmd run audit:voice-chat-assistant` — passed.
- `npm.cmd run audit:global-personal-assistant` — passed after advancing its intentional registry-version assertion.
- `git diff --check` — passed before commit.

## Rollback

Revert the WP10 commit. No database rollback is required.