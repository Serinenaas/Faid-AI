from typing import Literal

from fastapi import APIRouter
from sqlalchemy import select

from app.api.deps import DB, listing_out
from app.api.matching import opportunities
from app.api.recovery import recommendations
from app.config import DEMO_USER_ID
from app.models.entities import ListingInterest, MarketplaceListing, Scan
from app.schemas.api import InterestOut, ProfileOut, ScanOut
from app.services import analytics_service
from app.services import workflow_service as wf

router = APIRouter(prefix="/api", tags=["analytics"])
Scope = Literal["all", "mine"]


@router.get("/analytics/overview")
def overview(db: DB, scope: Scope = "all"):
    return analytics_service.overview(db, DEMO_USER_ID, scope)


@router.get("/analytics/impact")
def impact(db: DB, scope: Scope = "all"):
    return analytics_service.impact(db, DEMO_USER_ID, scope)


@router.get("/dashboard")
def dashboard(db: DB):
    user = wf.current_user(db)
    scans = db.scalars(select(Scan).order_by(Scan.created_at.desc(), Scan.id.desc()).limit(4)).all()
    interests = db.scalars(select(ListingInterest).join(MarketplaceListing).where(MarketplaceListing.owner_id == DEMO_USER_ID)
                           .order_by(ListingInterest.created_at.desc()).limit(4)).all()
    fresh = db.scalars(select(MarketplaceListing).where(MarketplaceListing.status == "active", MarketplaceListing.owner_id != DEMO_USER_ID)
                       .order_by(MarketplaceListing.created_at.desc()).limit(4)).all()
    return {
        "user": ProfileOut.model_validate(user), "stats": analytics_service.overview(db, DEMO_USER_ID),
        "scans": [ScanOut.model_validate(s) for s in scans], "opportunities": opportunities(db, 200),
        "recommendations": recommendations(db)[:5],
        "interests": [{**InterestOut.model_validate(i).model_dump(), "listing_id": i.listing_id, "listing_title": i.listing.title} for i in interests],
        "new_listings": [listing_out(li, user.city) for li in fresh],
    }
