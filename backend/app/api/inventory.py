from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import or_, select

from app.api.deps import DB, item_out
from app.config import DEMO_USER_ID
from app.models.entities import InventoryItem, Scan
from app.schemas.api import ItemIn, ItemOut, ItemUpdate, RecordOut
from app.services import workflow_service as wf

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


@router.get("", response_model=list[ItemOut])
def list_items(db: DB, q: str = "", material: str = "", condition: str = "", status: str = ""):
    query = select(InventoryItem).where(InventoryItem.owner_id == DEMO_USER_ID).order_by(InventoryItem.created_at.desc(), InventoryItem.id.desc())
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.where(or_(InventoryItem.title.ilike(like), InventoryItem.notes.ilike(like), InventoryItem.location.ilike(like)))
    if material:
        query = query.where(InventoryItem.material_code == material)
    if condition:
        query = query.where(InventoryItem.condition == condition)
    items = [item_out(db, i) for i in db.scalars(query)]
    if status == "in_stock":
        return [i for i in items if i.status != "recovered"]
    return [i for i in items if i.status == status] if status else items


@router.post("", response_model=ItemOut, status_code=201)
def create(body: ItemIn, db: DB):
    if body.scan_id is not None and not db.get(Scan, body.scan_id):
        raise HTTPException(422, "The linked scan does not exist.")
    item = InventoryItem(owner_id=DEMO_USER_ID, **body.model_dump())
    wf.measure(db, item)
    db.add(item)
    wf.refresh_item(db, item)
    db.commit()
    return item_out(db, item)


@router.get("/{item_id}", response_model=ItemOut)
def read(item_id: int, db: DB):
    return item_out(db, wf.get_item(db, item_id))


@router.get("/{item_id}/records", response_model=list[RecordOut])
def records(item_id: int, db: DB):
    return wf.get_item(db, item_id).records


@router.put("/{item_id}", response_model=ItemOut)
def update(item_id: int, body: ItemUpdate, db: DB):
    item = wf.get_item(db, item_id)
    data = body.model_dump(exclude={"scan_id"})
    # Past recovery records refer to this size and material.
    if item.quantity_recovered and any(data[k] != getattr(item, k) for k in ("material_code", "length_cm", "width_cm", "thickness_mm")):
        raise HTTPException(409, "Part of this lot was already recovered, so its material and size are locked. Add a new material instead.")
    if data["quantity"] == 0 and item.quantity and not item.quantity_recovered:
        raise HTTPException(422, "Record a recovery or delete the material instead of setting the quantity to 0.")
    for k, v in data.items():
        setattr(item, k, v)
    wf.measure(db, item)
    wf.sync_listings(item)
    wf.refresh_item(db, item)
    db.commit()
    return item_out(db, item)


@router.delete("/{item_id}", status_code=204)
def delete(item_id: int, db: DB):
    item = wf.get_item(db, item_id)
    if item.records:
        raise HTTPException(409, "This material has recovery records, so it stays in the history.")
    for li in item.listings:
        li.status = "closed"
        li.item_id = None
    db.flush()
    db.delete(item)
    db.commit()
    return Response(status_code=204)
