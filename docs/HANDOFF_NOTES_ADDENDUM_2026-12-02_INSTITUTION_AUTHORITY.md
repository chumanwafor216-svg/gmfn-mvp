# 2026-12-02 - Institution claim and officer authority foundation (WP6, branch only, not deployed)

- Branch: `codex/wp6-institution-authority-implementation-20261202`, based on `d4fd8d336ff431f77a3f3d0601bf2e2912a131d0` from `origin/main`.
- Added additive migration `20261202_institution_authority` after `20261202_entrepreneur_market_identity` for institution claims, scoped officer authority, and append-only authority events.
- Added claim submission, review, withdrawal, rejection, suspension, scoped officer invitation, acceptance, decline, suspension, revocation, replacement versioning, and fail-closed effective-authority resolution.
- The only allowed scope is `certificate_verification`. An invitation alone never grants authority, and an authority becomes ineffective when its claim, institution profile, or institution entry is no longer valid.
- Both `GSN_ENTREPRENEUR_MARKET_FOUNDATION_V1_ENABLED` and `GSN_INSTITUTION_AUTHORITY_V1_ENABLED` must be enabled. They remain disabled by default.
- Existing authenticated Notifications routes lifecycle notices to the implemented compact screens: `/app/institution-claim`, `/app/institution-officer-authority`, and the platform-admin queue at `/app/command-center/institution-claims`.
- The claimant can search minimum institution identity, submit evidence, see current state and withdraw a pending claim. An invited officer can accept or decline; an approved representative can invite, suspend active authority, revoke authority, or cancel a pending invitation. Backend state rules remain authoritative.
- Focused validation passed for WP5 and WP6, including gate behavior, acceptance, exact scope, expiry, suspension, revocation, claim invalidation, replacement versions, and preserved events.
- This work does not implement WP7 certificate requests, institution responses, verification outcomes, certificate storage, or public institution discovery.
- No promotion to `main` and no Render deployment were performed.
