from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy import text

from app.core.security import create_access_token
from app.db.database import engine


def _seed_lineage_product() -> None:
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO users (id, email, hashed_password, display_name, role, gmfn_id)
                VALUES (1, 'lineage-owner@example.invalid', 'hashed', 'Lineage Owner', 'user', 'GMFN-U-LINEAGE')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clans (id, name, marketplace_name, invite_code, community_code, status)
                VALUES (1, 'Lineage Community', 'Lineage Market', 'LINEAGE1', 'GMFN-C-LINEAGE', 'active')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO clan_memberships (id, clan_id, user_id, role, personal_pool_balance)
                VALUES (1, 1, 1, 'member', 0)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_shops (
                    id, clan_id, owner_user_id, shop_name, description, is_active
                ) VALUES (1, 1, 1, 'Lineage Shop', 'Media lineage test shop', 1)
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO marketplace_products (
                id, clan_id, shop_id, seller_user_id, title, description,
                    price, currency, image_url, image_urls_json,
                    original_image_url, enhanced_image_url, media_enhancement_status,
                    video_url, original_video_url, compatible_original_video_url,
                    enhanced_video_url,
                    video_enhancement_status,
                    visibility_mode, is_active
                ) VALUES (
                    1, 1, 1, 1, 'Lineage Product', 'Original stays retained',
                    '2500', 'NGN', :original_image, :image_urls,
                    :original_image, :enhanced_image, 'pending_approval',
                    :enhanced_video, :original_video, :compatible_original_video,
                    :enhanced_video,
                    'pending_approval',
                    'community_visible', 1
                )
                """
            ),
            {
                "original_image": "/uploads/marketplace/images/original.jpg",
                "enhanced_image": "/uploads/marketplace/images/enhanced.jpg",
                "image_urls": json.dumps(
                    [
                        "/uploads/marketplace/images/original.jpg",
                        "/uploads/marketplace/images/alternate.jpg",
                    ]
                ),
                "original_video": "/uploads/marketplace/videos/qv0_lineage.mp4",
                "compatible_original_video": "/uploads/marketplace/videos/qv0c_lineage.mp4",
                "enhanced_video": "/uploads/marketplace/videos/qv1_lineage.mp4",
            },
        )


def _owner_headers() -> dict[str, str]:
    return {
        "Authorization": f"Bearer {create_access_token({'sub': 'lineage-owner@example.invalid'})}"
    }


def test_media_approval_and_revert_keep_public_gallery_first_image_in_sync(
    client, monkeypatch
):
    monkeypatch.setenv("GMFN_SECRET_KEY", "media-lineage-test-secret")
    _seed_lineage_product()
    headers = _owner_headers()

    approved = client.patch(
        "/marketplace/products/1",
        headers=headers,
        json={
            "enhanced_image_url": "/uploads/marketplace/images/enhanced.jpg",
            "media_enhancement_status": "approved",
        },
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["item"]["image_url"].endswith("enhanced.jpg")
    assert approved.json()["item"]["image_urls"][0].endswith("enhanced.jpg")

    public_after_approval = client.get("/marketplace/public/shop/GMFN-U-LINEAGE")
    assert public_after_approval.status_code == 200, public_after_approval.text
    assert public_after_approval.json()["products"][0]["image_urls"][0].endswith(
        "enhanced.jpg"
    )

    reverted = client.patch(
        "/marketplace/products/1",
        headers=headers,
        json={"media_enhancement_status": "reverted"},
    )
    assert reverted.status_code == 200, reverted.text
    assert reverted.json()["item"]["image_url"].endswith("original.jpg")
    assert reverted.json()["item"]["image_urls"][0].endswith("original.jpg")

    public_after_revert = client.get("/marketplace/public/shop/GMFN-U-LINEAGE")
    assert public_after_revert.status_code == 200, public_after_revert.text
    assert public_after_revert.json()["products"][0]["image_urls"][0].endswith(
        "original.jpg"
    )


def test_video_approval_and_revert_keep_the_retained_public_video_binding(
    client, monkeypatch, tmp_path: Path
):
    monkeypatch.setenv("GMFN_SECRET_KEY", "media-lineage-video-test-secret")
    upload_dir = tmp_path / "uploads"
    video_dir = upload_dir / "marketplace" / "videos"
    video_dir.mkdir(parents=True)
    (video_dir / "qv0_lineage.mp4").write_bytes(b"original-video")
    (video_dir / "qv0c_lineage.mp4").write_bytes(b"compatible-original-video")
    (video_dir / "qv1_lineage.mp4").write_bytes(b"prepared-video")
    monkeypatch.setenv("GMFN_UPLOADS_DIR", str(upload_dir))
    _seed_lineage_product()
    headers = _owner_headers()

    approved = client.patch(
        "/marketplace/products/1",
        headers=headers,
        json={
            "enhanced_video_url": "/uploads/marketplace/videos/qv1_lineage.mp4",
            "video_enhancement_status": "approved",
        },
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["item"]["video_url"].endswith("qv1_lineage.mp4")
    assert approved.json()["item"]["video_enhancement"][
        "original_video_url_available"
    ] is True

    public_after_approval = client.get("/marketplace/public/shop/GMFN-U-LINEAGE")
    assert public_after_approval.status_code == 200, public_after_approval.text
    assert public_after_approval.json()["products"][0]["video_url"].endswith(
        "qv1_lineage.mp4"
    )

    reverted = client.patch(
        "/marketplace/products/1",
        headers=headers,
        json={"video_enhancement_status": "reverted"},
    )
    assert reverted.status_code == 200, reverted.text
    assert reverted.json()["item"]["video_url"].endswith("qv0c_lineage.mp4")

    public_after_revert = client.get("/marketplace/public/shop/GMFN-U-LINEAGE")
    assert public_after_revert.status_code == 200, public_after_revert.text
    assert public_after_revert.json()["products"][0]["video_url"].endswith(
        "qv0c_lineage.mp4"
    )
