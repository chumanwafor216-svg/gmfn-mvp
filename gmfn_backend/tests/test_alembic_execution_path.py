from pathlib import Path

import pytest

from app.alembic_execution import database_url_from_environment


def test_required_migration_path_selects_dedicated_url(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://runtime.invalid/gsn")
    monkeypatch.setenv("GSN_MIGRATION_REQUIRED", "1")
    monkeypatch.setenv(
        "GSN_MIGRATION_DATABASE_URL",
        "postgresql://migrator.invalid/gsn",
    )

    assert database_url_from_environment() == "postgresql://migrator.invalid/gsn"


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
