"""Scanner pipeline: one photo, one piece, one approximate size, one suggested material.

    image -> outlines (FastSAM, or OpenCV contours) -> main piece
          -> size (vision/measurement.py) -> material suggestion (vision/material.py)
"""
import logging
import time

import cv2
import numpy as np
from PIL import Image

from app.services.vision import measurement
from app.services.vision.base import Detector, RawDetection
from app.services.vision.contours import ContourDetector
from app.services.vision.fastsam import FastSamDetector
from app.services.vision.material import CONFIDENT, MaterialModel

log = logging.getLogger("faid.vision")
# Tried in order.
DETECTORS: list[Detector] = [FastSamDetector(), ContourDetector()]
MATERIAL_MODEL = MaterialModel()
MAX_PIECES = 24


def engine_status() -> dict:
    active = next(d for d in DETECTORS if d.available())
    return {
        "engine": active.name, "kind": active.kind, "material_model": MATERIAL_MODEL.name if MATERIAL_MODEL.available() else None,
        "fallback": DETECTORS[-1].name, "neural_available": active.kind == "neural",
    }


def analyze(image: Image.Image, lens_mm: float | None = None, frame_fraction: float = 1.0) -> dict:
    """Find the main piece in one photo, estimate its size and suggest its material."""
    start = time.perf_counter()
    bgr = cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2BGR)
    quality = _quality(bgr)
    pipeline = [{"step": "Check photo quality", "kind": "rule", "detail": quality["summary"]}]

    main: RawDetection | None = None
    sheet = None
    engine: Detector = DETECTORS[-1]
    for detector in DETECTORS:
        if not detector.available():
            continue
        try:
            raw = detector.detect(bgr)
        except (cv2.error, RuntimeError):
            log.exception("%s failed, trying the next detector", detector.name)
            continue
        engine = detector
        sheet = measurement.find_a4(bgr, [d.mask for d in raw])
        pieces = _filter(raw, bgr, sheet[1] if sheet else None)
        if not pieces and sheet:  # a lone white board is the object, not a sheet of paper
            sheet, pieces = None, _filter(raw, bgr, None)
        main = _main_piece(pieces)
        pipeline.append({"step": f"Outline objects with {detector.name}", "kind": "model" if detector.kind == "neural" else "rule",
                         "detail": f"{len(raw)} regions found"})
        if main:
            pipeline.append({"step": "Keep the main piece", "kind": "rule", "detail": "The largest shape near the centre"})
            break

    detections, size, suggestion = [], {}, {"candidates": [], "confident": False}
    if main:
        contour = _contour(main.mask)
        outline = cv2.approxPolyDP(contour, 0.006 * cv2.arcLength(contour, True), True)[:, 0, :]
        detections.append({"index": 1, "bbox": list(cv2.boundingRect(contour)), "polygon": outline.tolist(),
                           "object_confidence": round(main.confidence, 3) if main.confidence is not None else None})
        size = measurement.measure(main.mask, sheet[0] if sheet else None, lens_mm, frame_fraction)
        pipeline.append({"step": "Estimate the size", "kind": "rule",
                         "detail": "Scaled from the A4 sheet" if sheet else "Calculated from the phone height and the lens angle"})
        if MATERIAL_MODEL.available():
            found = MATERIAL_MODEL.predict(bgr, main.mask)
            suggestion = {"candidates": found[:3], "confident": found[0]["score"] >= CONFIDENT}
            pipeline.append({"step": f"Suggest the material with {MATERIAL_MODEL.name}", "kind": "model", "detail": "Right for about 3 in 4 test photos, so you confirm it"})
    return {
        "width": bgr.shape[1], "height": bgr.shape[0],
        "engine": engine.name, "engine_kind": engine.kind,
        "duration_ms": round((time.perf_counter() - start) * 1000),
        "quality": quality, "pipeline": pipeline, "detections": detections, "measurement": size, "suggestion": suggestion,
    }


def _main_piece(pieces: list[RawDetection]) -> RawDetection | None:
    """One object per photo: favour size, then closeness to the centre."""
    def weight(d: RawDetection) -> float:
        h, w = d.mask.shape
        m = cv2.moments(d.mask, True)
        off = np.hypot(m["m10"] / m["m00"] / w - 0.5, m["m01"] / m["m00"] / h - 0.5)
        return m["m00"] * (1 - min(0.8, off))
    return max(pieces, key=weight, default=None)


# --- filtering ---------------------------------------------------------------

def _filter(raw: list[RawDetection], bgr: np.ndarray, sheet: np.ndarray | None) -> list[RawDetection]:
    h, w = bgr.shape[:2]
    candidates = []
    for det in raw:
        det.mask = _largest_part(det.mask)
        area = int(det.mask.sum())
        share = area / (h * w)
        if not 0.004 <= share <= 0.7:
            continue
        if sheet is not None and np.sum(det.mask & sheet) > 0.5 * area:  # the reference sheet itself
            continue
        edges = [det.mask[0].mean(), det.mask[-1].mean(), det.mask[:, 0].mean(), det.mask[:, -1].mean()]
        if sum(e > 0.35 for e in edges) >= 2:  # floor, wall or bench
            continue
        contour = _contour(det.mask)
        solidity = area / max(1.0, cv2.contourArea(cv2.convexHull(contour)))
        if solidity < 0.6:  # shadows and background leftovers are ragged
            continue
        candidates.append((area, det))
    candidates.sort(key=lambda c: -c[0])

    # A big region that merely groups several smaller pieces is dropped.
    def is_group(big):
        inside = [s for s in candidates if s is not big and s[0] < 0.8 * big[0]
                  and np.sum(s[1].mask & big[1].mask) > 0.85 * s[0] and s[0] > 0.12 * big[0]]
        covered = np.zeros((h, w), np.uint8)
        for s in inside:
            covered |= s[1].mask
        return len(inside) >= 2 and np.sum(covered & big[1].mask) > 0.7 * big[0]

    kept: list[RawDetection] = []
    taken = np.zeros((h, w), np.uint8)
    for cand in [c for c in candidates if not is_group(c)]:
        overlap = np.sum(cand[1].mask & taken) / cand[0]
        if overlap > 0.45:  # already covered by a larger piece
            continue
        kept.append(cand[1])
        taken |= cand[1].mask
    kept = kept[:MAX_PIECES]
    # Number pieces in reading order.
    kept.sort(key=lambda d: (round(cv2.boundingRect(d.mask)[1] / (h * 0.2)), cv2.boundingRect(d.mask)[0]))
    return kept


def _largest_part(mask: np.ndarray) -> np.ndarray:
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    if n <= 2:
        return mask
    return (labels == 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)


def _contour(mask: np.ndarray) -> np.ndarray:
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return max(contours, key=cv2.contourArea)


def _quality(bgr: np.ndarray) -> dict:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    k = 800 / max(gray.shape)
    gray = cv2.resize(gray, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LINEAR)
    sharpness, light = float(cv2.Laplacian(gray, cv2.CV_64F).var()), float(gray.mean())
    issues = []
    if sharpness < 12:
        issues.append("The photo looks blurry.")
    if light < 45:
        issues.append("The photo is very dark.")
    if light > 232:
        issues.append("The photo is overexposed.")
    return {"sharpness": round(sharpness, 1), "brightness": round(light, 1), "ok": not issues,
            "issues": issues, "summary": " ".join(issues) or "Sharp enough and well lit"}
