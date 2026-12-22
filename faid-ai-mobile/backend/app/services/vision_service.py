"""Scanner pipeline: one photo, one piece of wood, one approximate size.

    image -> detector (FastSAM, or OpenCV contours) -> filters -> main piece
          -> size estimate (vision/measurement.py) -> rule-based hints (classification_service)
"""
import logging
import time

import cv2
import numpy as np
from PIL import Image

from app.services import classification_service
from app.services.vision import measurement
from app.services.vision.base import Detector, RawDetection
from app.services.vision.contours import ContourDetector
from app.services.vision.fastsam import FastSamDetector

log = logging.getLogger("faid.vision")
# Tried in order. Put a trained wood model first when one exists.
DETECTORS: list[Detector] = [FastSamDetector(), ContourDetector()]
MAX_PIECES = 24


def engine_status() -> dict:
    active = next(d for d in DETECTORS if d.available())
    return {
        "engine": active.name, "kind": active.kind, "predicts_material": active.predicts_material,
        "fallback": DETECTORS[-1].name, "neural_available": active.kind == "neural",
    }


def analyze(image: Image.Image, lens_mm: float | None = None, frame_fraction: float = 1.0) -> dict:
    """Find the main piece of wood in one photo and estimate its size."""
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
            pipeline.append({"step": "Keep the main piece", "kind": "rule", "detail": "The largest wood-like shape near the centre"})
            break

    detections, size = [], {}
    if main:
        geometry = _geometry(main.mask)
        features = _features(bgr, main.mask, geometry)
        detections.append({
            "index": 1, "bbox": geometry["bbox"], "polygon": geometry["polygon"], "side_px": geometry["side_px"],
            "object_confidence": round(main.confidence, 3) if main.confidence is not None else None,
            "material_hint": classification_service.material_hint(features),
            "condition_hint": classification_service.condition_hint(features, quality),
            "features": features,
        })
        size = measurement.measure(main.mask, sheet[0] if sheet else None, lens_mm, frame_fraction)
        pipeline.append({"step": "Estimate the size", "kind": "rule",
                         "detail": "Scaled from the A4 sheet" if sheet else "Calculated from the phone height and the lens angle"})
        pipeline.append({"step": "Read grain, colour and outline", "kind": "rule", "detail": "Gives a hint. You confirm the material."})
    return {
        "width": bgr.shape[1], "height": bgr.shape[0],
        "engine": engine.name, "engine_kind": engine.kind,
        "duration_ms": round((time.perf_counter() - start) * 1000),
        "quality": quality, "pipeline": pipeline, "detections": detections, "measurement": size,
        "suggestion": classification_service.summarize(detections),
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

def _wood_colour_share(hsv: np.ndarray, mask: np.ndarray) -> float:
    """Share of pixels in the yellow-to-red-brown range typical of bare wood."""
    px = hsv[mask > 0]
    if not len(px):
        return 0.0
    return float(np.mean((px[:, 0] >= 4) & (px[:, 0] <= 28) & (px[:, 1] >= 45) & (px[:, 2] >= 40)))


def _filter(raw: list[RawDetection], bgr: np.ndarray, sheet: np.ndarray | None) -> list[RawDetection]:
    h, w = bgr.shape[:2]
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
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
        candidates.append((area, _wood_colour_share(hsv, det.mask), det))
    # Prefer wood-coloured regions. Keep everything if none is, e.g. white melamine.
    if any(c[1] >= 0.5 for c in candidates):
        candidates = [c for c in candidates if c[1] >= 0.5]
    candidates.sort(key=lambda c: -c[0])

    # A big region that merely groups several smaller pieces is dropped.
    def is_group(big):
        inside = [s for s in candidates if s is not big and s[0] < 0.8 * big[0]
                  and np.sum(s[2].mask & big[2].mask) > 0.85 * s[0] and s[0] > 0.12 * big[0]]
        covered = np.zeros((h, w), np.uint8)
        for s in inside:
            covered |= s[2].mask
        return len(inside) >= 2 and np.sum(covered & big[2].mask) > 0.7 * big[0]

    kept: list[RawDetection] = []
    taken = np.zeros((h, w), np.uint8)
    for cand in [c for c in candidates if not is_group(c)]:
        overlap = np.sum(cand[2].mask & taken) / cand[0]
        if overlap > 0.45:  # already covered by a larger piece
            continue
        kept.append(cand[2])
        taken |= cand[2].mask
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


# --- measurements in pixels --------------------------------------------------

def _geometry(mask: np.ndarray) -> dict:
    c = _contour(mask)
    x, y, w, h = cv2.boundingRect(c)
    (_, _), (a, b), _ = cv2.minAreaRect(c)
    poly = cv2.approxPolyDP(c, 0.006 * cv2.arcLength(c, True), True)[:, 0, :]
    return {"bbox": [x, y, w, h], "polygon": poly.tolist(),
            "side_px": [round(max(a, b), 1), round(min(a, b), 1)],
            "rectangularity": float(mask.sum() / max(1.0, a * b))}


def _features(bgr: np.ndarray, mask: np.ndarray, geometry: dict) -> dict:
    """Simple texture and colour statistics on the inside of the piece."""
    side = max(3, int(geometry["side_px"][1] * 0.3)) | 1
    inner = cv2.erode(np.pad(mask, 1), np.ones((side, side), np.uint8))[1:-1, 1:-1]
    if inner.sum() < 200:
        inner = mask
    x, y, w, h = geometry["bbox"]
    crop, m = bgr[y:y + h, x:x + w], inner[y:y + h, x:x + w] > 0
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY).astype(np.float32)
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
    # Remove slow lighting changes, then measure the remaining contrast.
    detail = gray - cv2.GaussianBlur(gray, (0, 0), 6)
    soft = cv2.GaussianBlur(detail, (0, 0), 1.0)
    # Structure tensor: coherence is near 1 for parallel grain, near 0 for random speckle.
    gx, gy = cv2.Sobel(soft, cv2.CV_32F, 1, 0), cv2.Sobel(soft, cv2.CV_32F, 0, 1)
    jxx, jyy, jxy = float((gx[m] ** 2).mean()), float((gy[m] ** 2).mean()), float((gx[m] * gy[m]).mean())
    coherence = float(np.sqrt((jxx - jyy) ** 2 + 4 * jxy ** 2) / (jxx + jyy + 1e-6))
    return {
        "grain_direction": round(coherence, 3),
        "texture_contrast": round(float(np.percentile(np.abs(soft[m]), 80)), 2),
        "hue": round(float(np.median(hsv[..., 0][m])) * 2, 1),
        "saturation": round(float(np.median(hsv[..., 1][m])) / 255, 3),
        "brightness": round(float(np.median(hsv[..., 2][m])) / 255, 3),
        "rectangularity": round(geometry["rectangularity"], 3),
        "aspect": round(geometry["side_px"][0] / max(1.0, geometry["side_px"][1]), 2),
    }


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
