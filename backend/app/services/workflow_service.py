"""Database operations that tie the engines together."""
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import DEMO_USER_ID
from app.models.entities import (InventoryItem, MarketplaceListing, MatchOpportunity, MaterialRequirement,
                                 RecoveryRecommendation, RecoveryRecord, User, WoodMaterial)
from app.services import classification_service, matching_service, recommendation_service, valuation


def current_user(db: Session) -> User:
    return db.get(User, DEMO_USER_ID)


def get_item(db: Session, item_id: int) -> InventoryItem:
    item = db.get(InventoryItem, item_id)
    if not item or item.owner_id != DEMO_USER_ID:
        raise HTTPException(404, "This material does not exist.")
    return item


def measure(db: Session, item: InventoryItem) -> None:
    """Refresh the stored area and mass after any change of size or material."""
    material = db.get(WoodMaterial, item.material_code)
    item.area_m2 = valuation.area_m2(item.length_cm, item.width_cm)
    item.mass_kg = valuation.mass_kg(item.length_cm, item.width_cm, item.thickness_mm, material.density_kg_m3)


def item_status(item: InventoryItem) -> str:
    if item.quantity == 0:
        return "recovered"
    return "listed" if any(li.status == "active" for li in item.listings) else "available"


def refresh_item(db: Session, item: InventoryItem) -> tuple[list[MatchOpportunity], dict | None]:
    """Recompute matches and the recommendation of one item. Keeps user decisions."""
    db.flush()
    db.refresh(item)
    existing = {m.requirement_id: m for m in db.scalars(select(MatchOpportunity).where(MatchOpportunity.item_id == item.id))}
    results = []
    if item.quantity > 0:
        needs = db.scalars(select(MaterialRequirement).where(MaterialRequirement.status == "open"))
        for need in needs:
            mine = need.owner_id == item.owner_id
            if (need.kind == "internal") != mine:  # own orders for reuse, other workshops for sale or swap
                continue
            result = matching_service.score_match(item, need, item.location)
            if result:
                results.append((need, result))
    live = []
    for need, result in results:
        row = existing.pop(need.id, None)
        if row is None:
            row = MatchOpportunity(item_id=item.id, requirement_id=need.id)
            db.add(row)
        elif row.status == "accepted":  # the need is still partly open, so offer it again
            row.status = "suggested"
        row.score, row.details = result["score"], result
        live.append(row)
    for row in existing.values():
        if row.status == "suggested":
            db.delete(row)

    old = db.scalar(select(RecoveryRecommendation).where(RecoveryRecommendation.item_id == item.id))
    if item.quantity == 0:
        if old:
            db.delete(old)
        db.flush()
        return [], None
    db.flush()
    dismissed = {r.requirement_id for r in live if r.status == "dismissed"}
    usable = [{**res, "requirement": need} for need, res in results if need.id not in dismissed]
    rec = recommendation_service.recommend(item, usable, current_user(db).transport_dzd_per_km)
    if old:
        old.action, old.details = rec["action"], rec
    else:
        db.add(RecoveryRecommendation(item_id=item.id, action=rec["action"], details=rec))
    db.flush()
    return sorted(live, key=lambda r: -r.score), rec


def refresh_all(db: Session) -> None:
    for item in db.scalars(select(InventoryItem).where(InventoryItem.owner_id == DEMO_USER_ID)).all():
        refresh_item(db, item)


def sync_listings(item: InventoryItem) -> None:
    """Keep the public listing consistent with the stock."""
    for li in item.listings:
        if li.status != "active":
            continue
        if item.quantity == 0:
            li.status = "closed"
        else:
            li.quantity = min(li.quantity, item.quantity)
            for f in ("material_code", "length_cm", "width_cm", "thickness_mm", "condition", "surface"):
                setattr(li, f, getattr(item, f))


def record_recovery(db: Session, item: InventoryItem, action: str, pieces: int, value: int | None,
                    partner: str = "", note: str = "") -> RecoveryRecord:
    """Move whole pieces out of stock and log the recovery."""
    if pieces > item.quantity:
        raise HTTPException(409, f"Only {item.quantity} pieces are in stock.")
    if value is None:
        value = estimated_value(item, action) * pieces
        basis = "estimated"
    else:
        basis = "declared"
    record = RecoveryRecord(item_id=item.id, action=action, material_code=item.material_code, pieces=pieces,
                            area_m2=item.area_m2 * pieces, mass_kg=item.mass_kg * pieces, value_dzd=value,
                            value_basis=basis, partner=partner, note=note)
    item.quantity -= pieces
    item.quantity_recovered += pieces
    db.add(record)
    sync_listings(item)
    refresh_item(db, item)
    return record


def estimated_value(item: InventoryItem, action: str) -> int:
    """Reuse avoids a purchase. Sale and swap bring the leftover price. Recycling is valued at zero."""
    if action == "recycle":
        return 0
    if action == "reuse":
        return valuation.new_price(item.material, item.length_cm, item.width_cm, item.thickness_mm)
    return valuation.leftover_value(item.material, item.length_cm, item.width_cm, item.thickness_mm, item.condition)


def accept_match(db: Session, match: MatchOpportunity, keep_offcut: bool, value: int | None) -> dict:
    """Carry out a match: cut the parts, log them, and return the offcut to stock."""
    item, need = match.item, match.requirement
    result = matching_service.score_match(item, need, item.location) if need.status == "open" else None
    if match.status != "suggested" or not result:
        raise HTTPException(409, "This match is no longer available. Refresh the page.")
    covered, boards, plan = result["pieces_covered"], result["boards_used"], result["cut_plan"]
    area = valuation.area_m2(need.length_cm, need.width_cm) * covered
    record = RecoveryRecord(
        item_id=item.id, requirement_id=need.id, action=result["action"], material_code=item.material_code, pieces=covered,
        area_m2=area, mass_kg=area * item.thickness_mm / 1000 * item.material.density_kg_m3,
        value_dzd=result["benefit_dzd"] if value is None else value, value_basis="estimated" if value is None else "declared",
        partner="" if need.kind == "internal" else need.owner.workshop, note=need.title)
    db.add(record)
    item.quantity -= boards
    item.quantity_recovered += boards
    need.quantity_fulfilled += covered
    if need.quantity_fulfilled >= need.quantity:
        need.status = "fulfilled"
    match.status = "accepted"
    offcut = None
    if keep_offcut and plan["offcut"]:
        offcut = InventoryItem(
            owner_id=item.owner_id, material_code=item.material_code, parent_id=item.id, title=f"Offcut of {item.title}"[:120],
            length_cm=plan["offcut"][0], width_cm=plan["offcut"][1], thickness_mm=item.thickness_mm, quantity=boards,
            condition=item.condition, surface=item.surface, location=item.location, image_url=item.image_url,
            dimensions_source="calculated", material_source=item.material_source, is_demo=item.is_demo,
            notes=f"Calculated after cutting for “{need.title}”. Measure it before use.")
        measure(db, offcut)
        db.add(offcut)
    sync_listings(item)
    db.flush()
    refresh_all(db)  # the need may have disappeared for other items too
    return {"record": record, "offcut": offcut}


def sourcing(db: Session, listing: MarketplaceListing | None = None) -> list[dict]:
    """Own open orders that marketplace listings from other workshops could supply."""
    needs = db.scalars(select(MaterialRequirement).where(
        MaterialRequirement.owner_id == DEMO_USER_ID, MaterialRequirement.status == "open")).all()
    query = select(MarketplaceListing).where(MarketplaceListing.status == "active", MarketplaceListing.owner_id != DEMO_USER_ID)
    listings = [listing] if listing else db.scalars(query).all()
    found = []
    for need in needs:
        for li in listings:
            result = matching_service.score_match(li, need, li.city, unit_price=li.price_dzd)
            if result:
                found.append({"requirement": need, "listing": li, "details": result})
    return sorted(found, key=lambda x: -x["details"]["score"])


def usability_of(item: InventoryItem) -> dict:
    return classification_service.usability(item.material_code, item.length_cm, item.width_cm, item.thickness_mm, item.condition)
