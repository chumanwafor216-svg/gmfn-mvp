from __future__ import annotations

import os
from pathlib import Path
import shutil
import subprocess
import sys

import psycopg
import pytest
from sqlalchemy.engine import make_url

from gate3.test_deployment_rehearsal import _create_roles, _driver_url


REPOSITORY_ROOT = Path(__file__).resolve().parents[2]


def test_render_migrations_require_and_isolate_migration_connection() -> None:
    render_yaml = (REPOSITORY_ROOT / "render.yaml").read_text(encoding="utf-8")

    assert 'key: DATABASE_URL' in render_yaml
    assert 'key: GSN_MIGRATION_DATABASE_URL' in render_yaml
    assert 'key: GSN_MIGRATION_DATABASE_URL\n        sync: false' in render_yaml

    pre_deploy_start = render_yaml.index("preDeployCommand:")
    pre_deploy = render_yaml[pre_deploy_start:]
    assert 'GSN_MIGRATION_DATABASE_URL' in pre_deploy
    assert 'GSN_MIGRATION_DATABASE_URL is required for migrations' in pre_deploy
    assert 'DATABASE_URL="$GSN_MIGRATION_DATABASE_URL" alembic upgrade head' in pre_deploy


def test_application_database_binding_is_not_replaced_by_migration_secret() -> None:
    render_yaml = (REPOSITORY_ROOT / "render.yaml").read_text(encoding="utf-8")
    service_body = render_yaml.split("  - type: web", 2)[1]
    service_body = service_body.split("  - type: web", 1)[0]

    assert 'key: DATABASE_URL\n        fromDatabase:' in service_body
    assert 'key: GSN_MIGRATION_DATABASE_URL\n        sync: false' in service_body
    assert 'DATABASE_URL="$GSN_MIGRATION_DATABASE_URL" alembic upgrade head' in service_body


def _bash_command(command: str) -> list[str]:
    if os.name == "nt":
        git_bash = Path(r"C:\Program Files\Git\bin\bash.exe")
        if git_bash.exists():
            return [str(git_bash), "-lc", command]
    return [shutil.which("bash") or "bash", "-lc", command]


def test_render_migration_command_executes_with_migrator_against_disposable_postgresql() -> None:
    raw_admin_url = str(os.getenv("GSN_MIGRATION_EXECUTION_ADMIN_URL", "") or "").strip()
    if not raw_admin_url:
        pytest.skip("GSN_MIGRATION_EXECUTION_ADMIN_URL is required")

    admin_url = make_url(raw_admin_url)
    if admin_url.get_backend_name() != "postgresql":
        raise RuntimeError("Migration execution proof requires PostgreSQL")
    if str(admin_url.host or "").lower() not in {"127.0.0.1", "localhost"}:
        raise RuntimeError("Migration execution proof refuses non-local PostgreSQL")
    database_name = str(admin_url.database or "")
    if not database_name.startswith("gsn_render_migration_"):
        raise RuntimeError("Migration execution proof requires a disposable database prefix")

    passwords = _create_roles(admin_url, database_name)
    migrator_url = _driver_url(
        admin_url, username="gsn_migrator", password=passwords["gsn_migrator"]
    )
    runtime_url = _driver_url(
        admin_url, username="gsn_runtime", password=passwords["gsn_runtime"]
    )
    missing_secret_command = (
        'if [ -z "$GSN_MIGRATION_DATABASE_URL" ]; then '
        'echo "GSN_MIGRATION_DATABASE_URL is required for migrations" >&2; exit 1; fi; '
        'exit 2'
    )
    backend_root = REPOSITORY_ROOT / "gmfn_backend"
    base_environment = {
        **os.environ,
        "DATABASE_URL": runtime_url,
        "GSN_RUNTIME_DATABASE_URL": runtime_url,
        "GSN_MIGRATION_DATABASE_URL": migrator_url,
        "PYTHONIOENCODING": "utf-8",
    }

    missing_secret_environment = dict(base_environment)
    missing_secret_environment.pop("GSN_MIGRATION_DATABASE_URL")
    missing = subprocess.run(
        _bash_command(missing_secret_command),
        cwd=backend_root,
        env=missing_secret_environment,
        text=True,
        capture_output=True,
        check=False,
        timeout=180,
    )
    assert missing.returncode == 1
    assert "GSN_MIGRATION_DATABASE_URL is required for migrations" in missing.stderr
    assert migrator_url not in missing.stdout + missing.stderr

    migration_environment = dict(base_environment)
    migration_environment["DATABASE_URL"] = migrator_url
    executed = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=backend_root,
        env=migration_environment,
        text=True,
        capture_output=True,
        check=False,
        timeout=180,
    )
    assert executed.returncode == 0, executed.stdout + executed.stderr
    assert migrator_url not in executed.stdout + executed.stderr
    assert runtime_url not in executed.stdout + executed.stderr
    assert base_environment["DATABASE_URL"] == runtime_url

    with psycopg.connect(
        admin_url.set(drivername="postgresql").render_as_string(hide_password=False)
    ) as connection:
        assert connection.execute("SELECT version_num FROM alembic_version").fetchone()[0] == (
            "20261212_taxonomy_reconciliation"
        )

    with psycopg.connect(
        admin_url.set(
            drivername="postgresql",
            username="gsn_runtime",
            password=passwords["gsn_runtime"],
        ).render_as_string(hide_password=False)
    ) as runtime_connection:
        assert runtime_connection.execute("SELECT current_user").fetchone()[0] == "gsn_runtime"
