from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select

from app.api.deps import DB
from app.config import DEMO_USER_ID, SAMPLE_DIR
from app.models.entities import Scan, ScanDetection
from app.schemas.api import CalibrateIn, ScanOut
from app.services import vision_service
from app.utils.images import open_sample, save_upload

router = APIRouter(prefix="/api/scanner", tags=["scanner"])
SAMPLES = {"scan_mdf.jpg": "Three panel offcuts", "scan_ply.jpg": "Four mixed cuts",
           "scan_solid.jpg": "Five planks", "scan_chip.jpg": "Broken board pieces"}


@router.get("/status")
def status():
    return vision_service.engine_status()


@router.get("/samples")
def samples():
    return [{"name": n, "label": label, "url": f"/samples/{n}"} for n, label in SAMPLES.items() if (SAMPLE_DIR / n).exists()]


@router.post("/analyze", response_model=ScanOut, status_code=201)
async def analyze(db: DB, file: Annotated[UploadFile | None, File()] = None, sample: Annotated[str | None, Form()] = None):
    """Analyse an uploaded photo, or one of the bundled sample images."""
    if file is not None:
        url, image = await save_upload(file)
    elif sample:
        url, image = open_sample(sample)
    else:
        raise HTTPException(422, "Send a photo to analyse.")
    result = await run_in_threadpool(vision_service.analyze, image)
    detections = result.pop("detections")
    scan = Scan(user_id=DEMO_USER_ID, image_url=url, is_demo=bool(sample and file is None), **result,
                detections=[ScanDetection(**d) for d in detections])
    db.add(scan)
    db.commit()
    return scan


@router.get("/scans", response_model=list[ScanOut])
def scans(db: DB, limit: int = 12):
    return db.scalars(select(Scan).order_by(Scan.created_at.desc(), Scan.id.desc()).limit(max(1, min(limit, 50)))).all()


def _get(db, scan_id: int) -> Scan:
    scan = db.get(Scan, scan_id)
    if not scan:
        raise HTTPException(404, "This scan does not exist.")
    return scan


@router.get("/scans/{scan_id}", response_model=ScanOut)
def scan(scan_id: int, db: DB):
    return _get(db, scan_id)


@router.post("/scans/{scan_id}/calibrate")
def calibrate(scan_id: int, body: CalibrateIn, db: DB):
    """Estimate every size in the photo from one length measured by the user."""
    try:
        return {"dimensions": vision_service.scale_dimensions(_get(db, scan_id).detections, body.reference_index, body.known_length_cm),
                "note": "Estimates. They hold only if the pieces lie flat and the photo was taken from directly above."}
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
