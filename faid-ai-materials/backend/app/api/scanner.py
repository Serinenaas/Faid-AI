from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select

from app.api.deps import DB
from app.config import DEMO_USER_ID, SAMPLE_DIR
from app.models.entities import Scan, ScanDetection
from app.schemas.api import ScanOut
from app.services import vision_service
from app.utils.images import open_sample, read_image, store

router = APIRouter(prefix="/api/scanner", tags=["scanner"])
SAMPLES = {"one_alu.jpg": "Aluminium sheet", "one_acrylic.jpg": "Acrylic sheet", "one_leather.jpg": "Leather hide", "one_fabric.jpg": "Fabric",
           "one_glass.jpg": "Glass pane", "one_mdf.jpg": "MDF board", "one_ply.jpg": "Plywood, tilted view", "one_beech.jpg": "Plank, no A4 sheet"}
Fraction = Annotated[float, Form(gt=0.05, le=1)]


@router.get("/status")
def status():
    return vision_service.engine_status()


@router.get("/samples")
def samples():
    return [{"name": n, "label": label, "url": f"/samples/{n}"} for n, label in SAMPLES.items() if (SAMPLE_DIR / n).exists()]


@router.post("/analyze", response_model=ScanOut, status_code=201)
async def analyze(db: DB, file: Annotated[UploadFile | None, File()] = None, sample: Annotated[str | None, Form()] = None,
                  frame_fraction: Fraction = 1.0):
    """Analyse an uploaded photo, or one of the bundled sample images."""
    if file is not None:
        image, lens = await read_image(file)
        url = store(image)
    elif sample:
        (url, image), lens = open_sample(sample), None
    else:
        raise HTTPException(422, "Send a photo to analyse.")
    result = await run_in_threadpool(vision_service.analyze, image, lens, frame_fraction)
    detections = result.pop("detections")
    scan = Scan(user_id=DEMO_USER_ID, image_url=url, is_demo=bool(sample and file is None), **result,
                detections=[ScanDetection(**d) for d in detections])
    db.add(scan)
    db.commit()
    return scan


@router.post("/live")
async def live(file: Annotated[UploadFile, File()], frame_fraction: Fraction = 1.0):
    """Outline and measure the object in one camera frame. Nothing is stored."""
    image, lens = await read_image(file, max_side=640)
    r = await run_in_threadpool(vision_service.analyze, image, lens, frame_fraction)
    found = r["detections"][0] if r["detections"] else None
    return {"width": r["width"], "height": r["height"], "polygon": found and found["polygon"],
            "measurement": r["measurement"] if found else None, "suggestion": r["suggestion"], "duration_ms": r["duration_ms"]}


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
