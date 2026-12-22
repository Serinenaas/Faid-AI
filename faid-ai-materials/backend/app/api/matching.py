from fastapi import APIRouter, HTTPException, Response
from sqlalchemy import select

from app.api.deps import DB, item_out, listing_out
from app.catalog import CATALOG
from app.config import DEMO_USER_ID
from app.models.entities import InventoryItem, MatchOpportunity, MaterialRequirement
from app.schemas.api import AcceptIn, MatchOut, MatchRequest, RecordOut, RequirementIn, RequirementOut
from app.services import matching_service
from app.services import workflow_service as wf

router = APIRouter(prefix="/api", tags=["matching"])


def match_out(db, m: MatchOpportunity) -> MatchOut:
    return MatchOut(id=m.id, score=m.score, status=m.status, details=m.details, item=item_out(db, m.item),
                    requirement=RequirementOut.model_validate(m.requirement))


@router.post("/matching/recommend", response_model=list[MatchOut])
def recommend(body: MatchRequest, db: DB):
    """Recompute and return the open matches of one inventory item, best first."""
    matches, _ = wf.refresh_item(db, wf.get_item(db, body.item_id))
    db.commit()
    return [match_out(db, m) for m in matches if m.status == "suggested"]


@router.get("/matching/opportunities", response_model=list[MatchOut])
def opportunities(db: DB, limit: int = 60):
    rows = db.scalars(select(MatchOpportunity).join(InventoryItem).where(
        InventoryItem.owner_id == DEMO_USER_ID, MatchOpportunity.status == "suggested")
        .order_by(MatchOpportunity.score.desc(), MatchOpportunity.id).limit(max(1, min(limit, 200))))
    return [match_out(db, m) for m in rows]


@router.get("/matching/sourcing")
def sourcing(db: DB):
    city = wf.current_user(db).city
    return [{"requirement": RequirementOut.model_validate(s["requirement"]), "listing": listing_out(s["listing"], city),
             "details": s["details"]} for s in wf.sourcing(db)]


@router.get("/matching/method")
def method():
    return {"weights": matching_service.WEIGHTS, "min_score": matching_service.MIN_SCORE,
            "per_material": {c: {"cut_cm": s.kerf_cm, "tolerance": s.tolerance, "unit": s.unit} for c, s in CATALOG.items()}}


def _match(db, match_id: int) -> MatchOpportunity:
    m = db.get(MatchOpportunity, match_id)
    if not m or m.item.owner_id != DEMO_USER_ID:
        raise HTTPException(404, "This match does not exist.")
    return m


@router.post("/matching/{match_id}/accept")
def accept(match_id: int, body: AcceptIn, db: DB):
    result = wf.accept_match(db, _match(db, match_id), body.keep_offcut, body.value_dzd)
    db.commit()
    return {"record": RecordOut.model_validate(result["record"]), "offcut": item_out(db, result["offcut"]) if result["offcut"] else None}


@router.post("/matching/{match_id}/dismiss", status_code=204)
def dismiss(match_id: int, db: DB):
    m = _match(db, match_id)
    if m.status != "suggested":
        raise HTTPException(409, "This match was already handled.")
    m.status = "dismissed"
    wf.refresh_item(db, m.item)
    db.commit()
    return Response(status_code=204)


@router.get("/requirements", response_model=list[RequirementOut])
def requirements(db: DB):
    return db.scalars(select(MaterialRequirement).where(MaterialRequirement.status == "open").order_by(MaterialRequirement.created_at.desc())).all()


@router.post("/requirements", response_model=RequirementOut, status_code=201)
def create_requirement(body: RequirementIn, db: DB):
    """Add an own production order that leftovers could serve."""
    need = MaterialRequirement(owner_id=DEMO_USER_ID, kind="internal", city=wf.current_user(db).city, **body.model_dump())
    db.add(need)
    db.flush()
    wf.refresh_all(db)
    db.commit()
    return need


@router.delete("/requirements/{need_id}", status_code=204)
def close_requirement(need_id: int, db: DB):
    need = db.get(MaterialRequirement, need_id)
    if not need or need.owner_id != DEMO_USER_ID:
        raise HTTPException(404, "This order does not exist.")
    need.status = "cancelled"
    db.flush()
    wf.refresh_all(db)
    db.commit()
    return Response(status_code=204)
