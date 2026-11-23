from __future__ import annotations

import argparse
from dataclasses import replace
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
from typing import Mapping

import psycopg
from psycopg import sql
from sqlalchemy.engine import make_url

from tools.taxonomy_clone_contract import (
    APPROVED_REPAIR_BASELINE_SHA,
    APPROVED_REPAIR_MIGRATION_SHA256,
    CloneIdentity,
    CloneSafetyError,
    PARENT_REVISION,
    REPAIR_REVISION,
    reject_inherited_application_credentials,
    safe_json,
    validate_clone_target,
)
from tools.taxonomy_clone_verifier import verify_clone


BACKEND_ROOT = Path(__file__).resolve().parents[1]
ROLE_NAMES = (
    "gsn_taxonomy_owner",
    "gsn_migrator",
    "gsn_runtime",
    "gsn_taxonomy_authority",
)


def _psycopg_url(database_url: str) -> str:
    return database_url.replace("postgresql+psycopg://", "postgresql://", 1)


def _role_url(admin_url: str, *, role: str, password: str) -> str:
    parsed = make_url(admin_url)
    return parsed.set(
        drivername="postgresql+psycopg",
        username=role,
        password=password,
    ).render_as_string(hide_password=False)


def _git_sha() -> str:
    result = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        cwd=BACKEND_ROOT.parent,
        check=True,
        capture_output=True,
        text=True,
        timeout=15,
    )
    return result.stdout.strip()


def validate_approved_repair_payload(*, git_sha: str) -> None:
    ancestry = subprocess.run(
        ["git", "merge-base", "--is-ancestor", APPROVED_REPAIR_BASELINE_SHA, git_sha],
        cwd=BACKEND_ROOT.parent,
        capture_output=True,
        text=True,
        timeout=15,
    )
    if ancestry.returncode != 0:
        raise CloneSafetyError("Rehearsal package does not descend from the approved repair baseline")
    migration_path = BACKEND_ROOT / "alembic" / "versions" / "20261122_repair_commerce_taxonomy_installation.py"
    migration_digest = hashlib.sha256(migration_path.read_bytes()).hexdigest()
    if migration_digest != APPROVED_REPAIR_MIGRATION_SHA256:
        raise CloneSafetyError("Approved corrective migration payload has changed")


def validate_runner_environment(
    *,
    environment: Mapping[str, str],
    identity: CloneIdentity,
    database_url: str,
    git_sha: str,
) -> None:
    reject_inherited_application_credentials(environment)
    expected_sha = str(environment.get("REHEARSAL_CANDIDATE_SHA", "") or "").strip()
    if git_sha != expected_sha:
        raise CloneSafetyError("Checked-out runner commit does not match REHEARSAL_CANDIDATE_SHA")
    validate_clone_target(
        database_url=database_url,
        identity=identity,
        actual_clone_id=str(environment.get("REHEARSAL_CLONE_ID", "") or "").strip(),
        actual_environment_id=str(environment.get("REHEARSAL_ENVIRONMENT_ID", "") or "").strip(),
        actual_candidate_sha=expected_sha,
    )
    if identity.expected_revision != PARENT_REVISION:
        raise CloneSafetyError("Write-capable rehearsal runner requires the approved starting revision")


def bootstrap_clone_roles(admin_url: str, database_name: str) -> dict[str, str]:
    passwords = {
        "gsn_migrator": secrets.token_urlsafe(32),
        "gsn_runtime": secrets.token_urlsafe(32),
        "gsn_taxonomy_authority": secrets.token_urlsafe(32),
    }
    with psycopg.connect(_psycopg_url(admin_url)) as connection:
        current_role = connection.execute(
            """
            SELECT rolname, rolsuper, rolcreaterole
            FROM pg_roles
            WHERE rolname = current_user
            """
        ).fetchone()
        if current_role is None or not (bool(current_role[1]) or bool(current_role[2])):
            raise CloneSafetyError("Clone administrator cannot create the restricted taxonomy roles")
        existing = {
            str(row[0])
            for row in connection.execute(
                "SELECT rolname FROM pg_roles WHERE rolname = ANY(%s)",
                (list(ROLE_NAMES),),
            )
        }
        if existing:
            raise CloneSafetyError(
                "Clone role bootstrap refused an existing or partial role contract: "
                + ", ".join(sorted(existing))
            )

        connection.execute("CREATE ROLE gsn_taxonomy_owner NOLOGIN NOINHERIT")
        for role_name in passwords:
            connection.execute(
                sql.SQL(
                    "CREATE ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE "
                    "NOREPLICATION NOBYPASSRLS NOINHERIT"
                ).format(sql.Identifier(role_name))
            )
            connection.execute(
                sql.SQL("ALTER ROLE {} PASSWORD %s").format(sql.Identifier(role_name)),
                (passwords[role_name],),
            )
        connection.execute("GRANT gsn_taxonomy_owner TO gsn_migrator")
        for role_name in passwords:
            connection.execute(
                sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(
                    sql.Identifier(database_name),
                    sql.Identifier(role_name),
                )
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
        connection.execute(
            "GRANT USAGE, CREATE ON SCHEMA public TO gsn_migrator WITH GRANT OPTION"
        )
        connection.execute(
            "GRANT USAGE, CREATE ON SCHEMA public TO gsn_taxonomy_owner"
        )
        connection.execute(
            "GRANT USAGE ON SCHEMA public TO gsn_runtime, gsn_taxonomy_authority"
        )
        connection.execute(
            "GRANT REFERENCES ON TABLE public.users, public.marketplace_shops, "
            "public.marketplace_products TO gsn_migrator"
        )
    return passwords


def run_repair(migrator_url: str) -> None:
    environment = os.environ.copy()
    environment.pop("DATABASE_URL", None)
    environment["MIGRATION_DATABASE_URL"] = migrator_url
    result = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", REPAIR_REVISION],
        cwd=BACKEND_ROOT,
        env=environment,
        capture_output=True,
        text=True,
        timeout=600,
    )
    if result.returncode != 0:
        raise CloneSafetyError("Taxonomy repair command failed without exposing database output")


def verify_application_startup(runtime_url: str) -> None:
    environment = os.environ.copy()
    environment.update(
        {
            "DATABASE_URL": runtime_url,
            "GMFN_AUTO_CREATE_SCHEMA": "0",
            "GMFN_DEV_MODE": "0",
            "GSN_COMMERCE_TAXONOMY_OWNER_API_ENABLED": "false",
            "GSN_COMMERCE_TAXONOMY_ADMIN_API_ENABLED": "false",
            "GSN_COMMERCE_TAXONOMY_PUBLICATION_ENABLED": "false",
            "GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED": "false",
        }
    )
    environment.pop("MIGRATION_DATABASE_URL", None)
    result = subprocess.run(
        [
            sys.executable,
            "-c",
            "from fastapi.testclient import TestClient; "
            "from app.main import app; "
            "response = TestClient(app).get('/health'); "
            "assert response.status_code == 200, response.text",
        ],
        cwd=BACKEND_ROOT,
        env=environment,
        capture_output=True,
        text=True,
        timeout=90,
    )
    if result.returncode != 0:
        raise CloneSafetyError("Application startup check failed without exposing database output")


def execute_rehearsal(
    *,
    identity: CloneIdentity,
    admin_url: str,
    environment: Mapping[str, str],
    git_sha: str,
) -> dict[str, object]:
    validate_runner_environment(
        environment=environment,
        identity=identity,
        database_url=admin_url,
        git_sha=git_sha,
    )
    validate_approved_repair_payload(git_sha=git_sha)

    before = verify_clone(
        database_url=admin_url,
        identity=identity,
        phase="before",
        actual_clone_id=identity.clone_id,
        actual_environment_id=identity.environment_id,
        actual_candidate_sha=identity.candidate_sha,
        environment=environment,
    )
    passwords = bootstrap_clone_roles(admin_url, identity.database_name)
    migrator_url = _role_url(
        admin_url,
        role="gsn_migrator",
        password=passwords["gsn_migrator"],
    )
    runtime_url = _role_url(
        admin_url,
        role="gsn_runtime",
        password=passwords["gsn_runtime"],
    )
    run_repair(migrator_url)
    after_identity = replace(identity, expected_revision=REPAIR_REVISION)
    after = verify_clone(
        database_url=admin_url,
        identity=after_identity,
        phase="after",
        actual_clone_id=identity.clone_id,
        actual_environment_id=identity.environment_id,
        actual_candidate_sha=identity.candidate_sha,
        baseline_fingerprints=before["business_fingerprints"],
        environment=environment,
    )
    verify_application_startup(runtime_url)
    return {
        "status": "passed",
        "clone_id": identity.clone_id,
        "environment_id": identity.environment_id,
        "candidate_sha": identity.candidate_sha,
        "before_revision": before["alembic_revision"],
        "after_revision": after["alembic_revision"],
        "business_table_count": len(before["business_fingerprints"]),
        "business_records_unchanged": True,
        "taxonomy_inventory": after["taxonomy_inventory"],
        "application_startup": "passed",
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Fail-closed runner for the protected taxonomy clone rehearsal")
    parser.add_argument("--identity", required=True)
    parser.add_argument("--output", required=True)
    arguments = parser.parse_args(argv)
    try:
        identity = CloneIdentity.from_file(arguments.identity)
        admin_url = str(os.environ.get("REHEARSAL_ADMIN_DATABASE_URL", "") or "").strip()
        report = execute_rehearsal(
            identity=identity,
            admin_url=admin_url,
            environment=os.environ,
            git_sha=_git_sha(),
        )
        Path(arguments.output).write_text(json.dumps(report, indent=2, sort_keys=True), encoding="utf-8")
        print(safe_json(report))
        return 0
    except Exception as exc:
        print(safe_json({"status": "failed", "error": str(exc)}), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
