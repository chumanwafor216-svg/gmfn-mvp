from logging.config import fileConfig
import os

from alembic import context
from alembic.script import ScriptDirectory
from sqlalchemy import engine_from_config, pool

from app.db.base import Base
from app.db import models  # noqa: F401  (ensure core models are registered)
from app.db import bank_models  # noqa: F401  (ensure bank models are registered)
from app.db import entrepreneur_market_models  # noqa: F401  (ensure Entrepreneur Market models are registered)
from app.db import notification_models  # noqa: F401  (ensure notification models are registered)
from app.db import pipeline_credit_models  # noqa: F401  (ensure pipeline credit models are registered)
from app.db import spotlight_commercial_models  # noqa: F401  (ensure Spotlight commercial models are registered)
from app.db import member_credit_models  # noqa: F401  (ensure inactive member-credit models are registered)
from app.db import verification_models  # noqa: F401  (ensure verification models are registered)
from app.db import social_publication_models  # noqa: F401  (ensure social publication models are registered)
from app.db import passkey_models  # noqa: F401  (ensure WebAuthn models are registered)
from app.alembic_execution import (
    alembic_config_url,
    database_url_from_environment,
    migration_preflight_enabled,
    pending_migration_revisions,
    run_alembic_preparation,
    run_migration_preflight,
)
from app.alembic_guest_owner import (
    drop_product_media_lineage,
    drop_vault_contextual_resources,
    drop_vault_discussion_scope,
    drop_vault_logical_container,
    drop_vault_shop_voice_parent_kind,
    drop_vault_welcome_message,
    application_role,
    drop_product_media_lineage,
    prepare_existing_enquiry,
    prepare_guest_messages,
    prepare_guest_notifications,
    prepare_public_discovery_retry_protection,
    drop_public_discovery_retry_protection,
    prepare_product_media_lineage,
    prepare_shop_business_identity,
    prepare_vault_logical_container,
    prepare_vault_welcome_message,
    prepare_vault_contextual_resources,
    prepare_vault_discussion_scope,
    prepare_vault_shop_voice_parent_kind,
    prepare_pipeline_credit_parent_references,
    prepare_pool_disbursement_schema,
    drop_pool_disbursement_schema,
    prepare_vault_video_parent_columns,
    drop_vault_video_parent_columns,
    prepare_taxonomy_parent_references,
    prepare_private_conversation_parent_references,
    prepare_member_commerce_parent_references,
    prepare_private_conversation_schema,
    drop_private_conversation_schema,
    prepare_merchant_checkout_schema,
    drop_merchant_checkout_schema,
    prepare_passkey_schema,
    drop_passkey_schema,
    prepare_social_publication_parent_references,
    prepare_social_publication_parent_schema,
    drop_social_publication_parent_schema,
    drop_shop_business_identity,
)


# Alembic Config object
config = context.config

# Configure logging
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Metadata for autogenerate
target_metadata = Base.metadata
OWNER_MEDIATED_GUEST_REVISIONS = frozenset(
    {
        "20261214_public_guest_continuity",
        "20261214_public_guest_notifications",
        "20261227_public_discovery_retry_protection",
    }
)
OWNER_MEDIATED_SHOP_REVISIONS = frozenset(
    {
        "20261215_public_shop_media_lineage",
        "20261215_repair_commerce_taxonomy_schema",
        "20261215_repair_commerce_taxonomy_runtime_access",
        "20261215_shop_vault_voice_introductions",
        "20261215_product_media_gallery",
        "20261228_public_product_video_lineage",
    }
)
OWNER_MEDIATED_VAULT_REVISIONS = frozenset(
    {
        "20261217_vault_logical_container",
        "20261217_vault_welcome_message",
        "20261217_vault_contextual_resources",
        "20261217_vault_discussion_scope",
    }
)
OWNER_MEDIATED_VAULT_VIDEO_REVISIONS = frozenset(
    {
        "20261222_vault_video_entitlements",
    }
)
OWNER_MEDIATED_COMMERCE_REVISIONS = frozenset(
    {
        "20261229_merchant_checkout",
    }
)
OWNER_MEDIATED_PASSKEY_REVISIONS = frozenset(
    {
        "20261230_functional_passkeys",
    }
)
OWNER_MEDIATED_SOCIAL_REVISIONS = frozenset(
    {
        "20261230_social_community_publishing",
        "20261230_social_community_publishing_hardening",
    }
)


def _database_url_from_env() -> str:
    return database_url_from_environment()


def _alembic_command_name() -> str:
    command_options = getattr(config, "cmd_opts", None)
    command = getattr(command_options, "cmd", None)
    if callable(command):
        return str(getattr(command, "__name__", "") or "")
    if isinstance(command, (tuple, list)) and command:
        return str(getattr(command[0], "__name__", "") or "")
    return ""


def _run_migration_preflight(
    connection,
    *,
    caller_supplied_connection: bool,
) -> None:
    if migration_preflight_enabled():
        expected_head = str(
            os.getenv("GSN_MIGRATION_EXPECTED_HEAD", "") or ""
        ).strip()
        if expected_head == "20261215_repair_commerce_taxonomy_schema":
            prepare_taxonomy_parent_references(
                migration_role=str(
                    os.getenv("GSN_MIGRATION_EXPECTED_ROLE", "gsn_migrator")
                    or "gsn_migrator"
                ).strip()
            )
        prepare_pipeline_credit_parent_references(
            migration_role=str(
                os.getenv("GSN_MIGRATION_EXPECTED_ROLE", "gsn_migrator")
                or "gsn_migrator"
            ).strip()
        )
        if expected_head in OWNER_MEDIATED_SOCIAL_REVISIONS or expected_head == "20270101_shop_business_identity":
            prepare_social_publication_parent_references(
                migration_role=str(
                    os.getenv("GSN_MIGRATION_EXPECTED_ROLE", "gsn_migrator")
                    or "gsn_migrator"
                ).strip()
            )
        if expected_head in {
            "20261222_vault_video_refund_contract",
            "20261222_vault_preview_hosting",
        }:
            prepare_vault_video_parent_columns()
        script_directory = ScriptDirectory.from_config(config)
        preflight = run_migration_preflight(
            connection,
            script_directory,
            caller_supplied_connection=caller_supplied_connection,
        )
        is_downgrade = _alembic_command_name() == "downgrade"
        downgrade_revisions = frozenset()
        if is_downgrade:
            target_revision = str(
                getattr(getattr(config, "cmd_opts", None), "revision", "") or ""
            ).strip()
            if target_revision and target_revision not in {"base", "-1"}:
                downgrade_revisions = pending_migration_revisions(
                    script_directory,
                    current_revision=target_revision,
                    head_revision=preflight["current_revision"],
                )
        if is_downgrade and downgrade_revisions & {
            "20261222_vault_preview_hosting",
            "20261222_vault_video_entitlements",
        }:
            drop_vault_video_parent_columns()
        if is_downgrade and downgrade_revisions & {
            "20261215_product_media_gallery",
            "20261215_public_shop_media_lineage",
            "20261228_public_product_video_lineage",
        }:
            drop_product_media_lineage()
        if is_downgrade and "20261215_shop_vault_voice_introductions" in downgrade_revisions:
            drop_vault_shop_voice_parent_kind()
        if is_downgrade and "20261217_vault_logical_container" in downgrade_revisions:
            drop_vault_logical_container()
        if is_downgrade and "20261217_vault_welcome_message" in downgrade_revisions:
            drop_vault_welcome_message()
        if is_downgrade and "20261217_vault_contextual_resources" in downgrade_revisions:
            drop_vault_contextual_resources()
        if is_downgrade and "20261217_vault_discussion_scope" in downgrade_revisions:
            drop_vault_discussion_scope()
        if is_downgrade and downgrade_revisions & {
            "20261225_pool_disbursement_controls",
            "20261225_pool_disbursement_bank_evidence",
            "20261227_commerce_taxonomy_relationships",
        }:
            drop_pool_disbursement_schema()
        if is_downgrade and downgrade_revisions & OWNER_MEDIATED_COMMERCE_REVISIONS:
            drop_merchant_checkout_schema()
        if is_downgrade and downgrade_revisions & OWNER_MEDIATED_PASSKEY_REVISIONS:
            drop_passkey_schema()
        if is_downgrade and downgrade_revisions & OWNER_MEDIATED_SOCIAL_REVISIONS:
            drop_social_publication_parent_schema()
        if is_downgrade and "20270101_shop_business_identity" in downgrade_revisions:
            drop_shop_business_identity()
        elif not is_downgrade and expected_head in {
            "20261227_commerce_taxonomy_relationships",
            "20261227_public_discovery_retry_protection",
            "20261228_spotlight_moderation",
            "20261228_public_product_video_lineage",
            "20261229_merchant_checkout",
            "20261230_functional_passkeys",
            "20261230_social_community_publishing_hardening",
            "20270101_shop_business_identity",
        }:
            prepare_pool_disbursement_schema(
                migration_role=preflight["current_user"],
            )
        if expected_head in {
            "20261223_unified_private_conversations",
            "20261223_member_commerce_profile",
            "20261224_marketplace_request_activity_detail",
            "20261225_pool_disbursement_bank_evidence",
            "20261227_commerce_taxonomy_relationships",
            "20261227_public_discovery_retry_protection",
            "20261228_spotlight_moderation",
            "20261228_public_product_video_lineage",
            "20261229_merchant_checkout",
            "20261230_functional_passkeys",
            "20261230_social_community_publishing_hardening",
            "20270101_shop_business_identity",
        }:
            if is_downgrade and "20261223_unified_private_conversations" in downgrade_revisions:
                drop_private_conversation_schema()
            else:
                prepare_private_conversation_parent_references(
                    migration_role=preflight["current_user"],
                    owner_role=application_role(),
                )
                prepare_private_conversation_schema()
        if expected_head in {
            "20261223_member_commerce_profile",
            "20261224_marketplace_request_activity_detail",
            "20261225_pool_disbursement_bank_evidence",
            "20261227_commerce_taxonomy_relationships",
            "20261227_public_discovery_retry_protection",
            "20261228_spotlight_moderation",
            "20261228_public_product_video_lineage",
            "20261229_merchant_checkout",
            "20261230_functional_passkeys",
            "20261230_social_community_publishing_hardening",
            "20270101_shop_business_identity",
        } and not is_downgrade:
            run_alembic_preparation(
                connection,
                lambda: prepare_member_commerce_parent_references(
                    connection,
                    migration_role=preflight["current_user"],
                ),
                caller_supplied_connection=caller_supplied_connection,
            )
        pending_revisions = pending_migration_revisions(
            script_directory,
            current_revision=preflight["current_revision"],
            head_revision=preflight["pending_revision"],
        )
        if pending_revisions & OWNER_MEDIATED_VAULT_VIDEO_REVISIONS:
            prepare_vault_video_parent_columns()
        asp_revision = script_directory.get_revision("20261214_asp01_sources")
        prepare_owner_columns = getattr(
            asp_revision.module,
            "prepare_owner_controlled_marketplace_columns",
            None,
        )
        if prepare_owner_columns is None:
            raise RuntimeError(
                "ASP-01 owner-controlled migration hook is missing"
            )
        prepare_owner_columns(
            expected_database=preflight["database"],
            migration_role=preflight["current_user"],
        )
        if pending_revisions & (
            OWNER_MEDIATED_GUEST_REVISIONS | OWNER_MEDIATED_SHOP_REVISIONS
        ):
            prepare_existing_enquiry()
            prepare_guest_messages()
            prepare_guest_notifications()
        if (
            not is_downgrade
            and "20261227_public_discovery_retry_protection" in pending_revisions
        ):
            prepare_public_discovery_retry_protection()
        if (
            is_downgrade
            and "20261227_public_discovery_retry_protection" in downgrade_revisions
        ):
            drop_public_discovery_retry_protection()
        if pending_revisions & OWNER_MEDIATED_SHOP_REVISIONS:
            prepare_product_media_lineage()
        if "20270101_shop_business_identity" in pending_revisions:
            prepare_shop_business_identity()
        if pending_revisions & OWNER_MEDIATED_COMMERCE_REVISIONS:
            prepare_merchant_checkout_schema()
        if pending_revisions & OWNER_MEDIATED_PASSKEY_REVISIONS:
            prepare_passkey_schema()
        if pending_revisions & OWNER_MEDIATED_SOCIAL_REVISIONS:
            prepare_social_publication_parent_schema()
        if "20261215_shop_vault_voice_introductions" in pending_revisions:
            prepare_vault_shop_voice_parent_kind()
        if "20261217_vault_logical_container" in pending_revisions:
            prepare_vault_logical_container()
        if "20261217_vault_welcome_message" in pending_revisions:
            prepare_vault_welcome_message()
        if "20261217_vault_contextual_resources" in pending_revisions:
            prepare_vault_contextual_resources()
        if "20261217_vault_discussion_scope" in pending_revisions:
            prepare_vault_discussion_scope(
                migration_role=preflight["current_user"],
            )


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = _database_url_from_env() or config.get_main_option("sqlalchemy.url")

    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    If a connection is injected via config.attributes['connection'],
    use it. Otherwise create an engine from alembic.ini (overridden by env if provided).
    """
    # If a test injected a connection, use it
    connection = config.attributes.get("connection", None)

    # Prefer env var DATABASE_URL if present (Docker / deploy)
    db_url = _database_url_from_env()
    if db_url:
        config.set_main_option("sqlalchemy.url", alembic_config_url(db_url))

    if connection is not None:
        _run_migration_preflight(
            connection,
            caller_supplied_connection=True,
        )
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
        )
        with context.begin_transaction():
            context.run_migrations()
        return

    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        _run_migration_preflight(
            connection,
            caller_supplied_connection=False,
        )
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
