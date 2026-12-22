from typing import Literal

from fastapi import APIRouter, HTTPException
from sqlalchemy import or_, select

from app.api.deps import DB, listing_out
from app.config import DEMO_USER_ID
from app.models.entities import InventoryItem, ListingInterest, MarketplaceListing, User
from app.schemas.api import CompleteIn, InterestIn, ListingDetail, ListingIn, ListingOut, RecordOut, RequirementOut
from app.services import workflow_service as wf

router = APIRouter(prefix="/api/marketplace", tags=["marketplace"])


@router.get("", response_model=list[ListingOut])
def browse(db: DB, q: str = "", material: str = "", condition: str = "", city: str = "", max_price: int | None = None,
           free: bool = False, owner: Literal["", "me", "others"] = "",
           sort: Literal["newest", "price", "distance", "size"] = "newest"):
    query = select(MarketplaceListing).join(User).where(MarketplaceListing.status == "active")
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.where(or_(MarketplaceListing.title.ilike(like), MarketplaceListing.description.ilike(like),
                                MarketplaceListing.city.ilike(like), User.workshop.ilike(like)))
    for column, value in ((MarketplaceListing.material_code, material), (MarketplaceListing.condition, condition), (MarketplaceListing.city, city)):
        if value:
            query = query.where(column == value)
    if free:
        query = query.where(MarketplaceListing.price_dzd == 0)
    elif max_price is not None:
        query = query.where(MarketplaceListing.price_dzd <= max_price)
    if owner:
        query = query.where(MarketplaceListing.owner_id == DEMO_USER_ID if owner == "me" else MarketplaceListing.owner_id != DEMO_USER_ID)
    home = wf.current_user(db).city
    out = [listing_out(li, home) for li in db.scalars(query.order_by(MarketplaceListing.created_at.desc(), MarketplaceListing.id.desc()))]
    if sort == "price":
        out.sort(key=lambda x: x.price_dzd)
    elif sort == "distance":
        out.sort(key=lambda x: x.distance_km if x.distance_km is not None else 1e9)
    elif sort == "size":
        out.sort(key=lambda x: -x.length_cm * x.width_cm)
    return out


@router.post("", response_model=ListingOut, status_code=201)
def publish(body: ListingIn, db: DB):
    data = body.model_dump()
    if body.item_id is not None:
        item = wf.get_item(db, body.item_id)
        if wf.item_status(item) == "listed":
            raise HTTPException(409, "This material is already on the marketplace.")
        if body.quantity > item.quantity:
            raise HTTPException(409, f"Only {item.quantity} pieces are in stock.")
        # The inventory is the reference for what the piece is.
        for f in ("material_code", "length_cm", "width_cm", "thickness_mm", "condition", "surface"):
            data[f] = getattr(item, f)
    else:
        # A direct listing also enters the inventory, so its recovery can be counted.
        item = InventoryItem(owner_id=DEMO_USER_ID, location=body.city, notes=body.description,
                             **{k: data[k] for k in ("title", "material_code", "length_cm", "width_cm", "thickness_mm",
                                                     "quantity", "condition", "surface", "image_url")})
        wf.measure(db, item)
        db.add(item)
        db.flush()
        data["item_id"] = item.id
    listing = MarketplaceListing(owner_id=DEMO_USER_ID, **data)
    db.add(listing)
    wf.refresh_item(db, item)
    db.commit()
    return listing_out(listing, wf.current_user(db).city)


def _get(db, listing_id: int) -> MarketplaceListing:
    li = db.get(MarketplaceListing, listing_id)
    if not li:
        raise HTTPException(404, "This listing does not exist.")
    return li


@router.get("/{listing_id}", response_model=ListingDetail)
def detail(listing_id: int, db: DB):
    li = _get(db, listing_id)
    out = listing_out(li, wf.current_user(db).city, ListingDetail)
    if not out.is_mine:
        out.interests = [i for i in out.interests if i.user.id == DEMO_USER_ID]  # contacts stay private to the owner
        out.fits = [{"requirement": RequirementOut.model_validate(f["requirement"]).model_dump(mode="json"), "details": f["details"]}
                    for f in wf.sourcing(db, li)] if li.status == "active" else []
    return out


@router.post("/{listing_id}/interest", response_model=ListingDetail, status_code=201)
def interest(listing_id: int, body: InterestIn, db: DB):
    li = _get(db, listing_id)
    if li.owner_id == DEMO_USER_ID:
        raise HTTPException(409, "This is your own listing.")
    if li.status != "active":
        raise HTTPException(409, "This listing is closed.")
    if any(i.user_id == DEMO_USER_ID for i in li.interests):
        raise HTTPException(409, "You already contacted this workshop.")
    db.add(ListingInterest(listing_id=li.id, user_id=DEMO_USER_ID, **body.model_dump()))
    db.commit()
    db.refresh(li)
    return detail(listing_id, db)


def _own(db, listing_id: int) -> MarketplaceListing:
    li = _get(db, listing_id)
    if li.owner_id != DEMO_USER_ID:
        raise HTTPException(403, "Only the owner can do this.")
    if li.status != "active":
        raise HTTPException(409, "This listing is already closed.")
    return li


@router.post("/{listing_id}/close", response_model=ListingOut)
def close(listing_id: int, db: DB):
    li = _own(db, listing_id)
    li.status = "closed"
    db.commit()
    return listing_out(li, wf.current_user(db).city)


@router.post("/{listing_id}/complete", response_model=RecordOut)
def complete(listing_id: int, body: CompleteIn, db: DB):
    """The owner declares that pieces were sold or swapped."""
    li = _own(db, listing_id)
    if body.pieces > li.quantity:
        raise HTTPException(409, f"Only {li.quantity} pieces are listed.")
    if li.item is None:
        raise HTTPException(409, "The material behind this listing was deleted.")
    left = li.quantity - body.pieces
    record = wf.record_recovery(db, li.item, body.action, body.pieces, body.value_dzd, body.partner, f"Marketplace: {li.title}")
    if left == 0:
        li.status = "closed"
    else:
        li.quantity = min(left, li.item.quantity) or left
    db.commit()
    return record
