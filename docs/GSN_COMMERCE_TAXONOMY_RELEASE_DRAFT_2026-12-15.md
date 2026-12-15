# GSN Commerce Taxonomy Release Draft — 2026-12-15

**Status:** Review-only draft. No database rows, production mappings, publication, or feature activation were performed by this candidate.

## Purpose and boundary

This draft prepares the first bounded commerce taxonomy release required by the Products & Services work. It reuses the existing governed commerce taxonomy and keeps product, service, and hybrid concepts distinct. Occupations, member skills, and broader economic intelligence remain tracked under `GSN-EIP-OEI-01`; they are not populated by this draft.

The public Shop correction is safe when taxonomy data is absent: an unclassified listing remains visible only under the existing publication rules, uses a quote-style action rather than an unsafe purchase action, and does not receive an invented category, price, currency, capability, or availability claim.

## Evidence-backed starting set

The candidates below are drawn from repository fixtures and existing DemandBox vocabulary. They are not approved concepts and must not be treated as merchant claims.

| Candidate canonical concept | Kind | Observed source terminology | Candidate aliases | Required review |
| --- | --- | --- | --- | --- |
| Rice | product | `Fresh Rice`, `Bag of rice`, `food`, `groceries` | `Fresh rice`, `Rice bag` | Confirm product scope and whether the initial release should cover rice only or a wider food family. |
| Mobile phone repair | service | `Mobile phone repair`, `Phone repairs`, `Repairs`, `repair` | `Phone repairs`, `Mobile phone repairs`, `Tablet repair` only if steward-approved | Confirm that tablet repair is a separate concept or an approved broader device-repair alias. |
| Home appliance repair | service | `Refrigerator repair`, `Fridge Repair`, `Fridge maintenance`, `Home appliance repair`, `repairs` | `Refrigeration repair`, `Repairs refrigerators` | Confirm appliance scope and any safety/credential notice before publication. |
| Plumbing repair | service | `plumbing`, `plumber`, `home repair`, `Pipe repair`, `repairs` | `Plumbing`, `Pipe and tap repairs` | Confirm whether plumbing is a separate service concept and whether regulated work needs a credential notice. |
| Tailoring | service | `tailoring` | None proposed without an observed merchant term | Merchant/steward review required before inclusion. |

`medical`, `buying`, `school bags`, `property`, `event`, and other DemandBox labels are retained as observed demand vocabulary only. They are not converted into Shop concepts by this draft because the available evidence does not establish an approved commerce definition, merchant mapping, or safe description.

## Language coverage

- Release baseline: English (`en`) and Nigerian English (`en-NG`), as required by the existing service.
- Igbo (`ig`) may be added only when a named steward and independent reviewer approve the wording; no automatic translation is proposed.
- A term is an alias only when its meaning is reviewed for the relevant concept and locale. Similar-looking labels must not be merged solely because they share a word such as `repair`.
- Regional and merchant wording can be preserved as reviewed aliases without changing the canonical concept.

## Existing governed workflow

1. A platform administrator creates a draft release with a version, baseline languages, named steward, backup steward, and independent safety reviewer.
2. The administrator adds immutable concept versions with kind (`product`, `service`, or `hybrid`), description, sensitivity, lifecycle status, and optional parent.
3. Reviewed canonical terms and aliases are added for each locale. PII, contact details, and uncontrolled promotional text remain prohibited.
4. Merchant owners map an existing Shop listing or capability to a reviewed concept and confirm the listing's actual title, description, product/service kind, price, currency, availability, and coverage. A mapping does not manufacture any of those facts.
5. Taxonomy proposals are reviewed through the existing proposal decision path. A duplicate, unsafe, or unsupported proposal is rejected or linked to the correct concept.
6. The steward and independent reviewer verify definitions, aliases, language, sensitivity, and merchant evidence. Only an authorised administrator may publish the release.
7. Published versions are immutable. Renames, merges, retirements, and reparenting use governed redirects or a later release; historical mappings are not rewritten silently.

The existing service blocks publication unless the publication flag and an explicit approved non-production environment are present. Production publication remains disabled for this work. No bypass, direct SQL seed, or parallel taxonomy engine is permitted.

## Merchant confirmation and stewardship

For each proposed mapping, the merchant must confirm:

- the listing really represents the selected concept;
- the listing kind is product, service, or hybrid;
- the title and description are accurate;
- the price and currency are confirmed or deliberately left as quote/request pricing;
- availability and coverage are current; and
- any capability, qualification, or safety claim is supported rather than inferred.

The taxonomy steward owns canonical definitions and aliases. The independent reviewer checks ambiguity, safety, language, and classification quality. Merchant confirmation does not replace stewardship, and stewardship does not verify a merchant's qualifications.

## Founder review decisions

1. Approve or narrow the bounded initial concept set, especially whether rice, plumbing, and tailoring belong in the first release.
2. Nominate the steward, backup steward, and independent safety reviewer required by the existing API.
3. Confirm which observed aliases are genuine local terminology and which must remain unmapped.
4. Confirm that no taxonomy rows or Shop mappings are published until these decisions are recorded.

## Acceptance evidence before publication

- Every published concept has reviewed `en` and `en-NG` terms and a clear kind.
- Every mapped listing has merchant confirmation and retains its original title, description, price, currency, and availability.
- Unclassified or unconfirmed listings remain protected by the quote/no-buy safeguard.
- Public discovery, external social publication, automatic retention, and occupational notifications remain unchanged and disabled where currently restricted.
- A release checksum, steward decision record, affected listing sample, and rollback/withdrawal plan are retained before publication.

