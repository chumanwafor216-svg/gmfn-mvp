# GSN Taxonomy Repair Reconciliation Readiness

Date: 2026-11-23
Accepted repair baseline: `5cd08d5109e6fe5a47416a198dd5305f51ecf30a`
Branch: `codex/taxonomy-repair-readiness-20261122`
Cloud execution: **NO-GO**

## Repository-native implementation

The standalone ZIP was not imported. The retained package is the repository-native implementation that descends from the accepted repair baseline and pins the reviewed repair migration to SHA-256 `669aaff57fc8246023d71c13fa4de690c739538331b180d11aa56788c96c0560`.

The package contains:

- a manual-only protected GitHub workflow;
- a fail-closed Render rehearsal controller;
- an exact-commit clone runner;
- a transaction-read-only clone verifier;
- the complete taxonomy authority inventory contract;
- business-record fingerprints before and after repair;
- application-startup safeguards with taxonomy features disabled;
- mocked Render orchestration tests and a disposable PostgreSQL authority proof.

No GSN product route, frozen user experience, production configuration or historical migration was changed.

## Current documented Render contracts

The controller uses only fields present in Render's current public documentation:

| Operation | Documented request or response fields used |
|---|---|
| Create environment | `name`, `projectId`, `protectedStatus`, `networkIsolationEnabled`, `ipAllowList`; response `id` |
| Trigger PITR | `restoreName`, `restoreTime`, `environmentId`, empty `datadogApiKey`, empty `datadogSite`; response `id` |
| Restrict and inspect clone | `ipAllowList`, `id`, `environmentId`, `region`, `status`, `databaseName` |
| Retrieve clone connection | `internalConnectionString` only |
| Create worker | `type`, `name`, `ownerId`, `repo`, `branch`, `rootDir`, `autoDeployTrigger`, `environmentId`, `envVars`, `serviceDetails` |
| Exact-commit deploy | `commitId`, `clearCache`; response deploy and commit identity |
| One-off job | `startCommand`, documented `plan-srv-006` minimum plan ID |

The package does not depend on undocumented `sourcePostgresId` or `internalHost` fields. Clone identity is established from the documented clone resource ID, isolated environment ID, region, closed allowlist, database name and the hostname parsed from the documented internal connection string. The runner then independently verifies the database name, Alembic revision, exact candidate SHA and the non-production hostname fingerprint before any role or migration operation.

## Protected workflow registration

The workflow is inert and manual-only, but GitHub normally requires a `workflow_dispatch` workflow to exist on the default branch before the Actions UI or API can dispatch it.

Registration therefore needs a separate founder-approved operation:

1. review and merge only `.github/workflows/taxonomy-clone-rehearsal.yml` and its exact package commit onto the default branch, or extend an already registered protected recovery orchestrator with the same gates;
2. create the GitHub environment `taxonomy-clone-rehearsal-approval`;
3. require named reviewers and prevent self-approval where the repository plan supports it;
4. add only the protected workflow secrets documented in the package;
5. keep every automatic trigger absent;
6. dispatch only an exact founder-approved SHA from the dedicated branch.

None of these registration steps was performed.

## Least-privilege Render permission matrix

The proposed scoped API key belongs to one workspace only. Its creator must also hold an Admin workspace role because protected-environment creation, secret access and destructive cleanup are Admin operations.

| Render resource permission | Level | Required use | Explicitly not required |
|---|---|---|---|
| Projects | Read & write | Create/read/delete the isolated protected environment and enable cross-environment blocking | Modify production project resources |
| Postgres | Read & write | Trigger PITR, inspect clones, close clone allowlists and delete clones | Update source database configuration or credentials |
| Postgres credentials | Read | Retrieve each clone's internal connection string after isolation checks | Create/delete production database credentials |
| Services | Read & write | Create/read/delete two temporary workers and their clone-only environment values | Modify production services or environment variables |
| Deploys | Read + run | Deploy and verify the exact reviewed commit on temporary workers | Deploy or roll back production services |
| One-off jobs | Services read & write | Create and inspect the two temporary jobs | Operate jobs on existing production services |
| Monitoring | Read, optional | Inspect temporary worker/job logs for redacted evidence | Read unrelated production logs |
| Workspaces, Blueprints, environment groups, Key Value, domains | None | Not used | All mutations |

Render states that a scoped key cannot exceed its member's workspace role. The rehearsal key should be created immediately before the run and revoked immediately after cleanup and audit review.

## Source plan and cost exposure

The repository declares production PostgreSQL as legacy `basic-1gb`, which Render maps to `0.5c-1g` at **USD 19/month**. The controller creates two same-or-higher-plan PITR clones because Render does not allow a recovery on a lower plan. It also creates two `starter` workers at **USD 7/month** and two `plan-srv-006` one-off jobs at the same minimum compute rate while each job runs. Render prorates compute and storage by the second.

Using a 730-hour billing month and assuming the live source still matches `basic-1gb`:

- three-hour controller window, with both clones, both workers and both jobs charged for the entire window: about **USD 0.27 compute**;
- one full day of the same six compute instances after a cleanup incident: about **USD 2.17 compute**;
- thirty days without cleanup: about **USD 66 compute**, plus clone storage above the included allowance and any workspace, pipeline or bandwidth charges.

PostgreSQL storage is USD 0.30/GB/month. The production clone storage allocation was not queried, so the exact storage component is unknown. Environment isolation requires a Pro-or-higher workspace; if the active workspace is not already eligible, the rehearsal is blocked rather than authorised to upgrade it.

The unabated truth is that `TAXONOMY_REHEARSAL_MAX_USD` is an approval assertion, not a Render-enforced billing cap. If database or worker cleanup fails and nobody deletes the resources, the potential charge has **no finite maximum**. A genuine maximum exists only after an administrator confirms the actual source plan and storage, accepts a hard manual cleanup deadline and owns deletion escalation. The runner plan is now fail-closed to `starter`/`0.5c-512mb` so it cannot silently increase worker or job compute.

## Evidence retained

- Accepted repair preparation: `docs/GSN_COMMERCE_TAXONOMY_REPAIR_PREPARATION_2026-11-22.md`
- Rehearsal package and controls: `docs/GSN_TAXONOMY_CLONE_REHEARSAL_PACKAGE_2026-11-22.md`
- Corrective migration: `gmfn_backend/alembic/versions/20261122_repair_commerce_taxonomy_installation.py`
- PostgreSQL proof: `gmfn_backend/tests/test_commerce_taxonomy_repair_postgresql.py`
- Safety and orchestration tests: `gmfn_backend/tests/test_taxonomy_clone_rehearsal_safety.py`
- Verifier failure tests: `gmfn_backend/tests/test_taxonomy_clone_verifier_failures.py`
- Authority inventory: `gmfn_backend/tools/taxonomy_clone_schema_contract.py`
- Read-only verifier: `gmfn_backend/tools/taxonomy_clone_verifier.py`
- Fail-closed runner and controller: `gmfn_backend/tools/taxonomy_clone_runner.py`, `gmfn_backend/tools/render_taxonomy_clone_rehearsal.py`

The repaired contract remains ten taxonomy/capability tables, 89 indexes, 34 explicitly named check/unique constraints, four restricted authority roles, three public guards, eight authority functions and five authority triggers. The PostgreSQL proof checks existing business records and the read-only verifier compares deterministic fingerprints before and after repair.

## Outstanding blockers and owners

| Blocker | Owner |
|---|---|
| Confirm active Render workspace is Pro or higher and source database is still `basic-1gb`, including actual storage | Render workspace administrator |
| Approve a finite rehearsal ceiling and mandatory cleanup/escalation deadline | Founder and finance owner |
| Register the inert manual workflow on the default branch or an existing protected orchestrator | Founder and GitHub repository administrator |
| Configure protected GitHub environment reviewers and secrets | GitHub repository administrator and credential custodian |
| Create a single-workspace scoped Render key with the permission matrix above | Render workspace administrator |
| Name the rehearsal operator, cleanup owner and incident/recovery approver | Founder |
| Authorise the temporary Render environment, two PITR clones, two workers and two jobs | Founder |
| Prove the documented payloads are accepted by the actual account and production-derived records remain unchanged | Future authorised cloud rehearsal |

## Final readiness checklist

- [x] Repository-native implementation retained; ZIP rejected.
- [x] Repair migration digest and baseline lineage pinned.
- [x] Read-only verifier, authority inventory, business fingerprints and startup safeguards retained.
- [x] Production host, wrong environment, wrong revision, partial schema, ownership drift and fingerprint drift fail closed locally.
- [x] Render payload fields reconciled against current public contracts.
- [x] Minimum runner compute locked.
- [x] Local candidate prepared and focused tests passed: 13 safety tests plus one disposable PostgreSQL proof, zero skips.
- [ ] Candidate pushed to the dedicated non-production branch.
- [ ] Manual workflow separately registered and protected on GitHub.
- [ ] Actual workspace plan, source plan and source storage confirmed.
- [ ] Spending ceiling, cleanup deadline and responsible operators approved.
- [ ] Least-privilege scoped Render key provisioned and later revoked.
- [ ] Founder separately authorises temporary cloud resources and rehearsal execution.
- [ ] Production-derived clone rehearsal passes with zero PostgreSQL skips.

## Recommendation

**NO-GO for cloud rehearsal and NO-GO for production repair.**

The local package is suitable for founder and administrator review. Local test success proves only the package's local safety logic and disposable PostgreSQL behavior. It does not prove Render account compatibility, production-derived record integrity, successful PITR recovery or production repair safety.
