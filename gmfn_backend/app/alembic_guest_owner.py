"""Owner-mediated helpers for the public guest continuity migrations."""

import os
import re

import sqlalchemy as sa
from sqlalchemy.engine import Engine, make_url


ENQUIRY_TABLE = "marketplace_public_discovery_enquiries"
PRODUCT_TABLE = "marketplace_products"
PRODUCT_MEDIA_COLUMNS = (
    "original_image_url",
    "enhanced_image_url",
    "media_enhancement_status",
    "media_enhancement_approved_at",
    "media_enhancement_reverted_at",
    "original_video_url",
    "compatible_original_video_url",
    "enhanced_video_url",
    "video_enhancement_status",
    "video_enhancement_approved_at",
    "video_enhancement_reverted_at",
)
SHOP_VOICE_PARENT_CONSTRAINT = "ck_shop_voice_parent_kind_v1"
VAULT_BLOCK_TABLE = "vault_blocks"
VAULT_CONTAINER_TABLE = "vault_containers"
VAULT_WELCOME_TABLE = "marketplace_shops"
VAULT_RESOURCE_TABLE = "vault_educational_resources"
MARKETPLACE_REQUEST_TABLE = "marketplace_requests"
PIPELINE_CREDIT_PARENT_TABLES = (
    "pipeline_credit_accounts",
    "pipeline_credit_service_quotes",
    "pipeline_credit_service_spend_orders",
    "pipeline_credit_acquisition_orders",
)
SOCIAL_PUBLICATION_PARENT_TABLES = (
    "community_domains",
    "pipeline_credit_ledger_entries",
)
SOCIAL_PUBLICATION_RUNTIME_TABLES = {
    "social_oauth_sessions": "SELECT, INSERT, UPDATE, DELETE",
    "social_publication_connections": "SELECT, INSERT, UPDATE, DELETE",
    "social_publications": "SELECT, INSERT, UPDATE, DELETE",
    "social_publication_attempts": "SELECT, INSERT, UPDATE, DELETE",
    "social_publication_schedules": "SELECT, INSERT, UPDATE, DELETE",
    "social_data_deletion_requests": "SELECT, INSERT",
    "social_publication_credit_reservations": "SELECT, INSERT, UPDATE, DELETE",
    "social_publication_community_charges": "SELECT, INSERT, UPDATE, DELETE",
    "social_publication_community_routes": "SELECT, INSERT, UPDATE, DELETE",
}
POOL_DISBURSEMENT_TABLE = "pool_events"


def _quoted_role(role: str) -> str:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", role):
        raise RuntimeError("Guest continuity database role is invalid")
    return '"' + role.replace('"', '""') + '"'


def application_role() -> str:
    configured_role = str(os.getenv("GSN_APPLICATION_DATABASE_ROLE", "") or "").strip()
    if not configured_role:
        configured_role = str(
            make_url(str(os.getenv("DATABASE_URL", "") or "")).username or ""
        ).strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", configured_role):
        raise RuntimeError("Public guest continuity application role is invalid")
    return configured_role


def _owner_engine() -> tuple[Engine, str]:
    runtime_url = str(os.getenv("DATABASE_URL", "") or "").strip()
    if not runtime_url:
        raise RuntimeError(
            "Public guest continuity owner-controlled path requires DATABASE_URL"
        )
    owner_role = application_role()
    runtime_url_object = make_url(runtime_url)
    if str(runtime_url_object.username or "") != owner_role:
        raise RuntimeError(
            "Public guest continuity owner-controlled path selected another owner role"
        )
    return (
        sa.create_engine(
            runtime_url_object.set(drivername="postgresql+psycopg"),
            pool_pre_ping=True,
        ),
        owner_role,
    )


def _verify_owner_connection(
    connection: sa.Connection,
    owner_role: str,
    *,
    table_name: str = ENQUIRY_TABLE,
) -> None:
    identity = connection.execute(
        sa.text(
            """
            SELECT current_database() AS database_name,
                   current_user AS current_user_name,
                   session_user AS session_user_name,
                   current_setting('ssl', true) AS ssl_enabled,
                   current_setting('server_version_num') AS server_version_num
            """
        )
    ).mappings().one()
    expected_database = str(
        os.getenv("GSN_MIGRATION_EXPECTED_DATABASE", "gmfn") or ""
    ).strip()
    if identity["database_name"] != expected_database:
        raise RuntimeError(
            "Public guest continuity owner-controlled path selected another database"
        )
    if identity["current_user_name"] != owner_role:
        raise RuntimeError(
            "Public guest continuity owner-controlled path selected another owner role"
        )
    if identity["session_user_name"] != owner_role:
        raise RuntimeError(
            "Public guest continuity owner-controlled path did not use the owner session"
        )
    if str(identity["ssl_enabled"]).lower() != "on":
        raise RuntimeError(
            "Public guest continuity owner-controlled path requires TLS"
        )
    if not str(identity["server_version_num"]).startswith("18"):
        raise RuntimeError(
            "Public guest continuity owner-controlled path requires PostgreSQL 18"
        )

    table_owner = connection.execute(
        sa.text(
            """
            SELECT pg_get_userbyid(c.relowner)
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relname = :table_name
            """
        ),
        {"table_name": table_name},
    ).scalar_one_or_none()
    if table_owner != owner_role:
        raise RuntimeError(
            "Public guest continuity owner-controlled path requires "
            f"{table_name} to remain owned by {owner_role}"
        )

def _grant_application_access(
    connection: sa.Connection, table_name: str, sequence_name: str
) -> None:
    role = _quoted_role(application_role())
    connection.execute(
        sa.text(
            f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.{table_name} "
            f"TO {role}"
        )
    )
    connection.execute(
        sa.text(
            f"GRANT USAGE, SELECT ON SEQUENCE public.{sequence_name} TO {role}"
        )
    )


def prepare_existing_enquiry() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role)
            for statement in (
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS guest_token_digest VARCHAR(64)",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS guest_token_expires_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS guest_token_revoked_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS claimed_user_id INTEGER",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_public_discovery_enquiries "
                "ADD COLUMN IF NOT EXISTS conversation_request_id INTEGER",
            ):
                connection.execute(sa.text(statement))

            foreign_keys = (
                (
                    "claimed_user_id",
                    "marketplace_public_discovery_enquiries_claimed_user_id_fkey",
                    "users",
                ),
                (
                    "conversation_request_id",
                    "marketplace_public_discovery_enquiries_conversation_request_id_fkey",
                    "marketplace_requests",
                ),
            )
            for column_name, constraint_name, parent_table in foreign_keys:
                exists = connection.execute(
                    sa.text(
                        """
                        SELECT EXISTS (
                            SELECT 1
                            FROM pg_constraint constraint_row
                            JOIN pg_attribute attribute_row
                              ON attribute_row.attrelid = constraint_row.conrelid
                             AND attribute_row.attnum = ANY(constraint_row.conkey)
                            WHERE constraint_row.conrelid =
                                  'public.marketplace_public_discovery_enquiries'::regclass
                              AND constraint_row.contype = 'f'
                              AND attribute_row.attname = :column_name
                        )
                        """
                    ),
                    {"column_name": column_name},
                ).scalar_one()
                if not exists:
                    connection.execute(
                        sa.text(
                            "ALTER TABLE public.marketplace_public_discovery_enquiries "
                            f"ADD CONSTRAINT {constraint_name} FOREIGN KEY ({column_name}) "
                            f"REFERENCES public.{parent_table}(id) ON DELETE SET NULL"
                        )
                    )

            for statement in (
                "CREATE UNIQUE INDEX IF NOT EXISTS "
                "ix_marketplace_public_discovery_enquiry_guest_token_v1 "
                "ON public.marketplace_public_discovery_enquiries (guest_token_digest)",
                "CREATE INDEX IF NOT EXISTS "
                "ix_marketplace_public_discovery_enquiry_guest_expiry_v1 "
                "ON public.marketplace_public_discovery_enquiries "
                "(guest_token_expires_at, guest_token_revoked_at)",
                "CREATE INDEX IF NOT EXISTS "
                "ix_marketplace_public_discovery_enquiry_claimed_user_v1 "
                "ON public.marketplace_public_discovery_enquiries (claimed_user_id)",
                "CREATE UNIQUE INDEX IF NOT EXISTS "
                "ix_marketplace_public_discovery_enquiry_conversation_v1 "
                "ON public.marketplace_public_discovery_enquiries (conversation_request_id)",
            ):
                connection.execute(sa.text(statement))
    finally:
        engine.dispose()


def prepare_guest_messages() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role)
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS
                        public.marketplace_public_discovery_guest_messages (
                        id SERIAL PRIMARY KEY,
                        enquiry_id INTEGER NOT NULL REFERENCES
                            public.marketplace_public_discovery_enquiries(id)
                            ON DELETE CASCADE,
                        author_user_id INTEGER REFERENCES public.users(id)
                            ON DELETE SET NULL,
                        direction VARCHAR(16) NOT NULL,
                        client_message_id VARCHAR(80) NOT NULL,
                        text TEXT NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        CONSTRAINT uq_marketplace_public_guest_message_client_v1
                            UNIQUE (enquiry_id, client_message_id)
                    )
                    """
                )
            )
            connection.execute(
                sa.text(
                    "CREATE INDEX IF NOT EXISTS "
                    "ix_marketplace_public_guest_message_enquiry_v1 ON "
                    "public.marketplace_public_discovery_guest_messages "
                    "(enquiry_id, created_at)"
                )
            )
            connection.execute(
                sa.text(
                    "CREATE INDEX IF NOT EXISTS "
                    "ix_marketplace_public_guest_message_author_v1 ON "
                    "public.marketplace_public_discovery_guest_messages "
                    "(author_user_id)"
                )
            )
            _grant_application_access(
                connection,
                "marketplace_public_discovery_guest_messages",
                "marketplace_public_discovery_guest_messages_id_seq",
            )
    finally:
        engine.dispose()


def prepare_public_discovery_retry_protection() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role)
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_public_discovery_enquiries "
                    "ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(160)"
                )
            )
            connection.execute(
                sa.text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS "
                    "uq_marketplace_public_discovery_enquiry_idempotency_v1 "
                    "ON public.marketplace_public_discovery_enquiries (idempotency_key)"
                )
            )
    finally:
        engine.dispose()


def prepare_spotlight_moderation_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="spotlight_campaign_preferences",
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.spotlight_campaign_preferences "
                    "ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT FALSE"
                )
            )
            connection.execute(
                sa.text(
                    "CREATE INDEX IF NOT EXISTS "
                    "ix_spotlight_campaign_preferences_user_hidden "
                    "ON public.spotlight_campaign_preferences (user_id, hidden, updated_at)"
                )
            )
            _verify_owner_connection(connection, owner_role, table_name="support_cases")
            connection.execute(
                sa.text(
                    "ALTER TABLE public.support_cases "
                    "ADD COLUMN IF NOT EXISTS context_json TEXT"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.support_cases "
                    "ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(160)"
                )
            )
            connection.execute(
                sa.text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS uq_support_cases_requester_idempotency_key "
                    "ON public.support_cases (requester_user_id, idempotency_key)"
                )
            )
    finally:
        engine.dispose()


def drop_spotlight_moderation_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role, table_name="support_cases")
            connection.execute(
                sa.text(
                    "DROP INDEX IF EXISTS public.uq_support_cases_requester_idempotency_key"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.support_cases "
                    "DROP COLUMN IF EXISTS idempotency_key"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.support_cases "
                    "DROP COLUMN IF EXISTS context_json"
                )
            )
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="spotlight_campaign_preferences",
            )
            connection.execute(
                sa.text(
                    "DROP INDEX IF EXISTS "
                    "public.ix_spotlight_campaign_preferences_user_hidden"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.spotlight_campaign_preferences "
                    "DROP COLUMN IF EXISTS hidden"
                )
            )
    finally:
        engine.dispose()


def prepare_merchant_checkout_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role, table_name="users")
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS public.merchant_stripe_accounts (
                        id SERIAL PRIMARY KEY,
                        merchant_user_id INTEGER NOT NULL REFERENCES public.users(id)
                            ON DELETE CASCADE,
                        connected_account_id VARCHAR(64) NOT NULL,
                        country VARCHAR(2),
                        default_currency VARCHAR(8),
                        stripe_mode VARCHAR(8) NOT NULL DEFAULT 'test',
                        onboarding_status VARCHAR(24) NOT NULL DEFAULT 'pending',
                        details_submitted BOOLEAN NOT NULL DEFAULT FALSE,
                        charges_enabled BOOLEAN NOT NULL DEFAULT FALSE,
                        payouts_enabled BOOLEAN NOT NULL DEFAULT FALSE,
                        livemode BOOLEAN NOT NULL DEFAULT FALSE,
                        last_synced_at TIMESTAMPTZ,
                        created_at TIMESTAMPTZ NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL,
                        CONSTRAINT uq_merchant_stripe_accounts_merchant_v1
                            UNIQUE (merchant_user_id),
                        CONSTRAINT uq_merchant_stripe_accounts_connected_v1
                            UNIQUE (connected_account_id)
                    )
                    """
                )
            )
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS public.protected_trade_payment_attempts (
                        id SERIAL PRIMARY KEY,
                        trade_id INTEGER NOT NULL REFERENCES public.protected_trade_records(id)
                            ON DELETE CASCADE,
                        buyer_user_id INTEGER NOT NULL REFERENCES public.users(id)
                            ON DELETE RESTRICT,
                        seller_user_id INTEGER NOT NULL REFERENCES public.users(id)
                            ON DELETE RESTRICT,
                        merchant_stripe_account_id INTEGER REFERENCES
                            public.merchant_stripe_accounts(id) ON DELETE RESTRICT,
                        payment_method VARCHAR(24) NOT NULL,
                        provider_key VARCHAR(48) NOT NULL DEFAULT 'stripe-connect',
                        idempotency_key VARCHAR(160) NOT NULL,
                        request_fingerprint VARCHAR(64) NOT NULL,
                        amount_minor INTEGER NOT NULL,
                        currency VARCHAR(8) NOT NULL,
                        provider_session_id VARCHAR(128),
                        provider_payment_intent_id VARCHAR(128),
                        provider_event_id VARCHAR(128),
                        status VARCHAR(32) NOT NULL DEFAULT 'created',
                        failure_code VARCHAR(96),
                        verified_at TIMESTAMPTZ,
                        cancelled_at TIMESTAMPTZ,
                        meta_json TEXT,
                        created_at TIMESTAMPTZ NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL,
                        CONSTRAINT uq_protected_trade_payment_attempt_idem_v1
                            UNIQUE (trade_id, idempotency_key),
                        CONSTRAINT uq_protected_trade_payment_attempt_session_v1
                            UNIQUE (provider_session_id),
                        CONSTRAINT uq_protected_trade_payment_attempt_intent_v1
                            UNIQUE (provider_payment_intent_id),
                        CONSTRAINT uq_protected_trade_payment_attempt_event_v1
                            UNIQUE (provider_event_id)
                    )
                    """
                )
            )
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS
                        public.pipeline_credit_acquisition_payment_attempts (
                        id SERIAL PRIMARY KEY,
                        acquisition_order_id INTEGER NOT NULL REFERENCES
                            public.pipeline_credit_acquisition_orders(id)
                            ON DELETE CASCADE,
                        provider_key VARCHAR(48) NOT NULL,
                        merchant_key VARCHAR(128) NOT NULL,
                        idempotency_key VARCHAR(160) NOT NULL,
                        request_fingerprint VARCHAR(64) NOT NULL,
                        amount_minor INTEGER NOT NULL,
                        currency VARCHAR(8) NOT NULL,
                        provider_session_id VARCHAR(128),
                        provider_payment_intent_id VARCHAR(128),
                        provider_event_id VARCHAR(128),
                        status VARCHAR(32) NOT NULL DEFAULT 'created',
                        failure_code VARCHAR(96),
                        verified_at TIMESTAMPTZ,
                        cancelled_at TIMESTAMPTZ,
                        meta_json TEXT,
                        created_at TIMESTAMPTZ NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL,
                        CONSTRAINT uq_pipeline_credit_acq_payment_idem_v1
                            UNIQUE (acquisition_order_id, idempotency_key),
                        CONSTRAINT uq_pipeline_credit_acq_payment_session_v1
                            UNIQUE (provider_session_id),
                        CONSTRAINT uq_pipeline_credit_acq_payment_intent_v1
                            UNIQUE (provider_payment_intent_id),
                        CONSTRAINT uq_pipeline_credit_acq_payment_event_v1
                            UNIQUE (provider_event_id)
                    )
                    """
                )
            )
            for statement in (
                "CREATE INDEX IF NOT EXISTS ix_merchant_stripe_accounts_ready_v1 "
                "ON public.merchant_stripe_accounts "
                "(onboarding_status, charges_enabled, payouts_enabled)",
                "CREATE INDEX IF NOT EXISTS ix_merchant_stripe_accounts_merchant_user_id "
                "ON public.merchant_stripe_accounts (merchant_user_id)",
                "CREATE INDEX IF NOT EXISTS ix_merchant_stripe_accounts_connected_account_id "
                "ON public.merchant_stripe_accounts (connected_account_id)",
                "CREATE INDEX IF NOT EXISTS ix_protected_trade_payment_attempt_trade_id "
                "ON public.protected_trade_payment_attempts (trade_id)",
                "CREATE INDEX IF NOT EXISTS ix_protected_trade_payment_attempt_buyer_user_id "
                "ON public.protected_trade_payment_attempts (buyer_user_id)",
                "CREATE INDEX IF NOT EXISTS ix_protected_trade_payment_attempt_seller_user_id "
                "ON public.protected_trade_payment_attempts (seller_user_id)",
                "CREATE INDEX IF NOT EXISTS ix_protected_trade_payment_attempt_merchant_stripe_account_id "
                "ON public.protected_trade_payment_attempts (merchant_stripe_account_id)",
                "CREATE INDEX IF NOT EXISTS ix_protected_trade_payment_attempt_provider_status_v1 "
                "ON public.protected_trade_payment_attempts (provider_key, status)",
                "CREATE INDEX IF NOT EXISTS ix_pipeline_credit_acq_payment_order_v1 "
                "ON public.pipeline_credit_acquisition_payment_attempts (acquisition_order_id)",
                "CREATE INDEX IF NOT EXISTS ix_pipeline_credit_acq_payment_status_v1 "
                "ON public.pipeline_credit_acquisition_payment_attempts (provider_key, status)",
            ):
                connection.execute(sa.text(statement))
            for table_name, sequence_name in (
                ("merchant_stripe_accounts", "merchant_stripe_accounts_id_seq"),
                (
                    "protected_trade_payment_attempts",
                    "protected_trade_payment_attempts_id_seq",
                ),
                (
                    "pipeline_credit_acquisition_payment_attempts",
                    "pipeline_credit_acquisition_payment_attempts_id_seq",
                ),
            ):
                _grant_application_access(connection, table_name, sequence_name)
    finally:
        engine.dispose()


def drop_merchant_checkout_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role, table_name="users")
            for table_name in (
                "pipeline_credit_acquisition_payment_attempts",
                "protected_trade_payment_attempts",
                "merchant_stripe_accounts",
            ):
                connection.execute(
                    sa.text(f"DROP TABLE IF EXISTS public.{table_name}")
                )
    finally:
        engine.dispose()


def prepare_passkey_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role, table_name="users")
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS public.webauthn_credentials (
                        id SERIAL PRIMARY KEY,
                        user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
                        credential_id BYTEA NOT NULL,
                        public_key BYTEA NOT NULL,
                        sign_count BIGINT NOT NULL DEFAULT 0,
                        transports_json TEXT,
                        label VARCHAR(80),
                        created_at TIMESTAMPTZ NOT NULL,
                        last_used_at TIMESTAMPTZ,
                        revoked_at TIMESTAMPTZ,
                        CONSTRAINT uq_webauthn_credentials_credential_id_v1 UNIQUE (credential_id)
                    )
                    """
                )
            )
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS public.webauthn_challenges (
                        id SERIAL PRIMARY KEY,
                        user_id INTEGER REFERENCES public.users(id) ON DELETE CASCADE,
                        operation VARCHAR(24) NOT NULL,
                        challenge_hash VARCHAR(64) NOT NULL,
                        requester_hash VARCHAR(64) NOT NULL,
                        expires_at TIMESTAMPTZ NOT NULL,
                        used_at TIMESTAMPTZ,
                        created_at TIMESTAMPTZ NOT NULL,
                        CONSTRAINT uq_webauthn_challenges_hash_v1 UNIQUE (challenge_hash)
                    )
                    """
                )
            )
            for statement in (
                "CREATE INDEX IF NOT EXISTS ix_webauthn_credentials_user_id ON public.webauthn_credentials (user_id)",
                "CREATE INDEX IF NOT EXISTS ix_webauthn_credentials_user_active_v1 ON public.webauthn_credentials (user_id, revoked_at)",
                "CREATE INDEX IF NOT EXISTS ix_webauthn_challenges_user_id ON public.webauthn_challenges (user_id)",
                "CREATE INDEX IF NOT EXISTS ix_webauthn_challenges_requester_hash ON public.webauthn_challenges (requester_hash)",
                "CREATE INDEX IF NOT EXISTS ix_webauthn_challenges_operation_created_v1 ON public.webauthn_challenges (operation, created_at)",
            ):
                connection.execute(sa.text(statement))
            _grant_application_access(
                connection,
                "webauthn_credentials",
                "webauthn_credentials_id_seq",
            )
            _grant_application_access(
                connection,
                "webauthn_challenges",
                "webauthn_challenges_id_seq",
            )
    finally:
        engine.dispose()


def drop_passkey_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role, table_name="users")
            connection.execute(sa.text("DROP TABLE IF EXISTS public.webauthn_challenges"))
            connection.execute(sa.text("DROP TABLE IF EXISTS public.webauthn_credentials"))
    finally:
        engine.dispose()


def drop_public_discovery_retry_protection() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role)
            connection.execute(
                sa.text(
                    "DROP INDEX IF EXISTS "
                    "public.uq_marketplace_public_discovery_enquiry_idempotency_v1"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_public_discovery_enquiries "
                    "DROP COLUMN IF EXISTS idempotency_key"
                )
            )
    finally:
        engine.dispose()


def prepare_guest_notifications() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role)
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS
                        public.public_guest_web_push_subscriptions (
                        id SERIAL PRIMARY KEY,
                        enquiry_id INTEGER NOT NULL REFERENCES
                            public.marketplace_public_discovery_enquiries(id)
                            ON DELETE CASCADE,
                        guest_token_digest VARCHAR(64) NOT NULL,
                        endpoint_hash VARCHAR(64) NOT NULL UNIQUE,
                        endpoint TEXT NOT NULL,
                        p256dh TEXT NOT NULL,
                        auth TEXT NOT NULL,
                        user_agent VARCHAR(255),
                        permission_state VARCHAR(24),
                        is_active BOOLEAN NOT NULL DEFAULT TRUE,
                        failure_count INTEGER NOT NULL DEFAULT 0,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        last_success_at TIMESTAMPTZ,
                        last_failure_at TIMESTAMPTZ
                    )
                    """
                )
            )
            connection.execute(
                sa.text(
                    "CREATE INDEX IF NOT EXISTS "
                    "ix_public_guest_web_push_enquiry_active_v1 ON "
                    "public.public_guest_web_push_subscriptions "
                    "(enquiry_id, is_active)"
                )
            )
            connection.execute(
                sa.text(
                    "CREATE INDEX IF NOT EXISTS "
                    "ix_public_guest_web_push_token_v1 ON "
                    "public.public_guest_web_push_subscriptions "
                    "(guest_token_digest, is_active)"
                )
            )
            _grant_application_access(
                connection,
                "public_guest_web_push_subscriptions",
                "public_guest_web_push_subscriptions_id_seq",
            )
    finally:
        engine.dispose()


def prepare_product_media_lineage() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=PRODUCT_TABLE,
            )
            for statement in (
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS original_image_url TEXT",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS enhanced_image_url TEXT",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS media_enhancement_status "
                "VARCHAR(24) DEFAULT 'not_requested' NOT NULL",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS media_enhancement_approved_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS media_enhancement_reverted_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS original_video_url TEXT",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS compatible_original_video_url TEXT",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS enhanced_video_url TEXT",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS video_enhancement_status "
                "VARCHAR(24) DEFAULT 'not_requested' NOT NULL",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS video_enhancement_approved_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS video_enhancement_reverted_at TIMESTAMPTZ",
                "ALTER TABLE public.marketplace_products "
                "ADD COLUMN IF NOT EXISTS image_urls_json TEXT",
                "UPDATE public.marketplace_products "
                "SET image_urls_json = json_build_array(image_url)::text "
                "WHERE image_url IS NOT NULL AND image_urls_json IS NULL",
            ):
                connection.execute(sa.text(statement))
    finally:
        engine.dispose()


def prepare_shop_business_identity() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="marketplace_shops",
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_shops "
                    "ADD COLUMN IF NOT EXISTS business_name VARCHAR(160)"
                )
            )
    finally:
        engine.dispose()


def drop_shop_business_identity() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="marketplace_shops",
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_shops "
                    "DROP COLUMN IF EXISTS business_name"
                )
            )
    finally:
        engine.dispose()


def prepare_vault_shop_voice_parent_kind() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="shop_voice_attachments",
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.shop_voice_attachments "
                    f"DROP CONSTRAINT IF EXISTS {SHOP_VOICE_PARENT_CONSTRAINT}"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.shop_voice_attachments "
                    f"ADD CONSTRAINT {SHOP_VOICE_PARENT_CONSTRAINT} "
                    "CHECK (parent_kind IN "
                    "('shop_welcome', 'vault_welcome', 'shop_update', 'product'))"
                )
            )
    finally:
        engine.dispose()


def drop_vault_shop_voice_parent_kind() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="shop_voice_attachments",
            )
            remaining = connection.execute(
                sa.text(
                    "SELECT 1 FROM public.shop_voice_attachments "
                    "WHERE parent_kind = 'vault_welcome' LIMIT 1"
                )
            ).first()
            if remaining is not None:
                raise RuntimeError(
                    "Cannot downgrade while Vault voice introductions exist"
                )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.shop_voice_attachments "
                    f"DROP CONSTRAINT IF EXISTS {SHOP_VOICE_PARENT_CONSTRAINT}"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.shop_voice_attachments "
                    f"ADD CONSTRAINT {SHOP_VOICE_PARENT_CONSTRAINT} "
                    "CHECK (parent_kind IN "
                    "('shop_welcome', 'shop_update', 'product'))"
                )
            )
    finally:
        engine.dispose()


def prepare_vault_logical_container() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=VAULT_BLOCK_TABLE,
            )
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS public.vault_containers (
                        id SERIAL PRIMARY KEY,
                        shop_id INTEGER NOT NULL REFERENCES
                            public.marketplace_shops(id) ON DELETE CASCADE,
                        designed_positions INTEGER NOT NULL DEFAULT 6,
                        released_pilot_positions INTEGER NOT NULL DEFAULT 1,
                        state VARCHAR(20) NOT NULL DEFAULT 'active',
                        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        CONSTRAINT uq_vault_containers_shop_v1 UNIQUE (shop_id)
                    )
                    """
                )
            )
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=VAULT_CONTAINER_TABLE,
            )
            for statement in (
                "CREATE INDEX IF NOT EXISTS ix_vault_containers_shop_id "
                "ON public.vault_containers (shop_id)",
                "CREATE INDEX IF NOT EXISTS ix_vault_containers_state "
                "ON public.vault_containers (state)",
                "CREATE INDEX IF NOT EXISTS ix_vault_containers_created_at "
                "ON public.vault_containers (created_at)",
                "ALTER TABLE public.vault_blocks "
                "ADD COLUMN IF NOT EXISTS container_id INTEGER",
            ):
                connection.execute(sa.text(statement))
            connection.execute(
                sa.text(
                    """
                    DO $$
                    BEGIN
                        IF NOT EXISTS (
                            SELECT 1
                            FROM pg_constraint
                            WHERE conname = 'fk_vault_blocks_container_id_vault_containers'
                              AND conrelid = 'public.vault_blocks'::regclass
                        ) THEN
                            ALTER TABLE public.vault_blocks
                                ADD CONSTRAINT fk_vault_blocks_container_id_vault_containers
                                FOREIGN KEY (container_id)
                                REFERENCES public.vault_containers(id)
                                ON DELETE SET NULL;
                        END IF;
                    END
                    $$
                    """
                )
            )
            connection.execute(
                sa.text(
                    "CREATE INDEX IF NOT EXISTS ix_vault_blocks_container_id "
                    "ON public.vault_blocks (container_id)"
                )
            )
            align_vault_logical_container_sequences(connection)
            connection.execute(
                sa.text(
                    """
                    INSERT INTO public.vault_containers (
                        shop_id, designed_positions, released_pilot_positions, state
                    )
                    SELECT DISTINCT shop_id, 6, 1, 'active'
                    FROM public.vault_blocks
                    WHERE shop_id IS NOT NULL
                      AND NOT EXISTS (
                          SELECT 1
                          FROM public.vault_containers existing
                          WHERE existing.shop_id = vault_blocks.shop_id
                      )
                    """
                )
            )
            connection.execute(
                sa.text(
                    """
                    UPDATE public.vault_containers
                    SET designed_positions = 6,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE designed_positions < 6
                    """
                )
            )
            connection.execute(
                sa.text(
                    """
                    UPDATE public.vault_blocks
                    SET container_id = (
                        SELECT vault_containers.id
                        FROM public.vault_containers
                        WHERE vault_containers.shop_id = vault_blocks.shop_id
                    )
                    WHERE container_id IS NULL
                    """
                )
            )
            connection.execute(
                sa.text(
                    """
                    WITH candidates AS (
                        SELECT
                            container.shop_id,
                            container.id AS container_id,
                            slots.slot_number,
                            ROW_NUMBER() OVER (
                                ORDER BY container.id, slots.slot_number
                            ) AS row_number
                        FROM public.vault_containers container
                        CROSS JOIN (
                            SELECT 1 AS slot_number
                            UNION ALL SELECT 2
                            UNION ALL SELECT 3
                            UNION ALL SELECT 4
                            UNION ALL SELECT 5
                            UNION ALL SELECT 6
                        ) slots
                        WHERE NOT EXISTS (
                            SELECT 1
                            FROM public.vault_blocks existing
                            WHERE existing.shop_id = container.shop_id
                              AND existing.slot_number = slots.slot_number
                        )
                    ), current_max AS (
                        SELECT COALESCE(MAX(id), 0) AS max_id
                        FROM public.vault_blocks
                    )
                    INSERT INTO public.vault_blocks (
                        id, shop_id, container_id, slot_number, state
                    )
                    SELECT current_max.max_id + candidates.row_number,
                           candidates.shop_id,
                           candidates.container_id,
                           candidates.slot_number,
                           'inactive'
                    FROM candidates
                    CROSS JOIN current_max
                    """
                )
            )
    finally:
        engine.dispose()


def drop_vault_logical_container() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=VAULT_BLOCK_TABLE,
            )
            connection.execute(
                sa.text(
                    "DROP INDEX IF EXISTS public.ix_vault_blocks_container_id"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.vault_blocks "
                    "DROP COLUMN IF EXISTS container_id"
                )
            )
            connection.execute(
                sa.text("DROP TABLE IF EXISTS public.vault_containers")
            )
    finally:
        engine.dispose()


def prepare_vault_welcome_message() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=VAULT_WELCOME_TABLE,
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_shops "
                    "ADD COLUMN IF NOT EXISTS vault_welcome_message TEXT"
                )
            )
    finally:
        engine.dispose()


def drop_vault_welcome_message() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=VAULT_WELCOME_TABLE,
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_shops "
                    "DROP COLUMN IF EXISTS vault_welcome_message"
                )
            )
    finally:
        engine.dispose()


def prepare_vault_contextual_resources() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role, table_name=VAULT_BLOCK_TABLE)
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS public.vault_educational_resources (
                        id SERIAL PRIMARY KEY,
                        block_id INTEGER NOT NULL REFERENCES public.vault_blocks(id) ON DELETE CASCADE,
                        shop_id INTEGER NOT NULL REFERENCES public.marketplace_shops(id) ON DELETE CASCADE,
                        owner_user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
                        title VARCHAR(180) NOT NULL,
                        description TEXT,
                        resource_kind VARCHAR(24) NOT NULL,
                        access_mode VARCHAR(24) NOT NULL DEFAULT 'protected',
                        status VARCHAR(24) NOT NULL DEFAULT 'published',
                        external_url TEXT,
                        storage_ref TEXT,
                        original_filename VARCHAR(255),
                        mime_type VARCHAR(120),
                        byte_size INTEGER,
                        allow_download BOOLEAN NOT NULL DEFAULT FALSE,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                    )
                    """
                )
            )
            for statement in (
                "CREATE INDEX IF NOT EXISTS ix_vault_educational_resources_id ON public.vault_educational_resources (id)",
                "CREATE INDEX IF NOT EXISTS ix_vault_resources_block_status ON public.vault_educational_resources (block_id, status)",
                "CREATE INDEX IF NOT EXISTS ix_vault_resources_shop_status ON public.vault_educational_resources (shop_id, status)",
                "CREATE INDEX IF NOT EXISTS ix_vault_educational_resources_owner_user_id ON public.vault_educational_resources (owner_user_id)",
                "CREATE INDEX IF NOT EXISTS ix_vault_educational_resources_resource_kind ON public.vault_educational_resources (resource_kind)",
                "CREATE INDEX IF NOT EXISTS ix_vault_educational_resources_status ON public.vault_educational_resources (status)",
                "CREATE INDEX IF NOT EXISTS ix_vault_educational_resources_created_at ON public.vault_educational_resources (created_at)",
            ):
                connection.execute(sa.text(statement))
            _verify_owner_connection(connection, owner_role, table_name=VAULT_RESOURCE_TABLE)
            _grant_application_access(
                connection,
                VAULT_RESOURCE_TABLE,
                "vault_educational_resources_id_seq",
            )
    finally:
        engine.dispose()


def drop_vault_contextual_resources() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(connection, owner_role, table_name=VAULT_RESOURCE_TABLE)
            connection.execute(sa.text("DROP TABLE IF EXISTS public.vault_educational_resources"))
    finally:
        engine.dispose()


def prepare_vault_discussion_scope(migration_role: str) -> None:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", migration_role):
        raise RuntimeError("Vault discussion migration role is invalid")
    if migration_role == application_role():
        raise RuntimeError("Vault discussion scope requires a distinct migration role")
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection, owner_role, table_name=MARKETPLACE_REQUEST_TABLE
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_requests "
                    "ADD COLUMN IF NOT EXISTS vault_block_id INTEGER"
                )
            )
            constraint_exists = connection.execute(
                sa.text(
                    """
                    SELECT EXISTS (
                        SELECT 1
                        FROM pg_constraint
                        WHERE conrelid = 'public.marketplace_requests'::regclass
                          AND conname = 'fk_marketplace_requests_vault_block_id'
                    )
                    """
                )
            ).scalar_one()
            if not constraint_exists:
                connection.execute(
                    sa.text(
                        "ALTER TABLE public.marketplace_requests "
                        "ADD CONSTRAINT fk_marketplace_requests_vault_block_id "
                        "FOREIGN KEY (vault_block_id) REFERENCES public.vault_blocks(id) "
                        "ON DELETE SET NULL"
                    )
                )
            connection.execute(
                sa.text(
                    "CREATE INDEX IF NOT EXISTS "
                    "ix_marketplace_requests_vault_block_id "
                    "ON public.marketplace_requests (vault_block_id)"
                )
            )
    finally:
        engine.dispose()


def drop_vault_discussion_scope() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection, owner_role, table_name=MARKETPLACE_REQUEST_TABLE
            )
            connection.execute(
                sa.text(
                    "DROP INDEX IF EXISTS "
                    "public.ix_marketplace_requests_vault_block_id"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_requests "
                    "DROP CONSTRAINT IF EXISTS fk_marketplace_requests_vault_block_id"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_requests "
                    "DROP COLUMN IF EXISTS vault_block_id"
                )
            )
    finally:
        engine.dispose()


def prepare_taxonomy_parent_references(migration_role: str) -> None:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", migration_role):
        raise RuntimeError("Taxonomy migration role is invalid")
    if migration_role == application_role():
        raise RuntimeError(
            "Taxonomy parent reference preparation requires a distinct migration role"
        )
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="marketplace_shops",
            )
            connection.execute(
                sa.text(
                    "GRANT REFERENCES ON TABLE public.marketplace_shops TO "
                    f"{_quoted_role(migration_role)}"
                )
            )
    finally:
        engine.dispose()


def prepare_pipeline_credit_parent_references(migration_role: str) -> None:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", migration_role):
        raise RuntimeError("Pipeline Credit migration role is invalid")
    if migration_role == application_role():
        raise RuntimeError(
            "Pipeline Credit parent reference preparation requires a distinct migration role"
        )
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            for table_name in PIPELINE_CREDIT_PARENT_TABLES:
                _verify_owner_connection(
                    connection,
                    owner_role,
                    table_name=table_name,
                )
                connection.execute(
                    sa.text(
                        "GRANT REFERENCES ON TABLE public."
                        f"{table_name} TO {_quoted_role(migration_role)}"
                    )
                )
    finally:
        engine.dispose()


def prepare_social_publication_parent_references(migration_role: str) -> None:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", migration_role):
        raise RuntimeError("Social publication migration role is invalid")
    if migration_role == application_role():
        raise RuntimeError(
            "Social publication parent reference preparation requires a distinct migration role"
        )
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            for table_name in SOCIAL_PUBLICATION_PARENT_TABLES:
                table_owner = connection.execute(
                    sa.text(
                        "SELECT pg_get_userbyid(c.relowner) "
                        "FROM pg_class c "
                        "JOIN pg_namespace n ON n.oid = c.relnamespace "
                        "WHERE n.nspname = 'public' AND c.relname = :table_name"
                    ),
                    {"table_name": table_name},
                ).scalar_one_or_none()
                if table_owner is None:
                    raise RuntimeError(
                        f"Social publication parent table is missing: {table_name}"
                    )
                if table_owner == migration_role:
                    continue
                if table_owner != owner_role:
                    raise RuntimeError(
                        f"Social publication parent table {table_name} is owned by "
                        f"unexpected role {table_owner}"
                    )
                connection.execute(
                    sa.text(
                        "GRANT REFERENCES ON TABLE public."
                        f"{table_name} TO {_quoted_role(migration_role)}"
                    )
                )
    finally:
        engine.dispose()


def prepare_social_publication_parent_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="pipeline_credit_accounts",
            )
            columns = {
                item["name"]
                for item in sa.inspect(connection).get_columns(
                    "pipeline_credit_accounts"
                )
            }
            if "reserved_balance" not in columns:
                connection.execute(
                    sa.text(
                        "ALTER TABLE public.pipeline_credit_accounts "
                        "ADD COLUMN reserved_balance NUMERIC(18, 2) "
                        "NOT NULL DEFAULT 0"
                    )
                )
            if sa.inspect(connection).has_table(
                "social_publication_credit_reservations"
            ):
                connection.execute(
                    sa.text(
                        "UPDATE public.pipeline_credit_accounts a "
                        "SET reserved_balance = COALESCE((SELECT "
                        "SUM(r.reserved_amount - r.settled_amount - r.released_amount) "
                        "FROM public.social_publication_credit_reservations r "
                        "WHERE r.account_id = a.id AND r.status = 'reserved'), 0)"
                    )
                )
    finally:
        engine.dispose()


def grant_social_publication_runtime_access(connection: sa.Connection) -> None:
    if connection.dialect.name != "postgresql":
        return
    role = _quoted_role(application_role())
    inspector = sa.inspect(connection)
    for table_name, privileges in SOCIAL_PUBLICATION_RUNTIME_TABLES.items():
        if not inspector.has_table(table_name):
            continue
        connection.execute(
            sa.text(
                f"GRANT {privileges} ON TABLE public.{table_name} TO {role}"
            )
        )
        sequence_name = connection.execute(
            sa.text("SELECT pg_get_serial_sequence(:table_name, 'id')"),
            {"table_name": f"public.{table_name}"},
        ).scalar_one_or_none()
        if sequence_name:
            connection.execute(
                sa.text(
                    f"GRANT USAGE, SELECT ON SEQUENCE {sequence_name} TO {role}"
                )
            )


def drop_social_publication_parent_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="pipeline_credit_accounts",
            )
            if sa.inspect(connection).has_table(
                "social_publication_credit_reservations"
            ):
                active = connection.execute(
                    sa.text(
                        "SELECT 1 FROM public.social_publication_credit_reservations "
                        "WHERE status = 'reserved' AND "
                        "reserved_amount > settled_amount + released_amount LIMIT 1"
                    )
                ).first()
                if active is not None:
                    raise RuntimeError(
                        "Cannot downgrade social publication schema with active credit reservations"
                    )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.pipeline_credit_accounts "
                    "DROP COLUMN IF EXISTS reserved_balance"
                )
            )
    finally:
        engine.dispose()


def prepare_pool_disbursement_schema(migration_role: str) -> None:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", migration_role):
        raise RuntimeError("Pool disbursement migration role is invalid")
    if migration_role == application_role():
        raise RuntimeError(
            "Pool disbursement migration requires a distinct migration role"
        )
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=POOL_DISBURSEMENT_TABLE,
            )
            for column_sql in (
                "ALTER TABLE public.pool_events "
                "ADD COLUMN IF NOT EXISTS payout_destination_id INTEGER",
                "ALTER TABLE public.pool_events "
                "ADD COLUMN IF NOT EXISTS payout_destination_snapshot_json TEXT",
                "ALTER TABLE public.pool_events "
                "ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ",
                "ALTER TABLE public.pool_events "
                "ADD COLUMN IF NOT EXISTS approved_by_user_id INTEGER",
                "ALTER TABLE public.pool_events "
                "ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ",
                "ALTER TABLE public.pool_events "
                "ADD COLUMN IF NOT EXISTS cancelled_by_user_id INTEGER",
                "ALTER TABLE public.pool_events "
                "ADD COLUMN IF NOT EXISTS disbursement_transaction_id VARCHAR(128)",
                "ALTER TABLE public.pool_events "
                "ADD COLUMN IF NOT EXISTS disbursement_evidence_json TEXT",
                "ALTER TABLE public.pool_events "
                "ADD COLUMN IF NOT EXISTS disbursement_bank_event_id INTEGER",
            ):
                connection.execute(sa.text(column_sql))
            for index_sql in (
                "CREATE INDEX IF NOT EXISTS ix_pool_events_payout_destination_id "
                "ON public.pool_events (payout_destination_id)",
                "CREATE INDEX IF NOT EXISTS ix_pool_events_disbursement_transaction_id "
                "ON public.pool_events (disbursement_transaction_id)",
                "CREATE UNIQUE INDEX IF NOT EXISTS "
                "ix_pool_events_disbursement_bank_event_id "
                "ON public.pool_events (disbursement_bank_event_id)",
            ):
                connection.execute(sa.text(index_sql))
    finally:
        engine.dispose()


def drop_pool_disbursement_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=POOL_DISBURSEMENT_TABLE,
            )
            for index_name in (
                "ix_pool_events_disbursement_bank_event_id",
                "ix_pool_events_disbursement_transaction_id",
                "ix_pool_events_payout_destination_id",
            ):
                connection.execute(
                    sa.text(f"DROP INDEX IF EXISTS public.{index_name}")
                )
            for column_name in (
                "disbursement_bank_event_id",
                "disbursement_evidence_json",
                "disbursement_transaction_id",
                "cancelled_by_user_id",
                "cancelled_at",
                "approved_by_user_id",
                "approved_at",
                "payout_destination_snapshot_json",
                "payout_destination_id",
            ):
                connection.execute(
                    sa.text(
                        "ALTER TABLE public.pool_events "
                        f"DROP COLUMN IF EXISTS {column_name}"
                    )
                )
    finally:
        engine.dispose()


def prepare_private_conversation_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="marketplace_requests",
            )
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="marketplace_request_responses",
            )
            connection.execute(
                sa.text(
                    """
                    CREATE TABLE IF NOT EXISTS public.marketplace_private_conversations (
                        id SERIAL PRIMARY KEY,
                        participant_low_user_id INTEGER NOT NULL REFERENCES
                            public.users(id) ON DELETE CASCADE,
                        participant_high_user_id INTEGER NOT NULL REFERENCES
                            public.users(id) ON DELETE CASCADE,
                        clan_id INTEGER REFERENCES public.clans(id) ON DELETE SET NULL,
                        scope_key VARCHAR(48) NOT NULL,
                        status VARCHAR(20) NOT NULL DEFAULT 'active',
                        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        CONSTRAINT uq_marketplace_private_conversation_pair_scope_v1
                            UNIQUE (participant_low_user_id, participant_high_user_id, scope_key)
                    )
                    """
                )
            )
            for statement in (
                "CREATE INDEX IF NOT EXISTS "
                "ix_marketplace_private_conversation_low_high_v1 "
                "ON public.marketplace_private_conversations "
                "(participant_low_user_id, participant_high_user_id)",
                "CREATE INDEX IF NOT EXISTS "
                "ix_marketplace_private_conversations_scope_key "
                "ON public.marketplace_private_conversations (scope_key)",
                "ALTER TABLE public.marketplace_requests "
                "ADD COLUMN IF NOT EXISTS private_conversation_id INTEGER",
                "ALTER TABLE public.marketplace_request_responses "
                "ADD COLUMN IF NOT EXISTS private_conversation_id INTEGER",
                "CREATE INDEX IF NOT EXISTS "
                "ix_marketplace_requests_private_conversation_v1 "
                "ON public.marketplace_requests (private_conversation_id)",
                "CREATE INDEX IF NOT EXISTS "
                "ix_marketplace_responses_private_conversation_v1 "
                "ON public.marketplace_request_responses (private_conversation_id)",
            ):
                connection.execute(sa.text(statement))
            connection.execute(
                sa.text(
                    """
                    DO $$
                    BEGIN
                        IF NOT EXISTS (
                            SELECT 1
                            FROM pg_constraint
                            WHERE conname = 'fk_marketplace_requests_private_conversation_v1'
                              AND conrelid = 'public.marketplace_requests'::regclass
                        ) THEN
                            ALTER TABLE public.marketplace_requests
                                ADD CONSTRAINT fk_marketplace_requests_private_conversation_v1
                                FOREIGN KEY (private_conversation_id)
                                REFERENCES public.marketplace_private_conversations(id)
                                ON DELETE SET NULL;
                        END IF;
                        IF NOT EXISTS (
                            SELECT 1
                            FROM pg_constraint
                            WHERE conname = 'fk_marketplace_responses_private_conversation_v1'
                              AND conrelid = 'public.marketplace_request_responses'::regclass
                        ) THEN
                            ALTER TABLE public.marketplace_request_responses
                                ADD CONSTRAINT fk_marketplace_responses_private_conversation_v1
                                FOREIGN KEY (private_conversation_id)
                                REFERENCES public.marketplace_private_conversations(id)
                                ON DELETE SET NULL;
                        END IF;
                    END
                    $$
                    """
                )
            )
    finally:
        engine.dispose()


def drop_private_conversation_schema() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="marketplace_requests",
            )
            _verify_owner_connection(
                connection,
                owner_role,
                table_name="marketplace_request_responses",
            )
            for table_name, constraint_name in (
                (
                    "marketplace_request_responses",
                    "fk_marketplace_responses_private_conversation_v1",
                ),
                (
                    "marketplace_requests",
                    "fk_marketplace_requests_private_conversation_v1",
                ),
            ):
                connection.execute(
                    sa.text(
                        f"ALTER TABLE public.{table_name} "
                        f"DROP CONSTRAINT IF EXISTS {constraint_name}"
                    )
                )
            for index_name in (
                "ix_marketplace_responses_private_conversation_v1",
                "ix_marketplace_requests_private_conversation_v1",
            ):
                connection.execute(
                    sa.text(f"DROP INDEX IF EXISTS public.{index_name}")
                )
            for table_name in (
                "marketplace_request_responses",
                "marketplace_requests",
            ):
                connection.execute(
                    sa.text(
                        f"ALTER TABLE public.{table_name} "
                        "DROP COLUMN IF EXISTS private_conversation_id"
                    )
                )
            connection.execute(
                sa.text(
                    "DROP TABLE IF EXISTS public.marketplace_private_conversations"
                )
            )
    finally:
        engine.dispose()


def prepare_private_conversation_parent_references(
    *,
    migration_role: str,
    owner_role: str,
) -> None:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", migration_role):
        raise RuntimeError("Private conversation migration role is invalid")
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", owner_role):
        raise RuntimeError("Private conversation owner role is invalid")
    if migration_role == owner_role:
        return
    engine, parent_owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                parent_owner_role,
                table_name="clans",
            )
            connection.execute(
                sa.text(
                    "GRANT REFERENCES ON TABLE public.clans TO "
                    f"{_quoted_role(owner_role)}"
                )
            )
    finally:
        engine.dispose()


def prepare_member_commerce_parent_references(
    connection: sa.Connection,
    *,
    migration_role: str,
) -> None:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", migration_role):
        raise RuntimeError("Member commerce migration role is invalid")
    owner_role = str(
        os.getenv("GSN_TAXONOMY_OWNER_ROLE", "gsn_taxonomy_owner") or ""
    ).strip()
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", owner_role):
        raise RuntimeError("Member commerce taxonomy owner role is invalid")
    if migration_role == owner_role:
        return
    connection.execute(sa.text(f"SET LOCAL ROLE {_quoted_role(owner_role)}"))
    try:
        for table_name in (
            "commerce_taxonomy_concepts",
            "commerce_taxonomy_releases",
        ):
            connection.execute(
                sa.text(
                    "GRANT REFERENCES ON TABLE public."
                    f"{table_name} TO {_quoted_role(migration_role)}"
                )
            )
    finally:
        connection.execute(sa.text("RESET ROLE"))


def align_vault_logical_container_sequences(connection: sa.Connection) -> None:
    if connection.dialect.name != "postgresql":
        return
    for table_name in (VAULT_CONTAINER_TABLE, VAULT_BLOCK_TABLE):
        sequence_name = connection.execute(
            sa.text("SELECT pg_get_serial_sequence(:table_name, 'id')"),
            {"table_name": f"public.{table_name}"},
        ).scalar_one_or_none()
        if not sequence_name:
            continue
        connection.execute(
            sa.text(
                f"SELECT setval(:sequence_name, "
                f"COALESCE((SELECT MAX(id) FROM public.{table_name}), 0) + 1, false)"
            ),
            {"sequence_name": sequence_name},
        )


def prepare_vault_video_parent_columns() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=PRODUCT_TABLE,
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_products "
                    "ADD COLUMN IF NOT EXISTS full_video_storage_ref TEXT"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_products "
                    "ADD COLUMN IF NOT EXISTS pipeline_credit_price VARCHAR(32)"
                )
            )
    finally:
        engine.dispose()


def drop_vault_video_parent_columns() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=PRODUCT_TABLE,
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_products "
                    "DROP COLUMN IF EXISTS pipeline_credit_price"
                )
            )
            connection.execute(
                sa.text(
                    "ALTER TABLE public.marketplace_products "
                    "DROP COLUMN IF EXISTS full_video_storage_ref"
                )
            )
    finally:
        engine.dispose()


def drop_product_media_lineage() -> None:
    engine, owner_role = _owner_engine()
    try:
        with engine.begin() as connection:
            _verify_owner_connection(
                connection,
                owner_role,
                table_name=PRODUCT_TABLE,
            )
            for column_name in reversed(PRODUCT_MEDIA_COLUMNS):
                connection.execute(
                    sa.text(
                        "ALTER TABLE public.marketplace_products "
                        f"DROP COLUMN IF EXISTS {column_name}"
                    )
                )
    finally:
        engine.dispose()
