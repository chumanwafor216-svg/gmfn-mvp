# Institution-Issued Certificate Verification - WP7 Implementation

Date: 2026-12-02
Status: backend workflow, requester UI, authorised-officer task UI and privacy-safe outcome UI complete on feature branch; default-off; not deployed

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

## Officer task UI boundary

The approved compact authorised-officer screen is implemented at `/app/institution-verification-tasks`.

- It loads only tasks returned by the existing scoped officer-task backend route.
- It shows one request at a time and exposes only the minimum private facts needed to answer.
- Previous/Next navigation and response selection do not mutate the request.
- The four visible meanings map directly to the four backend response types.
- Optional reason and private note are collapsed and the page states that the private note is not public.
- Only `Send institution response` records an answer; the page states that the response is one-time institution evidence and not a GSN guarantee.
- The existing `institution_verification_task` notification now opens this route.
- A quiet empty state is shown when no authorised pending task exists.

## Outcome UI boundary

The privacy-safe public outcome is implemented at `/verify/institution-certificate/:publicToken`.

- It uses only the existing public projection and does not load the requester-private record.
- It keeps every backend outcome meaning distinct and gives one plain-language next step.
- It shows only the connected institution, approved reference fragment, response/expiry/recheck dates and disclaimer.
- The requester opens it from the collapsed `My certificate checks` history.
- Optional requester review remains collapsed in the authenticated history card and uses the existing requester-only review route.
- Answered and review-resolved notifications return the requester to the authenticated certificate-check screen.

## Validation

- Alembic head: `20261202_institution_verification`
- WP7 lifecycle suite: 10 passed
- Combined WP5/WP6/WP7 and metadata suite: 28 passed
- Public privacy, response uniqueness, authority revocation, expiry, and review-history behavior are covered.
- Focused frontend lint and production build passed with 361 transformed modules.
- The 390x844 authorised-officer phone smoke passed, including one-task-at-a-time presentation, collapsed private note, no horizontal overflow, non-mutating navigation/selection, explicit one-response submission and empty state.
- The 390x844 public-outcome phone smoke passed for confirmed and pending states, privacy exclusions, one clear copy action, no authenticated bottom navigation and no horizontal overflow.
- Route fallthrough, authenticated mobile tab-rail and notification-button inventory audits passed.

## Remaining proof

- product-owner review of the implemented compact requester and officer-task UIs;
- product-owner review of the privacy-safe outcome UI;
- low-end Android and two-account physical testing;
- production authority setup and connected-institution operations;
- retention/legal review for private certificate evidence;
- deployment and controlled feature-gate activation.
