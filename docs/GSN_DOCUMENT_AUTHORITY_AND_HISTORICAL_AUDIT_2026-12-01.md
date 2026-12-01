# GSN Document Authority and Historical Audit

Date: 1 December 2026
Status: Current documentation-governance audit
Scope: Product definition, TrustSlip/TrustPassport boundaries, external-positioning precedence, white-paper reuse and historical wording

## Unabated truth

The repository did not have one reliable documentation chain before this audit.

- The tracked tree contained 233 Markdown documents.
- The owner's working checkout also contained 78 untracked Markdown documents.
- Nineteen documents named by the root `README.md` as required reading were not tracked.
- The two documents that most clearly established TrustSlip-first and trusted-commerce positioning were among the untracked files.
- The Mentor used the newest runtime registry, but that registry had copied an incomplete general-mission paragraph for `What is GSN?`.
- Several older audits still contained broad phrases such as `full trust story` without an immediate current-authority warning.

It would have been unsafe to commit all 78 untracked documents blindly. Some are customer-discovery records, email drafts, operational trackers or superseded working notes. This reconciliation promotes the current source packet and every document that the repository already tells contributors to read, while leaving unrelated local records for a separate privacy and retention review.

## Current definition

> GSN means Global Support Network. It is trusted-community commerce and community trust infrastructure. Its flagship product is TrustSlip, a bounded, purpose-specific presentation of selected legitimate evidence for one defined purpose or recipient. TrustPassport is the fuller controlled evidence record and is not public by default.

This definition does not mean that GSN creates trust, proves character, assigns worth, predicts creditworthiness or guarantees opportunity. People and communities create evidence through real activity. GSN helps organise and present selected evidence with its source, status, context and limitations; the authorised recipient still decides.

## Authority order

Use the following order when documents appear to compete:

1. `GSN_CURRENT_SOURCE_INDEX_2026-11-17.md` — source-selection controller.
2. `GSN_CANONICAL_PRODUCT_LANGUAGE_2026-09-13.md` — spellings and product hierarchy.
3. `GSN_TRUSTSLIP_FIRST_POSITIONING_PROTOCOL_2026-09-21.md` and `GSN_TRUSTED_COMMUNITY_COMMERCE_POSITIONING_PROTOCOL_2026-09-28.md` — external positioning.
4. `GSN_FOUNDERS_INSIGHT_AND_EVIDENCE_BANK_2026-11-17.md` — dated founder theory and provenance.
5. `GSN_TRUSTSLIP_CURRENT_RESEARCH_AND_INNOVATION_VOUCHER_POSITION_2026-11-17.md` plus its Gary-specific addenda — bounded research and external-project wording.
6. `GSN_PHILOSOPHY_AND_DECISION_REGISTER_CURRENT.md` — current decision status and reasoning, subject to its stated non-constitutional status.
7. `CANONICAL_SYSTEM_SKELETON_2026-04-19.md` — route and architecture authority, using the current product definitions above.
8. Dated audits, playbooks, white papers, emails and workshop records — historical evidence and provenance unless a current authority explicitly adopts their wording.

## Reconciliation completed

- Promoted nine current product-definition and November research documents into source control.
- Promoted the seventeen additional Markdown documents already named as required reading by the root `README.md`.
- Reviewed promoted files for credentials and direct contact data; no credentials were found, and one unnecessary external enquiry reference was redacted wherever it appeared across six historical files.
- Updated the root README and project protocol to point to the current source index.
- Reconciled canonical product language, system architecture and the philosophy register.
- Updated white-paper packet guidance so July and September papers are not sent alone as the current proposition.
- Added authority notices to five older high-risk audit/playbook records while preserving their dated observations.
- Preserved the archive as historical evidence instead of rewriting it.
- Aligned the Mentor registry and runtime answer with the same hierarchy.

## Historical wording rule

Historical documents may preserve original wording inside dated evidence. They must not be treated as current authority merely because they are detailed or persuasive.

These phrases require a current qualification:

- `full trust story` or `full accumulated trust story`;
- `who has this person been over time`;
- `GSN watches one person`;
- `verified value` where the verification scope is not stated;
- `trust score`, `credit score` or `credit decision` as a GSN determination;
- any compulsory activity-to-evidence-to-opportunity ladder;
- guaranteed jobs, sales, finance, support, approval or impact.

Use `fuller controlled evidence record` for TrustPassport and `bounded, purpose-specific evidence presentation` for TrustSlip.

## Audit method and limits

This was an automated inventory of every tracked Markdown file plus a targeted manual review of the controlling definitions, source indexes, architecture, philosophy register, white-paper guidance and files containing high-risk phrases. It was not a line-by-line legal, privacy or factual review of every paragraph in all 311 tracked-plus-local Markdown files.

The owner's original checkout still contains 52 unrelated untracked Markdown records after the 26 authority/README-required files selected here. They remain outside this commit. They require a separate privacy, retention, duplication and current-status review before source-control promotion.

Binary DOCX/PDF records were not rewritten. Final external artifacts should retain their integrity hashes and be reviewed through the current source index before reuse.

## Enforcement

Run:

```powershell
cd frontend
npm run audit:document-authority
```

The audit checks that required authority files exist, the current definition is present, README and white-paper pointers are intact, and named historical documents retain their authority warning.
