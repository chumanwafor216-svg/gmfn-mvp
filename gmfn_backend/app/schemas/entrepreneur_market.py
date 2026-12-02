from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class EntrepreneurMarketEntryCreate(StrictModel):
    entry_type: Literal["venture", "institution"]
    display_name: str = Field(min_length=2, max_length=160)
    summary: Optional[str] = Field(default=None, max_length=1000)
    operating_community_domain_id: Optional[int] = Field(default=None, gt=0)


class EntrepreneurMarketEntryStatusUpdate(StrictModel):
    status: Literal["active", "suspended", "archived"]


class EntrepreneurMarketPublicationDraftCreate(StrictModel):
    category_code: Optional[str] = Field(default=None, max_length=80)
    public_summary: Optional[str] = Field(default=None, max_length=1000)
    geography_precision: Literal["none", "country", "region", "locality"] = "none"
    country_code: Optional[str] = Field(default=None, min_length=2, max_length=2)
    region_name: Optional[str] = Field(default=None, max_length=120)
    locality_name: Optional[str] = Field(default=None, max_length=120)
    expires_at: Optional[datetime] = None


class EntrepreneurMarketPublicationPublish(StrictModel):
    authority_source_type: Literal["platform_admin"] = "platform_admin"
    authority_source_reference: str = Field(min_length=2, max_length=160)
    authority_source_label: str = Field(min_length=2, max_length=160)
    source_observed_at: datetime
    expires_at: Optional[datetime] = None


class EntrepreneurMarketLinkCreate(StrictModel):
    link_type: Literal[
        "shop",
        "product_or_service",
        "community",
        "community_domain",
        "public_evidence",
    ]
    shop_id: Optional[int] = Field(default=None, gt=0)
    product_id: Optional[int] = Field(default=None, gt=0)
    clan_id: Optional[int] = Field(default=None, gt=0)
    community_domain_id: Optional[int] = Field(default=None, gt=0)
    public_evidence_reference: Optional[str] = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def validate_target(self):
        expected = {
            "shop": self.shop_id,
            "product_or_service": self.product_id,
            "community": self.clan_id,
            "community_domain": self.community_domain_id,
            "public_evidence": self.public_evidence_reference,
        }
        supplied = [value for value in expected.values() if value not in (None, "")]
        if len(supplied) != 1 or expected[self.link_type] in (None, ""):
            raise ValueError("Supply exactly the target that matches link_type.")
        return self


class InstitutionProfileUpsert(StrictModel):
    legal_name: str = Field(min_length=2, max_length=200)
    public_display_name: str = Field(min_length=2, max_length=160)
    institution_type: str = Field(min_length=2, max_length=80)
    country_code: Optional[str] = Field(default=None, min_length=2, max_length=2)
    registration_reference: Optional[str] = Field(default=None, min_length=3, max_length=160)
