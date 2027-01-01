from pathlib import Path
import os
import re

import pytest

from app.alembic_execution import (
    EXPECTED_PARENT_TABLES,
    alembic_config_url,
    database_url_from_environment,
    migration_preflight_enabled,
    pending_migration_revisions,
    run_alembic_preparation,
    run_migration_preflight,
    verify_migration_preflight,
)


def test_required_migration_path_selects_dedicated_url(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://runtime.invalid/gsn")
    monkeypatch.setenv("GSN_MIGRATION_REQUIRED", "1")
    monkeypatch.setenv(
        "GSN_MIGRATION_DATABASE_URL",
        "postgresql://migrator.invalid/gsn",
    )

    assert database_url_from_environment() == "postgresql://migrator.invalid/gsn"


def test_alembic_config_url_escapes_percent_encoded_password():
    raw_url = "postgresql://migrator:p%40ss@internal.example/gmfn"

    assert alembic_config_url(raw_url) == "postgresql://migrator:p%%40ss@internal.example/gmfn"


def test_required_migration_path_fails_closed_when_secret_is_missing(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://runtime.invalid/gsn")
    monkeypatch.setenv("GSN_MIGRATION_REQUIRED", "true")
    monkeypatch.delenv("GSN_MIGRATION_DATABASE_URL", raising=False)

    with pytest.raises(RuntimeError, match="GSN_MIGRATION_DATABASE_URL is required"):
        database_url_from_environment()


def test_runtime_url_remains_the_default_without_migration_mode(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///runtime.db")
    monkeypatch.delenv("GSN_MIGRATION_REQUIRED", raising=False)
    monkeypatch.delenv("GSN_MIGRATION_DATABASE_URL", raising=False)

    assert database_url_from_environment() == "sqlite:///runtime.db"


def test_ambiguous_migration_secret_fails_closed(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "sqlite:///runtime.db")
    monkeypatch.delenv("GSN_MIGRATION_REQUIRED", raising=False)
    monkeypatch.setenv("GSN_MIGRATION_DATABASE_URL", "postgresql://migrator.invalid/gsn")

    with pytest.raises(RuntimeError, match="ambiguous Alembic execution"):
        database_url_from_environment()


def test_render_predeploy_command_requires_migration_mode():
    render_yaml = Path(__file__).resolve().parents[2] / "render.yaml"
    contents = render_yaml.read_text(encoding="utf-8")

    assert "preDeployCommand: sh -c 'GSN_MIGRATION_REQUIRED=1 alembic upgrade head'" in contents
    assert "key: GSN_MIGRATION_DATABASE_URL" in contents
    assert 'key: GMFN_RECORDED_PRODUCT_INSPECTION_ENABLED' in contents
    assert 'key: GMFN_RECORDED_INSPECTION_RETENTION_DAYS' in contents
    assert 'key: VITE_RECORDED_PRODUCT_INSPECTION_ENABLED' in contents
    assert 'value: "0"' in contents
    assert 'value: "7"' in contents


def test_render_and_workflow_migration_contract_matches_vault_graph():
    repository_root = Path(__file__).resolve().parents[2]
    render_contents = (repository_root / "render.yaml").read_text(encoding="utf-8")
    workflow_contents = (
        repository_root / ".github" / "workflows" / "render-deploy.yml"
    ).read_text(encoding="utf-8")
    env_contents = (
        repository_root / "gmfn_backend" / "alembic" / "env.py"
    ).read_text(encoding="utf-8")
    vault_contents = (
        repository_root
        / "gmfn_backend"
        / "alembic"
        / "versions"
        / "20261217_vault_logical_container.py"
    ).read_text(encoding="utf-8")
    appreciation_contents = (
        repository_root
        / "gmfn_backend"
        / "alembic"
        / "versions"
        / "20261217_digital_appreciation.py"
    ).read_text(encoding="utf-8")
    welcome_contents = (
        repository_root
        / "gmfn_backend"
        / "alembic"
        / "versions"
        / "20261217_vault_welcome_message.py"
    ).read_text(encoding="utf-8")
    latest_contents = (
        repository_root
        / "gmfn_backend"
        / "alembic"
        / "versions"
        / "20261218_vault_pilot_and_appreciation_access.py"
    ).read_text(encoding="utf-8")

    current_revision = re.search(
        r"key: GSN_MIGRATION_EXPECTED_CURRENT_REVISION\s*\n\s*value: ([^\s#]+)",
        render_contents,
    ).group(1)
    expected_head = re.search(
        r"key: GSN_MIGRATION_EXPECTED_HEAD\s*\n\s*value: ([^\s#]+)",
        render_contents,
    ).group(1)
    workflow_current_revision = re.search(
        r"GSN_MIGRATION_EXPECTED_CURRENT_REVISION:\s*([^\s#]+)",
        workflow_contents,
    ).group(1)
    workflow_expected_head = re.search(
        r"GSN_MIGRATION_EXPECTED_HEAD:\s*([^\s#]+)",
        workflow_contents,
    ).group(1)
    vault_parent = re.search(
        r"down_revision\s*=\s*[\"']([^\"']+)[\"']",
        vault_contents,
    ).group(1)
    vault_revision = re.search(
        r"revision\s*=\s*[\"']([^\"']+)[\"']",
        vault_contents,
    ).group(1)
    appreciation_revision = re.search(
        r"revision\s*=\s*[\"']([^\"']+)[\"']",
        appreciation_contents,
    ).group(1)
    appreciation_parent = re.search(
        r"down_revision\s*=\s*[\"']([^\"']+)[\"']",
        appreciation_contents,
    ).group(1)
    welcome_revision = re.search(
        r"revision\s*=\s*[\"']([^\"']+)[\"']",
        welcome_contents,
    ).group(1)
    welcome_parent = re.search(
        r"down_revision\s*=\s*[\"']([^\"']+)[\"']",
        welcome_contents,
    ).group(1)

    assert current_revision == "20261230_social_community_publishing_hardening"
    assert expected_head == "20270101_shop_business_identity"
    assert workflow_current_revision == current_revision
    assert workflow_expected_head == expected_head
    assert "OWNER_MEDIATED_COMMERCE_REVISIONS" in env_contents
    assert "prepare_merchant_checkout_schema()" in env_contents
    assert "drop_merchant_checkout_schema()" in env_contents
    assert vault_parent == "20261215_product_media_gallery"
    assert appreciation_revision == "20261217_digital_appreciation"
    assert appreciation_parent == vault_revision
    assert welcome_revision == "20261217_vault_welcome_message"
    assert welcome_parent == appreciation_revision
    assert "revision = \"20261218_vault_pilot_and_appreciation_access\"" in latest_contents
    assert "down_revision = \"20261217_vault_discussion_scope\"" in latest_contents


def test_vault_migration_uses_existing_owner_mediated_render_path():
    repository_root = Path(__file__).resolve().parents[2]
    env_contents = (repository_root / "gmfn_backend" / "alembic" / "env.py").read_text(
        encoding="utf-8"
    )
    migration_contents = (
        repository_root
        / "gmfn_backend"
        / "alembic"
        / "versions"
        / "20261217_vault_logical_container.py"
    ).read_text(encoding="utf-8")
    owner_contents = (
        repository_root / "gmfn_backend" / "app" / "alembic_guest_owner.py"
    ).read_text(encoding="utf-8")

    assert "prepare_vault_logical_container" in env_contents
    assert "prepare_vault_welcome_message" in env_contents
    assert "OWNER_MEDIATED_VAULT_REVISIONS" in env_contents
    assert "OWNER_MEDIATED_VAULT_VIDEO_REVISIONS" in env_contents
    assert "prepare_vault_video_parent_columns()" in env_contents
    assert "migration_preflight_enabled()" in migration_contents
    assert "drop_vault_logical_container" in migration_contents
    welcome_migration_contents = (
        repository_root
        / "gmfn_backend"
        / "alembic"
        / "versions"
        / "20261217_vault_welcome_message.py"
    ).read_text(encoding="utf-8")
    assert "migration_preflight_enabled()" in welcome_migration_contents
    assert "drop_vault_welcome_message" in welcome_migration_contents
    assert "_verify_owner_connection" in owner_contents
    assert "table_name=VAULT_BLOCK_TABLE" in owner_contents
    assert "ALTER TABLE public.vault_blocks" in owner_contents


def test_storage_migration_uses_owner_mediated_pipeline_credit_parent_grants():
    repository_root = Path(__file__).resolve().parents[2]
    env_contents = (repository_root / "gmfn_backend" / "alembic" / "env.py").read_text(
        encoding="utf-8"
    )
    owner_contents = (
        repository_root / "gmfn_backend" / "app" / "alembic_guest_owner.py"
    ).read_text(encoding="utf-8")

    assert {
        "pipeline_credit_accounts",
        "pipeline_credit_service_quotes",
        "pipeline_credit_service_spend_orders",
    }.issubset(EXPECTED_PARENT_TABLES)
    assert "prepare_pipeline_credit_parent_references" in env_contents
    assert "prepare_private_conversation_schema" in env_contents
    assert "GRANT REFERENCES ON TABLE public." in owner_contents
    assert "CREATE TABLE IF NOT EXISTS public.marketplace_private_conversations" in owner_contents
    assert "ADD COLUMN IF NOT EXISTS private_conversation_id INTEGER" in owner_contents


def test_private_conversation_downgrade_uses_existing_owner_mediated_path():
    repository_root = Path(__file__).resolve().parents[2]
    migration_contents = (
        repository_root
        / "gmfn_backend"
        / "alembic"
        / "versions"
        / "20261223_unified_private_conversations.py"
    ).read_text(encoding="utf-8")
    owner_contents = (
        repository_root / "gmfn_backend" / "app" / "alembic_guest_owner.py"
    ).read_text(encoding="utf-8")
    env_contents = (repository_root / "gmfn_backend" / "alembic" / "env.py").read_text(
        encoding="utf-8"
    )

    assert "migration_preflight_enabled()" in migration_contents
    assert "drop_private_conversation_schema" in env_contents
    assert "DROP INDEX IF EXISTS public." in owner_contents
    assert "DROP TABLE IF EXISTS public.marketplace_private_conversations" in owner_contents


def test_alembic_command_detection_supports_callable_and_legacy_sequence_forms():
    env_contents = (
        Path(__file__).resolve().parents[1] / "alembic" / "env.py"
    ).read_text(encoding="utf-8")

    assert "if callable(command):" in env_contents
    assert "isinstance(command, (tuple, list))" in env_contents


def test_required_migration_mode_enables_database_preflight(monkeypatch):
    monkeypatch.setenv("GSN_MIGRATION_REQUIRED", "1")
    assert migration_preflight_enabled() is True


class _FakeResult:
    def __init__(self, row=None, scalar=None, values=None):
        self._row = row
        self._scalar = scalar
        self._values = values or []

    def mappings(self):
        return self

    def one(self):
        return self._row

    def one_or_none(self):
        return self._row

    def scalar_one(self):
        return self._scalar

    def scalars(self):
        return self

    def all(self):
        return self._values


class _FakeConnection:
    class _Dialect:
        name = "postgresql"

    dialect = _Dialect()

    def __init__(self, current_revision="20261230_social_community_publishing_hardening"):
        self.session_commands = []
        self.current_revision = current_revision

    def execute(self, statement, params=None):
        sql = str(statement)
        if "server_version_num" in sql:
            return _FakeResult(
                row={
                    "database_name": "gmfn",
                    "current_user_name": "gsn_migrator",
                    "session_user_name": "gsn_migrator",
                    "ssl_enabled": "on",
                    "server_version_num": "180007",
                }
            )
        if "has_database_privilege" in sql:
            return _FakeResult(
                row={
                    "migrator_database_connect": True,
                    "migrator_database_create": True,
                    "migrator_schema_usage": True,
                    "migrator_schema_create": True,
                    "version_select": True,
                    "version_insert": True,
                    "version_update": True,
                    "version_delete": True,
                    "owner_database_create": True,
                    "owner_schema_usage": True,
                    "owner_schema_create": True,
                }
            )
        if "has_table_privilege" in sql:
            return _FakeResult(scalar=True)
        if "pg_get_userbyid(c.relowner)" in sql:
            return _FakeResult(row={"table_owner": "gsn_runtime"})
        if "FROM public.alembic_version" in sql:
            return _FakeResult(values=[self.current_revision])
        if "SELECT current_user" in sql:
            return _FakeResult(scalar="gsn_taxonomy_owner")
        raise AssertionError(f"unexpected verification query: {sql}")

    def exec_driver_sql(self, statement):
        self.session_commands.append(statement)
        return _FakeResult()


class _FakeRevision:
    def __init__(self, down_revision):
        self.down_revision = down_revision


class _FakeScriptDirectory:
    def get_heads(self):
        return (
            os.getenv("GSN_MIGRATION_EXPECTED_HEAD", "20270101_shop_business_identity"),
        )

    def get_revision(self, revision):
        revisions = {
            "20270101_shop_business_identity": "20261230_social_community_publishing_hardening",
            "20261230_social_community_publishing_hardening": "20261230_social_community_publishing",
            "20261230_social_community_publishing": "20261230_functional_passkeys",
            "20261230_functional_passkeys": "20261229_merchant_checkout",
            "20261229_merchant_checkout": "20261228_public_product_video_lineage",
            "20261228_public_product_video_lineage": "20261228_spotlight_moderation",
            "20261228_spotlight_moderation": "20261227_public_discovery_retry_protection",
            "20261227_public_discovery_retry_protection": "20261227_commerce_taxonomy_relationships",
            "20261227_commerce_taxonomy_relationships": "20261225_pool_disbursement_bank_evidence",
            "20261225_pool_disbursement_bank_evidence": "20261224_marketplace_request_activity_detail",
            "20261224_marketplace_request_activity_detail": "20261223_member_commerce_profile",
            "20261223_member_commerce_profile": "20261223_unified_private_conversations",
            "20261223_unified_private_conversations": "20261222_vault_preview_hosting",
            "20261222_vault_preview_hosting": "20261222_vault_video_refund_contract",
            "20261222_vault_video_refund_contract": "20261221_storage_retention_leases",
            "20261221_storage_retention_leases": "20261212_message_response_reactions",
            "20261214_asp01_sources": "20261213_social_publication",
            "20261213_social_publication": "20261212_recorded_product_inspection",
            "20261212_recorded_product_inspection": "20261212_message_response_reactions",
        }
        return _FakeRevision(revisions[revision])


def test_required_preflight_checks_identity_grants_and_pending_revision(monkeypatch):
    monkeypatch.setenv("GSN_MIGRATION_REQUIRED", "1")
    monkeypatch.setenv("GSN_APPLICATION_DATABASE_ROLE", "gsn_runtime")
    connection = _FakeConnection()

    result = verify_migration_preflight(connection, _FakeScriptDirectory())

    assert result["database"] == "gmfn"
    assert result["current_user"] == "gsn_migrator"
    assert result["pending_revision"] == "20270101_shop_business_identity"
    assert connection.session_commands == [
        'SET ROLE "gsn_taxonomy_owner"',
        "RESET ROLE",
    ]


def test_preflight_accepts_already_applied_head(monkeypatch):
    monkeypatch.setenv("GSN_MIGRATION_EXPECTED_CURRENT_REVISION", "20261212_message_response_reactions")
    monkeypatch.setenv("GSN_MIGRATION_EXPECTED_HEAD", "20261214_asp01_sources")
    connection = _FakeConnection(current_revision="20261214_asp01_sources")

    result = verify_migration_preflight(connection, _FakeScriptDirectory())

    assert result["current_revision"] == "20261214_asp01_sources"


def test_pending_migration_revisions_includes_owner_migrations_before_final_head():
    script_directory = _FakeScriptDirectory()

    assert pending_migration_revisions(
        script_directory,
        current_revision="20261212_message_response_reactions",
        head_revision="20261214_asp01_sources",
    ) == frozenset(
        {
            "20261214_asp01_sources",
            "20261213_social_publication",
            "20261212_recorded_product_inspection",
        }
    )


class _PreflightTransactionConnection:
    def __init__(self, in_transaction=False):
        self._in_transaction = in_transaction
        self.rollback_count = 0

    def in_transaction(self):
        return self._in_transaction

    def rollback(self):
        self.rollback_count += 1
        self._in_transaction = False


def test_preflight_rolls_back_only_its_autobegin_transaction(monkeypatch):
    def fake_verify(connection, script_directory):
        connection._in_transaction = True

    monkeypatch.setattr(
        "app.alembic_execution.verify_migration_preflight",
        fake_verify,
    )

    fresh_connection = _PreflightTransactionConnection()
    run_migration_preflight(fresh_connection, object())
    assert fresh_connection.rollback_count == 1
    assert fresh_connection.in_transaction() is False

    external_connection = _PreflightTransactionConnection(in_transaction=True)
    run_migration_preflight(external_connection, object())
    assert external_connection.rollback_count == 0
    assert external_connection.in_transaction() is True

    cli_connection = _PreflightTransactionConnection(in_transaction=True)
    run_migration_preflight(
        cli_connection,
        object(),
        caller_supplied_connection=False,
    )
    assert cli_connection.rollback_count == 1
    assert cli_connection.in_transaction() is False


class _PreparationTransactionConnection:
    def __init__(self, in_transaction=False):
        self._in_transaction = in_transaction
        self.commit_count = 0

    def in_transaction(self):
        return self._in_transaction

    def commit(self):
        self.commit_count += 1
        self._in_transaction = False


def _autobegin_preparation(connection):
    connection._in_transaction = True


def test_cli_preparation_commits_only_its_owned_transaction():
    connection = _PreparationTransactionConnection()

    run_alembic_preparation(
        connection,
        lambda: _autobegin_preparation(connection),
        caller_supplied_connection=False,
    )

    assert connection.commit_count == 1
    assert connection.in_transaction() is False


def test_injected_preparation_preserves_the_callers_transaction():
    connection = _PreparationTransactionConnection(in_transaction=True)

    run_alembic_preparation(
        connection,
        lambda: _autobegin_preparation(connection),
        caller_supplied_connection=True,
    )

    assert connection.commit_count == 0
    assert connection.in_transaction() is True


def test_injected_fresh_connection_keeps_preparation_inside_caller_boundary():
    connection = _PreparationTransactionConnection()

    run_alembic_preparation(
        connection,
        lambda: _autobegin_preparation(connection),
        caller_supplied_connection=True,
    )

    assert connection.commit_count == 0
    assert connection.in_transaction() is True
