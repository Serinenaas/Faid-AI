from fastapi import APIRouter
from sqlalchemy import select

from app.api.deps import DB, item_out
from app.config import DEMO_USER_ID
from app.models.entities import InventoryItem, RecoveryRecommendation, RecoveryRecord
from app.schemas.api import RecommendIn, RecordIn, RecordOut
from app.services import workflow_service as wf

router = APIRouter(prefix="/api/recovery", tags=["recovery"])


@router.post("/recommend")
def recommend(body: RecommendIn, db: DB):
    """Recompute the recommendation of one item. Returns null when nothing is left in stock."""
    _, rec = wf.refresh_item(db, wf.get_item(db, body.item_id))
    db.commit()
    return rec


@router.get("/recommendations")
def recommendations(db: DB):
    rows = db.execute(select(RecoveryRecommendation, InventoryItem).join(InventoryItem, RecoveryRecommendation.item_id == InventoryItem.id)
                      .where(InventoryItem.owner_id == DEMO_USER_ID, InventoryItem.quantity > 0)).all()
    out = [{"item": item_out(db, item), **rec.details} for rec, item in rows]
    return sorted(out, key=lambda r: -r["estimated_value_dzd"])


@router.post("/records", response_model=RecordOut, status_code=201)
def create_record(body: RecordIn, db: DB):
    record = wf.record_recovery(db, wf.get_item(db, body.item_id), body.action, body.pieces, body.value_dzd, body.partner, body.note)
    db.commit()
    return record


@router.get("/records", response_model=list[RecordOut])
def records(db: DB, limit: int = 100):
    return db.scalars(select(RecoveryRecord).join(InventoryItem).where(InventoryItem.owner_id == DEMO_USER_ID)
                      .order_by(RecoveryRecord.created_at.desc(), RecoveryRecord.id.desc()).limit(max(1, min(limit, 500)))).all()
