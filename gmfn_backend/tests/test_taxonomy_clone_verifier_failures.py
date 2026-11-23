from __future__ import annotations

from contextlib import contextmanager

import pytest

from tools.taxonomy_clone_contract import (
    CloneIdentity,
    PARENT_REVISION,
    REPAIR_REVISION,
    hostname_sha256,
)
from tools import taxonomy_clone_verifier as verifier


def _identity(revision: str) -> CloneIdentity:
    return CloneIdentity.from_mapping(
        {
            "clone_id": "dpg-verifier0000000000001",
            "environment_id": "evm-verifier0000000000001",
            "internal_hostname": "clone.internal",
            "database_name": "gmfn_clone",
            "expected_revision": revision,
            "candidate_sha": "a" * 40,
            "production_hostname_sha256": hostname_sha256("production.internal"),
        }
    )


@contextmanager
def _connection(_database_url: str):
    yield object()


class _Repair:
    AUTHORITY_FILENAME = "authority.py"
    AUTHORITY_REVISION = "authority"

    @staticmethod
    def _load_reviewed_revision(*_args):
        return object()

    @staticmethod
    def _verify_complete_installation(*_args):
        return None

    @staticmethod
    def _require_empty_repair_target(*_args):
        return None


def _patch_common(monkeypatch: pytest.MonkeyPatch, *, revision: str) -> None:
    monkeypatch.setattr(verifier, "validate_clone_target", lambda **_kwargs: "clone.internal")
    monkeypatch.setattr(verifier, "require_taxonomy_features_disabled", lambda _environment: {})
    monkeypatch.setattr(verifier, "read_only_connection", _connection)
    monkeypatch.setattr(verifier, "_database_name", lambda _connection: "gmfn_clone")
    monkeypatch.setattr(verifier, "_revision", lambda _connection: revision)
    monkeypatch.setattr(verifier, "_load_repair_module", lambda: _Repair())
    monkeypatch.setattr(verifier, "_verify_runtime_grants", lambda _connection: None)
    monkeypatch.setattr(verifier, "verify_repaired_schema_contract", lambda *_args: None)
    monkeypatch.setattr(verifier, "_post_repair_inventory", lambda _connection: {})


def test_read_only_verifier_rejects_partial_post_repair_schema(monkeypatch: pytest.MonkeyPatch) -> None:
    _patch_common(monkeypatch, revision=REPAIR_REVISION)
    monkeypatch.setattr(verifier, "_target_tables", lambda _connection: set(verifier.TAXONOMY_TABLES[:-1]))
    with pytest.raises(verifier.CloneVerificationError, match="installation is partial"):
        verifier.verify_clone(
            database_url="postgresql://clone:secret@clone.internal/gmfn_clone",
            identity=_identity(REPAIR_REVISION),
            phase="after",
            actual_clone_id="dpg-verifier0000000000001",
            actual_environment_id="evm-verifier0000000000001",
            actual_candidate_sha="a" * 40,
            environment={},
        )


def test_read_only_verifier_rejects_business_fingerprint_change(monkeypatch: pytest.MonkeyPatch) -> None:
    _patch_common(monkeypatch, revision=REPAIR_REVISION)
    monkeypatch.setattr(verifier, "_target_tables", lambda _connection: set(verifier.TAXONOMY_TABLES))
    monkeypatch.setattr(
        verifier,
        "business_fingerprints",
        lambda _connection: {"users": {"rows": 1, "sha256": "changed", "primary_key": ["id"]}},
    )
    baseline = {"users": {"rows": 1, "sha256": "original", "primary_key": ["id"]}}
    with pytest.raises(verifier.CloneVerificationError, match="business-record fingerprints changed"):
        verifier.verify_clone(
            database_url="postgresql://clone:secret@clone.internal/gmfn_clone",
            identity=_identity(REPAIR_REVISION),
            phase="after",
            actual_clone_id="dpg-verifier0000000000001",
            actual_environment_id="evm-verifier0000000000001",
            actual_candidate_sha="a" * 40,
            baseline_fingerprints=baseline,
            environment={},
        )


def test_read_only_verifier_rejects_wrong_alembic_revision(monkeypatch: pytest.MonkeyPatch) -> None:
    _patch_common(monkeypatch, revision="unexpected_revision")
    with pytest.raises(verifier.CloneVerificationError, match="Unexpected Alembic revision"):
        verifier.verify_clone(
            database_url="postgresql://clone:secret@clone.internal/gmfn_clone",
            identity=_identity(PARENT_REVISION),
            phase="before",
            actual_clone_id="dpg-verifier0000000000001",
            actual_environment_id="evm-verifier0000000000001",
            actual_candidate_sha="a" * 40,
            environment={},
        )


def test_read_only_verifier_propagates_unexpected_ownership_failure(monkeypatch: pytest.MonkeyPatch) -> None:
    class OwnershipRepair(_Repair):
        @staticmethod
        def _verify_complete_installation(*_args):
            raise RuntimeError("taxonomy table ownership mismatch")

    _patch_common(monkeypatch, revision=REPAIR_REVISION)
    monkeypatch.setattr(verifier, "_load_repair_module", lambda: OwnershipRepair())
    monkeypatch.setattr(
        verifier,
        "verify_repaired_schema_contract",
        lambda *_args: (_ for _ in ()).throw(RuntimeError("taxonomy table ownership mismatch")),
    )
    monkeypatch.setattr(verifier, "_target_tables", lambda _connection: set(verifier.TAXONOMY_TABLES))
    with pytest.raises(RuntimeError, match="ownership mismatch"):
        verifier.verify_clone(
            database_url="postgresql://clone:secret@clone.internal/gmfn_clone",
            identity=_identity(REPAIR_REVISION),
            phase="after",
            actual_clone_id="dpg-verifier0000000000001",
            actual_environment_id="evm-verifier0000000000001",
            actual_candidate_sha="a" * 40,
            environment={},
        )
