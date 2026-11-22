from __future__ import annotations

from app.db.migration_credentials import migration_database_url


def test_migration_database_url_takes_priority(monkeypatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://runtime.invalid/gsn")
    monkeypatch.setenv(
        "MIGRATION_DATABASE_URL",
        "postgresql://migrator.invalid/gsn",
    )

    assert migration_database_url() == "postgresql://migrator.invalid/gsn"


def test_runtime_database_url_remains_legacy_fallback(monkeypatch) -> None:
    monkeypatch.delenv("MIGRATION_DATABASE_URL", raising=False)
    monkeypatch.setenv("DATABASE_URL", "postgresql://runtime.invalid/gsn")

    assert migration_database_url() == "postgresql://runtime.invalid/gsn"


def test_missing_database_urls_remain_unconfigured(monkeypatch) -> None:
    monkeypatch.delenv("MIGRATION_DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)

    assert migration_database_url() == ""
