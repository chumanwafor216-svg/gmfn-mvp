# Institution-Issued Certificate Verification - WP7 Implementation

Date: 2026-12-02
Status: backend workflow and requester UI complete on feature branch; default-off; not deployed

## Scope delivered

WP7 adds a separate institution-certificate truth workflow while reusing the proven interaction pattern from Community Confirmation:

1. a signed-in requester selects a connected Institution Profile and submits minimum private certificate facts;
2. GSN assigns the request to one currently effective officer authority with the exact `certificate_verification` scope;
3. that officer receives one task and may record one ordinary response;
4. GSN stores the private source history separately from the privacy-safe public outcome;
5. an expired request stays expired;
6. the requester may ask for review, and an administrator may correct or withdraw the public projection without deleting the original response.

This does not reuse community membership records and does not claim that GSN independently validates the certificate.

## Runtime contracts

Authenticated routes:

- `POST /institution-verifications/requests`
- `GET /institution-verifications/my-requests`
- `GET /institution-verifications/tasks`
- `POST /institution-verifications/tasks/{request_public_id}/respond`
- `POST /institution-verifications/{request_public_id}/review`

Public route:

- `GET /verify/institution-certificate/{public_token}`

Feature gates and secret:

- `GSN_ENTREPRENEUR_MARKET_FOUNDATION_V1_ENABLED`
- `GSN_INSTITUTION_AUTHORITY_V1_ENABLED`
- `GSN_INSTITUTION_VERIFICATION_V1_ENABLED`
- `GSN_INSTITUTION_CERTIFICATE_REFERENCE_PEPPER`

All three feature gates are required. They default off. The certificate reference is stored only as a server-keyed HMAC digest plus its final four characters.

## Data boundary

Alembic revision `20261202_institution_verification` adds:

- `institution_certificate_claims`
- `institution_verification_requests`
- `institution_verification_responses`
- `institution_verification_outcomes`
- `institution_verification_reviews`

The public projection exposes only:

- outcome status and safe summary;
- institution display identity;
- reference fragment;
- response date;
- request expiry and recheck date;
- disclaimer.

It does not expose holder-entered name, award/program, private evidence, raw reference, officer identity/contact, private notes, or internal review evidence.

## Response meanings

- `confirmed_issued`: the connected institution recorded that it issued the referenced record.
- `not_confirmed`: the connected institution did not confirm the referenced record.
- `unable_to_verify`: the institution could not reach a result from the supplied information.
- `record_needs_correction`: the institution says supplied record details need correction.

These are institution responses, not guarantees by GSN.

## Requester UI boundary

The approved compact requester screen is implemented at `/app/institution-certificate-verification`.

- Required content stays visible: institution, holder name, certificate/reference, award name and purpose.
- Programme, issue date, private evidence reference/link and expiry are collapsed under `Add details`.
- Previous requests are collapsed under `My certificate checks`.
- The Mentor may preselect a directory institution only when the backend reports that certificate verification is currently available for that institution.
- Success copy states only that the institution was asked; it does not imply that an answer or verification already exists.

Officer-task and public/requester outcome screens are still not implemented. The backend routes exist, but claiming a complete end-to-end phone journey would be false.

## Validation

- Alembic head: `20261202_institution_verification`
- WP7 lifecycle suite: 10 passed
- Combined WP5/WP6/WP7 and metadata suite: 28 passed
- Public privacy, response uniqueness, authority revocation, expiry, and review-history behavior are covered.

## Remaining proof

- product-owner review of the implemented compact requester UI;
- officer task and public/requester outcome UI;
- low-end Android and two-account physical testing;
- production authority setup and connected-institution operations;
- retention/legal review for private certificate evidence;
- deployment and controlled feature-gate activation.
