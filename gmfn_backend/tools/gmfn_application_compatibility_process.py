from __future__ import annotations

import json
import os
from pathlib import Path
import sys

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.pool import NullPool

from app.main import app


def _expect(response, status_code: int, label: str):
    if response.status_code != status_code:
        raise RuntimeError(f"{label}: expected {status_code}, got {response.status_code}: {response.text}")
    return response.json() if "application/json" in str(response.headers.get("content-type", "")) else response.text


def main() -> None:
    database_url = str(os.getenv("DATABASE_URL", "") or "").strip()
    if not database_url:
        raise RuntimeError("DATABASE_URL is required")
    if str(os.getenv("GMFN_AUTO_CREATE_SCHEMA", "")).lower() != "false":
        raise RuntimeError("GMFN_AUTO_CREATE_SCHEMA must be false")
    engine = create_engine(database_url, poolclass=NullPool)
    try:
        with engine.connect() as connection:
            current_user, session_user = connection.execute(
                text("SELECT current_user, session_user")
            ).one()
            if current_user != "gmfn" or session_user != "gmfn":
                raise RuntimeError(f"Expected gmfn identity, got {current_user}/{session_user}")
            if connection.execute(
                text("SELECT has_schema_privilege(current_user, 'public', 'CREATE')")
            ).scalar_one():
                raise RuntimeError("gmfn unexpectedly has public-schema CREATE")
    finally:
        engine.dispose()

    results: dict[str, object] = {"identity": "gmfn", "public_schema_create": False}
    with TestClient(app) as client:
        login = _expect(
            client.post(
                "/auth/login",
                data={"username": "gmfn-compat-owner@example.test", "password": "Gmfn-compat-pass-123"},
            ),
            200,
            "authentication",
        )
        headers = {"Authorization": f"Bearer {login['access_token']}"}
        results["me"] = _expect(client.get("/auth/me", headers=headers), 200, "identity read")["gmfn_id"]
        results["public_shop"] = _expect(
            client.get("/marketplace/public/shop/GMFN-U-DISCOVERY"), 200, "public shop"
        )["gmfn_id"]

        discovery = _expect(
            client.get(
                "/marketplace/public-discovery",
                params={"q": "repair"},
            ),
            200,
            "public product/service discovery",
        )
        if discovery["total"] != 1 or discovery["items"][0]["publication_id"] != "pd_visible":
            raise RuntimeError(f"Unexpected discovery result: {discovery}")
        results["discovery"] = discovery["total"]

        enquiry = _expect(
            client.post(
                "/marketplace/public-discovery/enquiries",
                json={
                    "publication_id": "pd_visible",
                    "buyer_name": "Ada Buyer",
                    "buyer_contact": "+447900000000",
                    "quantity": "1 bag",
                    "buyer_area": "New Haven, Enugu",
                    "message": "Please tell me when I can collect it.",
                },
            ),
            201,
            "available-product guest enquiry",
        )
        results["guest_enquiry"] = enquiry["status"]

        matched = _expect(
            client.post(
                "/marketplace/public-discovery/demands",
                json={
                    "query": "repair",
                    "buyer_name": "Ada Buyer",
                    "buyer_contact": "+447900000000",
                    "quantity": "2 bags",
                    "buyer_area": "New Haven, Enugu",
                    "message": "Please confirm whether this can be sourced.",
                },
            ),
            201,
            "matched public demand",
        )
        if matched["recipient_count"] != 1:
            raise RuntimeError(f"Expected one authorised recipient: {matched}")
        results["matched_demand"] = matched["recipient_count"]

        no_recipient = client.post(
            "/marketplace/public-discovery/demands",
            json={
                "query": "beans",
                    "buyer_name": "Ada Buyer",
                    "buyer_contact": "+447900000000",
                    "quantity": "2 bags",
                    "buyer_area": "Lagos",
                },
            )
        no_recipient_body = _expect(no_recipient, 409, "no-authorised-recipient demand")
        if no_recipient_body["code"] != "PUBLIC_DEMAND_NO_RECIPIENT":
            raise RuntimeError(f"Unexpected no-recipient response: {no_recipient_body}")
        results["no_recipient"] = no_recipient_body["code"]

        capabilities = _expect(
            client.get("/commerce-taxonomy/shops/1/capabilities", headers=headers),
            200,
            "merchant capability list",
        )
        created = _expect(
            client.post(
                "/commerce-taxonomy/shops/1/capabilities",
                headers=headers,
                json={
                    "owner_description": "I repair refrigerators",
                    "role_code": "repairs",
                    "availability_status": "on_request",
                    "coverage": [{"scope_type": "region", "country_code": "GB", "region_name": "Scotland"}],
                },
            ),
            201,
            "merchant capability create",
        )
        capability_id = created["item"]["public_id"]
        updated = _expect(
            client.patch(
                f"/commerce-taxonomy/shops/1/capabilities/{capability_id}",
                headers=headers,
                json={"availability_status": "available"},
            ),
            200,
            "merchant capability update",
        )
        results["capabilities"] = len(capabilities["items"]) + 1
        results["capability_status"] = updated["item"]["availability"]["status"]

        publication_denied = client.post(
            "/commerce-taxonomy/admin/releases/taxonomy-release-v1/publish",
            headers=headers,
        )
        if publication_denied.status_code not in {403, 404}:
            raise RuntimeError(f"Taxonomy publication unexpectedly available: {publication_denied.text}")
        withdrawal_denied = client.post(
            "/commerce-taxonomy/admin/releases/taxonomy-release-v1/withdraw",
            headers=headers,
            json={"reason": "Compatibility proof must not mutate authority state."},
        )
        if withdrawal_denied.status_code not in {403, 404}:
            raise RuntimeError(f"Taxonomy withdrawal unexpectedly available: {withdrawal_denied.text}")
        results["publication_authority"] = "denied"
        results["withdrawal_authority"] = "denied"

    print("GMFN_APPLICATION_COMPATIBILITY_COMPLETE " + json.dumps(results, sort_keys=True))


if __name__ == "__main__":
    main()
