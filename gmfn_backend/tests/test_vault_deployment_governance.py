from pathlib import Path


def _repository_root() -> Path:
    return Path(__file__).resolve().parents[2]


def test_normal_render_deploy_preserves_remote_vault_pilot_configuration():
    workflow = (
        _repository_root() / ".github" / "workflows" / "render-deploy.yml"
    ).read_text(encoding="utf-8")
    migration_sync = workflow.split("Sync API migration contract", 1)[1].split(
        "Activate approved Vault pilot cohort", 1
    )[0]

    assert "default: \"none\"" in workflow
    assert "VAULT_PILOT_ACTIVATION" in workflow
    assert "VAULT_PILOT_AUTHORIZATION" in workflow
    assert "GSN_VAULT_PILOT_ENABLED" not in migration_sync
    assert "GSN_VAULT_PILOT_SHOP_IDS" not in migration_sync
    assert "GSN_VAULT_PILOT_OWNER_IDS" not in migration_sync


def test_render_blueprint_does_not_write_pilot_defaults():
    render_yaml = (_repository_root() / "render.yaml").read_text(encoding="utf-8")
    for key in (
        "GSN_VAULT_PILOT_ENABLED",
        "GSN_VAULT_PILOT_SHOP_IDS",
        "GSN_VAULT_PILOT_OWNER_IDS",
    ):
        section = render_yaml.split(f"key: {key}", 1)[1].split("- key:", 1)[0]
        assert "sync: false" in section
        assert "value:" not in section


def test_explicit_activation_requires_named_cohort_and_authorization():
    workflow = (
        _repository_root() / ".github" / "workflows" / "render-deploy.yml"
    ).read_text(encoding="utf-8")

    assert "shop-4-owner-13" in workflow
    assert "APPROVE_VAULT_PILOT_SHOP_4_OWNER_13" in workflow
    assert "Vault pilot activation requires deploy_api=true" in workflow
    assert "Unsupported Vault pilot cohort" in workflow
    assert "Explicit Vault pilot authorization did not match" in workflow
