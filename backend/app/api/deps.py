from typing import Annotated

from fastapi import Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import DEMO_USER_ID
from app.database.session import get_db
from app.models.entities import InventoryItem, MarketplaceListing, MatchOpportunity, RecoveryRecommendation
from app.schemas.api import ItemOut, ListingOut
from app.services import valuation, workflow_service
from app.utils.geo import distance_km

DB = Annotated[Session, Depends(get_db)]


def item_out(db: Session, item: InventoryItem) -> ItemOut:
    out = ItemOut.model_validate(item)
    out.status = workflow_service.item_status(item)
    out.usability = workflow_service.usability_of(item)
    out.estimated_unit_value_dzd = valuation.leftover_value(
        item.material, item.length_cm, item.width_cm, item.thickness_mm, item.condition)
    out.best_match_score = db.scalar(select(func.max(MatchOpportunity.score)).where(
        MatchOpportunity.item_id == item.id, MatchOpportunity.status == "suggested"))
    out.recommended_action = db.scalar(select(RecoveryRecommendation.action).where(RecoveryRecommendation.item_id == item.id))
    return out


def listing_out(listing: MarketplaceListing, city: str, model=ListingOut):
    out = model.model_validate(listing)
    out.is_mine = listing.owner_id == DEMO_USER_ID
    out.distance_km = distance_km(city, listing.city)
    out.interest_count = len(listing.interests)
    out.interested = any(i.user_id == DEMO_USER_ID for i in listing.interests)
    return out
