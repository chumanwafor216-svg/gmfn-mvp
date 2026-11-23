from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
import hashlib
import json
import os
import time
from typing import Any, Callable, Mapping, Protocol
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from urllib.parse import urlsplit

from tools.taxonomy_clone_contract import (
    CloneIdentity,
    CloneSafetyError,
    PARENT_REVISION,
    connection_hostname,
    safe_json,
    validate_rehearsal_candidate_sha,
)


API_BASE = "https://api.render.com/v1"
CONFIRMATION = "CREATE_ISOLATED_TAXONOMY_REHEARSAL"
REPOSITORY_URL = "https://github.com/chumanwafor216-svg/gmfn-mvp.git"
TERMINAL_DEPLOY_FAILURES = frozenset(
    {"build_failed", "update_failed", "pre_deploy_failed", "canceled", "deactivated"}
)
APPROVED_RUNNER_PLANS = frozenset({"starter", "0.5c-512mb"})


class RenderTransport(Protocol):
    def request(self, method: str, path: str, payload: Mapping[str, Any] | None = None) -> Any: ...


class RenderApiError(CloneSafetyError):
    pass


class RenderApiClient:
    def __init__(self, api_key: str, *, timeout_seconds: int = 60) -> None:
        if not api_key.strip():
            raise CloneSafetyError("Render API credential is missing")
        self._api_key = api_key
        self._timeout_seconds = timeout_seconds

    def request(self, method: str, path: str, payload: Mapping[str, Any] | None = None) -> Any:
        body = None if payload is None else json.dumps(payload).encode("utf-8")
        request = Request(
            API_BASE + path,
            data=body,
            method=method,
            headers={
                "Accept": "application/json",
                "Authorization": f"Bearer {self._api_key}",
                **({"Content-Type": "application/json"} if body is not None else {}),
            },
        )
        try:
            with urlopen(request, timeout=self._timeout_seconds) as response:
                raw = response.read()
        except HTTPError as exc:
            raise RenderApiError(f"Render API request failed: {method} {path}; HTTP {exc.code}") from exc
        except URLError as exc:
            raise RenderApiError(f"Render API request failed: {method} {path}") from exc
        return None if not raw else json.loads(raw.decode("utf-8"))


@dataclass(frozen=True)
class RehearsalConfig:
    owner_id: str
    project_id: str
    production_postgres_id: str
    production_hostname_sha256: str
    candidate_sha: str
    candidate_branch: str
    restore_time: str
    region: str
    confirmation: str
    approved_max_usd: Decimal
    estimated_max_usd: Decimal
    runner_plan: str = "starter"

    @classmethod
    def from_environment(cls, environment: Mapping[str, str] | None = None) -> "RehearsalConfig":
        source = os.environ if environment is None else environment
        required = {
            "owner_id": "RENDER_WORKSPACE_ID",
            "project_id": "RENDER_PROJECT_ID",
            "production_postgres_id": "RENDER_PRODUCTION_POSTGRES_ID",
            "production_hostname_sha256": "RENDER_PRODUCTION_DATABASE_HOST_SHA256",
            "candidate_sha": "REHEARSAL_CANDIDATE_SHA",
            "candidate_branch": "REHEARSAL_CANDIDATE_BRANCH",
            "restore_time": "REHEARSAL_RESTORE_TIME",
            "region": "REHEARSAL_REGION",
            "confirmation": "REHEARSAL_CONFIRMATION",
        }
        values = {field: str(source.get(key, "") or "").strip() for field, key in required.items()}
        missing = sorted(field for field, value in values.items() if not value)
        if missing:
            raise CloneSafetyError("Rehearsal configuration is incomplete: " + ", ".join(missing))
        try:
            approved = Decimal(str(source.get("REHEARSAL_APPROVED_MAX_USD", "") or ""))
            estimated = Decimal(str(source.get("REHEARSAL_ESTIMATED_MAX_USD", "") or ""))
        except InvalidOperation as exc:
            raise CloneSafetyError("Rehearsal spending ceilings must be valid decimal amounts") from exc
        config = cls(
            **values,
            approved_max_usd=approved,
            estimated_max_usd=estimated,
            runner_plan=str(source.get("REHEARSAL_RUNNER_PLAN", "starter") or "starter").strip(),
        )
        config.validate()
        return config

    def validate(self) -> None:
        if self.confirmation != CONFIRMATION:
            raise CloneSafetyError("Explicit taxonomy clone rehearsal confirmation is missing")
        validate_rehearsal_candidate_sha(self.candidate_sha)

        if not self.production_postgres_id.startswith("dpg-"):
            raise CloneSafetyError("Production Postgres service identity is malformed")
        if len(self.production_hostname_sha256) != 64:
            raise CloneSafetyError("Production database hostname fingerprint is malformed")
        if self.approved_max_usd <= 0 or self.estimated_max_usd <= 0:
            raise CloneSafetyError("Rehearsal cost ceilings must be positive")
        if self.estimated_max_usd > self.approved_max_usd:
            raise CloneSafetyError("Estimated rehearsal cost exceeds the pre-approved spending ceiling")
        if self.runner_plan not in APPROVED_RUNNER_PLANS:
            raise CloneSafetyError("Rehearsal runner plan exceeds the approved minimum compute plan")


class TaxonomyCloneRehearsal:
    def __init__(
        self,
        client: RenderTransport,
        config: RehearsalConfig,
        *,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        config.validate()
        self.client = client
        self.config = config
        self.sleep = sleep
        self.environment_id: str | None = None
        self.clone_ids: list[str] = []
        self.service_ids: list[str] = []
        self.cleanup_failures: list[str] = []

    def run(self) -> dict[str, Any]:
        try:
            self.environment_id = self._create_environment()
            repair_clone, repair_url, repair_identity = self._create_protected_clone("repair")
            runner = self._create_runner(repair_url, repair_identity)
            self._deploy_exact_commit(runner)
            repair_job = self._run_job(runner, "repair")

            recovery_clone, recovery_url, recovery_identity = self._create_protected_clone("recovery")
            recovery_runner = self._create_runner(recovery_url, recovery_identity, suffix="recovery")
            self._deploy_exact_commit(recovery_runner)
            recovery_job = self._run_job(recovery_runner, "verify-before")
            return {
                "status": "passed",
                "candidate_sha": self.config.candidate_sha,
                "environment_id": self.environment_id,
                "repair_clone_id": repair_clone,
                "recovery_clone_id": recovery_clone,
                "repair_job_id": repair_job,
                "recovery_job_id": recovery_job,
                "external_access": "disabled-before-credential-retrieval",
                "production_database_accessed": False,
                "approved_max_usd": str(self.config.approved_max_usd),
                "estimated_max_usd": str(self.config.estimated_max_usd),
            }
        finally:
            self._cleanup()

    def _create_environment(self) -> str:
        response = self.client.request(
            "POST",
            "/environments",
            {
                "name": f"taxonomy-rehearsal-{self.config.candidate_sha[:8]}",
                "projectId": self.config.project_id,
                "protectedStatus": "protected",
                "networkIsolationEnabled": True,
                "ipAllowList": [],
            },
        )
        environment_id = str(response.get("id", "") if isinstance(response, dict) else "")
        if not environment_id.startswith("evm-"):
            raise CloneSafetyError("Render did not return the expected isolated environment identity")
        if response.get("protectedStatus") != "protected" or response.get("networkIsolationEnabled") is not True:
            raise CloneSafetyError("Render environment is not protected and network-isolated")
        return environment_id

    def _create_protected_clone(self, purpose: str) -> tuple[str, str, CloneIdentity]:
        if not self.environment_id:
            raise CloneSafetyError("Clone creation requires the approved isolated environment")
        response = self.client.request(
            "POST",
            f"/postgres/{self.config.production_postgres_id}/recovery",
            {
                "restoreName": f"taxonomy-{purpose}-{self.config.candidate_sha[:8]}",
                "restoreTime": self.config.restore_time,
                "environmentId": self.environment_id,
                "datadogApiKey": "",
                "datadogSite": "",
            },
        )
        clone_id = str(response.get("id", "") if isinstance(response, dict) else "")
        if not clone_id.startswith("dpg-") or clone_id == self.config.production_postgres_id:
            raise CloneSafetyError("Render returned an invalid or production clone identity")
        self.clone_ids.append(clone_id)

        protected = self.client.request("PATCH", f"/postgres/{clone_id}", {"ipAllowList": []})
        if not isinstance(protected, dict) or protected.get("ipAllowList") != []:
            raise CloneSafetyError("Clone external access was not disabled")
        clone = self._wait_for_clone(clone_id)
        self._validate_clone_resource(clone_id, clone)

        connection_info = self.client.request("GET", f"/postgres/{clone_id}/connection-info")
        internal_url = str(
            connection_info.get("internalConnectionString", "")
            if isinstance(connection_info, dict)
            else ""
        ).strip()
        hostname = connection_hostname(internal_url)
        database_name = str(clone.get("databaseName", "") or "").strip()
        identity = CloneIdentity.from_mapping(
            {
                "clone_id": clone_id,
                "environment_id": self.environment_id,
                "internal_hostname": hostname,
                "database_name": database_name,
                "expected_revision": PARENT_REVISION,
                "candidate_sha": self.config.candidate_sha,
                "production_hostname_sha256": self.config.production_hostname_sha256,
            }
        )
        return clone_id, internal_url, identity

    def _wait_for_clone(self, clone_id: str) -> Mapping[str, Any]:
        for _ in range(90):
            response = self.client.request("GET", f"/postgres/{clone_id}")
            if not isinstance(response, dict):
                raise CloneSafetyError("Render returned an invalid clone status response")
            status = str(response.get("status", "") or "")
            if status == "available":
                return response
            if status in {"recovery_failed", "unavailable"}:
                raise CloneSafetyError(f"Protected clone failed with status {status}")
            self.sleep(20)
        raise CloneSafetyError("Protected clone did not become available within the bounded wait")

    def _validate_clone_resource(self, clone_id: str, clone: Mapping[str, Any]) -> None:
        if str(clone.get("id", "")) != clone_id:
            raise CloneSafetyError("Clone status identity changed")
        if str(clone.get("environmentId", "")) != self.environment_id:
            raise CloneSafetyError("Clone is not inside the approved isolated environment")
        if str(clone.get("region", "")) != self.config.region:
            raise CloneSafetyError("Clone region does not match the approved runner region")
        if clone.get("ipAllowList") != []:
            raise CloneSafetyError("Clone external access is not closed")

    def _runner_environment(self, internal_url: str, identity: CloneIdentity) -> list[dict[str, str]]:
        return [
            {"key": "REHEARSAL_ADMIN_DATABASE_URL", "value": internal_url},
            {"key": "REHEARSAL_IDENTITY_JSON", "value": json.dumps(identity.__dict__, sort_keys=True)},
            {"key": "REHEARSAL_CLONE_ID", "value": identity.clone_id},
            {"key": "REHEARSAL_ENVIRONMENT_ID", "value": identity.environment_id},
            {"key": "REHEARSAL_CANDIDATE_SHA", "value": identity.candidate_sha},
            {"key": "GSN_COMMERCE_TAXONOMY_OWNER_API_ENABLED", "value": "false"},
            {"key": "GSN_COMMERCE_TAXONOMY_ADMIN_API_ENABLED", "value": "false"},
            {"key": "GSN_COMMERCE_TAXONOMY_PUBLICATION_ENABLED", "value": "false"},
            {"key": "GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED", "value": "false"},
        ]

    def _create_runner(self, internal_url: str, identity: CloneIdentity, *, suffix: str = "repair") -> str:
        response = self.client.request(
            "POST",
            "/services",
            {
                "type": "background_worker",
                "name": f"taxonomy-{suffix}-{self.config.candidate_sha[:8]}",
                "ownerId": self.config.owner_id,
                "repo": REPOSITORY_URL,
                "branch": self.config.candidate_branch,
                "rootDir": "gmfn_backend",
                "autoDeployTrigger": "off",
                "environmentId": self.environment_id,
                "envVars": self._runner_environment(internal_url, identity),
                "serviceDetails": {
                    "runtime": "python",
                    "region": self.config.region,
                    "plan": self.config.runner_plan,
                    "buildCommand": "pip install --no-cache-dir -r requirements.txt",
                    "startCommand": "python -c \"import time; time.sleep(86400)\"",
                },
            },
        )
        service = response.get("service", response) if isinstance(response, dict) else {}
        service_id = str(service.get("id", ""))
        if not service_id.startswith("srv-"):
            raise CloneSafetyError("Render did not return a rehearsal runner service identity")
        if str(service.get("environmentId", "")) != self.environment_id:
            raise CloneSafetyError("Runner service is not inside the approved isolated environment")
        if service.get("autoDeployTrigger") != "off":
            raise CloneSafetyError("Runner service autodeploy is not disabled")
        self.service_ids.append(service_id)
        return service_id

    def _deploy_exact_commit(self, service_id: str) -> None:
        deploy = self.client.request(
            "POST",
            f"/services/{service_id}/deploys",
            {"commitId": self.config.candidate_sha, "clearCache": "clear"},
        )
        deploy_id = str(deploy.get("id", "") if isinstance(deploy, dict) else "")
        if not deploy_id:
            raise CloneSafetyError("Render did not return an exact-commit deploy identity")
        for _ in range(90):
            current = self.client.request("GET", f"/services/{service_id}/deploys/{deploy_id}")
            commit = current.get("commit", {}) if isinstance(current, dict) else {}
            if str(commit.get("id", "")) != self.config.candidate_sha:
                raise CloneSafetyError("Runner deploy does not contain the approved commit")
            status = str(current.get("status", "") or "")
            if status == "live":
                return
            if status in TERMINAL_DEPLOY_FAILURES:
                raise CloneSafetyError(f"Exact-commit runner deploy failed with status {status}")
            self.sleep(20)
        raise CloneSafetyError("Exact-commit runner deploy did not become live")

    def _run_job(self, service_id: str, mode: str) -> str:
        response = self.client.request(
            "POST",
            f"/services/{service_id}/jobs",
            {
                "startCommand": (
                    f"python -m tools.taxonomy_clone_job --mode {mode} "
                    f"--output /tmp/taxonomy-{mode}.json"
                ),
                "planId": "plan-srv-006",
            },
        )
        job_id = str(response.get("id", "") if isinstance(response, dict) else "")
        if not job_id.startswith("job-"):
            raise CloneSafetyError("Render did not return a rehearsal job identity")
        for _ in range(90):
            current = self.client.request("GET", f"/services/{service_id}/jobs/{job_id}")
            status = str(current.get("status", "") if isinstance(current, dict) else "")
            if status == "succeeded":
                return job_id
            if status in {"failed", "canceled"}:
                raise CloneSafetyError(f"Taxonomy rehearsal job failed with status {status}")
            self.sleep(20)
        raise CloneSafetyError("Taxonomy rehearsal job did not finish within the bounded wait")

    def _cleanup(self) -> None:
        for service_id in reversed(self.service_ids):
            self._delete("service", service_id, f"/services/{service_id}")
        for clone_id in reversed(self.clone_ids):
            if clone_id == self.config.production_postgres_id:
                self.cleanup_failures.append("refused production database deletion")
                continue
            self._delete("clone", clone_id, f"/postgres/{clone_id}")
        if self.environment_id:
            self._delete("environment", self.environment_id, f"/environments/{self.environment_id}")
        if self.cleanup_failures:
            raise CloneSafetyError("Temporary Render cleanup was incomplete: " + "; ".join(self.cleanup_failures))

    def _delete(self, kind: str, resource_id: str, path: str) -> None:
        try:
            self.client.request("DELETE", path)
        except Exception as exc:
            self.cleanup_failures.append(f"{kind} {resource_id}: {type(exc).__name__}")


def main() -> int:
    try:
        config = RehearsalConfig.from_environment()
        report = TaxonomyCloneRehearsal(
            RenderApiClient(str(os.environ.get("RENDER_API_KEY", "") or "")),
            config,
        ).run()
        print(safe_json(report))
        return 0
    except Exception as exc:
        print(safe_json({"status": "failed", "error": str(exc)}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
