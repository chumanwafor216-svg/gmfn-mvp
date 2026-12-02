from __future__ import annotations

from typing import Any


COMMERCIAL_BOUNDARY_VERSION = "entrepreneur-market-commercial-boundary-v0"
COMMERCIAL_APPROVAL_GATE = "G6"


def public_directory_commercial_boundary() -> dict[str, Any]:
    """Return the current non-financial boundary for public directory reads."""

    return {
        "contract_version": COMMERCIAL_BOUNDARY_VERSION,
        "approval_gate": COMMERCIAL_APPROVAL_GATE,
        "approval_status": "not_approved",
        "free_actions": [
            "directory_search",
            "directory_result_read",
            "public_evidence_path_read",
        ],
        "purchasable_service": None,
        "pipeline_credit_service_code": None,
        "service_order": None,
        "settlement_authority": None,
        "refund_reversal_dispute_policy": None,
        "operator_community_beneficiary_allocation": None,
        "sponsored_placement": "unavailable",
        "commission": None,
        "advertising_revenue_scope": "governed_gsn_house_campaigns_only",
        "financial_effect": "none",
        "boundary": (
            "Public directory reads are free. No Entrepreneur Market paid placement, "
            "fee, commission, allocation, settlement, refund, reversal, dispute, "
            "Pipeline Credit spend, or advertising-revenue entitlement is approved."
        ),
    }