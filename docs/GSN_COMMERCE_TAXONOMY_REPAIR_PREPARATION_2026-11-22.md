# GSN Commerce-Taxonomy Database Repair Preparation

Date: 2026-11-22
Status: corrective migration privilege preflight completed and rehearsed locally; production execution is not authorised
Branch: `codex/taxonomy-repair-readiness-20261122`
Local baseline before this task: `da4a5e981cc61d8a48a4fcc6d51afd063f34c53d`

## Executive truth

The working diagnosis remains a retroactive migration-graph insertion: the active database advanced to `20261121_spotlight_slice4a_completion` without receiving the earlier commerce-taxonomy foundation and authority objects. A normal `alembic upgrade head` therefore had no reason to revisit those ancestors.

A forward-only, additive corrective migration now descends from the recorded head. It refuses partial or conflicting states, reuses the reviewed foundation and authority migration implementations, pins those files by SHA-256, verifies the complete installation and provides no destructive downgrade.

The code path is proven against a disposable PostgreSQL logical backup and restore. The existing Render recovery workflow proves that a protected production export and PITR clone can be created. The corrective migration has **not** yet been run against a clone containing actual production rows because the protected recovery database has no external access and no separately authorised secure runner connection was available in this task. That remains a genuine production-approval blocker.

## Production identity and observed drift

Read-only investigation identified:

- Render workspace: `GMFN Pilot` (`tea-d7h0p7pj2pic738llhvg`).
- Active PostgreSQL service: `gmfn-postgres` (`dpg-d7h15li8qa3s73crpcr0-a`).
- Application service: `gmfn-api`.
- Active application schema: `public`.
- Recorded Alembic revision: `20261121_spotlight_slice4a_completion`.
- Actual commerce-taxonomy/capability tables: 0 of 10.
- Actual taxonomy authority schema/functions/triggers: absent.
- Required authority roles: absent in the inspected live contract.

No production schema, data, role, environment variable or service was changed during this task.

## Corrective migration

File: `gmfn_backend/alembic/versions/20261122_repair_commerce_taxonomy_installation.py`

Revision contract:

- Revision: `20261122_taxonomy_repair`.
- Parent: `20261121_spotlight_slice4a_completion`.
- PostgreSQL-only repair behavior; non-PostgreSQL migration behavior remains unchanged.
- Reviewed foundation SHA-256: `157437d8caa167efafea4dafa0ab263bd045fd2b541c77a56d28450f791ad388`.
- Reviewed authority SHA-256: `0e17ddf0a7c8ee3b82ad5efbd12ebe744412d580f24175b0e39bc090d908cdf7`.

Fail-closed preconditions:

1. All ten target tables are present and pass full verification, in which case the migration is a verified no-op; or
2. All ten target tables are absent and no conflicting authority schema, public immutable function, taxonomy/capability index, taxonomy authority trigger or table sequence exists.
3. Any subset of target tables causes immediate refusal.
4. The four-role authority contract must exist and be valid.
5. The connection must run as `gsn_migrator`.
6. `gsn_migrator` must hold `CONNECT`, `CREATE` and `TEMPORARY` on the target database.
7. `gsn_migrator` must hold `USAGE` and `CREATE`, with grant option, on `public`.
8. `gsn_taxonomy_owner` must hold `USAGE` and `CREATE` on `public` and be able to create the authority schema.
9. `gsn_runtime` and `gsn_taxonomy_authority` must hold `USAGE` on `public`.
10. `gsn_migrator` must hold `REFERENCES` on `users`, `marketplace_shops` and `marketplace_products`.
11. Historical migration file identity and byte content must match the reviewed revision and pinned SHA-256.

The migration does not rewrite or stamp historical revisions. It calls the existing reviewed `upgrade()` definitions only after all preconditions pass.

## Expected object inventory

Tables, all owned by `gsn_taxonomy_owner` after repair:

1. `commerce_taxonomy_releases`
2. `commerce_taxonomy_concepts`
3. `commerce_taxonomy_concept_versions`
4. `commerce_taxonomy_terms`
5. `commerce_taxonomy_redirects`
6. `commerce_taxonomy_proposals`
7. `marketplace_shop_capabilities`
8. `marketplace_shop_capability_availability`
9. `marketplace_shop_capability_coverage`
10. `marketplace_product_capabilities`

Verified aggregate inventory:

| Object | Before drift clone | After repair |
|---|---:|---:|
| Target tables | 0 | 10 |
| Indexes on target tables | 0 | 89 |
| Named `ck_`/`uq_` constraints | 0 | 34 |
| Public immutable guard functions | 0 | 3 |
| Authority schema functions | 0 | 8 |
| Authority triggers | 0 | 5 |
| Authority schema | absent | present, owner `gsn_taxonomy_owner` |
| Alembic revision | `20261121_spotlight_slice4a_completion` | `20261122_taxonomy_repair` |

Roles required before the repair can run:

- `gsn_taxonomy_owner`: `NOLOGIN`.
- `gsn_migrator`: restricted `LOGIN`, no superuser/database/role creation privileges, permitted to set `gsn_taxonomy_owner`.
- `gsn_runtime`: restricted `LOGIN`, no superuser/database/role creation privileges.
- `gsn_taxonomy_authority`: restricted `LOGIN`, no superuser/database/role creation privileges.

The migration verifies this contract; it does not create roles or passwords.

## Isolated PostgreSQL rehearsal

Runner: `gmfn_backend/tools/run_taxonomy_repair_proof.ps1`

Test: `gmfn_backend/tests/test_commerce_taxonomy_repair_postgresql.py`

Environment:

- Cached image `postgres:18.3-alpine`.
- Localhost-only ephemeral port.
- No host volume mounts.
- Random disposable database and credentials.
- Container labelled `gsn.disposable=true` and removed in `finally`.

Rehearsed sequence:

1. Provision restricted test roles.
2. Upgrade a source PostgreSQL database to the currently recorded parent revision.
3. Insert sentinel records into `users`, `clans`, `marketplace_shops` and `marketplace_products`.
4. Remove only taxonomy/authority objects to reproduce the observed drift.
5. Create a custom-format `pg_dump`.
6. Confirm the archive contains `users` and `marketplace_shops` data.
7. Restore the archive into a second isolated PostgreSQL database.
8. Compare the four sentinel business records before migration.
9. Apply `alembic upgrade head` through the corrective migration.
10. Verify the complete object inventory and ownership.
11. Compare the same business records after migration; all values are unchanged.
12. Start the application against the restored database and require `/health` HTTP 200 with taxonomy/public-discovery feature flags disabled.
13. Reproduce an unexpected partial state by removing one target table and resetting only the disposable clone's revision.
14. Confirm the repair refuses the partial state, leaves the Alembic revision unchanged and preserves all sentinel business rows.

Result after the privilege-preflight hardening: `1 passed`, zero skips, final run in 38.02 seconds. The proof first denies execution without schema grant options, then denies execution without legacy-table `REFERENCES`, verifies both failed transactions created zero repair objects and changed no sentinel rows, and finally applies the repair successfully.

Independent PostgreSQL authority proof after the same candidate changes: `10 passed`, zero skips in 18.27 seconds, including ownership, direct-SQL denial, authorised lifecycle functions, immutable published history, rollback atomicity and surviving Shop/product/runtime capability operations.

Focused application regressions: `150 passed`, covering DemandBox supply intelligence, taxonomy foundation/API, Public Shop, GSN-house Spotlight, community integrity and Protected Trade.

The first sandboxed application run reported 144 passes and six fixture setup errors because Windows denied pytest's temp directory. The exact suite was rerun outside the restricted token with a verified backend-local temporary path and passed 150/150. This was an environment failure, not an application assertion failure.

## Existing production recovery evidence

GitHub Actions recovery run: `44392776302` at commit `6812e64a391491e4231c2c624fc8feab5b90d9d2`.

- Workflow result: success.
- `backup-and-restore` job: `135114557767`, success.
- Export ID: `dpg-d7h15li8qa3s73crpcr0-a/2026-11-18T20:36Z`.
- Export created: `2026-11-18T20:36:00Z`.
- PITR clone ID: `dpg-dbv0p7psrm7s73b2hfmg-a`.
- PITR timestamp: `2026-11-18T20:22:49Z`.
- External IP allowlist was cleared before validation.
- Recovery clone reached available state.
- Render metadata confirmed `users`, `clans`, `clan_join_requests` and `clan_memberships`.
- Recovery clone suspension was requested.
- Production data was not downloaded into CI.

This proves protected export/PITR mechanics, not application of the new repair to real production rows. The Nov 18 export also has a documented seven-day retention window and must not be treated as the execution-day backup.

## Rollback and recovery truth

The migration is intentionally forward-only. `alembic downgrade` raises an error. The historical authority downgrade is not safe and must not be used.

PostgreSQL transactional DDL protects against an error during the migration: a failed migration transaction should leave the pre-migration schema and Alembic revision intact. A successful migration can only be reversed safely by restoring a verified pre-migration backup or PITR checkpoint.

Writes after the recovery checkpoint would be lost if the database is replaced by that checkpoint. Therefore the lowest-risk production procedure requires a hard application write freeze before the final backup/checkpoint and keeps writes frozen until schema verification and application smoke tests pass. There is no approved change-data replay system in this task; claiming otherwise would be false.

Recommended recovery rehearsal before production approval:

1. Create a fresh export and PITR clone after the candidate revision is fixed.
2. Disable clone external access.
3. Connect from an explicitly authorised secure runner/private service.
4. Record table counts and checksums for critical business tables.
5. provision the proposed roles on the clone only.
6. Run the corrective migration on the clone.
7. Run PostgreSQL authority tests with zero skips against the clone.
8. Run application startup and focused domain tests.
9. Compare pre/post counts and sampled/checksummed records.
10. Exercise restore/failback instructions without touching production.
11. Suspend or delete the clone after evidence is retained.

## Role-separation proposal

This is a separate infrastructure change and was not executed.

1. Keep the existing global database owner credential out of normal application runtime.
2. Create `gsn_taxonomy_owner` as a no-login owner for the ten taxonomy/capability tables and authority schema.
3. Use `gsn_migrator` only in a controlled pre-deploy migration job. It may create in `public`, set the owner role and execute migrations, but must not be used by the web service.
4. Use `gsn_runtime` for the application. Grant only existing application DML and sequence privileges required by reviewed routes; do not grant schema creation, ownership or direct mutation of protected published taxonomy history.
5. Use `gsn_taxonomy_authority` only for the reviewed security-definer lifecycle functions and narrowly required execution rights.
6. Keep credentials separate, rotate independently and never expose migration credentials to frontend or ordinary web-service processes.
7. Verify Render supports the required role creation/membership model before approval. The local proof used a disposable PostgreSQL superuser; that does not prove the current Render principal can create these roles.
8. Inventory every legacy table/sequence privilege needed by `gsn_runtime` before switching `DATABASE_URL`; otherwise the application may fail outside taxonomy routes.

## Proposed production execution checklist

All items require a separate founder approval. This is a checklist, not an instruction already executed.

### Gate 1 — immutable candidate

- [ ] Review and commit only the corrective migration, proof test, runner and this record.
- [ ] Record the exact candidate SHA.
- [ ] Confirm the two pinned historical migration hashes still match.
- [ ] Confirm `python -m alembic heads` returns only `20261122_taxonomy_repair`.
- [ ] Confirm no unrelated migration or feature change is in the candidate.

### Gate 2 — fresh protected rehearsal

- [ ] Create a fresh Render export and PITR clone from the active database.
- [ ] Record export ID, recovery ID, timestamps and retention.
- [ ] Disable external access before inspecting data.
- [ ] Authorise a secure runner/private path to the clone.
- [ ] Verify database identity, `current_user`, `current_schema()`, `current_setting('search_path')` and Alembic revision.
- [ ] Verify all ten target tables and all authority objects are absent; stop on any partial state.
- [ ] Verify role-provisioning feasibility on Render.
- [ ] Apply role bootstrap to the clone only.
- [ ] Run `python -m alembic upgrade head` as `gsn_migrator`.
- [ ] Require the repair proof, authority proof and focused application tests with zero skips/failures.
- [ ] Compare critical business records before/after.

Read-only identity query:

```sql
SELECT current_database(), current_user, current_schema(), current_setting('search_path');
SELECT version_num FROM alembic_version;
```

Target-table inventory query:

```sql
SELECT table_record.relname
FROM pg_class AS table_record
JOIN pg_namespace AS schema_record ON schema_record.oid = table_record.relnamespace
WHERE schema_record.nspname = 'public'
  AND table_record.relkind IN ('r', 'p')
  AND table_record.relname = ANY (ARRAY[
    'commerce_taxonomy_releases',
    'commerce_taxonomy_concepts',
    'commerce_taxonomy_concept_versions',
    'commerce_taxonomy_terms',
    'commerce_taxonomy_redirects',
    'commerce_taxonomy_proposals',
    'marketplace_shop_capabilities',
    'marketplace_shop_capability_availability',
    'marketplace_shop_capability_coverage',
    'marketplace_product_capabilities'
  ]::name[])
ORDER BY table_record.relname;
```

Conflict inventory query:

```sql
SELECT nspname FROM pg_namespace WHERE nspname = 'gsn_taxonomy_authority';
SELECT pronamespace::regnamespace, proname
FROM pg_proc
WHERE proname LIKE 'commerce_taxonomy_%'
   OR pronamespace::regnamespace::text = 'gsn_taxonomy_authority';
SELECT schemaname, tablename, indexname
FROM pg_indexes
WHERE schemaname = 'public'
  AND (indexname LIKE 'ix_commerce_taxonomy_%'
    OR indexname LIKE 'ix_marketplace_%capabilit%'
    OR indexname LIKE 'uq_commerce_taxonomy_%'
    OR indexname LIKE 'uq_marketplace_%capabilit%');
SELECT trigger_record.tgname, table_record.relname
FROM pg_trigger AS trigger_record
JOIN pg_class AS table_record ON table_record.oid = trigger_record.tgrelid
JOIN pg_namespace AS schema_record ON schema_record.oid = table_record.relnamespace
WHERE schema_record.nspname = 'public'
  AND NOT trigger_record.tgisinternal
  AND trigger_record.tgname LIKE 'trg_commerce_taxonomy_%';
```

### Gate 3 — production maintenance window

- [ ] Announce and enforce an API write freeze; do not rely on user goodwill.
- [ ] Drain or stop all workers capable of database writes.
- [ ] Record the last accepted write timestamp.
- [ ] Create and verify a fresh export/PITR checkpoint after writes stop.
- [ ] Re-run the read-only identity and conflict inventory.
- [ ] Run the separately approved role bootstrap.
- [ ] Run `python -m alembic upgrade head` as `gsn_migrator` with `ON_ERROR_STOP` behavior.
- [ ] Verify revision, object counts, owners, functions, triggers and critical business records.
- [ ] Start one application instance with all taxonomy/capability/public-discovery activation flags disabled.
- [ ] Require `/health` and focused authenticated smoke tests.
- [ ] Resume writes only after founder/operator sign-off.

### Gate 4 — rollback decision

- [ ] If migration fails before commit, verify the parent revision and unchanged schema, then diagnose; do not stamp.
- [ ] If post-migration verification fails, keep writes frozen.
- [ ] Restore or promote the verified pre-migration PITR clone according to Render's approved recovery procedure.
- [ ] Repoint application services only under a separately approved incident change.
- [ ] Verify database identity and application health before reopening writes.
- [ ] Do not attempt the defective historical authority downgrade.

## Genuine remaining blockers and founder decisions

1. **Actual-row clone rehearsal:** approve a fresh protected production export/PITR clone plus an authorised secure path that can execute the migration and tests on that clone. The current task could not access the protected clone.
2. **Render role feasibility:** confirm whether the managed PostgreSQL principal can create the four required roles and membership. If not, obtain Render-supported role provisioning or revise the infrastructure plan without weakening database protections.
3. **Runtime privilege inventory:** approve a separate read-only audit and clone test of all privileges needed when moving the web service from the current broad credential to `gsn_runtime`.
4. **Maintenance policy:** approve a hard write freeze. Without it, rollback can lose writes after the backup checkpoint.
5. **Recovery target:** approve whether rollback means restoring production in place or promoting/repointing to a verified PITR database; document the exact Render procedure before execution.
6. **Production execution:** separately approve the candidate SHA, maintenance window, named operators and fresh backup identifiers. No current approval covers production migration.

Capability management, capability matching and public-discovery activation remain outside this repair.

## Taxonomy repair readiness closure

### Index fidelity decision

The repaired inventory remains exactly 89 indexes: 66 explicitly declared indexes, 10 primary-key-backed indexes and 13 unique-constraint-backed indexes. Seventeen access paths are potentially redundant (10 explicit ID indexes overlap primary keys and seven explicit indexes overlap unique constraints), but there are no exact duplicate index definitions. Founder direction is to preserve all 17 during recovery. Index optimisation is a later, separately measured maintenance task.

### Credential separation implemented locally

- Alembic now resolves `MIGRATION_DATABASE_URL` first.
- `DATABASE_URL` remains the compatibility fallback until a separately approved Render configuration change.
- The application engine continues to read only `DATABASE_URL`; it does not read `MIGRATION_DATABASE_URL`.
- Unit verification: `3 passed`, proving migration priority, legacy fallback and the unconfigured state.
- No Render environment variable was added or changed.

Proposed production arrangement:

| Process | Credential | Permitted use |
|---|---|---|
| Controlled migration/pre-deploy process | `MIGRATION_DATABASE_URL` for `gsn_migrator` | Alembic only |
| Web application and existing workers | `DATABASE_URL` | Existing runtime behavior; no 702-route privilege cutover in this repair |
| Taxonomy owner | `gsn_taxonomy_owner` | `NOLOGIN` object ownership only |
| Taxonomy lifecycle authority | `gsn_taxonomy_authority` | Narrow reviewed function execution only |

The two connection strings must never be copied into the same runtime process. A production pre-deploy command must fail if `MIGRATION_DATABASE_URL` is absent after the cutover is authorised; the current fallback must be removed only in that later configuration change, not in this repair.

### Production-derived clone rehearsal status

**Not executed.** The connected Render MCP can inspect databases and run read-only SQL, but it exposes no PITR creation or private-service creation operation. The Render CLI is not installed or authenticated in this environment. The existing protected GitHub workflow can create an export and PITR clone, but it cannot execute the migration after clearing external access because it has no private runner and no approved secret-injection path for a clone-only internal connection string.

Bypassing this with a temporary public allowlist, putting a clone connection string in chat, or pointing the production web service at the clone would violate the founder safeguards. Work therefore stopped at this boundary.

The last read-only production facts remain:

- Active production database: `dpg-d7h15li8qa3s73crpcr0-a`.
- Recorded revision: `20261121_spotlight_slice4a_completion`.
- Expected missing taxonomy tables before repair: 10 of 10 absent.
- Production external allowlist observed during the readiness audit: `0.0.0.0/0`; this is a security exposure separate from the repair and was not changed.
- A rehearsal clone must have an empty external allowlist before any identity query or migration.

### Secure clone/runner requirements

The production-derived rehearsal remains NO-GO until one of these secure paths is explicitly available:

1. A Render private service/background job created in the same Frankfurt workspace, wired only to the clone's internal connection string, with no production database variable present; or
2. A separately approved GitHub workflow extension that creates the clone and private runner through Render API without printing connection strings and destroys/suspends the runner after evidence capture.

The runner must require an expected clone database name, expected parent revision and a forbidden production database/host fingerprint. It must abort before role creation if identity differs. It must set `MIGRATION_DATABASE_URL` only for Alembic and use a separate clone-only `DATABASE_URL` for application startup checks.

### Production maintenance responsibility register

Names cannot be invented. Production execution remains blocked until the founder records:

| Responsibility | Required named person |
|---|---|
| Activate and verify the hard write freeze | **Unassigned — founder appointment required** |
| Confirm workers and scheduled writers are drained | **Unassigned — founder appointment required** |
| Approve recovery or database promotion | **Unassigned — founder appointment required** |
| Execute the migration with `MIGRATION_DATABASE_URL` | **Unassigned — authorised database operator required** |
| Verify application health and approve reopening writes | **Unassigned — founder plus technical operator required** |

Reopening criteria are all-or-nothing: correct database identity; repair revision recorded; 10 tables, 89 indexes and authority inventory correct; critical record checks unchanged; authority proof has zero skips/failures; application `/health` succeeds with taxonomy features disabled; and the recovery checkpoint remains available.

### Final readiness decision

**NO-GO for production. GO for the isolated candidate and local PostgreSQL evidence only.**

Passed:

- Explicit database/schema/grant-option/`REFERENCES` preflight.
- Correct migration-role identity and conflict checks.
- Failed-preflight transaction rollback with zero repair objects.
- Successful disposable PostgreSQL repair.
- PostgreSQL authority suite with zero skips.
- Separate Alembic migration credential selection.
- Preservation of all 89 indexes, including the 17 founder-retained overlaps.

Blocked:

- Fresh production-derived PITR clone.
- Private clone runner and secure clone-only secret injection.
- Clone role provisioning and actual-row migration evidence.
- Clone backup/restore or PITR recovery rehearsal after this candidate.
- Named production freeze and recovery decision-makers.
- Separate production execution approval.
