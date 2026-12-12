# GSN New Haven, Enugu Pilot Merchant Collection Instrument

Date: 2026-12-12
Status: field-collection template only; not publication approval
Scope: genuine merchant consent, availability and coverage evidence for the
proposed Beans pilot

This instrument collects evidence. It does not create a merchant record,
approve a taxonomy release, publish a capability, guarantee fulfilment or
replace the existing authority and publication safeguards.

## Collection controls

- Use only the approved field team's secure collection system and its access
  controls. Do not send completed forms, passwords, payment credentials or
  unnecessary identity documents through chat, email, source control or an
  unprotected spreadsheet.
- Do not collect an exact public residential location. Record only the
  area-level New Haven, Enugu coverage needed by the existing matching
  architecture.
- The field worker must stop and mark the record incomplete if consent is
  refused, unclear, coerced or given by someone without authority to represent
  the merchant.
- A field worker cannot publish or alter taxonomy status. The record remains
  evidence for the appointed steward and independent reviewer.

## 1. Intake and consent

| Field | Response | Required check |
|---|---|---|
| Collection ID |  | Unique secure record ID |
| Field worker |  | Named team member |
| Date/time and channel |  | Record local time and approved channel |
| Merchant/trading name |  | Genuine merchant-provided name |
| Existing shop ID, if already issued |  | Do not invent an ID |
| Secure follow-up route |  | Approved contact route; no credentials |
| Representative's authority |  | Self-declared basis to consent |
| Understands GSN is not a food-safety certifier | Yes / No | Must be Yes |
| Understands GSN does not guarantee price, stock or fulfilment | Yes / No | Must be Yes |
| Understands GSN is not a delivery service, endorsement or payment custodian | Yes / No | Must be Yes |
| Consents to accurate capability/coverage publication and later withdrawal | Yes / No / Unclear | Must be Yes |
| Consent notes and limitations |  | Record verbatim material limits |

Consent is valid only when the required checks are Yes and the representative
understands that publication is governed, truthful and withdrawable.

## 2. Proposed Beans mapping

| Field | Response | Boundary |
|---|---|---|
| Merchant's own product description |  | Record the merchant's words |
| Proposed concept | `Beans` | Candidate only until approved |
| Merchant confirms the mapping is accurate | Yes / No / Unclear | Must be Yes for review |
| Merchant understands the mapping does not assert grade, origin, certification, quality, price, stock or safety | Yes / No / Unclear | Must be Yes |
| Merchant-supplied synonyms |  | Do not promote without independent language review |
| Evidence reference |  | Link to the secure collection record |

Do not infer a synonym, qualification, origin, food-safety claim or product
quality from a shop name, photograph, fixture, test record or field worker
assumption.

## 3. Current availability and fulfilment

| Field | Response | Required evidence |
|---|---|---|
| Availability at check | Available / Temporarily unavailable / Unknown | Do not convert Unknown to Available |
| Checked date/time |  | Must be current for the proposed publication window |
| Evidence type and secure reference |  | Merchant statement or approved verification record |
| Contact/fulfilment route the merchant can actually handle |  | Record truthful route only |
| Expected response or fulfilment timing |  | Merchant-provided estimate, if any |
| Price/quantity | Not collected by this instrument unless separately approved | No invented commercial facts |
| Availability limitations |  | Include stock, hours, area or seasonal limits |

Availability is a time-stamped statement, not a guarantee. If it is
Temporarily unavailable or Unknown, do not publish it as an available product.

## 4. New Haven, Enugu coverage

| Field | Response | Required check |
|---|---|---|
| Merchant's coverage statement |  | Capture the merchant's wording |
| Confirmed area | New Haven, Enugu | Must be explicitly confirmed |
| Fulfilment mode | Pickup / Delivery / Service visit / Other approved mode | Record only what is actually offered |
| Coverage boundary or limitation |  | Area-level boundary; no exact residential address |
| Coverage evidence type and secure reference |  | Merchant statement or approved verification |
| Consents to area-level coverage being used for matching | Yes / No / Unclear | Must be Yes |

Do not infer New Haven, Enugu coverage from a telephone prefix, shop name,
test fixture, approximate geolocation, social-media listing or an unrelated
area. Ambiguous or conflicting coverage remains unverified.

## 5. Withdrawal and no-recipient understanding

- [ ] Merchant understands that inaccurate, expired or withdrawn capability or
  coverage must be removed or marked unavailable through the existing governed
  mechanism.
- [ ] Merchant understands that a demand with no authorised recipient remains
  unmatched and continues through protected DemandBox guidance; the system
  must not invent a recipient.
- [ ] Merchant has been told the field team cannot publish, approve taxonomy or
  promise that a demand will be routed to them.
- [ ] Merchant has provided a secure withdrawal/follow-up route.

## 6. Review handoff

The completed evidence package must be handed to the appointed steward and
independent reviewer with these fields, without copying credentials or
unnecessary personal data:

| Handoff field | Required value |
|---|---|
| Taxonomy public ID/version | Approved review value only; otherwise `PENDING` |
| Authority checksum | Produced by the existing authority function; otherwise `PENDING` |
| Taxonomy steward | Named person; otherwise `UNASSIGNED` |
| Independent language/safety reviewer | Named person; otherwise `UNASSIGNED` |
| Consent result | Approved / Rejected / Incomplete |
| Availability result | Verified / Unverified / Expired |
| Coverage result | Verified New Haven, Enugu / Unverified / Conflict |
| Reviewer notes and timestamp | Required for any decision |

Only after taxonomy and merchant evidence are independently approved may the
existing architecture map the capability and coverage records, validate the
authority checksum, and exercise the governed publication mechanism. The
publication call uses `publish_release_v1(public_id, actor_user_id)`; the
second argument is the approved actor's user ID, not the taxonomy version.

## Completion and stop conditions

Collection is complete only when consent, current availability and New Haven,
Enugu coverage each have a genuine evidence reference and independent review
status. Stop and return `INCOMPLETE` on unclear consent, conflicting coverage,
unverified availability, an invented identifier, an unsupported synonym, or
any request to bypass the taxonomy authority or no-recipient safeguard.
