# 2026-12-02 - Institution certificate verification WP7 (branch only, not deployed)

- Implemented the separate institution-issued certificate workflow described in `docs/INSTITUTION_CERTIFICATE_VERIFICATION_IMPLEMENTATION_2026-12-02.md`.
- Added private certificate claims, authority-version-bound requests, one-response records, privacy-safe public outcomes, append-preserving reviews, request expiry, notifications, and a public token route.
- Reused the Community Confirmation interaction pattern but not its data model or truth claim. An institution response remains distinct from community membership confirmation and is not an independent GSN guarantee.
- Added fail-closed gate `GSN_INSTITUTION_VERIFICATION_V1_ENABLED`; WP5 and WP6 gates must also be active. Certificate references are HMAC-protected and never stored or returned raw.
- Registered the planned request, officer-task, and public-outcome screens without implementing unapproved frontend structure.
- Validation passed: Alembic head check, 10 WP7 lifecycle tests, and 28 combined WP5/WP6/WP7/metadata tests.
- Unabated truth: this is backend infrastructure only. No production institution is connected by this commit, no approved phone UI exists yet, no physical-device proof has run, and nothing has been promoted to `main` or deployed.
