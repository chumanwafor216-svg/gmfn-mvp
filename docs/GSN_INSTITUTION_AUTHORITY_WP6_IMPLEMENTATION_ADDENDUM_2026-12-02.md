# GSN Institution Authority WP6 Implementation Addendum

## Status

WP6 backend foundation is implemented on branch `codex/wp6-institution-authority-implementation-20261202`. It has not been promoted to `main` or deployed.

## Implemented records

- `InstitutionClaim`
- `InstitutionOfficerAuthority`
- append-only `InstitutionAuthorityEvent`
- additive migration `20261202_institution_authority`

## Implemented lifecycle

- institution claim submission and claimant withdrawal;
- platform-admin review, approval, rejection, and suspension;
- scoped officer invitation;
- officer acceptance and decline;
- claimant or platform-admin suspension and revocation;
- replacement authority with incremented versions and preserved history;
- fail-closed effective-authority resolution.

## Current boundary

The only enabled authority scope is `certificate_verification`. WP6 establishes who may answer a later verification request. It does not implement the WP7 certificate request, institution answer, outcome, certificate storage, or public institution discovery.

An invited officer cannot act before accepting. Expired, suspended, revoked, out-of-scope, or claim-invalidated authority fails closed. Historical records and events are preserved when an officer is replaced.

## Feature gates

Both gates must be enabled:

- `GSN_ENTREPRENEUR_MARKET_FOUNDATION_V1_ENABLED`
- `GSN_INSTITUTION_AUTHORITY_V1_ENABLED`

Both remain disabled by default.

## UX truth

Lifecycle notices use the existing authenticated Notifications screen. `InstitutionClaimPage` and `InstitutionOfficerAuthorityPage` are registered as planned screens, but their exact compact UI was not invented without product-owner visual approval. The feature gates must remain off until that UI is approved, implemented, and accepted.

## Validation scope

Focused backend tests cover disabled gates, invitation acceptance, exact scope, expiry, suspension, revocation, claim invalidation, replacement versions, and preserved authority events.
