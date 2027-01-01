from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys

import psycopg
from psycopg import sql
import pytest
from sqlalchemy.engine import URL, make_url


DATABASE_PREFIX = "gsn_rpi_role_rehearsal_"
EXPECTED_MIGRATION_HEAD = os.getenv(
    "GSN_MIGRATION_EXPECTED_HEAD",
    "20261230_functional_passkeys",
)
MEDIA_LINEAGE_COLUMNS = {
    "original_image_url",
    "enhanced_image_url",
    "media_enhancement_status",
    "media_enhancement_approved_at",
    "media_enhancement_reverted_at",
}
PARENT_TABLES = (
    "marketplace_requests",
    "marketplace_request_responses",
    "marketplace_products",
    "marketplace_shops",
    "protected_trade_records",
    "users",
    "clans",
    "pipeline_credit_accounts",
    "pipeline_credit_service_quotes",
    "pipeline_credit_service_spend_orders",
    "pipeline_credit_acquisition_orders",
)
OWNER_CONTROLLED_EXISTING_TABLES = (
    "marketplace_public_discovery_enquiries",
    "shop_voice_attachments",
    "vault_blocks",
    "spotlight_campaign_preferences",
    "support_cases",
)
OWNER_CONTROLLED_PAYOUT_TABLES = ("pool_events",)
BUSINESS_IDENTITY_COLUMNS = {"business_name"}
POOL_DISBURSEMENT_COLUMNS = {
    "payout_destination_id",
    "payout_destination_snapshot_json",
    "approved_at",
    "approved_by_user_id",
    "cancelled_at",
    "cancelled_by_user_id",
    "disbursement_transaction_id",
    "disbursement_evidence_json",
    "disbursement_bank_event_id",
}
RPI_TABLES = {
    "recorded_product_inspections": {"SELECT", "INSERT", "UPDATE"},
    "recorded_product_inspection_events": {"SELECT", "INSERT"},
}
RPI_SEQUENCES = (
    "recorded_product_inspections_id_seq",
    "recorded_product_inspection_events_id_seq",
)
MERCHANT_CHECKOUT_TABLES = (
    "merchant_stripe_accounts",
    "protected_trade_payment_attempts",
    "pipeline_credit_acquisition_payment_attempts",
)
MERCHANT_CHECKOUT_SEQUENCES = (
    "merchant_stripe_accounts_id_seq",
    "protected_trade_payment_attempts_id_seq",
    "pipeline_credit_acquisition_payment_attempts_id_seq",
)
GUEST_TABLE_PRIVILEGES = {
    "marketplace_public_discovery_guest_messages": "SELECT,INSERT,UPDATE,DELETE",
    "public_guest_web_push_subscriptions": "SELECT,INSERT,UPDATE,DELETE",
}
GUEST_SEQUENCES = (
    "marketplace_public_discovery_guest_messages_id_seq",
    "public_guest_web_push_subscriptions_id_seq",
)
SOCIAL_TABLE_PRIVILEGES = {
    "social_oauth_sessions": "SELECT,INSERT,UPDATE,DELETE",
    "social_publication_connections": "SELECT,INSERT,UPDATE,DELETE",
    "social_publications": "SELECT,INSERT,UPDATE,DELETE",
    "social_publication_attempts": "SELECT,INSERT,UPDATE,DELETE",
    "social_publication_schedules": "SELECT,INSERT,UPDATE,DELETE",
    "social_data_deletion_requests": "SELECT,INSERT",
}
SOCIAL_TABLES = tuple(SOCIAL_TABLE_PRIVILEGES)
SOCIAL_SEQUENCES = (
    "social_oauth_sessions_id_seq",
    "social_publication_connections_id_seq",
    "social_publications_id_seq",
    "social_publication_attempts_id_seq",
    "social_publication_schedules_id_seq",
    "social_data_deletion_requests_id_seq",
)
SOCIAL_HARDENED_TABLE_PRIVILEGES = {
    "social_publication_credit_reservations": "SELECT,INSERT,UPDATE,DELETE",
    "social_publication_community_charges": "SELECT,INSERT,UPDATE,DELETE",
    "social_publication_community_routes": "SELECT,INSERT,UPDATE,DELETE",
}
SOCIAL_HARDENED_SEQUENCES = (
    "social_publication_credit_reservations_id_seq",
    "social_publication_community_charges_id_seq",
    "social_publication_community_routes_id_seq",
)


def _psycopg_dsn(url: URL | str) -> str:
    parsed = make_url(url) if isinstance(url, str) else url
    return parsed.set(drivername="postgresql").render_as_string(hide_password=False)


def _role_url(url: URL, role: str, password: str) -> str:
    return url.set(
        drivername="postgresql+psycopg",
        username=role,
        password=password,
    ).render_as_string(hide_password=False)


def _create_roles(admin_url: URL, database_name: str) -> dict[str, str]:
    passwords = {
        "gmfn": "Rpi-gmfn-application-18-7",
        "gsn_migrator": "Rpi-migrator-18-7",
        "gsn_runtime": "Rpi-runtime-18-7",
        "gsn_taxonomy_authority": "Rpi-authority-18-7",
    }
    with psycopg.connect(_psycopg_dsn(admin_url), autocommit=True) as connection:
        connection.execute(
            "DO $$ BEGIN "
            "IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gsn_taxonomy_owner') "
            "THEN CREATE ROLE gsn_taxonomy_owner NOLOGIN NOINHERIT; END IF; "
            "IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gmfn') "
            "THEN CREATE ROLE gmfn LOGIN NOSUPERUSER CREATEDB CREATEROLE INHERIT; END IF; "
            "END $$"
        )
        for role_name in (
            "gsn_migrator",
            "gsn_runtime",
            "gsn_taxonomy_authority",
        ):
            connection.execute(
                sql.SQL(
                    "DO $$ BEGIN IF NOT EXISTS "
                    "(SELECT FROM pg_roles WHERE rolname = {}) THEN "
                    "CREATE ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE "
                    "NOREPLICATION NOBYPASSRLS NOINHERIT; END IF; END $$"
                ).format(sql.Literal(role_name), sql.Identifier(role_name))
            )
        for role_name, password in passwords.items():
            connection.execute(
                sql.SQL("ALTER ROLE {} PASSWORD {}").format(
                    sql.Identifier(role_name), sql.Literal(password)
                )
            )
        connection.execute(
            "GRANT gsn_taxonomy_owner TO gsn_migrator "
            "WITH SET TRUE, INHERIT FALSE, ADMIN FALSE"
        )
        connection.execute(
            sql.SQL(
                "GRANT CONNECT ON DATABASE {} TO gsn_migrator, "
                "gsn_runtime, gsn_taxonomy_authority, gmfn"
            ).format(sql.Identifier(database_name))
        )
        connection.execute(
            sql.SQL("GRANT CREATE, TEMPORARY ON DATABASE {} TO gsn_migrator").format(
                sql.Identifier(database_name)
            )
        )
        connection.execute(
            sql.SQL("GRANT CREATE ON DATABASE {} TO gsn_taxonomy_owner").format(
                sql.Identifier(database_name)
            )
        )
        connection.execute("ALTER SCHEMA public OWNER TO gsn_migrator")
        connection.execute(
            "GRANT USAGE, CREATE ON SCHEMA public TO gsn_migrator, gmfn"
        )
        connection.execute(
            "GRANT USAGE ON SCHEMA public TO gsn_runtime, gsn_taxonomy_authority, gmfn"
        )
    return passwords


def _run_alembic(
    backend_root: Path,
    *,
    runtime_url: str,
    migrator_url: str,
    target: str,
    application_role: str | None = None,
    bootstrap: bool = False,
    expected_current_revision: str | None = None,
    operation: str = "upgrade",
) -> subprocess.CompletedProcess[str]:
    environment = os.environ.copy()
    environment.update({
        "DATABASE_URL": migrator_url if bootstrap else runtime_url,
        "GSN_MIGRATION_EXPECTED_DATABASE": str(make_url(migrator_url).database or ""),
        "GMFN_AUTO_CREATE_SCHEMA": "0",
        "GMFN_DEV_MODE": "0",
    })
    if expected_current_revision is not None:
        environment["GSN_MIGRATION_EXPECTED_CURRENT_REVISION"] = (
            expected_current_revision
        )
    if bootstrap:
        environment.pop("GSN_MIGRATION_DATABASE_URL", None)
        environment.pop("GSN_MIGRATION_REQUIRED", None)
    else:
        environment.update({
            "GSN_MIGRATION_DATABASE_URL": migrator_url,
            "GSN_MIGRATION_REQUIRED": "1",
        })
    if application_role is not None:
        environment["GSN_APPLICATION_DATABASE_ROLE"] = application_role
    else:
        environment.pop("GSN_APPLICATION_DATABASE_ROLE", None)
    try:
        return subprocess.run(
            [sys.executable, "-m", "alembic", operation, target],
            cwd=backend_root,
            env=environment,
            text=True,
            capture_output=True,
            check=False,
            timeout=240,
        )
    except subprocess.TimeoutExpired as exc:
        stderr = exc.stderr.decode(errors="replace") if isinstance(exc.stderr, bytes) else str(exc.stderr or "")
        stdout = exc.output.decode(errors="replace") if isinstance(exc.output, bytes) else str(exc.output or "")
        raise AssertionError(
            f"Alembic {operation} {target} timed out.\n"
            f"stdout:\n{stdout[-4000:]}\n"
            f"stderr:\n{stderr[-12000:]}"
        ) from exc


def _prepare_parent_ownership_and_references(admin_url: URL) -> None:
    with psycopg.connect(_psycopg_dsn(admin_url), autocommit=True) as connection:
        connection.execute("ALTER SCHEMA public OWNER TO gmfn")
        connection.execute("GRANT USAGE, CREATE ON SCHEMA public TO gmfn")
        connection.execute(
            "GRANT USAGE, CREATE ON SCHEMA public TO gsn_migrator"
        )
        for table_name in (
            *PARENT_TABLES,
            *OWNER_CONTROLLED_EXISTING_TABLES,
            *OWNER_CONTROLLED_PAYOUT_TABLES,
        ):
            connection.execute(
                sql.SQL("ALTER TABLE public.{} OWNER TO gmfn").format(
                    sql.Identifier(table_name)
                )
            )
            if table_name in PARENT_TABLES:
                connection.execute(
                    sql.SQL("GRANT REFERENCES ON TABLE public.{} TO gsn_migrator").format(
                        sql.Identifier(table_name)
                    )
                )
        connection.execute(
            "ALTER SEQUENCE public.pool_events_id_seq OWNER TO gmfn"
        )


def _seed_parent_rows(application_url: URL) -> None:
    with psycopg.connect(_psycopg_dsn(application_url), autocommit=True) as connection:
        connection.execute(
            """
            INSERT INTO users
                (id, email, hashed_password, display_name, role, gmfn_id)
            VALUES
                (1, 'rpi-buyer@example.test', 'synthetic', 'RPI Buyer', 'member', 'GSN-U-RPI-BUYER'),
                (2, 'rpi-seller@example.test', 'synthetic', 'RPI Seller', 'member', 'GSN-U-RPI-SELLER')
            """
        )
        connection.execute(
            """
            INSERT INTO marketplace_requests
                (id, user_id, conversation_kind, direct_recipient_user_id,
                 direct_status, title, status, created_at)
            VALUES
                (1, 1, 'general_chat', 2, 'accepted',
                 'RPI role rehearsal', 'open', CURRENT_TIMESTAMP)
            """
        )
        connection.execute(
            """
            INSERT INTO marketplace_request_responses
                (id, marketplace_request_id, author_user_id, recipient_user_id,
                 client_response_id, text, show_sender_photo, created_at)
            VALUES
                (1, 1, 1, 2, 'rpi-response-1', 'RPI role rehearsal response', false, CURRENT_TIMESTAMP)
            """
        )
        connection.execute(
            """
            INSERT INTO clans
                (id, name, invite_code, created_by_user_id, status,
                 notice_posting_policy, voting_admin_override)
            VALUES
                (1, 'RPI Rehearsal Community', 'RPI-REHEARSAL-INVITE', 1,
                 'active', 'members', false)
            """
        )
        connection.execute(
            """
            INSERT INTO pool_events
                (clan_id, user_id, event_type, amount, currency, reference)
            VALUES
                (1, 1, 'withdrawal_request', 100, 'GBP',
                 'RPI-POOL-EVENT-001')
            """
        )
        connection.execute(
            """
            INSERT INTO pipeline_credit_accounts
                (id, account_key, account_purpose, owner_type, owner_user_id,
                 currency, pricing_region, balance, version, status,
                 created_at, updated_at)
            VALUES
                (9901, 'customer_service:user:1', 'customer_service', 'user', 1,
                 'GBP', 'global', 12.00, 0, 'active', CURRENT_TIMESTAMP,
                 CURRENT_TIMESTAMP)
            """
        )
        connection.execute(
            """
            INSERT INTO social_publication_schedules
                (id, user_id, frequency_minutes, connection_ids_json,
                 source_reference, canonical_url, title, message, enabled,
                 next_run_at, created_at, updated_at)
            VALUES
                (9901, 1, 1440, '[]', 'legacy-shop',
                 'https://example.invalid/shop/legacy', 'Legacy schedule',
                 'Legacy schedule must pause', true, CURRENT_TIMESTAMP,
                 CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            """
        )


def _exercise_application_identity(application_url: URL) -> tuple[int, int]:
    with psycopg.connect(_psycopg_dsn(application_url), autocommit=True) as connection:
        identity = connection.execute(
            "SELECT current_user, session_user"
        ).fetchone()
        assert identity == ("gmfn", "gmfn")
        inspection_id = connection.execute(
            """
            INSERT INTO recorded_product_inspections
                (marketplace_request_id, source_response_id, requesting_user_id,
                 seller_user_id, client_request_id, status, media_status)
            VALUES (1, 1, 1, 2, 'rpi-role-rehearsal-1', 'requested', 'unavailable')
            RETURNING id
            """
        ).fetchone()[0]
        event_id = connection.execute(
            """
            INSERT INTO recorded_product_inspection_events
                (inspection_id, actor_user_id, event_type, detail)
            VALUES (%s, 1, 'requested', 'role-separated application write')
            RETURNING id
            """,
            (inspection_id,),
        ).fetchone()[0]
        connection.execute(
            """
            UPDATE recorded_product_inspections
            SET status = 'submitted', media_status = 'access_expired'
            WHERE id = %s
            """,
            (inspection_id,),
        )
        connection.execute(
            """
            INSERT INTO recorded_product_inspection_events
                (inspection_id, actor_user_id, event_type, detail)
            VALUES (%s, NULL, 'deletion_confirmed', 'retention deletion state')
            """,
            (inspection_id,),
        )
        state = connection.execute(
            """
            SELECT status, media_status,
                   (SELECT count(*) FROM recorded_product_inspection_events
                    WHERE inspection_id = %s)
            FROM recorded_product_inspections
            WHERE id = %s
            """,
            (inspection_id, inspection_id),
        ).fetchone()
        assert state == ("submitted", "access_expired", 2)
        assert connection.execute(
            "SELECT has_table_privilege('gmfn', 'public.recorded_product_inspections', 'SELECT,INSERT,UPDATE')"
        ).fetchone()[0]
        assert connection.execute(
            "SELECT has_table_privilege('gmfn', 'public.recorded_product_inspection_events', 'SELECT,INSERT')"
        ).fetchone()[0]
        for sequence_name in RPI_SEQUENCES:
            assert connection.execute(
                "SELECT has_sequence_privilege('gmfn', %s, 'USAGE,SELECT')",
                (f"public.{sequence_name}",),
            ).fetchone()[0]
    return int(inspection_id), int(event_id)


def _assert_migration_contract(admin_url: URL) -> None:
    with psycopg.connect(_psycopg_dsn(admin_url)) as connection:
        assert connection.execute(
            """
            SELECT pg_get_userbyid(n.nspowner)
            FROM pg_namespace n
            WHERE n.nspname = 'public'
            """
        ).fetchone()[0] == "gmfn"
        roles = {
            row[0]: row[1:]
            for row in connection.execute(
                """
                SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolinherit
                FROM pg_roles
                WHERE rolname IN ('gmfn', 'gsn_migrator', 'gsn_runtime', 'gsn_taxonomy_authority')
                """
            )
        }
        assert roles["gmfn"] == (False, True, True, True)
        assert roles["gsn_migrator"] == (False, False, False, False)
        assert roles["gsn_runtime"] == (False, False, False, False)
        assert roles["gsn_taxonomy_authority"] == (False, False, False, False)
        for table_name in PARENT_TABLES:
            assert connection.execute(
                "SELECT has_table_privilege('gsn_migrator', %s, 'REFERENCES')",
                (f"public.{table_name}",),
            ).fetchone()[0]
        assert connection.execute(
            "SELECT has_database_privilege('gsn_migrator', current_database(), 'CREATE')"
        ).fetchone()[0]
        assert connection.execute(
            "SELECT has_schema_privilege('gsn_migrator', 'public', 'USAGE,CREATE')"
        ).fetchone()[0]
        assert connection.execute(
            "SELECT version_num FROM alembic_version"
        ).fetchone()[0] == EXPECTED_MIGRATION_HEAD
        commerce_tables = {
            row[0]
            for row in connection.execute(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public'
                  AND table_name IN (
                      'marketplace_member_capabilities',
                      'marketplace_member_recurring_needs'
                  )
                """
            )
        }
        assert commerce_tables == {
            "marketplace_member_capabilities",
            "marketplace_member_recurring_needs",
        }
        merchant_tables = {
            row[0]
            for row in connection.execute(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public'
                  AND table_name = ANY(%s)
                """,
                (list(MERCHANT_CHECKOUT_TABLES),),
            )
        }
        assert merchant_tables == set(MERCHANT_CHECKOUT_TABLES)
        constraints = {
            row[0]
            for row in connection.execute(
                """
                SELECT c.conname
                FROM pg_constraint c
                JOIN pg_class t ON t.oid = c.conrelid
                JOIN pg_namespace n ON n.oid = t.relnamespace
                WHERE n.nspname = 'public'
                  AND t.relname = ANY(%s)
                """,
                (list(MERCHANT_CHECKOUT_TABLES),),
            )
        }
        assert {
            "uq_merchant_stripe_accounts_merchant_v1",
            "uq_merchant_stripe_accounts_connected_v1",
            "uq_protected_trade_payment_attempt_idem_v1",
            "uq_protected_trade_payment_attempt_session_v1",
            "uq_protected_trade_payment_attempt_intent_v1",
            "uq_protected_trade_payment_attempt_event_v1",
            "uq_pipeline_credit_acq_payment_idem_v1",
            "uq_pipeline_credit_acq_payment_session_v1",
            "uq_pipeline_credit_acq_payment_intent_v1",
            "uq_pipeline_credit_acq_payment_event_v1",
        } <= constraints
        owners = {
            row[0]: row[1]
            for row in connection.execute(
                """
                SELECT c.relname, pg_get_userbyid(c.relowner)
                FROM pg_class c
                JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public'
                  AND c.relname IN (
                      'marketplace_public_discovery_enquiries',
                      'marketplace_products',
                      'recorded_product_inspections',
                      'recorded_product_inspection_events',
                      'social_oauth_sessions',
                      'social_publication_connections',
                      'social_publications',
                  'social_publication_attempts',
                      'social_publication_schedules',
                      'social_data_deletion_requests',
                      'marketplace_public_discovery_guest_messages',
                      'public_guest_web_push_subscriptions',
                      'merchant_stripe_accounts',
                      'protected_trade_payment_attempts',
                      'pipeline_credit_acquisition_payment_attempts',
                      'pool_events',
                      'marketplace_shops'
                  )
                """
            )
        }
        assert owners == {
            "marketplace_public_discovery_enquiries": "gmfn",
            "marketplace_products": "gmfn",
            "recorded_product_inspections": "gsn_taxonomy_owner",
            "recorded_product_inspection_events": "gsn_taxonomy_owner",
            **{table_name: "gsn_migrator" for table_name in SOCIAL_TABLES},
            **{table_name: "gmfn" for table_name in GUEST_TABLE_PRIVILEGES},
            **{table_name: "gmfn" for table_name in MERCHANT_CHECKOUT_TABLES},
            "pool_events": "gmfn",
            "marketplace_shops": "gmfn",
        }
        business_columns = {
            row[0]
            for row in connection.execute(
                """
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'marketplace_shops'
                """
            )
        }
        assert BUSINESS_IDENTITY_COLUMNS <= business_columns
        pool_columns = {
            row[0]
            for row in connection.execute(
                """
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'pool_events'
                """
            )
        }
        assert POOL_DISBURSEMENT_COLUMNS <= pool_columns
        hardened_tables = {
            row[0]
            for row in connection.execute(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public'
                  AND table_name = ANY(%s)
                """,
                (list(SOCIAL_HARDENED_TABLE_PRIVILEGES),),
            )
        }
        assert hardened_tables == set(SOCIAL_HARDENED_TABLE_PRIVILEGES)
        assert connection.execute(
            """
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'pipeline_credit_accounts'
              AND column_name = 'reserved_balance'
            """
        ).fetchone() == (1,)
        assert connection.execute(
            "SELECT count(*) FROM public.pool_events "
            "WHERE reference = 'RPI-POOL-EVENT-001'"
        ).fetchone()[0] == 1
        assert connection.execute(
            """
            SELECT i.indisunique
            FROM pg_class index_row
            JOIN pg_index i ON i.indexrelid = index_row.oid
            WHERE index_row.oid = 'public.ix_pool_events_disbursement_bank_event_id'::regclass
            """
        ).fetchone()[0]
        assert not connection.execute(
            """
            SELECT has_table_privilege(
                'gsn_migrator',
                'public.marketplace_public_discovery_enquiries',
                'REFERENCES'
            )
            """
        ).fetchone()[0]

        for table_name, privileges in SOCIAL_TABLE_PRIVILEGES.items():
            assert connection.execute(
                "SELECT has_table_privilege('gmfn', %s, %s)",
                (f"public.{table_name}", privileges),
            ).fetchone()[0]
        for sequence_name in SOCIAL_SEQUENCES:
            assert connection.execute(
                "SELECT has_sequence_privilege('gmfn', %s, 'USAGE,SELECT')",
                (f"public.{sequence_name}",),
            ).fetchone()[0]
        for table_name, privileges in SOCIAL_HARDENED_TABLE_PRIVILEGES.items():
            assert connection.execute(
                "SELECT has_table_privilege('gmfn', %s, %s)",
                (f"public.{table_name}", privileges),
            ).fetchone()[0]
        for sequence_name in SOCIAL_HARDENED_SEQUENCES:
            assert connection.execute(
                "SELECT has_sequence_privilege('gmfn', %s, 'USAGE,SELECT')",
                (f"public.{sequence_name}",),
            ).fetchone()[0]
        for table_name, privileges in GUEST_TABLE_PRIVILEGES.items():
            assert connection.execute(
                "SELECT has_table_privilege('gmfn', %s, %s)",
                (f"public.{table_name}", privileges),
            ).fetchone()[0]
        for sequence_name in GUEST_SEQUENCES:
            assert connection.execute(
                "SELECT has_sequence_privilege('gmfn', %s, 'USAGE,SELECT')",
                (f"public.{sequence_name}",),
            ).fetchone()[0]
        for table_name in MERCHANT_CHECKOUT_TABLES:
            assert connection.execute(
                "SELECT has_table_privilege('gmfn', %s, %s)",
                (f"public.{table_name}", "SELECT,INSERT,UPDATE,DELETE"),
            ).fetchone()[0]
        for sequence_name in MERCHANT_CHECKOUT_SEQUENCES:
            assert connection.execute(
                "SELECT has_sequence_privilege('gmfn', %s, 'USAGE,SELECT')",
                (f"public.{sequence_name}",),
            ).fetchone()[0]


def _assert_role_boundaries(migrator_url: str, application_url: str) -> None:
    with psycopg.connect(_psycopg_dsn(migrator_url), autocommit=True) as connection:
        assert connection.execute("SELECT current_user").fetchone()[0] == "gsn_migrator"
        assert connection.execute(
            "SELECT pg_has_role(current_user, 'gsn_taxonomy_owner', 'SET')"
        ).fetchone()[0]
        connection.execute("SET ROLE gsn_taxonomy_owner")
        assert connection.execute("SELECT current_user").fetchone()[0] == "gsn_taxonomy_owner"
        connection.execute("RESET ROLE")

    with psycopg.connect(_psycopg_dsn(application_url), autocommit=True) as connection:
        assert connection.execute("SELECT current_user").fetchone()[0] == "gmfn"
        assert not connection.execute(
            "SELECT pg_has_role(current_user, 'gsn_migrator', 'SET')"
        ).fetchone()[0]
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            connection.execute("SET ROLE gsn_migrator")

    with psycopg.connect(_psycopg_dsn(migrator_url), autocommit=True) as connection:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            connection.execute(
                "ALTER TABLE public.marketplace_shops "
                "ADD COLUMN migration_role_must_not_own INTEGER"
            )


def _assert_media_lineage_contract(application_url: URL) -> None:
    with psycopg.connect(_psycopg_dsn(application_url)) as connection:
        columns = {
            row[0]
            for row in connection.execute(
                """
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'marketplace_products'
                """
            )
        }
        assert MEDIA_LINEAGE_COLUMNS <= columns
        assert connection.execute(
            "SELECT has_table_privilege('gmfn', 'public.marketplace_products', 'SELECT,INSERT,UPDATE')"
        ).fetchone()[0]


def _assert_merchant_checkout_runtime_contract(application_url: URL) -> None:
    with psycopg.connect(_psycopg_dsn(application_url)) as connection:
        for table_name in MERCHANT_CHECKOUT_TABLES:
            assert connection.execute(
                "SELECT has_table_privilege('gmfn', %s, %s)",
                (f"public.{table_name}", "SELECT,INSERT,UPDATE,DELETE"),
            ).fetchone()[0]
        for sequence_name in MERCHANT_CHECKOUT_SEQUENCES:
            assert connection.execute(
                "SELECT has_sequence_privilege('gmfn', %s, 'USAGE,SELECT')",
                (f"public.{sequence_name}",),
            ).fetchone()[0]
        merchant_id = connection.execute(
            """
            INSERT INTO public.merchant_stripe_accounts
                (merchant_user_id, connected_account_id, created_at, updated_at)
            VALUES (2, 'acct_role_rehearsal', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            RETURNING id
            """
        ).fetchone()[0]
        assert merchant_id > 0
        connection.rollback()


def _assert_social_migration_data_contract(application_url: URL) -> None:
    with psycopg.connect(_psycopg_dsn(application_url), autocommit=True) as connection:
        account = connection.execute(
            """
            SELECT balance, reserved_balance
            FROM public.pipeline_credit_accounts
            WHERE id = 9901
            """
        ).fetchone()
        assert account == (12, 0)
        schedule = connection.execute(
            """
            SELECT enabled, pricing_status
            FROM public.social_publication_schedules
            WHERE id = 9901
            """
        ).fetchone()
        assert schedule == (False, "legacy_paused")
        assert connection.execute(
            "SELECT has_table_privilege('gmfn', 'public.pipeline_credit_accounts', 'SELECT,UPDATE')"
        ).fetchone()[0]
        read_balance = connection.execute(
            "SELECT balance FROM public.pipeline_credit_accounts WHERE id = 9901"
        ).fetchone()[0]
        assert read_balance == 12
        connection.execute(
            """
            UPDATE public.pipeline_credit_accounts
            SET balance = balance - 1, updated_at = CURRENT_TIMESTAMP
            WHERE id = 9901 AND balance >= 1
            """
        )
        assert connection.execute(
            "SELECT balance FROM public.pipeline_credit_accounts WHERE id = 9901"
        ).fetchone()[0] == 11


def test_recorded_product_inspection_role_separation() -> None:
    raw_admin_url = str(os.getenv("GSN_RPI_ROLE_ADMIN_URL", "") or "").strip()
    if not raw_admin_url:
        pytest.skip("GSN_RPI_ROLE_ADMIN_URL is required for the disposable role rehearsal")
    admin_url = make_url(raw_admin_url)
    if admin_url.get_backend_name() != "postgresql":
        raise RuntimeError("Recorded Product Inspection role rehearsal requires PostgreSQL")
    if str(admin_url.host or "").lower() not in {"127.0.0.1", "localhost"}:
        raise RuntimeError("Role rehearsal refuses non-local PostgreSQL")
    database_name = str(admin_url.database or "")
    if not database_name.startswith(DATABASE_PREFIX):
        raise RuntimeError("Role rehearsal refuses a database without its disposable prefix")

    backend_root = Path(__file__).resolve().parents[1]
    passwords = _create_roles(admin_url, database_name)
    migrator_url = _role_url(admin_url, "gsn_migrator", passwords["gsn_migrator"])
    application_url = _role_url(admin_url, "gmfn", passwords["gmfn"])

    base = _run_alembic(
        backend_root,
        runtime_url=application_url,
        migrator_url=migrator_url,
        target="20261214_asp01_sources",
        application_role="gmfn",
        bootstrap=True,
    )
    assert base.returncode == 0, base.stdout + base.stderr
    _prepare_parent_ownership_and_references(admin_url)
    _seed_parent_rows(application_url)

    migrated = _run_alembic(
        backend_root,
        runtime_url=application_url,
        migrator_url=migrator_url,
        target="head",
        expected_current_revision="20261214_asp01_sources",
    )
    assert migrated.returncode == 0, migrated.stdout + migrated.stderr
    _assert_migration_contract(admin_url)
    _assert_role_boundaries(migrator_url, application_url)
    _assert_media_lineage_contract(application_url)
    _assert_merchant_checkout_runtime_contract(application_url)
    _assert_social_migration_data_contract(application_url)
    inspection_id, event_id = _exercise_application_identity(application_url)

    repeated = _run_alembic(
        backend_root,
        runtime_url=application_url,
        migrator_url=migrator_url,
        target="head",
        expected_current_revision=EXPECTED_MIGRATION_HEAD,
    )
    assert repeated.returncode == 0, repeated.stdout + repeated.stderr
    with psycopg.connect(_psycopg_dsn(application_url)) as connection:
        assert connection.execute(
            "SELECT count(*) FROM recorded_product_inspections WHERE id = %s",
            (inspection_id,),
        ).fetchone()[0] == 1
        assert connection.execute(
            "SELECT count(*) FROM recorded_product_inspection_events WHERE id = %s",
            (event_id,),
        ).fetchone()[0] == 1

    downgraded = _run_alembic(
        backend_root,
        runtime_url=application_url,
        migrator_url=migrator_url,
        target="20261214_public_guest_notifications",
        operation="downgrade",
        expected_current_revision=EXPECTED_MIGRATION_HEAD,
    )
    assert downgraded.returncode == 0, downgraded.stdout + downgraded.stderr
    with psycopg.connect(_psycopg_dsn(migrator_url)) as connection:
        assert connection.execute(
            "SELECT version_num FROM public.alembic_version"
        ).fetchone()[0] == "20261214_public_guest_notifications"
        columns = {
            row[0]
            for row in connection.execute(
                """
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'marketplace_products'
                """
            )
        }
        assert not MEDIA_LINEAGE_COLUMNS & columns
        shop_columns = {
            row[0]
            for row in connection.execute(
                """
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'marketplace_shops'
                """
            )
        }
        assert not BUSINESS_IDENTITY_COLUMNS & shop_columns
        pool_columns = {
            row[0]
            for row in connection.execute(
                """
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'pool_events'
                """
            )
        }
        assert not POOL_DISBURSEMENT_COLUMNS & pool_columns
    with psycopg.connect(_psycopg_dsn(application_url)) as connection:
        assert connection.execute(
            "SELECT count(*) FROM recorded_product_inspections WHERE id = %s",
            (inspection_id,),
        ).fetchone()[0] == 1

    restored = _run_alembic(
        backend_root,
        runtime_url=application_url,
        migrator_url=migrator_url,
        target="head",
        expected_current_revision="20261214_public_guest_notifications",
    )
    assert restored.returncode == 0, restored.stdout + restored.stderr
    _assert_media_lineage_contract(application_url)
