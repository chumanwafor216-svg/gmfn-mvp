# GSN Taxonomy Clone Rehearsal Package

Date: 2026-11-22
Accepted repair baseline: `5cd08d5109e6fe5a47416a198dd5305f51ecf30a`
Rehearsal-package commit: **the local commit containing this document; exact SHA is reported in the founder handoff and is not pushed**
Cloud execution status: **PROHIBITED pending separate founder approval**

## Purpose

This package prepares one manual, fail-closed rehearsal of the reviewed forward-only taxonomy repair against two temporary, production-derived Render PostgreSQL clones:

1. A repair clone used for identity checks, restricted-role bootstrap, the exact repair migration, read-only verification and application startup.
2. A separate recovery clone used to demonstrate PITR recovery and verify the unchanged pre-repair state without relying on the defective historical Alembic downgrade.

It does not change the repair design, production database, production service, production credentials or live feature flags.

## Security model

- The GitHub workflow has only `workflow_dispatch`; it has no push, pull-request or schedule trigger.
- The job targets the GitHub environment `taxonomy-clone-rehearsal-approval`. Required reviewers must be configured in GitHub before any cloud run.
- The controller creates a protected Render environment with cross-environment network isolation enabled.
- The PITR request explicitly places each clone in that isolated environment.
- Each clone's external IP allowlist is cleared and verified before its connection information is requested.
- Only the clone's internal connection string is supplied to the temporary worker.
- The production connection string is never retrieved or supplied.
- The production hostname is represented only by a SHA-256 fingerprint. The runner rejects a matching host.
- Clone ID, isolated environment ID, internal hostname, database name, starting revision and exact rehearsal-package Git SHA must all agree.
- The package commit must descend from accepted repair baseline `5cd08d5109e6fe5a47416a198dd5305f51ecf30a`, and the approved repair migration must retain SHA-256 `669aaff57fc8246023d71c13fa4de690c739538331b180d11aa56788c96c0560`. This allows the new verifier to run without pretending it existed in the older baseline commit.
- `DATABASE_URL` and `MIGRATION_DATABASE_URL` inherited from an application service are rejected.
- Taxonomy-dependent feature flags must remain disabled.
- The read-only verifier uses a database transaction with `transaction_read_only=on` and rolls it back.
- Temporary services, clones and the isolated environment are deleted in reverse order. Incomplete cleanup is a failed rehearsal, not a warning.

Current Render documentation confirms that same-region background workers can initiate private-network connections, environments can block cross-environment private traffic, PITR can target an `environmentId`, and PostgreSQL external access can be disabled with an empty IP allowlist:

- https://render.com/docs/private-network
- https://render.com/docs/projects#blocking-cross-environment-traffic
- https://api-docs.render.com/reference/recover-postgres
- https://api-docs.render.com/reference/update-postgres

## Cloud resources a rehearsal would create

| Resource | Quantity | Lifetime | Purpose |
|---|---:|---|---|
| Protected isolated Render environment | 1 | Rehearsal only | Network and administrative boundary |
| Production-derived PostgreSQL PITR clone | 2 | Rehearsal only | Repair proof and separate recovery proof |
| Background worker | 2 | Rehearsal only | One clone-specific runner per clone |
| One-off job | 2 | Minutes | Repair verification and recovery verification |

The repository declares the source database as legacy `basic-1gb`, currently mapped by Render to `0.5c-1g` at USD 19/month. The API states that a recovered database cannot use a lower-tier plan than the source. The controller also uses two minimum `starter` workers and two minimum `plan-srv-006` jobs, each currently equivalent to USD 7/month while active. Before execution, the operator must confirm the live source plan and storage and calculate a conservative maximum from two clone lifetimes, two worker lifetimes and two one-off jobs. Both `REHEARSAL_ESTIMATED_MAX_USD` and a separately protected `TAXONOMY_REHEARSAL_MAX_USD` secret are mandatory; execution fails if the estimate exceeds the approved ceiling.

The ceiling is not a provider-enforced spending cap. If cleanup fails and nobody deletes the leaked resources, billing can continue without a finite maximum. The rehearsal therefore remains blocked until a Render administrator confirms the live plan/storage and accepts a hard cleanup deadline and escalation duty. The controller now rejects any runner compute plan above `starter`/`0.5c-512mb`.

## Minimum Render permissions

The scoped Render API token must be able to:

- create, read and delete an environment in the selected project;
- trigger production PostgreSQL PITR without changing the source database;
- read, update, retrieve connection information for and delete only the newly created clones;
- create, read, deploy and delete temporary background workers;
- create and read one-off jobs;
- read exact deploy status and commit identity.

Workspace/project visibility and resource creation permissions are also required. Protected-environment destructive operations require a Render workspace administrator. No permission to update the production service, production environment variables or production database configuration is needed or should be granted for this task.

## Credential custody

1. Store `RENDER_API_KEY`, workspace ID, production PostgreSQL resource ID, production-host fingerprint and the spending ceiling as secrets on the protected GitHub environment.
2. Never store the production database URL in GitHub for this workflow.
3. Retrieve clone connection information only after the clone allowlist and environment identity checks pass.
4. Put clone-specific credentials only on the corresponding temporary worker.
5. Do not link existing environment groups to the worker.
6. Delete the worker before deleting its clone.
7. Delete both clones and then the isolated environment.
8. Revoke/rotate the Render token after the rehearsal if a single-use token is operationally available; otherwise review the token's audit log and retain the minimum scope.

## Proposed execution sequence

No command in this section is authorised yet.

1. Configure required reviewers for `taxonomy-clone-rehearsal-approval`.
2. Create and founder-approve an exact rehearsal-package commit on the dedicated non-production branch. It must descend from the accepted repair baseline and preserve the pinned repair-migration digest.
3. Confirm PITR availability and choose an approved UTC restore timestamp.
4. Calculate and approve the maximum rehearsal cost.
5. Manually dispatch `.github/workflows/taxonomy-clone-rehearsal.yml`.
6. Approve the protected GitHub environment only after checking the SHA, branch, project, restore time, region and cost.
7. The controller creates the environment, repair clone and runner, deploys the exact commit, runs the repair job, creates a separate recovery clone and runner, and runs the pre-repair verification job.
8. The controller removes all temporary resources even after a failed step. Treat cleanup failure as an incident requiring immediate Render administrator action.

Runner commands used by the one-off jobs:

```bash
cd gmfn_backend
python -m tools.taxonomy_clone_job --mode repair --output /tmp/taxonomy-repair.json
python -m tools.taxonomy_clone_job --mode verify-before --output /tmp/taxonomy-verify-before.json
```

Local verification commands:

```powershell
Set-Location gmfn_backend
python -m pytest tests/test_taxonomy_clone_rehearsal_safety.py tests/test_taxonomy_clone_verifier_failures.py -q
powershell -ExecutionPolicy Bypass -File tools/run_taxonomy_repair_proof.ps1
```

## Sample redacted output

```json
{
  "application_startup": "passed",
  "before_revision": "20261121_spotlight_slice4a_completion",
  "after_revision": "20261122_taxonomy_repair",
  "business_records_unchanged": true,
  "business_table_count": 146,
  "candidate_sha": "[future-founder-approved-package-sha]",
  "clone_id": "dpg-[redacted-clone-id]",
  "environment_id": "evm-[redacted-environment-id]",
  "status": "passed",
  "taxonomy_inventory": {
    "constraints": {"count": 51, "sha256": "[digest]"},
    "functions": {"count": 11, "sha256": "[digest]"},
    "indexes": {"count": 89, "sha256": "[digest]"},
    "triggers": {"count": 8, "sha256": "[digest]"}
  }
}
```

The counts above are illustrative except for the already verified 89-index repair contract. The cloud rehearsal must report actual counts; it must not force values to match this example.

## Remaining Render-specific limitations

- The controller's API payloads are locally tested against mocked current API responses, not accepted by Render in this task.
- The repository source plan is `basic-1gb` (currently USD 19/month), but the live account plan and storage were not queried because cloud access was prohibited.
- GitHub environment approval is effective only after repository administrators configure required reviewers.
- The minimum practical scoped-token permissions must be confirmed in the Render Dashboard/API token UI because endpoint access and conditional workspace permissions are account-specific.
- The temporary worker environment stores a clone credential for its lifetime. Render accepts service environment variables for this purpose, but a future live rehearsal must confirm the workspace's secret-audit and deletion behavior.
- The one-off job status endpoint proves completion; the redacted runner output remains in Render logs. Log retention and authorised reviewer access must be confirmed before execution.

- The manual workflow cannot be dispatched safely from the accepted baseline commit because that commit predates the verifier and controller. A new founder-approved package commit is therefore a genuine prerequisite, not an optional repackaging step.
- GitHub normally requires a `workflow_dispatch` workflow file to exist on the default branch before it can be dispatched. Because merge is prohibited in this task, the workflow is intentionally not runnable in GitHub yet. A separately approved registration path (reviewed merge of the inert manual workflow, or extension of an already registered protected orchestrator) is required.
- Render's current public API documentation was reconciled against the prepared environment, PITR, clone restriction, connection-info, service, deploy and one-off-job payloads. Account acceptance remains unproved until a separately authorised rehearsal.

## GO/NO-GO

Current cloud-execution decision: **NO-GO**.

GO requires all of the following:

- separate founder authorisation to create temporary Render resources;
- a new rehearsal-package commit reviewed by the founder, descending from the accepted repair baseline, and pushed to the dedicated non-production branch;
- protected GitHub environment with required reviewers;
- an approved way to register the manual workflow on the default branch or invoke it through an existing protected orchestrator;
- least-privilege Render token tested for the listed endpoints;
- confirmed PITR availability and approved restore timestamp;
- calculated, approved spending ceiling;
- named credential custodian and cleanup owner;
- confirmation that the current Render API accepts the prepared service payload;
- incident response for incomplete cleanup.

No production repair, role change, credential change, feature activation, merge or deployment is included.
