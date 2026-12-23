# GSN Commercial Intelligence Acceptance

Status: candidate verification package. No production taxonomy rows, feature-switch activation, push, promotion or deployment is included.

## Candidate boundary

- Candidate branch: `codex/member-capability-candidate-20261223`
- Candidate base: `cc3d2f18`
- Existing architecture reused: commerce taxonomy service, member commerce profile service, DemandBox capability resolver, protected-trade outcome service and Command Centre read model.
- No second taxonomy, supplier directory, matching engine, messaging system or Command Centre was added.
- The original mixed worktree at `C:\Users\chukwuma pc\gmfn_mvp` was not modified.

## Taxonomy proposal

Source: `docs/taxonomy/GSN_COMMERCE_TAXONOMY_SEED_PROPOSAL_V1.json`.

This is a deterministic review proposal, not an approved production seed. The repository history contains a review-only taxonomy draft but no previously approved seed or alias package.

| Record | Count |
|---|---:|
| Releases | 1 |
| Concepts | 7 |
| Concept versions | 7 |
| Terms | 30 |
| Redirects | 0 |
| Shop capability mappings | 0 |
| Product capability mappings | 0 |

The proposal covers products, occupations, services, teaching subjects and business inputs through explicit package domains while reusing the existing schema kinds (`product`, `service`, `hybrid`). Every term is English or Nigerian English, stable concept IDs are used, and inserted terms remain `draft`.

Required review before production:

1. Approve or reject each concept and alias.
2. Name the real taxonomy steward, backup steward and independent safety reviewer.
3. Validate the reviewed package in staging, then publish through the existing governed authority path.
4. Do not enable `GSN_COMMERCE_TAXONOMY_OWNER_API_ENABLED`, `GSN_COMMERCE_TAXONOMY_ADMIN_API_ENABLED` or `GSN_COMMERCE_TAXONOMY_PUBLICATION_ENABLED` until that review is complete.

## Implemented connections

- Member profiles support multiple activities, availability, coverage and recurring needs without requiring a shop.
- Explicit recurring supplier search now reuses the capability matching logic and returns private, deduplicated supplier options without creating a public DemandBox request.
- Capability opportunity notifications require the member preference `demand_opportunity_alerts_enabled`; unavailable, quiet, opted-out and wrong-area providers are excluded.
- A member capability and the same shop capability resolve to one recipient, not two alerts.
- Command Centre output now distinguishes matched requests, received replies, Helpful replies, fulfilled requests and protected-trade evidenced transactions.
- A fulfilled request without protected-trade evidence is reported as `fulfilled_not_evidenced`; it is not reported as a completed sale.

## Isolated PostgreSQL evidence

- Full Alembic upgrade reached `20261223_member_commerce_profile` as non-superuser `gsn_migrator`.
- The repository taxonomy authority role contract was provisioned only in an isolated local cluster.
- Candidate downgrade to `20261223_unified_private_conversations` and re-upgrade completed.
- Synthetic member, shop, product and protected-trade rows survived the downgrade/re-upgrade.
- `gsn_runtime` has DML and sequence access to the two new member-commerce tables after the candidate migration.
- The isolated cluster is under `C:\tmp\gsn-pg-acceptance-20261223`; it contains no production data.

## Automated acceptance

- Taxonomy seed, taxonomy foundation/API and migration tests: `34 passed` after the candidate-head assertion was corrected.
- Focused member capability, recurring supplier, DemandBox and Command Centre tests: `56 passed`.
- DemandBox voice/reply and notification-fault regression: `6 passed`.
- Seed validator: `valid_review_required_package`, 1 release, 7 concepts, 30 terms.
- Full frontend build and repository preflight were already passing before this acceptance batch; rerun them against the final commit before any release decision.

## Safe phone acceptance

This candidate has no public test deployment and therefore no honest public test link yet. Use a local isolated run only:

- Frontend: `http://127.0.0.1:5173`
- API: `http://127.0.0.1:8000`
- Use two synthetic accounts labelled `buyer.furniture.test` and `maker.furniture.test`; do not use live customer records, real payment details or real WhatsApp numbers.
- Buyer journey: declare a furniture request, inspect the capability match, receive a text or voice reply, select `Helpful` or `Still looking`, and confirm that fulfillment alone does not create a completed-sale metric.
- Supplier journey: declare furniture production, add recurring `Timber`, enable opportunity alerts, explicitly seek suppliers, and confirm private supplier options appear without a public DemandBox post.
- Negative checks: pending member, opted-out member, unavailable member, wrong-area member, duplicate shop/profile capability and protected target request.

Physical screenshots at 360px, 390px, 430px and desktop have not been produced in this candidate run. They require the isolated app to be started and exercised with two ordinary phones; no screenshot should be treated as evidence until that occurs.

## Remaining blockers

1. The taxonomy proposal still needs human review and approval; production remains empty by design.
2. A safe isolated web deployment/link and real two-phone acceptance have not been created.
3. Production feature switches have not been enabled, and no production migration or seed write has been performed.
4. The final candidate commit must still be created after the last test/build pass.
