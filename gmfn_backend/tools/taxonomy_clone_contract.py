from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
import os
from pathlib import Path
import re
from typing import Mapping
from urllib.parse import urlsplit


PARENT_REVISION = "20261121_spotlight_slice4a_completion"
REPAIR_REVISION = "20261122_taxonomy_repair"
APPROVED_REPAIR_BASELINE_SHA = "5cd08d5109e6fe5a47416a198dd5305f51ecf30a"
APPROVED_REPAIR_MIGRATION_SHA256 = "669aaff57fc8246023d71c13fa4de690c739538331b180d11aa56788c96c0560"
_FULL_GIT_SHA_PATTERN = re.compile(r"[0-9a-f]{40}")
TAXONOMY_FLAGS = (
    "GSN_COMMERCE_TAXONOMY_OWNER_API_ENABLED",
    "GSN_COMMERCE_TAXONOMY_ADMIN_API_ENABLED",
    "GSN_COMMERCE_TAXONOMY_PUBLICATION_ENABLED",
    "GSN_PUBLIC_MERCHANT_DISCOVERY_V1_ENABLED",
)
SECRET_ENVIRONMENT_KEYS = (
    "DATABASE_URL",
    "MIGRATION_DATABASE_URL",
)
_TRUTHY = frozenset({"1", "true", "yes", "on"})
_POSTGRES_URL_PATTERN = re.compile(
    r"postgres(?:ql)?(?:\+[a-z0-9_]+)?://[^\s'\"<>]+",
    re.IGNORECASE,
)
_PASSWORD_ASSIGNMENT_PATTERN = re.compile(
    r"(?i)(password|token|secret|api[_-]?key)=([^\s,;]+)"
)


class CloneSafetyError(RuntimeError):
    pass


def validate_rehearsal_candidate_sha(value: str) -> str:
    candidate = str(value or "").strip()
    if not _FULL_GIT_SHA_PATTERN.fullmatch(candidate):
        raise CloneSafetyError("Runner candidate must be an exact 40-character Git commit")
    return candidate


def hostname_sha256(hostname: str) -> str:
    normalized = str(hostname or "").strip().lower().rstrip(".")
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def redact_text(value: object) -> str:
    text = str(value)
    text = _POSTGRES_URL_PATTERN.sub("[REDACTED_POSTGRES_URL]", text)
    return _PASSWORD_ASSIGNMENT_PATTERN.sub(lambda match: f"{match.group(1)}=[REDACTED]", text)


def safe_json(payload: object) -> str:
    return redact_text(json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str))


@dataclass(frozen=True)
class CloneIdentity:
    clone_id: str
    environment_id: str
    internal_hostname: str
    database_name: str
    expected_revision: str
    candidate_sha: str
    production_hostname_sha256: str

    @classmethod
    def from_mapping(cls, payload: Mapping[str, object]) -> "CloneIdentity":
        required = {
            "clone_id",
            "environment_id",
            "internal_hostname",
            "database_name",
            "expected_revision",
            "candidate_sha",
            "production_hostname_sha256",
        }
        missing = sorted(key for key in required if not str(payload.get(key, "") or "").strip())
        if missing:
            raise CloneSafetyError("Clone identity is incomplete: " + ", ".join(missing))
        identity = cls(**{key: str(payload[key]).strip() for key in required})
        identity.validate_static_contract()
        return identity

    @classmethod
    def from_file(cls, path: str | Path) -> "CloneIdentity":
        payload = json.loads(Path(path).read_text(encoding="utf-8"))
        if not isinstance(payload, dict):
            raise CloneSafetyError("Clone identity manifest must contain one JSON object")
        return cls.from_mapping(payload)

    def validate_static_contract(self) -> None:
        if not self.clone_id.startswith("dpg-"):
            raise CloneSafetyError("Unexpected clone service identity")
        if not self.environment_id.startswith("evm-"):
            raise CloneSafetyError("Unexpected isolated Render environment identity")
        if self.expected_revision not in {PARENT_REVISION, REPAIR_REVISION}:
            raise CloneSafetyError("Unexpected migration revision in clone identity")
        validate_rehearsal_candidate_sha(self.candidate_sha)

        if len(self.production_hostname_sha256) != 64:
            raise CloneSafetyError("Production hostname fingerprint is malformed")
        if hostname_sha256(self.internal_hostname) == self.production_hostname_sha256:
            raise CloneSafetyError("The approved clone identity resolves to the known production host")


def connection_hostname(database_url: str) -> str:
    parsed = urlsplit(database_url.replace("postgresql+psycopg://", "postgresql://", 1))
    if parsed.scheme not in {"postgres", "postgresql"}:
        raise CloneSafetyError("Only PostgreSQL clone connections are accepted")
    if not parsed.hostname:
        raise CloneSafetyError("Clone connection URL has no hostname")
    return parsed.hostname.lower().rstrip(".")


def validate_clone_target(
    *,
    database_url: str,
    identity: CloneIdentity,
    actual_clone_id: str,
    actual_environment_id: str,
    actual_candidate_sha: str,
) -> str:
    if not database_url.strip():
        raise CloneSafetyError("Clone database credentials are missing")
    identity.validate_static_contract()
    if actual_clone_id != identity.clone_id:
        raise CloneSafetyError("Clone service identity does not match the approved target")
    if actual_environment_id != identity.environment_id:
        raise CloneSafetyError("Runner environment does not match the isolated clone environment")
    if actual_candidate_sha != identity.candidate_sha:
        raise CloneSafetyError("Running commit does not match the approved candidate")
    hostname = connection_hostname(database_url)
    if hostname != identity.internal_hostname.lower().rstrip("."):
        raise CloneSafetyError("Clone connection hostname does not match the approved internal hostname")
    if hostname_sha256(hostname) == identity.production_hostname_sha256:
        raise CloneSafetyError("Clone runner refused the known production database host")
    return hostname


def reject_inherited_application_credentials(environment: Mapping[str, str] | None = None) -> None:
    source = os.environ if environment is None else environment
    inherited = sorted(key for key in SECRET_ENVIRONMENT_KEYS if str(source.get(key, "") or "").strip())
    if inherited:
        raise CloneSafetyError(
            "Runner refuses inherited application or migration credentials: " + ", ".join(inherited)
        )


def require_taxonomy_features_disabled(environment: Mapping[str, str] | None = None) -> dict[str, bool]:
    source = os.environ if environment is None else environment
    state = {
        key: str(source.get(key, "") or "").strip().lower() in _TRUTHY
        for key in TAXONOMY_FLAGS
    }
    enabled = sorted(key for key, value in state.items() if value)
    if enabled:
        raise CloneSafetyError("Taxonomy-dependent functionality must remain disabled: " + ", ".join(enabled))
    return state
