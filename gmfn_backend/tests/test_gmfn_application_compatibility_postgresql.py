from __future__ import annotations

import os
from pathlib import Path
import secrets
import subprocess
import sys

import psycopg
from psycopg import sql
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL, make_url
from sqlalchemy.pool import NullPool

from gate3.test_deployment_rehearsal import (
    _apply_rehearsal_runtime_grants,
    _create_roles,
    _driver_url,
    _run_isolated,
)


TAXONOMY_READ_TABLES = {
    "commerce_taxonomy_releases",
    "commerce_taxonomy_concepts",
    "commerce_taxonomy_concept_versions",
    "commerce_taxonomy_terms",
    "commerce_taxonomy_redirects",
    "commerce_taxonomy_proposals",
    "marketplace_product_capabilities",
}
TAXONOMY_CAPABILITY_WRITE_TABLES = {
    "marketplace_shop_capabilities",
    "marketplace_shop_capability_availability",
    "marketplace_shop_capability_coverage",
}
PUBLIC_DISCOVERY_READ_TABLES = {
    "marketplace_public_discovery_publications",
    "marketplace_public_discovery_enquiries",
    "marketplace_products",
    "marketplace_shops",
    "shop_voice_attachments",
    "user_settings",
    "users",
}
PUBLIC_DISCOVERY_WRITE_TABLES = {
    "marketplace_public_discovery_search_events": {"INSERT"},
    "marketplace_public_discovery_enquiries": {"INSERT"},
    "notifications": {"SELECT", "INSERT", "UPDATE"},
    "whatsapp_notification_deliveries": {"SELECT", "INSERT", "UPDATE"},
}


def _engine(url: str):
    return create_engine(url, poolclass=NullPool)


def _grant_table(connection, table_name: str, privileges: set[str], role: str = "gmfn") -> None:
    # Names and privilege values come only from the fixed contract constants
    # above; use SQLAlchemy text because this connection is SQLAlchemy-backed.
    permission_list = ", ".join(sorted(privileges))
    connection.execute(
        text(f'GRANT {permission_list} ON TABLE public."{table_name}" TO "{role}"')
    )
    sequence_name = connection.execute(
        text("SELECT pg_get_serial_sequence(:table_name, 'id')"),
        {"table_name": f"public.{table_name}"},
    ).scalar_one_or_none()
    if sequence_name and "INSERT" in privileges:
        connection.execute(
            text(f'GRANT USAGE, SELECT ON SEQUENCE {sequence_name} TO "{role}"')
        )


def _create_gmfn_role(admin_url: URL, database_name: str) -> str:
    password = secrets.token_urlsafe(24)
    with psycopg.connect(
        admin_url.set(drivername="postgresql").render_as_string(hide_password=False),
        autocommit=True,
    ) as connection:
        connection.execute(
            sql.SQL(
                "CREATE ROLE gmfn LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE "
                "NOREPLICATION NOBYPASSRLS NOINHERIT PASSWORD {}"
            ).format(sql.Literal(password))
        )
        connection.execute(
            sql.SQL("GRANT CONNECT ON DATABASE {} TO gmfn").format(
                sql.Identifier(database_name)
            )
        )
    return password


def _apply_gmfn_grants(admin_url: str) -> None:
    from gate3.test_deployment_rehearsal import (
        REPRESENTATIVE_RUNTIME_READS,
        REPRESENTATIVE_RUNTIME_WRITES,
    )

    engine = _engine(admin_url)
    try:
        with engine.begin() as connection:
            for table_name in sorted(REPRESENTATIVE_RUNTIME_READS):
                _grant_table(connection, table_name, {"SELECT"})
            for table_name, privileges in REPRESENTATIVE_RUNTIME_WRITES.items():
                _grant_table(connection, table_name, set(privileges))
            for table_name in sorted(TAXONOMY_READ_TABLES):
                _grant_table(connection, table_name, {"SELECT"})
            for table_name in sorted(TAXONOMY_CAPABILITY_WRITE_TABLES):
                _grant_table(connection, table_name, {"SELECT", "INSERT", "UPDATE", "DELETE"})
            for table_name in sorted(PUBLIC_DISCOVERY_READ_TABLES):
                _grant_table(connection, table_name, {"SELECT"})
            for table_name, privileges in PUBLIC_DISCOVERY_WRITE_TABLES.items():
                _grant_table(connection, table_name, set(privileges))
            connection.execute(text("REVOKE CREATE ON SCHEMA public FROM gmfn"))
            connection.execute(text("GRANT USAGE ON SCHEMA public TO gmfn"))
    finally:
        engine.dispose()


def _seed_application_case(migrator_url: str, authority_url: str) -> None:
    # Seed through the migration owner rather than importing the normal pytest
    # SQLite fixture. This keeps the application process and every seed write on
    # the same disposable PostgreSQL schema.
    from app.core.security import get_password_hash

    engine = _engine(migrator_url)
    try:
        with engine.begin() as connection:
            connection.execute(
                text(
                    """
                    INSERT INTO users (
                        id, email, hashed_password, display_name, role, gmfn_id,
                        phone_e164, phone_verified_at, merchant_visibility_level,
                        personal_pool_balance, trust_score
                    ) VALUES (
                        1, :email, :password, 'Compatibility Owner', 'admin',
                        'GMFN-U-DISCOVERY', '+447700900123', now(), 'standard', 0, 50
                    )
                    """
                ),
                {
                    "email": "gmfn-compat-owner@example.test",
                    "password": get_password_hash("Gmfn-compat-pass-123"),
                },
            )
            connection.execute(
                text(
                    """
                    INSERT INTO clans (
                        id, name, marketplace_name, community_code, invite_code,
                        created_by_user_id, status, invite_uses
                    ) VALUES (
                        1, 'Compatibility Community', 'Compatibility Market',
                        'GMFN-C-COMPAT', 'COMPAT-INVITE', 1, 'active', 0
                    )
                    """
                )
            )
            connection.execute(
                text(
                    "INSERT INTO clan_memberships (id, clan_id, user_id, role) "
                    "VALUES (1, 1, 1, 'admin')"
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO user_settings (
                        id, user_id, show_phone_public, show_whatsapp_public,
                        show_telegram_public, show_shop_public
                    ) VALUES (1, 1, false, false, false, true)
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO marketplace_shops (
                        id, clan_id, owner_user_id, shop_name, description,
                        whatsapp_number, is_active
                    ) VALUES (
                        1, 1, 1, 'Safe Repairs', 'General repair services',
                        '+441234567890', true
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO marketplace_products (
                        id, clan_id, shop_id, seller_user_id, title, description,
                        price, currency, image_url, visibility_mode, is_active
                    ) VALUES (
                        1, 1, 1, 1, 'Mobile phone repair',
                        'Screen and battery repair', '25', 'GBP',
                        'https://example.invalid/phone.jpg', 'community_visible', true
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO marketplace_public_discovery_publications (
                        id, public_id, shop_id, product_id, owner_user_id, state,
                        authority_version, authority_source, notice_version,
                        published_at
                    ) VALUES (
                        1, 'pd_visible', 1, 1, 1, 'published',
                        'public-discovery-v1', 'owner_confirmed',
                        'legacy-confirmation-v1', now()
                    )
                    """
                )
            )
            connection.execute(text("SET ROLE gsn_taxonomy_owner"))
            connection.execute(
                text(
                    """
                    INSERT INTO commerce_taxonomy_releases (
                        id, public_id, version_number, status, languages_json,
                        steward_user_id, published_by_user_id, published_at,
                        backup_steward_name, safety_reviewer_name
                    ) VALUES (
                        1, 'taxonomy-release-v1', 1, 'draft', '["en","en-NG"]',
                        1, NULL, NULL, 'Backup steward', 'Safety reviewer'
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO commerce_taxonomy_concepts (id, public_id, created_by_user_id)
                    VALUES (1, 'taxonomy-phone-repair', 1)
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO commerce_taxonomy_concept_versions (
                        id, release_id, concept_id, canonical_label, description,
                        concept_kind, sensitivity, lifecycle_status, sort_order,
                        created_by_user_id
                    ) VALUES (
                        1, 1, 1, 'Phone repairs', 'Repairs phones and tablets.',
                        'service', 'standard', 'active', 1, 1
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO commerce_taxonomy_terms (
                        id, release_id, concept_id, locale, term, normalized_term,
                        term_kind, review_status, reviewed_by_user_id, reviewed_at,
                        created_by_user_id
                    ) VALUES
                        (1, 1, 1, 'en', 'Phone repairs', 'phone repairs',
                         'canonical', 'approved', 1, now(), 1),
                        (2, 1, 1, 'en-NG', 'Phone repairs', 'phone repairs',
                         'canonical', 'approved', 1, now(), 1)
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO marketplace_shop_capabilities (
                        id, public_id, shop_id, concept_id, taxonomy_release_id,
                        owner_description, normalized_description, role_code,
                        mapping_status, claim_basis, is_active, created_by_user_id
                    ) VALUES (
                        1, 'capability-phone-repair', 1, 1, 1,
                        'Repairs phones and tablets', 'repairs phones and tablets',
                        'repairs', 'owner_selected', 'owner_declared', true, 1
                    )
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO marketplace_shop_capability_availability (
                        id, capability_id, availability_status
                    ) VALUES (1, 1, 'available')
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO marketplace_shop_capability_coverage (
                        id, capability_id, scope_type, country_code, region_name
                    ) VALUES (1, 1, 'region', 'NG', 'Enugu')
                    """
                )
            )
            connection.execute(
                text(
                    """
                    INSERT INTO marketplace_product_capabilities (
                        id, product_id, concept_id, taxonomy_release_id,
                        mapping_status, mapped_by_user_id
                    ) VALUES (1, 1, 1, 1, 'owner_selected', 1)
                    """
                )
            )
            for table_name in (
                "commerce_taxonomy_releases", "commerce_taxonomy_concepts",
                "commerce_taxonomy_concept_versions", "commerce_taxonomy_terms",
                "marketplace_shop_capabilities", "marketplace_shop_capability_availability",
                "marketplace_shop_capability_coverage", "marketplace_product_capabilities",
            ):
                sequence_name = connection.execute(
                    text("SELECT pg_get_serial_sequence(:table_name, 'id')"),
                    {"table_name": f"public.{table_name}"},
                ).scalar_one_or_none()
                if sequence_name:
                    connection.execute(text(f"SELECT setval('{sequence_name}', 1, true)"))
            connection.execute(text("RESET ROLE"))
            for table_name in (
                "users", "clans", "clan_memberships", "user_settings",
                "marketplace_shops", "marketplace_products",
                "marketplace_public_discovery_publications",
            ):
                sequence_name = connection.execute(
                    text("SELECT pg_get_serial_sequence(:table_name, 'id')"),
                    {"table_name": f"public.{table_name}"},
                ).scalar_one_or_none()
                if sequence_name:
                    connection.execute(text(f"SELECT setval('{sequence_name}', 1, true)"))
        authority_engine = _engine(authority_url)
        try:
            with authority_engine.begin() as authority_connection:
                status = authority_connection.execute(
                    text(
                        "SELECT release_status FROM gsn_taxonomy_authority.publish_release_v1("
                        ":public_id, :actor_user_id)"
                    ),
                    {"public_id": "taxonomy-release-v1", "actor_user_id": 1},
                ).scalar_one()
                if status != "published":
                    raise RuntimeError(f"Disposable authority publish returned {status!r}")
        finally:
            authority_engine.dispose()
    finally:
        engine.dispose()


def _run_application(gmfn_url: str, artifact_dir: Path) -> subprocess.CompletedProcess[str]:
    backend_root = Path(__file__).resolve().parents[1]
    child_env = {
        key: value
        for key, value in os.environ.items()
        if key.upper()
        in {
            "ALLUSERSPROFILE", "APPDATA", "COMSPEC", "HOMEDRIVE", "HOMEPATH",
            "LOCALAPPDATA", "NUMBER_OF_PROCESSORS", "OS", "PATH", "PATHEXT",
            "PROCESSOR_ARCHITECTURE", "PROGRAMDATA", "PROGRAMFILES",
            "PROGRAMFILES(X86)", "SYSTEMDRIVE", "SYSTEMROOT", "TEMP", "TMP",
            "USERDOMAIN", "USERNAME", "USERPROFILE", "WINDIR",
        }
    }
    child_env.update(
        {
            "DATABASE_URL": gmfn_url,
            "SECRET_KEY": "gmfn-compatibility-disposable-secret",
            "GMFN_DEV_MODE": "false",
            "GMFN_AUTO_CREATE_SCHEMA": "false",
            "GMFN_ENABLE_RECONCILIATION_LOOP": "false",
            "GSN_ENABLE_SPOTLIGHT_RETENTION_LOOP": "false",
            "GSN_RUNTIME_MEMORY_LOGGING": "false",
            "GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED": "true",
            "GSN_SHOP_PRIVACY_AUTHORITY_V1_ENABLED": "true",
            "GSN_COMMERCE_TAXONOMY_OWNER_API_ENABLED": "true",
            "GSN_COMMERCE_TAXONOMY_ADMIN_API_ENABLED": "false",
            "GSN_COMMERCE_TAXONOMY_PUBLICATION_ENABLED": "false",
            "GSN_TRUSTSLIP_V1_SNAPSHOT_WRITES_ENABLED": "false",
            "GMFN_UPLOADS_DIR": str(artifact_dir / "uploads"),
            "PYTHONIOENCODING": "utf-8",
        }
    )
    return subprocess.run(
        [sys.executable, str(backend_root / "tools" / "gmfn_application_compatibility_process.py")],
        cwd=backend_root,
        env=child_env,
        text=True,
        capture_output=True,
        check=False,
        timeout=180,
    )


def test_gmfn_application_compatibility_against_disposable_postgresql(tmp_path: Path) -> None:
    raw_admin_url = str(os.getenv("GSN_COMPATIBILITY_ADMIN_URL", "") or "").strip()
    if not raw_admin_url:
        pytest.skip("GSN_COMPATIBILITY_ADMIN_URL is required")
    admin_url = make_url(raw_admin_url)
    if admin_url.get_backend_name() != "postgresql":
        raise RuntimeError("Compatibility proof requires PostgreSQL")
    if str(admin_url.host or "").lower() not in {"127.0.0.1", "localhost"}:
        raise RuntimeError("Compatibility proof refuses non-local PostgreSQL")
    database_name = str(admin_url.database or "")
    if not database_name.startswith("gsn_compatibility_"):
        raise RuntimeError("Compatibility proof requires a disposable database prefix")

    passwords = _create_roles(admin_url, database_name)
    gmfn_password = _create_gmfn_role(admin_url, database_name)
    migrator_url = _driver_url(
        admin_url, username="gsn_migrator", password=passwords["gsn_migrator"]
    )
    gmfn_url = _driver_url(admin_url, username="gmfn", password=gmfn_password)
    authority_url = _driver_url(
        admin_url,
        username="gsn_taxonomy_authority",
        password=passwords["gsn_taxonomy_authority"],
    )
    migration = _run_isolated(
        migrator_url,
        mode="migrate",
        artifact_dir=tmp_path / "migration",
    )
    assert migration.returncode == 0, migration.stdout + migration.stderr
    _apply_rehearsal_runtime_grants(migrator_url)
    _seed_application_case(migrator_url, authority_url)
    _apply_gmfn_grants(raw_admin_url)

    application = _run_application(gmfn_url, tmp_path / "application")
    print(application.stdout)
    if application.stderr:
        print(application.stderr)
    assert application.returncode == 0, application.stdout + application.stderr
    assert "GMFN_APPLICATION_COMPATIBILITY_COMPLETE" in application.stdout
