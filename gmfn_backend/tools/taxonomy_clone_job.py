from __future__ import annotations

import argparse
from dataclasses import replace
import json
import os
from pathlib import Path
import sys

from tools.taxonomy_clone_contract import CloneIdentity, CloneSafetyError, REPAIR_REVISION, safe_json
from tools.taxonomy_clone_runner import _git_sha, execute_rehearsal, validate_runner_environment
from tools.taxonomy_clone_verifier import verify_clone


def _identity_from_environment() -> CloneIdentity:
    raw = str(os.environ.get("REHEARSAL_IDENTITY_JSON", "") or "").strip()
    if not raw:
        raise CloneSafetyError("Clone identity manifest is missing")
    payload = json.loads(raw)
    if not isinstance(payload, dict):
        raise CloneSafetyError("Clone identity manifest must contain one JSON object")
    return CloneIdentity.from_mapping(payload)


def verify_before_only(identity: CloneIdentity, database_url: str) -> dict[str, object]:
    validate_runner_environment(
        environment=os.environ,
        identity=identity,
        database_url=database_url,
        git_sha=_git_sha(),
    )
    report = verify_clone(
        database_url=database_url,
        identity=identity,
        phase="before",
        actual_clone_id=identity.clone_id,
        actual_environment_id=identity.environment_id,
        actual_candidate_sha=identity.candidate_sha,
        environment=os.environ,
    )
    return {
        "status": "passed",
        "mode": "verify-before",
        "clone_id": identity.clone_id,
        "environment_id": identity.environment_id,
        "candidate_sha": identity.candidate_sha,
        "alembic_revision": report["alembic_revision"],
        "business_table_count": len(report["business_fingerprints"]),
        "taxonomy_target_empty": True,
    }


def verify_after_only(identity: CloneIdentity, database_url: str, baseline_path: str) -> dict[str, object]:
    repaired_identity = replace(identity, expected_revision=REPAIR_REVISION)
    baseline = json.loads(Path(baseline_path).read_text(encoding="utf-8"))
    report = verify_clone(
        database_url=database_url,
        identity=repaired_identity,
        phase="after",
        actual_clone_id=identity.clone_id,
        actual_environment_id=identity.environment_id,
        actual_candidate_sha=identity.candidate_sha,
        baseline_fingerprints=baseline["business_fingerprints"],
        environment=os.environ,
    )
    return {key: value for key, value in report.items() if key != "business_fingerprints"}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Fail-closed taxonomy clone rehearsal job")
    parser.add_argument("--mode", choices=("repair", "verify-before", "verify-after"), required=True)
    parser.add_argument("--baseline")
    parser.add_argument("--output", required=True)
    arguments = parser.parse_args(argv)
    try:
        identity = _identity_from_environment()
        database_url = str(os.environ.get("REHEARSAL_ADMIN_DATABASE_URL", "") or "").strip()
        if arguments.mode == "repair":
            report = execute_rehearsal(
                identity=identity,
                admin_url=database_url,
                environment=os.environ,
                git_sha=_git_sha(),
            )
        elif arguments.mode == "verify-before":
            report = verify_before_only(identity, database_url)
        else:
            if not arguments.baseline:
                raise CloneSafetyError("After verification requires the protected baseline report")
            report = verify_after_only(identity, database_url, arguments.baseline)
        Path(arguments.output).write_text(json.dumps(report, indent=2, sort_keys=True), encoding="utf-8")
        print(safe_json(report))
        return 0
    except Exception as exc:
        print(safe_json({"status": "failed", "error": str(exc)}), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
