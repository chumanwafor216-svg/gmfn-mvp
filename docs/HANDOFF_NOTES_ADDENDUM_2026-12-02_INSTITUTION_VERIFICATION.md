# 2026-12-02 - Institution certificate verification WP7 (branch only, not deployed)

- Implemented the separate institution-issued certificate workflow described in `docs/INSTITUTION_CERTIFICATE_VERIFICATION_IMPLEMENTATION_2026-12-02.md`.
- Added private certificate claims, authority-version-bound requests, one-response records, privacy-safe public outcomes, append-preserving reviews, request expiry, notifications, and a public token route.
- Reused the Community Confirmation interaction pattern but not its data model or truth claim. An institution response remains distinct from community membership confirmation and is not an independent GSN guarantee.
- Added fail-closed gate `GSN_INSTITUTION_VERIFICATION_V1_ENABLED`; WP5 and WP6 gates must also be active. Certificate references are HMAC-protected and never stored or returned raw.
- Implemented the approved compact requester route at `/app/institution-certificate-verification`, with required facts visible, optional facts and request history collapsed, truthful pending copy, and no accreditation or guarantee claim.
- Added a fail-closed public-directory capability. The request destination is exposed only when the current institution profile, approved claim, effective scoped officer authority and verification gates all permit it; no officer identity or private authority evidence is returned.
- Connected the GSN Mentor to the real route and preselected institution only when that capability is available.
- Implemented the approved authorised-officer route at `/app/institution-verification-tasks`: one private request at a time, four exact backend response meanings, collapsed optional private note, explicit one-time response action, quiet empty state and task-notification routing.
- Validation passed: the focused public-directory suite, focused frontend lint, TypeScript/Vite production build, the 390x844 Mentor/request-page smoke, the 390x844 officer-task phone smoke and the 390x844 privacy-safe public-outcome smoke.
- Added the privacy-safe public outcome route at `/verify/institution-certificate/:publicToken`, requester `Open public result`, collapsed requester-only review, and answered/review-resolved notification handoff.
- Route fallthrough, authenticated mobile tab-rail and notification-button inventory audits also passed after the public outcome was added.
- Unabated truth: requester, officer-task and public outcome UIs are now implemented, but production institution setup, physical-device proof, gate activation, main promotion and deployment are still outstanding.
