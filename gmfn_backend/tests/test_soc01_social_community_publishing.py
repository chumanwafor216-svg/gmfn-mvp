from __future__ import annotations

from datetime import datetime, timezone

from app.db.database import SessionLocal
from app.db.models import CommunityDomain, User
from app.db.social_publication_models import SocialPublicationConnection
from app.services.social_publication_service import (
    issue_social_publication_quote,
    social_publication_community_cost,
    social_publication_quote_out,
)


def test_soc01_community_day_quote_is_independent_of_destination_count():
    with SessionLocal() as db:
        user = User(
            email="soc01-quote@example.com",
            hashed_password="hashed",
            display_name="SOC-01 merchant",
            gmfn_id="GMFN-U-SOC01",
        )
        db.add(user)
        db.flush()
        communities = [
            CommunityDomain(
                domain_name=f"soc01-community-{index}",
                display_name=f"SOC-01 Community {index}",
                owner_user_id=user.id,
                status="active",
                verification_status="verified",
            )
            for index in range(1, 4)
        ]
        db.add_all(communities)
        connections = [
            SocialPublicationConnection(
                user_id=user.id,
                provider="facebook" if index == 1 else "linkedin",
                destination_kind="page" if index == 1 else "organization",
                destination_id=f"soc01-destination-{index}",
                destination_name=f"SOC-01 Destination {index}",
                access_token_encrypted="test-token",
                status="connected",
                scopes="test",
                created_at=datetime.now(timezone.utc),
                updated_at=datetime.now(timezone.utc),
            )
            for index in range(1, 6)
        ]
        db.add_all(connections)
        db.commit()

        all_destinations = issue_social_publication_quote(
            db,
            actor_user_id=user.id,
            connection_ids=[row.id for row in connections],
            community_ids=[row.id for row in communities],
            source_type="public_shop",
            source_reference="public-shop:GMFN-U-SOC01",
            timezone_name="Europe/London",
            commitment_days=7,
            idempotency_key="soc01-five-destinations-quote",
        )
        one_destination = issue_social_publication_quote(
            db,
            actor_user_id=user.id,
            connection_ids=[connections[0].id],
            community_ids=[row.id for row in communities],
            source_type="public_shop",
            source_reference="public-shop:GMFN-U-SOC01",
            timezone_name="Europe/London",
            commitment_days=7,
            idempotency_key="soc01-one-destination-quote",
        )

        all_output = social_publication_quote_out(all_destinations)
        one_output = social_publication_quote_out(one_destination)
        assert all_output["daily_credit_cost"] == "3.00"
        assert all_output["total_commitment_credit_cost"] == "21.00"
        assert one_output["daily_credit_cost"] == all_output["daily_credit_cost"]
        assert one_output["total_commitment_credit_cost"] == all_output["total_commitment_credit_cost"]
        assert all_output["tariff_basis"] == "community_day"
        assert all_output["manual_sharing_free"] is True
        assert all_output["organic_reach_not_targeted"] is True


def test_soc01_community_cost_has_no_zero_or_destination_based_variant():
    assert social_publication_community_cost(3) == 3
    assert social_publication_community_cost(3, unit_cost="1.00") * 7 == 21
