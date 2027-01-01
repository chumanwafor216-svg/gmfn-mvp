from __future__ import annotations

from sqlalchemy import text

from app.db.database import SessionLocal, engine
from app.db.models import MarketplaceMemberCapability, MarketplaceMemberRecurringNeed, User
from app.schemas.member_commerce import MemberCapabilityInput, MemberCommerceProfilePatch, MemberRecurringNeedInput
from app.services.demand_intelligence_service import (
    build_command_centre_intelligence_for_community,
)
from app.services.demand_supply_intelligence_service import (
    find_capability_recipients_for_demand,
    find_suppliers_for_recurring_need,
)
from app.services.member_commerce_profile_service import (
    activate_pending_member_commerce_profile,
    get_member_commerce_profile,
    replace_member_commerce_profile,
)


def _seed() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role, gmfn_id, display_name, trust_score)
                VALUES
                    (1, 'buyer@example.com', 'hashed', 'member', 'GSN-U-BUYER', 'Buyer', 50),
                    (2, 'member@example.com', 'hashed', 'member', 'GSN-U-MEMBER', 'Member', 50)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clans (id, name, community_code, status, invite_code, invite_uses, created_at)
                VALUES (1, 'Test Community', 'GMFN-C-000001', 'active', 'invite-1', 0, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (1, 1, 1, 'admin', 0), (2, 1, 2, 'member', 0)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_requests (
                    id, clan_id, user_id, title, description, category, urgency,
                    area, payment_mode, allow_trust_credit, status, expires_at, created_at
                ) VALUES (
                    1, 1, 1, 'Need plumbing repairs', 'Pipe leak in Ajah', 'plumbing',
                    'medium', 'Ajah', 'cash', 0, 'open', datetime('now', '+1 day'), CURRENT_TIMESTAMP
                )
                """
            )
        )


def test_member_profile_supports_multiple_activities_and_separate_recurring_needs():
    _seed()
    with SessionLocal() as db:
        user = db.get(User, 2)
        result = replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Plumbing repairs",
                        role_code="repairs",
                        availability_status="available",
                        coverage_scope_type="locality",
                        country_code="NG",
                        region_name="Lagos",
                        locality_name="Ajah",
                    ),
                    MemberCapabilityInput(
                        description="Electrical installation",
                        role_code="installs",
                        availability_status="on_request",
                        coverage_scope_type="remote",
                    ),
                ],
                recurring_needs=[
                    MemberRecurringNeedInput(
                        title="Wholesale electrical parts",
                        category="inputs",
                        area="Lagos",
                        cadence="monthly",
                        seeking_suppliers=False,
                    )
                ],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        db.commit()

        assert len(result["capabilities"]) == 2
        assert len(result["recurring_needs"]) == 1
        assert result["demand_opportunity_alerts_enabled"] is True
        assert db.query(MarketplaceMemberRecurringNeed).count() == 1
        assert db.execute(text("SELECT COUNT(*) FROM marketplace_requests")).scalar_one() == 1


def test_three_furniture_activities_count_one_declared_member():
    _seed()
    with SessionLocal() as db:
        user = db.get(User, 2)
        replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(description="Making furniture", role_code="manufactures"),
                    MemberCapabilityInput(description="Selling furniture", role_code="sells"),
                    MemberCapabilityInput(description="Installing furniture", role_code="installs"),
                ],
                recurring_needs=[
                    MemberRecurringNeedInput(
                        title="Furniture hardware",
                        category="inputs",
                        area="Lagos",
                        cadence="monthly",
                        seeking_suppliers=True,
                    )
                ],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        db.commit()

        profile = get_member_commerce_profile(db, user_id=int(user.id))

    assert [item["description"] for item in profile["capabilities"]] == [
        "Making furniture",
        "Selling furniture",
        "Installing furniture",
    ]
    assert profile["recurring_needs"][0]["title"] == "Furniture hardware"


def test_member_capability_matching_requires_consent_and_excludes_own_shop_duplicate():
    _seed()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, description, is_active, created_at
                ) VALUES (10, 1, 2, 'Member shop', 'Plumbing repairs', 1, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shop_capabilities (
                    id, public_id, shop_id, owner_description, normalized_description,
                    role_code, mapping_status, claim_basis, is_active, created_by_user_id,
                    created_at, updated_at
                ) VALUES (
                    10, 'SHOP-CAP-10', 10, 'Plumbing repairs', 'plumbing repairs',
                    'repairs', 'unmapped', 'owner_declared', 1, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO user_settings (user_id, demand_opportunity_alerts_enabled)
                VALUES (2, 1)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shop_capability_availability (
                    capability_id, availability_status, updated_at
                ) VALUES (10, 'available', CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shop_capability_coverage (
                    capability_id, scope_type, country_code, region_name, locality_name, created_at
                ) VALUES (10, 'locality', 'NG', 'Lagos', 'Ajah', CURRENT_TIMESTAMP)
                """
            )
        )

    with SessionLocal() as db:
        user = db.get(User, 2)
        replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Plumbing repairs",
                        role_code="repairs",
                        availability_status="available",
                        coverage_scope_type="locality",
                        country_code="NG",
                        region_name="Lagos",
                        locality_name="Ajah",
                    )
                ],
                recurring_needs=[],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        db.commit()
        matches = find_capability_recipients_for_demand(
            db,
            demand_id=1,
            current_user_id=1,
        )

    assert len(matches) == 1
    assert matches[0]["user_id"] == 2
    assert matches[0]["shop_id"] == 10


def test_pending_join_profile_activates_only_after_membership_approval_boundary():
    _seed()
    with SessionLocal() as db:
        user = db.get(User, 2)
        replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Mobile plumbing",
                        role_code="repairs",
                        availability_status="available",
                    )
                ],
                recurring_needs=[],
            ),
            lifecycle_status="pending",
            recurring_status="paused",
            pending_clan_id=1,
        )
        db.commit()
        assert db.query(MarketplaceMemberCapability).one().lifecycle_status == "pending"
        activate_pending_member_commerce_profile(db, user_id=2, clan_id=1)
        db.commit()
        assert db.query(MarketplaceMemberCapability).one().lifecycle_status == "active"


def test_member_can_save_free_form_activity_and_classify_it_later_without_a_shop():
    _seed()
    with SessionLocal() as db:
        user = db.get(User, 2)
        first = replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="I repair solar cold room systems",
                        role_code="other",
                        availability_status="on_request",
                    )
                ],
                recurring_needs=[],
            ),
        )
        db.commit()
        assert first["capabilities"][0]["description"] == "I repair solar cold room systems"
        assert first["capabilities"][0]["concept_id"] is None
        assert db.execute(text("SELECT COUNT(*) FROM marketplace_shops")).scalar_one() == 0

        later = replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="I repair solar cold room systems",
                        role_code="professional_service",
                        concept_id=808,
                        taxonomy_release_id=7,
                        availability_status="on_request",
                    )
                ],
                recurring_needs=[],
            ),
        )
        db.commit()

    assert later["capabilities"][0]["description"] == "I repair solar cold room systems"
    assert later["capabilities"][0]["concept_id"] == 808
    assert later["capabilities"][0]["taxonomy_release_id"] == 7


def test_editing_and_clearing_one_community_preserves_needs_other_classifications_metadata_and_alerts():
    _seed()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO clans (id, name, community_code, status, invite_code, invite_uses, created_at)
                VALUES (2, 'Second Community', 'GMFN-C-000002', 'active', 'invite-2', 0, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (3, 2, 2, 'member', 0)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO commerce_taxonomy_releases (
                    id, public_id, version_number, status, languages_json, steward_user_id, created_at, updated_at
                ) VALUES (7, 'GSN-TAX-R-7', 7, 'published', '["en"]', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO commerce_taxonomy_concepts (id, public_id, created_by_user_id, created_at)
                VALUES (808, 'GSN-TAX-C-SOLAR', 1, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO commerce_taxonomy_concept_versions (
                    id, release_id, concept_id, canonical_label, description, concept_kind,
                    sensitivity, lifecycle_status, sort_order, created_by_user_id, created_at
                ) VALUES (
                    808, 7, 808, 'Solar services', 'Approved solar activity', 'service',
                    'standard', 'active', 1, 1, CURRENT_TIMESTAMP
                )
                """
            )
        )

    with SessionLocal() as db:
        user = db.get(User, 2)
        replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        clan_id=1,
                        description="Bookkeeping",
                        role_code="professional_service",
                        availability_status="available",
                    ),
                    MemberCapabilityInput(
                        clan_id=2,
                        description="Solar installation",
                        role_code="installs",
                        concept_id=808,
                        taxonomy_release_id=7,
                        availability_status="on_request",
                    ),
                ],
                recurring_needs=[
                    MemberRecurringNeedInput(clan_id=1, title="Packaging supplies", seeking_suppliers=True),
                    MemberRecurringNeedInput(clan_id=2, title="Solar panels", seeking_suppliers=False),
                ],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        db.commit()

        replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        clan_id=2,
                        description="Solar installation updated",
                        role_code="installs",
                        concept_id=808,
                        taxonomy_release_id=7,
                        availability_status="available",
                    )
                ],
                recurring_needs=[
                    MemberRecurringNeedInput(clan_id=1, title="Packaging supplies", seeking_suppliers=True),
                    MemberRecurringNeedInput(clan_id=2, title="Solar panels", seeking_suppliers=False),
                ],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        db.commit()
        profile = get_member_commerce_profile(db, user_id=int(user.id))
        by_clan = {int(item["clan_id"]): item for item in profile["capabilities"]}
        needs_by_clan = {int(item["clan_id"]): item for item in profile["recurring_needs"]}
        aggregate_one = build_command_centre_intelligence_for_community(db, current_user_id=2, clan_id=1)
        aggregate_two = build_command_centre_intelligence_for_community(db, current_user_id=2, clan_id=2)

    assert 1 not in by_clan
    assert by_clan[2]["description"] == "Solar installation updated"
    assert by_clan[2]["concept_id"] == 808
    assert by_clan[2]["taxonomy_release_id"] == 7
    assert by_clan[2]["category_label"] == "Solar services"
    assert set(needs_by_clan) == {1, 2}
    assert profile["demand_opportunity_alerts_enabled"] is True
    assert aggregate_one["capability_summary"]["active_member_capability_count"] == 0
    assert aggregate_two["capability_summary"]["active_member_capability_count"] == 1


def test_command_centre_counts_member_capabilities_without_exposing_identity():
    _seed()
    with SessionLocal() as db:
        user = db.get(User, 2)
        replace_member_commerce_profile(
            db,
            user=user,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Bookkeeping",
                        role_code="professional_service",
                        availability_status="on_request",
                    )
                ],
                recurring_needs=[
                    MemberRecurringNeedInput(
                        title="Packaging supplies",
                        seeking_suppliers=True,
                    )
                ],
            ),
        )
        db.commit()
        result = build_command_centre_intelligence_for_community(
            db,
            current_user_id=1,
            clan_id=1,
        )

    assert result["capability_summary"]["active_member_capability_count"] == 1
    assert result["capability_summary"]["active_recurring_need_count"] == 1
    assert result["capability_summary"]["recurring_needs_seeking_suppliers_count"] == 1
    assert result["demand_intelligence"]["outcome_totals"] == {
        "matched_request_count": 0,
        "received_reply_count": 0,
        "helpful_reply_count": 0,
        "fulfilled_request_count": 0,
        "evidenced_transaction_count": 0,
        "boundary_note": result["demand_intelligence"]["outcome_totals"]["boundary_note"],
    }
    assert "member@example.com" not in str(result)
    assert "GSN-U-MEMBER" not in str(result)


def test_command_centre_separates_shop_owners_from_member_aggregates():
    _seed()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role, gmfn_id, display_name, trust_score)
                VALUES
                    (3, 'arinze@example.com', 'hashed', 'member', 'GSN-U-ARINZE', 'Arinze Nnamani', 50),
                    (4, 'no-business@example.com', 'hashed', 'member', 'GSN-U-NOBUSINESS', 'No Business Member', 50),
                    (5, 'no-shop@example.com', 'hashed', 'member', 'GSN-U-NOSHOP', 'No Shop Member', 50)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (3, 1, 3, 'member', 0), (4, 1, 4, 'member', 0), (5, 1, 5, 'member', 0)
                """
            )
        )
        conn.execute(text("UPDATE clans SET marketplace_name = 'Blessed Satch Family' WHERE id = 1"))
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, business_name, description, is_active, created_at
                ) VALUES
                    (10, 1, 2, 'AEU Ltd', 'Ardent Ebony Uplift Ltd', 'Member commerce shop', 1, CURRENT_TIMESTAMP),
                    (11, 1, 3, "Arinze's shop", NULL, 'Legacy merchant shop', 1, CURRENT_TIMESTAMP)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shop_capabilities (
                    id, public_id, shop_id, owner_description, normalized_description,
                    role_code, mapping_status, claim_basis, is_active, created_by_user_id,
                    created_at, updated_at
                ) VALUES (
                    10, 'SHOP-CAP-10', 10, 'Bookkeeping', 'bookkeeping',
                    'professional_service', 'unmapped', 'owner_declared', 1, 2,
                    CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
                )
                """
            )
        )

    with SessionLocal() as db:
        for user_id, description in (
            (2, 'Bookkeeping'),
            (3, 'Tailoring'),
            (4, 'Solar cold room repairs'),
        ):
            replace_member_commerce_profile(
                db,
                user=db.get(User, user_id),
                payload=MemberCommerceProfilePatch(
                    capabilities=[
                        MemberCapabilityInput(
                            description=description,
                            role_code="professional_service" if user_id == 2 else "other",
                            availability_status="on_request",
                        )
                    ],
                    recurring_needs=[],
                ),
            )
        db.commit()
        result = build_command_centre_intelligence_for_community(
            db,
            current_user_id=1,
            clan_id=1,
        )

    summary = result["commerce_summary"]
    assert summary["unique_shop_owner_count"] == 2
    assert summary["classified_shop_owner_count"] == 0
    assert summary["unclassified_shop_owner_count"] == 2
    assert summary["member_without_shop_count"] == 3
    assert summary["declared_member_without_shop_count"] == 1
    assert summary["unclassified_member_without_shop_count"] == 1
    assert "arinze@example.com" not in str(result)
    assert "no-business@example.com" not in str(result)
    assert "AEU Ltd" not in str(result)


def test_explicit_recurring_supplier_search_reuses_capability_resolver_and_deduplicates():
    _seed()
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, role, gmfn_id, display_name, trust_score)
                VALUES (3, 'supplier@example.com', 'hashed', 'member', 'GSN-U-SUPPLIER', 'Supplier', 50)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (3, 1, 3, 'member', 0)
                """
            )
        )

    with SessionLocal() as db:
        maker = db.get(User, 2)
        supplier = db.get(User, 3)
        replace_member_commerce_profile(
            db,
            user=maker,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Furniture making",
                        role_code="manufactures",
                        availability_status="available",
                        coverage_scope_type="locality",
                        locality_name="Ajah",
                    )
                ],
                recurring_needs=[
                    MemberRecurringNeedInput(
                        title="Timber",
                        category="business input",
                        area="Ajah",
                        seeking_suppliers=True,
                    )
                ],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        replace_member_commerce_profile(
            db,
            user=supplier,
            payload=MemberCommerceProfilePatch(
                capabilities=[
                    MemberCapabilityInput(
                        description="Timber",
                        role_code="sells",
                        availability_status="available",
                        coverage_scope_type="locality",
                        locality_name="Ajah",
                    )
                ],
                recurring_needs=[],
                demand_opportunity_alerts_enabled=True,
            ),
        )
        db.commit()
        need = db.query(MarketplaceMemberRecurringNeed).one()
        options = find_suppliers_for_recurring_need(
            db,
            need_id=int(need.id),
            current_user_id=2,
        )
        assert len(options) == 1
        assert options[0]["user_id"] == 3
        assert options[0]["source"] == "member_profile"
        assert options[0]["need_id"] == int(need.id)

        supplier_profile = MemberCommerceProfilePatch(
            capabilities=[
                MemberCapabilityInput(
                    description="Timber",
                    role_code="sells",
                    availability_status="available",
                    coverage_scope_type="locality",
                    locality_name="Ajah",
                )
            ],
            recurring_needs=[],
            demand_opportunity_alerts_enabled=False,
        )
        replace_member_commerce_profile(db, user=supplier, payload=supplier_profile)
        db.commit()
        assert find_suppliers_for_recurring_need(db, need_id=int(need.id), current_user_id=2) == []
