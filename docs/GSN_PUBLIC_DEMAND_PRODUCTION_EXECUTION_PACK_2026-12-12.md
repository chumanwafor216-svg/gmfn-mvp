# GSN Public Demand Production Execution Pack

Date: 2026-12-12
Status: prepared offline; not approved for execution
Scope: Public Demand taxonomy repair and controlled publication preparation

This is an execution pack, not production authorization. It contains no
passwords, tokens, merchant records, taxonomy publication, role mutation or
deployment action.

## Confirmed production facts

- Production database: Render Postgres `dpg-d7h15li8qa3s73crpcr0-a`, database
  `gmfn`, PostgreSQL 18, Frankfurt.
- Production application service: `srv-d7h2c8ugvqtc73eshtd0` (`gmfn-api`).
- Current production Alembic revision: `20261211_message_receipts`.
- The ten taxonomy tables, `gsn_taxonomy_authority` schema and its authority
  functions are absent in production.
- The only production role is `gmfn`; it is `LOGIN`, non-superuser,
  `CREATEDB`, `CREATEROLE`, and owns the public schema and the existing
  application tables inspected.
- No production taxonomy release payload, steward, independent safety reviewer,
  or approved publication record was found.
- The accepted recovery workflow produced an export and PITR recovery resource,
  but its verification was metadata-only. It did not prove that application
  queries or the complete schema could be restored and used.

## Role contract for the exact reconciliation

The following is the minimum intended contract for a separately approved
production provisioning operation. Passwords must be entered through the
approved Render secret mechanism; the placeholders below must never be replaced
in chat, source control or CI logs.

```sql
-- Execute only through an approved privileged production session.
-- This is a procedure, not an instruction to run now.

CREATE ROLE gsn_taxonomy_owner NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB
  NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE gsn_migrator LOGIN NOINHERIT NOSUPERUSER NOCREATEDB
  NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '<Render-managed-secret>';
CREATE ROLE gsn_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB
  NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '<Render-managed-secret>';
CREATE ROLE gsn_taxonomy_authority LOGIN NOINHERIT NOSUPERUSER NOCREATEDB
  NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '<Render-managed-secret>';

-- Explicit PostgreSQL 18 membership options:
-- migrator may SET ROLE to the owner, but cannot administer membership and does
-- not inherit owner privileges before SET ROLE.
GRANT gsn_taxonomy_owner TO gsn_migrator
  WITH INHERIT FALSE, SET TRUE, ADMIN FALSE;

GRANT CONNECT ON DATABASE gmfn
  TO gsn_migrator, gsn_runtime, gsn_taxonomy_authority;
GRANT CREATE ON DATABASE gmfn TO gsn_taxonomy_owner;
GRANT USAGE ON SCHEMA public TO gsn_migrator;
GRANT USAGE, CREATE ON SCHEMA public TO gsn_taxonomy_owner;

-- The foundation migration creates the absent taxonomy objects as the
-- migration identity before the authority migration transfers ownership.
-- This is time-bounded migration privilege, not a permanent runtime grant.
GRANT CREATE ON SCHEMA public TO gsn_migrator;

-- Alembic's existing one-head row is owned by gmfn. The current reconciliation
-- path reads and updates that row; keep the grant narrow.
GRANT SELECT, UPDATE
  ON TABLE public.alembic_version TO gsn_migrator;
```

After the migration succeeds, the operator must verify and then remove the
temporary `CREATE ON SCHEMA public` from `gsn_migrator`. The authority migration
itself gives `gsn_taxonomy_owner` `USAGE, CREATE` on `public`, changes the new
taxonomy objects and guard functions to that owner, creates the private
`gsn_taxonomy_authority` schema, installs the triggers and grants runtime
privileges. It intentionally keeps `gsn_runtime` from creating in `public`.

The production `gmfn` role must not be described as isolated. Its current
`CREATEDB`, `CREATEROLE`, public-schema `CREATE`, and existing object ownership
remain separate recorded findings until a separately approved credential and
ownership transition exists.

## Preflight and execution sequence

1. Confirm the exact target database identity, PostgreSQL major version, current
   Alembic revision and a write-consistent application migration window.
2. Provision the four roles through the approved Render credential path. Verify
   `rolsuper`, `rolcreatedb`, `rolcreaterole`, `rolcanlogin`, `rolbypassrls` and
   membership options before running Alembic.
3. Verify `current_user = 'gsn_migrator'`,
   `pg_has_role(current_user, 'gsn_taxonomy_owner', 'SET')`, owner database
   `CREATE`, public-schema `CREATE` for the foundation phase, and version-table
   DML. Stop on any mismatch.
4. Run the existing Alembic execution path with the dedicated URL only:

   ```text
   DATABASE_URL=<existing application URL remains unchanged>
   GSN_MIGRATION_DATABASE_URL=<dedicated migrator URL>
   alembic upgrade head
   ```

   The checked-in `render.yaml` uses `DATABASE_URL="$GSN_MIGRATION_DATABASE_URL"
   alembic upgrade head` in `preDeployCommand`; the application start command
   retains the existing `DATABASE_URL`. The current live Render service does not
   yet show this correction: it still reports `alembic upgrade head` and has no
   migration URL. A checked-in Blueprint file alone therefore does not prove
   that the live service will use it.
5. Immediately verify the resulting revision is
   `20261212_taxonomy_reconciliation`, all ten taxonomy tables exist, all
   expected authority functions and triggers exist, and ownership is
   `gsn_taxonomy_owner` for the repaired taxonomy objects/functions.
6. Verify the authority boundary: migrator can execute only the canonical,
   checksum and validation helpers and can `SET ROLE` to the owner; the
   authority role can execute publication/withdrawal functions; runtime has the
   intended taxonomy reads/capability writes but cannot publish or withdraw.
7. Verify existing records are unchanged, public discovery still reads and
   writes through the existing `gmfn`-owned objects, and no external notification
   or application side effect was emitted by the migration.
8. Revoke temporary migrator `CREATE ON SCHEMA public`, re-check the role and
   grant state, then record the exact Alembic revision, object owners and
   checksums.

## Publication argument contract

The authoritative function definition in
`gmfn_backend/alembic/versions/20261102_commerce_taxonomy_authority.py` is:

```text
gsn_taxonomy_authority.publish_release_v1(
  target_release_public_id text,
  actor_user_id integer
)
```

The second argument is the approving actor's existing user ID. It is stored in
`published_by_user_id`; it is not the release `version_number`. The release
version is part of the draft row and canonical checksum payload. Before any
future publication, independently verify that the supplied actor is the named
approved steward/authority operator and retain that approval evidence. The
function signature alone does not establish that the actor is authorised.

## Required verification SQL

```sql
SELECT current_user, current_database(), version();

SELECT r.rolname, r.rolcanlogin, r.rolsuper, r.rolcreatedb,
       r.rolcreaterole, r.rolbypassrls
FROM pg_roles r
WHERE r.rolname IN (
  'gsn_taxonomy_owner', 'gsn_migrator', 'gsn_runtime',
  'gsn_taxonomy_authority', 'gmfn'
)
ORDER BY r.rolname;

SELECT member.rolname AS member, granted.rolname AS granted_role,
       m.inherit_option, m.set_option, m.admin_option
FROM pg_auth_members m
JOIN pg_roles member ON member.oid = m.member
JOIN pg_roles granted ON granted.oid = m.roleid
WHERE member.rolname = 'gsn_migrator'
  AND granted.rolname = 'gsn_taxonomy_owner';

SELECT pg_has_role(current_user, 'gsn_taxonomy_owner', 'SET') AS may_set_owner,
       has_database_privilege('gsn_taxonomy_owner', current_database(), 'CREATE')
         AS owner_may_create_database,
       has_schema_privilege('gsn_migrator', 'public', 'CREATE')
         AS migrator_may_create_public,
       has_table_privilege('gsn_migrator', 'public.alembic_version', 'SELECT')
         AS migrator_may_read_version,
       has_table_privilege('gsn_migrator', 'public.alembic_version', 'UPDATE')
         AS migrator_may_update_version;

SELECT c.relname, pg_get_userbyid(c.relowner) AS owner
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'commerce_taxonomy_releases', 'commerce_taxonomy_concepts',
    'commerce_taxonomy_concept_versions', 'commerce_taxonomy_terms',
    'commerce_taxonomy_redirects', 'commerce_taxonomy_proposals',
    'marketplace_shop_capabilities',
    'marketplace_shop_capability_availability',
    'marketplace_shop_capability_coverage', 'marketplace_product_capabilities'
  )
ORDER BY c.relname;

SELECT has_function_privilege(
  'gsn_taxonomy_authority',
  'gsn_taxonomy_authority.publish_release_v1(text, integer)',
  'EXECUTE'
) AS authority_can_publish,
has_function_privilege(
  'gsn_runtime',
  'gsn_taxonomy_authority.publish_release_v1(text, integer)',
  'EXECUTE'
) AS runtime_can_publish;

SELECT sequence_name,
       has_sequence_privilege('gsn_runtime', sequence_name, 'USAGE') AS runtime_usage,
       has_sequence_privilege('gsn_runtime', sequence_name, 'SELECT') AS runtime_select
FROM information_schema.sequences
WHERE sequence_schema = 'public'
  AND sequence_name LIKE ANY (ARRAY[
    'commerce_taxonomy_%_id_seq', 'marketplace_shop_capabilities%_id_seq',
    'marketplace_product_capabilities%_id_seq'
  ])
ORDER BY sequence_name;
```

The disposable PostgreSQL harness also grants database `CREATE,TEMPORARY` and
makes `gsn_migrator` the public-schema owner so it can seed a complete test
cluster. Those are harness conveniences, not part of this production minimum:
the inspected migration chain does not create a database or temporary table;
the production owner supplies database `CREATE` after `SET ROLE`, and the
production schema owner must grant only the temporary public-schema `CREATE`
needed by the absent foundation phase.

If a later reviewed migration genuinely requires an empty version table or a
branch merge, grant `INSERT` and/or `DELETE` on `public.alembic_version` only
for that migration window, then revoke them. Do not widen the current
reconciliation grant pre-emptively.

The owner and grant checks must be run both before and after Alembic. The final
runtime sequence checks matter because runtime inserts into capability tables
use identity/sequence-backed ids; table DML without sequence privileges is not a
complete compatibility proof.

## Future-migration boundary

The restricted migrator is sufficient for the exact current reconciliation
chain when the four roles, owner `SET`, public-schema creation, and Alembic
version-table DML are present. It is not automatically sufficient for every
future migration. Existing application tables are owned by `gmfn`; a future
migration that alters those tables needs an explicit, reviewed ownership or
grant path. No broad membership in `gmfn`, no `CREATEROLE`, and no permanent
public-schema `CREATE` should be added to the migrator as a shortcut. Each such
migration must carry a reviewed privilege preflight or be executed through an
approved owner-controlled maintenance path.

## Render configuration correction

The prepared `render.yaml` correction is structurally suitable:

- `DATABASE_URL` remains the application connection from the Render database.
- `GSN_MIGRATION_DATABASE_URL` is a separate secret and is used only by the
  pre-deploy shell command.
- missing migration credentials fail closed before Alembic starts.
- the URL is not echoed and is not written to the workflow summary.
- auto-deploy remains off; no deployment is caused by preparing this file.

The actual live service must still be changed through the approved Render
service configuration and then deployed only after the candidate is merged and
the founder separately authorizes deployment. Before that point, the safe
offline conclusion is that the correction is prepared but not live.

## Restoration-integrity method

The existing recovery workflow proves export creation, PITR availability,
recovery-resource identity, critical table metadata, no external IP access and
suspension. It does not prove restored-data query integrity.

The official Render CLI source was inspected. Its `psql` path obtains the
caller's public IP, checks it against the Postgres external `ipAllowList`, and
then invokes local `psql` with the external connection string. An empty allow
list therefore fails the CLI access check before any connection is attempted;
it is not a Render-internal bypass. The local `render` and `psql` clients are
also unavailable in this worktree. Do not resume the recovery resource on the
assumption that `render psql` can work with zero external rules. A supported
Render-native or same-region execution path would need separate verification;
repeating the failed external connection cycle is not recommended.

Until that command has actually returned those results, the production recovery
evidence remains metadata-only. No additional resource or manual external
connection cycle is recommended now.

## Stop conditions

Stop before mutation on unexpected database identity, PostgreSQL version,
Alembic revision, role attributes, role-membership options, ownership, grants,
record counts, external access or application side-effect indicators. Stop
after any migration failure, leave the production application connection and
runtime role unchanged, and preserve the exact logs without exposing secrets.
