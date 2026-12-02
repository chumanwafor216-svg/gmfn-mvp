# Entrepreneur Market Public Directory WP8 Backend Slice

**Date:** 2 December 2026
**Status:** branch implementation only; default-off; not deployed

## Implemented boundary

- Added anonymous, read-only `GET /marketplace/public-discovery/directory`.
- Reused explicit WP5 `EntrepreneurMarketPublication` records; no Community Domain, Shop, or product record is reclassified as a directory identity.
- Added query, category, public-area, type, cursor, and limit filters.
- Excludes draft, suspended, withdrawn, expired, and inactive-entry publications.
- Keeps the existing product discovery endpoint and pagination contract intact.
- Adds truthful `result_type`, verification, and sponsorship fields to existing product results.

## Truth and privacy contract

- Venture results state that no GSN identity verification is claimed.
- Institution results distinguish a current approved representative claim from `not_connected`.
- An approved representative claim is not described as accreditation, institutional quality, certificate validity, or endorsement.
- Public results expose the publication authority label and observation time, but never the private authority reference.
- Only explicitly approved internal public-evidence paths are projected. Community, Community Domain, Shop, and product foreign keys are not exposed by this slice.
- Every result is currently `sponsored: false`; no sponsored-ranking or commercial-placement contract is invented.
- Results are ordered by publication time and carry an explicit no-quality-ranking/no-endorsement notice.
- The directory response contains no Demand Box handoff.

## Feature gates

Both must be enabled:

- `GSN_ENTREPRENEUR_MARKET_FOUNDATION_V1_ENABLED`
- `GSN_ENTREPRENEUR_MARKET_PUBLIC_DIRECTORY_V1_ENABLED`

The public-directory flag is separate so private administration can remain enabled without accidentally exposing anonymous directory data.

## Validation

- 35 focused WP5-WP8 and existing product-discovery tests pass.
- Tests cover fail-closed flags, type and verification labels, no private authority reference, no Demand Box handoff, no sponsorship claim, filtering, pagination, suspended/expired exclusion, approved institution authority, and unchanged product discovery.
- `git diff --check` passes.

## Remaining work

- No public directory frontend was invented because no approved screen specification or reference mockup exists.
- Shop/product links are not projected from directory foreign keys yet; they need an approved frontend destination and the existing Shop privacy authority applied at projection time.
- Search-engine indexing, sponsored placement, fees, commissions, settlement, commercial allocation, and Mentor live search remain unimplemented.
- Physical low-end Android, two-phone, intermittent-network, and deployed-environment proof remain outstanding.

## Rollback

Disable `GSN_ENTREPRENEUR_MARKET_PUBLIC_DIRECTORY_V1_ENABLED`. The private WP5-WP7 records and existing product discovery remain unchanged.
