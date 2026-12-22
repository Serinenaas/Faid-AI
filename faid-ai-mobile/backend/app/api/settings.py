from fastapi import APIRouter, HTTPException, UploadFile
from sqlalchemy import select

from app.api.deps import DB
from app.models.entities import InventoryItem, WoodMaterial
from app.schemas.api import MaterialIn, MaterialOut, ProfileIn, ProfileOut
from app.services import classification_service as cs
from app.services import workflow_service as wf
from app.utils.geo import WILAYAS
from app.utils.images import save_upload

router = APIRouter(prefix="/api", tags=["settings"])


@router.get("/meta")
def meta(db: DB):
    return {"cities": list(WILAYAS), "conditions": cs.CONDITIONS, "surfaces": cs.SURFACES,
            "materials": [MaterialOut.model_validate(m) for m in db.scalars(select(WoodMaterial))]}


@router.post("/uploads", status_code=201)
async def upload(file: UploadFile):
    url, _ = await save_upload(file)
    return {"url": url}


@router.get("/settings/profile", response_model=ProfileOut)
def profile(db: DB):
    return wf.current_user(db)


@router.put("/settings/profile", response_model=ProfileOut)
def update_profile(body: ProfileIn, db: DB):
    user = wf.current_user(db)
    for k, v in body.model_dump().items():
        setattr(user, k, v)
    db.flush()
    wf.refresh_all(db)
    db.commit()
    return user


@router.put("/settings/materials/{code}", response_model=MaterialOut)
def update_material(code: str, body: MaterialIn, db: DB):
    """Change the price or density assumption. Stock is recalculated, past records are not."""
    m = db.get(WoodMaterial, code)
    if not m:
        raise HTTPException(404, "Unknown material.")
    density_changed = m.density_kg_m3 != body.density_kg_m3
    m.density_kg_m3, m.price_dzd_m2_18mm = body.density_kg_m3, body.price_dzd_m2_18mm
    db.flush()
    if density_changed:
        # Lots with recovery records keep their mass, so recorded and recovered stay comparable.
        for item in db.scalars(select(InventoryItem).where(InventoryItem.material_code == code, InventoryItem.quantity_recovered == 0)):
            wf.measure(db, item)
    wf.refresh_all(db)
    db.commit()
    return m


@router.post("/settings/reset-demo")
def reset_demo():
    """Erase the local database and load the demonstration data again."""
    from seed import seed
    seed(reset=True)
    return {"status": "ok"}
