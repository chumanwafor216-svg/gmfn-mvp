# GSN Mentor Live Directory WP10 Implementation — 2026-12-02

## Status

Implemented on the feature branch only. Not deployed.

This is a bounded WP10 slice. It grounds a specific provider/institution search intent in the existing anonymous Entrepreneur Market directory, adds truthful institution-certificate guidance, and now opens one approved compact certificate-request screen when the selected institution is currently eligible to receive that request. It does not create a general directory screen.

## Route and user affected

- Authenticated members using the floating GSN Personal Assistant.
- Read-only anonymous backend dependency: `GET /marketplace/public-discovery/directory`.
- Authenticated certificate-request route: `/app/institution-certificate-verification`.
- Zero-result or unavailable-search continuation: existing authenticated `/app/demand-box` route, opened only after the member confirms.

## Behaviour implemented

1. A specific supported request such as “Find a caterer” is recognised as a live directory-search intent.
2. The Mentor calls the existing anonymous public-directory endpoint without sending the member token or community header.
3. At most three current published result summaries are shown with public geography and summary text.
4. Results are described as publication records ordered by publication time, not quality. The Mentor states that GSN does not endorse or guarantee a listed provider or institution.
5. A zero-result answer says only that this current search found no published match. It explicitly does not claim that no provider exists anywhere, and offers the existing Demand Box route.
6. A disabled, unavailable or failed directory call produces no invented result. It states that no provider was searched or confirmed and offers Demand Box.
7. Existing product/seller questions such as “Where can I find somebody selling shoes?” retain the Marketplace-versus-Demand Box clarification instead of being forced into the entrepreneur/institution directory.
8. Institution-certificate questions explain the required information, the connected institution's authority, possible scoped responses, review relationship and no-guarantee boundary.
9. A current institution result exposes the certificate-request action only when the backend reports that a current profile, approved claim, effective scoped officer authority and verification gates are all available. The Mentor preselects that institution without exposing officer identity or private authority evidence.

## Institution certificate UI boundary

The registered requester screen now exists at `/app/institution-certificate-verification`. It keeps the required information visible, collapses optional details and prior requests, and sends one request through the existing WP7 backend contract. It does not substitute Community Verification, TrustSlip or merchant verification.

The requester-side "opens the request path" item is complete in code. The overall institution-verification journey is not complete: officer-task UI, requester/public outcome UI, controlled gate activation, production institution setup and physical low-end Android proof remain outstanding.

## Files changed

- `frontend/src/lib/api.ts`
- `frontend/src/lib/appRoutes.ts`
- `frontend/src/App.tsx`
- `frontend/src/layout/AppLayout.tsx`
- `frontend/src/pages/InstitutionCertificateVerificationRequestPage.tsx`
- `frontend/src/components/GsnMentorKnowledge.ts`
- `frontend/src/components/GsnMentorPublicRegistry.ts`
- `frontend/src/components/GsnPersonalAssistant.tsx`
- `frontend/tools/smoke-gsn-mentor-intent-knowledge.mjs`
- `gmfn_backend/app/services/entrepreneur_market_service.py`
- `gmfn_backend/tests/test_entrepreneur_market_public_directory.py`
- `docs/GSN_PUBLIC_BUYER_ENTREPRENEUR_MARKET_IMPLEMENTATION_MAP_2026-12-01.md`
- `docs/SCREEN_REGISTRY.md`
- `docs/SCREEN_SPECS.md`
- `docs/HANDOFF_NOTES.md`
- this implementation record

## Data, privacy and commercial boundary

- No migration or schema change.
- No private authority reference, certificate evidence or officer detail is exposed by the directory or Mentor.
- The requester enters only the existing WP7 private request fields; the raw certificate reference remains protected by the backend contract and is not returned by the directory.
- No fee, sponsored placement, Pipeline Credit, order, settlement, commission or financial effect was added.
- The directory remains behind the existing default-off backend foundation and public-directory gates.
- When those gates are off, the Mentor follows the truthful unavailable-search path.

## Phone-parity risk

Low to moderate. The existing compact Assistant panel is preserved, but live answers can contain up to three result summaries. The smoke uses the existing 390x844 phone viewport and now confirms institution preselection plus compact request submission. Physical low-end Android proof remains WP11 work.

## Validation

- `npm.cmd run smoke:gsn-mentor-intent` — passed, including:
  - live caterer result;
  - truthful zero-result plumber handoff;
  - expected 503/unavailable electrician handoff;
  - certificate authority and required-information explanation;
  - connected-institution preselection and compact request submission;
  - no navigation when certificate verification is unavailable;
  - certificate no-guarantee statement;
  - existing Mentor intent regressions.
- `npm.cmd run build` — passed; TypeScript and Vite production build completed with 358 transformed modules.
- `npm.cmd run audit:bounded-assistant-integrations` — passed.
- `npm.cmd run audit:voice-chat-assistant` — passed.
- `npm.cmd run audit:global-personal-assistant` — passed after advancing its intentional registry-version assertion.
- `git diff --check` — passed before commit.

## Rollback

Revert the WP10 commit. No database rollback is required.
