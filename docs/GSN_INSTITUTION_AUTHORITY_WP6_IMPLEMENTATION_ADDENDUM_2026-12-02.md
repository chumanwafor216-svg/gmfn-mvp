# GSN Institution Authority WP6 Implementation Addendum

## Status

WP6 backend foundation and the approved compact claimant, officer and administrator interfaces are implemented on branch `codex/wp6-institution-authority-implementation-20261202`. They have not been promoted to `main` or deployed.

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

Lifecycle notices route into the implemented authenticated screens:

- `/app/institution-claim` for a representative to find an institution, submit one evidence-backed claim, see its state and withdraw while pending;
- `/app/institution-officer-authority` for an invited officer to accept or decline, and for an approved representative to invite, suspend or revoke certificate-verification officers;
- `/app/command-center/institution-claims` for a platform administrator to review one submitted claim at a time and record the required approval reference or rejection reason.

The interfaces do not bypass backend state rules. Invitations grant no authority before acceptance, pending invitations cannot be suspended, and every consequential change remains explicit. Both feature gates remain disabled by default pending controlled rollout and acceptance.

## Validation scope

Focused backend tests cover disabled gates, invitation acceptance, exact scope, expiry, suspension, revocation, claim invalidation, replacement versions, and preserved authority events.
