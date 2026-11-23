from __future__ import annotations

from dataclasses import replace
from decimal import Decimal
import hashlib
from pathlib import Path
from types import SimpleNamespace

import pytest

from tools.render_taxonomy_clone_rehearsal import (
    CONFIRMATION,
    RehearsalConfig,
    TaxonomyCloneRehearsal,
)
from tools.taxonomy_clone_contract import (
    APPROVED_REPAIR_BASELINE_SHA,
    CloneIdentity,
    CloneSafetyError,
    PARENT_REVISION,
    hostname_sha256,
    redact_text,
    validate_clone_target,
)
from tools import taxonomy_clone_runner
from tools.taxonomy_clone_runner import validate_approved_repair_payload, validate_runner_environment


PRODUCTION_HOST = "production-db.internal"
CLONE_HOST = "taxonomy-clone.internal"
PACKAGE_SHA = "a" * 40


def _identity(**overrides: str) -> CloneIdentity:
    values = {
        "clone_id": "dpg-clone000000000000001",
        "environment_id": "evm-isolated00000000001",
        "internal_hostname": CLONE_HOST,
        "database_name": "gmfn_clone",
        "expected_revision": PARENT_REVISION,
        "candidate_sha": PACKAGE_SHA,
        "production_hostname_sha256": hostname_sha256(PRODUCTION_HOST),
    }
    values.update(overrides)
    return CloneIdentity.from_mapping(values)


def _runner_environment(identity: CloneIdentity) -> dict[str, str]:
    return {
        "REHEARSAL_CANDIDATE_SHA": identity.candidate_sha,
        "REHEARSAL_CLONE_ID": identity.clone_id,
        "REHEARSAL_ENVIRONMENT_ID": identity.environment_id,
        "GSN_COMMERCE_TAXONOMY_OWNER_API_ENABLED": "false",
        "GSN_COMMERCE_TAXONOMY_ADMIN_API_ENABLED": "false",
        "GSN_COMMERCE_TAXONOMY_PUBLICATION_ENABLED": "false",
        "GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED": "false",
    }


def _config(**overrides: object) -> RehearsalConfig:
    values: dict[str, object] = {
        "owner_id": "tea-owner000000000000001",
        "project_id": "prj-project000000000001",
        "production_postgres_id": "dpg-production0000000001",
        "production_hostname_sha256": hostname_sha256(PRODUCTION_HOST),
        "candidate_sha": PACKAGE_SHA,
        "candidate_branch": "codex/taxonomy-repair-readiness-20261122",
        "restore_time": "2026-11-22T10:00:00Z",
        "region": "frankfurt",
        "confirmation": CONFIRMATION,
        "approved_max_usd": Decimal("100"),
        "estimated_max_usd": Decimal("50"),
    }
    values.update(overrides)
    config = RehearsalConfig(**values)
    config.validate()
    return config


def test_contract_rejects_production_host_wrong_identity_environment_and_commit() -> None:
    identity = _identity()
    clone_url = f"postgresql+psycopg://clone:secret@{CLONE_HOST}/gmfn_clone"
    with pytest.raises(CloneSafetyError, match="known production host"):
        validate_clone_target(
            database_url=f"postgresql://prod:secret@{PRODUCTION_HOST}/gmfn",
            identity=replace(identity, internal_hostname=PRODUCTION_HOST),
            actual_clone_id=identity.clone_id,
            actual_environment_id=identity.environment_id,
            actual_candidate_sha=identity.candidate_sha,
        )
    with pytest.raises(CloneSafetyError, match="service identity"):
        validate_clone_target(
            database_url=clone_url,
            identity=identity,
            actual_clone_id="dpg-wrong000000000000001",
            actual_environment_id=identity.environment_id,
            actual_candidate_sha=identity.candidate_sha,
        )
    with pytest.raises(CloneSafetyError, match="isolated clone environment"):
        validate_clone_target(
            database_url=clone_url,
            identity=identity,
            actual_clone_id=identity.clone_id,
            actual_environment_id="evm-wrong000000000000001",
            actual_candidate_sha=identity.candidate_sha,
        )
    with pytest.raises(CloneSafetyError, match="exact 40-character"):
        CloneIdentity.from_mapping({**identity.__dict__, "candidate_sha": "0" * 39})


def test_runner_refuses_missing_credentials_inherited_application_credentials_and_wrong_revision() -> None:
    identity = _identity()
    environment = _runner_environment(identity)
    with pytest.raises(CloneSafetyError, match="credentials are missing"):
        validate_runner_environment(
            environment=environment,
            identity=identity,
            database_url="",
            git_sha=identity.candidate_sha,
        )
    with pytest.raises(CloneSafetyError, match="inherited application"):
        validate_runner_environment(
            environment={**environment, "DATABASE_URL": "postgresql://forbidden"},
            identity=identity,
            database_url=f"postgresql://clone:secret@{CLONE_HOST}/gmfn_clone",
            git_sha=identity.candidate_sha,
        )
    with pytest.raises(CloneSafetyError, match="approved starting revision"):
        validate_runner_environment(
            environment=environment,
            identity=replace(identity, expected_revision="20261122_taxonomy_repair"),
            database_url=f"postgresql://clone:secret@{CLONE_HOST}/gmfn_clone",
            git_sha=identity.candidate_sha,
        )


def test_rehearsal_package_preserves_repair_lineage_and_payload(monkeypatch) -> None:
    validate_approved_repair_payload(git_sha=APPROVED_REPAIR_BASELINE_SHA)

    monkeypatch.setattr(
        taxonomy_clone_runner.subprocess,
        "run",
        lambda *args, **kwargs: SimpleNamespace(returncode=1),
    )
    with pytest.raises(CloneSafetyError, match="does not descend"):
        validate_approved_repair_payload(git_sha=PACKAGE_SHA)

    monkeypatch.setattr(
        taxonomy_clone_runner.subprocess,
        "run",
        lambda *args, **kwargs: SimpleNamespace(returncode=0),
    )
    monkeypatch.setattr(taxonomy_clone_runner, "APPROVED_REPAIR_MIGRATION_SHA256", "0" * 64)
    with pytest.raises(CloneSafetyError, match="payload has changed"):
        validate_approved_repair_payload(git_sha=PACKAGE_SHA)

def test_secret_redaction_removes_postgres_urls_passwords_and_tokens() -> None:
    source = "postgresql://user:secret@example/db password=hunter2 token=abc api_key=xyz"
    redacted = redact_text(source)
    assert "secret" not in redacted
    assert "hunter2" not in redacted
    assert "token=abc" not in redacted
    assert "api_key=xyz" not in redacted


class FakeRender:
    def __init__(self, *, wrong_environment: bool = False) -> None:
        self.calls: list[tuple[str, str, object]] = []
        self.clone_number = 0
        self.service_number = 0
        self.job_number = 0
        self.wrong_environment = wrong_environment

    def request(self, method: str, path: str, payload=None):
        self.calls.append((method, path, payload))
        if method == "POST" and path == "/environments":
            return {
                "id": "evm-isolated00000000001",
                "protectedStatus": "protected",
                "networkIsolationEnabled": True,
            }
        if method == "POST" and path.endswith("/recovery"):
            self.clone_number += 1
            return {"id": f"dpg-clone00000000000000{self.clone_number}"}
        if method == "PATCH" and path.startswith("/postgres/"):
            return {"ipAllowList": []}
        if method == "GET" and path.endswith("/connection-info"):
            clone_id = path.split("/")[2]
            return {
                "internalConnectionString": (
                    f"postgresql://clone:super-secret@{clone_id}.internal/gmfn_clone_{clone_id[-1]}"
                )
            }
        if method == "GET" and path.startswith("/postgres/"):
            clone_id = path.split("/")[2]
            environment_id = "evm-wrong000000000000001" if self.wrong_environment else "evm-isolated00000000001"
            return {
                "id": clone_id,
                "status": "available",
                "environmentId": environment_id,
                "region": "frankfurt",
                "ipAllowList": [],
                "databaseName": f"gmfn_clone_{clone_id[-1]}",
            }
        if method == "POST" and path == "/services":
            self.service_number += 1
            return {
                "service": {
                    "id": f"srv-runner0000000000000{self.service_number}",
                    "environmentId": "evm-isolated00000000001",
                    "autoDeployTrigger": "off",
                }
            }
        if method == "POST" and path.endswith("/deploys"):
            return {"id": "dep-exact000000000000001"}
        if method == "GET" and "/deploys/" in path:
            return {"status": "live", "commit": {"id": PACKAGE_SHA}}
        if method == "POST" and path.endswith("/jobs"):
            self.job_number += 1
            return {"id": f"job-{'a' * 19}{self.job_number}"}
        if method == "GET" and "/jobs/" in path:
            return {"status": "succeeded"}
        if method == "DELETE":
            return None
        raise AssertionError(f"Unexpected Render API request: {method} {path}")


def test_mocked_render_rehearsal_protects_before_credentials_uses_exact_commit_and_cleans_up() -> None:
    fake = FakeRender()
    report = TaxonomyCloneRehearsal(fake, _config(), sleep=lambda _: None).run()
    assert report["status"] == "passed"
    assert report["production_database_accessed"] is False
    for clone_id in (report["repair_clone_id"], report["recovery_clone_id"]):
        protect_index = fake.calls.index(("PATCH", f"/postgres/{clone_id}", {"ipAllowList": []}))
        credentials_index = next(
            index
            for index, call in enumerate(fake.calls)
            if call[0] == "GET" and call[1] == f"/postgres/{clone_id}/connection-info"
        )
        assert protect_index < credentials_index
    deploy_payloads = [call[2] for call in fake.calls if call[0] == "POST" and call[1].endswith("/deploys")]
    assert all(payload["commitId"] == PACKAGE_SHA for payload in deploy_payloads)
    assert any(call[:2] == ("DELETE", "/services/srv-runner00000000000001") for call in fake.calls)
    assert any(call[:2] == ("DELETE", "/postgres/dpg-clone000000000000001") for call in fake.calls)
    assert fake.calls[-1][:2] == ("DELETE", "/environments/evm-isolated00000000001")


def test_mocked_render_rehearsal_rejects_wrong_environment_before_credentials() -> None:
    fake = FakeRender(wrong_environment=True)
    with pytest.raises(CloneSafetyError):
        TaxonomyCloneRehearsal(fake, _config(), sleep=lambda _: None).run()
    assert not any(call[1].endswith("/connection-info") for call in fake.calls)
    assert not any(call[0] == "POST" and call[1] == "/services" for call in fake.calls)
    assert any(call[:2] == ("DELETE", "/postgres/dpg-clone000000000000001") for call in fake.calls)
    assert fake.calls[-1][:2] == ("DELETE", "/environments/evm-isolated00000000001")


def test_cost_ceiling_is_mandatory_and_fail_closed() -> None:
    with pytest.raises(CloneSafetyError, match="exceeds"):
        _config(approved_max_usd=Decimal("10"), estimated_max_usd=Decimal("10.01"))
    with pytest.raises(CloneSafetyError, match="minimum compute plan"):
        _config(runner_plan="2c-4g")


def test_render_payloads_use_only_documented_rehearsal_fields() -> None:
    fake = FakeRender()
    TaxonomyCloneRehearsal(fake, _config(), sleep=lambda _: None).run()

    environment_payload = next(
        call[2] for call in fake.calls if call[:2] == ("POST", "/environments")
    )
    assert environment_payload == {
        "name": f"taxonomy-rehearsal-{PACKAGE_SHA[:8]}",
        "projectId": "prj-project000000000001",
        "protectedStatus": "protected",
        "networkIsolationEnabled": True,
        "ipAllowList": [],
    }

    recovery_payloads = [
        call[2] for call in fake.calls if call[0] == "POST" and call[1].endswith("/recovery")
    ]
    assert len(recovery_payloads) == 2
    assert all(
        set(payload) == {
            "restoreName",
            "restoreTime",
            "environmentId",
            "datadogApiKey",
            "datadogSite",
        }
        for payload in recovery_payloads
    )

    service_payloads = [
        call[2] for call in fake.calls if call[:2] == ("POST", "/services")
    ]
    assert len(service_payloads) == 2
    assert all(payload["type"] == "background_worker" for payload in service_payloads)
    assert all(payload["autoDeployTrigger"] == "off" for payload in service_payloads)
    assert all(payload["serviceDetails"]["plan"] == "starter" for payload in service_payloads)

    job_payloads = [
        call[2] for call in fake.calls if call[0] == "POST" and call[1].endswith("/jobs")
    ]
    assert len(job_payloads) == 2
    assert all(payload["planId"] == "plan-srv-006" for payload in job_payloads)


def test_manual_workflow_has_no_automatic_trigger_and_requires_approval_environment() -> None:
    workflow = (Path(__file__).resolve().parents[2] / ".github" / "workflows" / "taxonomy-clone-rehearsal.yml").read_text(encoding="utf-8")
    assert "workflow_dispatch:" in workflow
    assert "environment: taxonomy-clone-rehearsal-approval" in workflow
    assert "push:" not in workflow
    assert "schedule:" not in workflow
    assert APPROVED_REPAIR_BASELINE_SHA in workflow
    assert "20261122_repair_commerce_taxonomy_installation.py" in workflow
    assert "python -m tools.render_taxonomy_clone_rehearsal" in workflow
    assert "RENDER_API_KEY: ${{ secrets.RENDER_API_KEY }}" in workflow
