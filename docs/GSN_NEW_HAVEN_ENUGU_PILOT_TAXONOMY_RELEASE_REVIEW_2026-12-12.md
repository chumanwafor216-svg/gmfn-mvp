# Proposed New Haven, Enugu Pilot Taxonomy Release Review

Date: 2026-12-12
Status: `DRAFT_NOT_APPROVED` / not production data
Publication: prohibited until the approval gates below are complete

This is a review artefact for the smallest possible Public Demand pilot
taxonomy. It is deliberately not a seed script, fixture promotion, merchant
record, capability record or publication command.

## Evidence boundary

The repository contains an approved GSN platform capability vocabulary, which
describes broad product capabilities such as Marketplace/Public Shop and
DemandBox. That vocabulary is not a commercial product taxonomy. The repository
does not contain a production-approved Enugu commercial release payload, named
taxonomy steward, named independent safety reviewer, merchant consent,
availability, coverage qualification or publication approval.

The pilot need previously described by the founder is a New Haven, Enugu beans
pilot. The word `beans` below is therefore a proposed commercial concept for
review; it is not copied from a test fixture and it is not approved production
content. No test product, shop, price, stock, qualification or merchant has
been promoted.

## Proposed release envelope

| Field | Proposed value | Approval status |
|---|---|---|
| `public_id` | `GSN-TAX-R-ENUGU-PILOT-001` | Candidate only; uniqueness must be checked by the authority |
| `version_number` | `1` | Proposed; authority must confirm no conflicting release |
| `status` | `draft` | Not publishable |
| `base_locale` | `en` | Required by current service contract |
| `additional_locale` | `en-NG` | Candidate wording requires Nigerian-English review |
| `sensitivity` | `standard` | Candidate classification; not a safety approval |
| `checksum` | `PENDING_APPROVED_CANONICAL_PAYLOAD` | Must be computed by the existing authority function after approval |
| `steward` | `UNASSIGNED` | Founder must name an accountable steward |
| `independent_safety_reviewer` | `UNASSIGNED` | Founder must name an independent reviewer |

## Candidate canonical concept

| Field | Proposed value | Boundary |
|---|---|---|
| `public_id` | `GSN-TAX-C-BEANS` | Candidate identifier only |
| `canonical_label` | `Beans` | Product concept, not a merchant listing |
| `concept_kind` | `product` | Does not assert availability or suitability |
| `sensitivity` | `standard` | Does not certify food safety, grade or origin |
| `description` | Food commodity category. A match does not assert grade, origin, certification, stock, price, delivery, quality or merchant qualification. | Required truthful boundary |
| proposed `en` term | `beans` | Candidate; review required |
| proposed `en-NG` term | `beans` | Candidate Nigerian-English spelling; no dialect-specific synonym invented |
| additional synonyms | none | Add only after a reviewer confirms real local usage and ambiguity risk |

Location is not encoded as a taxonomy concept. New Haven, Enugu belongs in the
existing merchant coverage and publication evidence, where it must be supplied
by a genuine merchant and verified separately.

## Deterministic payload and checksum requirements

The final payload must be canonicalized by the existing
`gsn_taxonomy_authority.canonical_release_document_v1` implementation. The
checksum must be produced by the existing
`gsn_taxonomy_authority.release_checksum_v1` function and checked against the
stored release before any publication. Do not hand-calculate or copy a checksum
from a test fixture. The final review packet must retain:

1. the exact canonical JSON input, including ordering and locale fields;
2. the release public id and version number;
3. the authority-produced checksum;
4. the reviewer/steward decisions and timestamps;
5. the publication and later withdrawal evidence, if publication is approved.

## Genuine merchant prerequisites

No production merchant record is proposed by this file. Before any release is
published, an eligible merchant must independently provide and consent to:

- the real product/service identity and the `Beans` concept mapping;
- current availability and a truthful fulfilment/contact path;
- the actual New Haven, Enugu coverage statement;
- any qualifications, restrictions, safety or handling claims that are
  separately required; and
- authorization for publication through the existing shop/public-discovery
  mechanism.

The existing Public Demand no-recipient safeguard remains mandatory. An
unmatched request must remain truthful and continue through protected DemandBox
handling; the taxonomy must not manufacture an authorised recipient.

## Publication mechanism

The supported production mechanism is the existing database authority boundary:

1. create and validate the draft through the approved taxonomy authority path;
2. run `gsn_taxonomy_authority.validate_release_v1` and compare the authority
   checksum with the review packet;
3. obtain the named steward and independent safety-review decisions;
4. use `gsn_taxonomy_authority.publish_release_v1(public_id, actor_user_id)`
   through the dedicated authority role. The second argument is the approved
   actor's user ID, not `version_number`; the version remains on the release
   row and in the canonical checksum payload;
5. verify the published projection, merchant consent/coverage and Public Demand
   routing; and
6. retain withdrawal evidence and a rollback/withdrawal decision path.

The current production admin publication API is intentionally blocked by its
environment safeguard and must not be enabled or bypassed. Direct ORM status
updates are not an acceptable substitute because the authority triggers require
the governed publication function.

## Decisions required before this can become production data

- confirm that `Beans` is the intended pilot commercial concept rather than
  merely a planning shorthand;
- approve the canonical English and Nigerian-English terms and any additional
  synonyms;
- appoint an accountable taxonomy steward;
- appoint an independent safety reviewer;
- confirm the version/public-id choice after an authority uniqueness check;
- provide a genuine pilot merchant and consented availability/coverage data;
- approve the publication window and acceptance criteria.

Until these decisions and evidence exist, the smallest honest release is zero
published concepts. This document is ready for review but is not ready for
publication.

## Formal review and independent sign-off

Each decision below requires a named person, timestamp and recorded result.
`PENDING` is not approval; any `REJECTED` or `DEFERRED` result stops publication.

| Decision | Required reviewer/owner | Result |
|---|---|---|
| `Beans` is the intended pilot concept | Founder/product owner | `PENDING` |
| `beans` is the canonical English term | Founder/product owner | `PENDING` |
| `beans` is acceptable Nigerian-English canonical wording | Independent language/safety reviewer | `PENDING` |
| `standard` sensitivity is appropriate | Independent safety reviewer | `PENDING` |
| Accountable taxonomy steward is appointed | Founder | `PENDING` |
| Draft satisfies the authority contract and checksum inputs | Authority operator | `PENDING` |
| Genuine merchant consent, availability and New Haven coverage are verified | Enugu field team plus independent reviewer | `PENDING` |

The publication actor must be recorded by user ID and matched to the approved
authority evidence before calling `publish_release_v1`.
