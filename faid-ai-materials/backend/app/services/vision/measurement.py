"""Approximate size of the main object, from a real clue or a stated assumption.

1. A4 sheet in the photo: its size is known (29.7 x 21 cm), so its four corners
   give a flat map of the floor in centimetres. This also corrects a tilted phone.
2. No sheet: pinhole camera model. The user states how high the phone is held, and
   the lens angle comes from the photo's EXIF data or is assumed to be 26 mm.

Both assume that the piece lies flat. Results are estimates that the user can edit.
"""
import math

import cv2
import numpy as np

A4_CM = (29.7, 21.0)
DEFAULT_LENS_MM = 26.0      # 35 mm equivalent, typical of a phone's main camera
DEFAULT_HEIGHT_CM = 100
HALF_DIAGONAL_35MM = 21.63  # half the diagonal of a 36 x 24 mm frame


def find_a4(bgr: np.ndarray, masks: list[np.ndarray]) -> tuple[np.ndarray, np.ndarray] | None:
    """Look for a bright, colourless four-sided shape with A4 proportions.

    Returns its corners and its mask. A white board with the same proportions
    would pass too, so the user can switch the sheet off in the interface.
    """
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    bright = np.median(hsv[..., 2])
    white = ((hsv[..., 1] < 45) & (hsv[..., 2] > max(140, bright * 1.2))).astype(np.uint8)
    white = cv2.morphologyEx(white, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, labels = cv2.connectedComponents(white)
    blobs = [(labels == i).astype(np.uint8) for i in range(1, min(n, 40))]
    best = None
    for mask in [*masks, *blobs]:
        area = int(mask.sum())
        if not 0.006 * mask.size <= area <= 0.35 * mask.size or white[mask > 0].mean() < 0.8:
            continue
        contour = max(cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0], key=cv2.contourArea)
        hull = cv2.convexHull(contour)
        quad = cv2.approxPolyDP(hull, 0.03 * cv2.arcLength(hull, True), True)[:, 0, :].astype(np.float32)
        if len(quad) != 4 or area < 0.9 * cv2.contourArea(quad):
            continue
        h, w = mask.shape
        if quad[:, 0].min() <= 2 or quad[:, 1].min() <= 2 or quad[:, 0].max() >= w - 3 or quad[:, 1].max() >= h - 3:
            continue  # cut by the frame, so its size is unknown
        sides = [float(np.linalg.norm(quad[i] - quad[(i + 1) % 4])) for i in range(4)]
        a, b = (sides[0] + sides[2]) / 2, (sides[1] + sides[3]) / 2
        error = abs(math.log(max(a, b) / min(a, b) / math.sqrt(2)))
        if error < 0.17 and (best is None or error < best[0]):
            if a < b:  # start with a long side
                quad = np.roll(quad, -1, axis=0)
            best = (error, quad, mask)
    return (best[1], best[2]) if best else None


def measure(mask: np.ndarray, sheet: np.ndarray | None, lens_mm: float | None, frame_fraction: float = 1.0) -> dict:
    """`frame_fraction`: diagonal of this picture / diagonal of the full camera frame, if it was cropped."""
    contour = max(cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)
    hull = cv2.convexHull(contour).astype(np.float32)
    rect = cv2.minAreaRect(hull)
    long_px, short_px = max(rect[1]), min(rect[1])
    lens = lens_mm or DEFAULT_LENS_MM
    h, w = mask.shape
    full_diagonal_px = math.hypot(w, h) / frame_fraction
    # Width of floor seen by one pixel when the phone is 1 cm above it.
    cm_per_px_per_cm = 2 * (HALF_DIAGONAL_35MM / lens) / full_diagonal_px
    out = {
        "corners": np.round(cv2.boxPoints(rect), 1).tolist(),
        "fill": round(min(1.0, float(mask.sum()) / max(1.0, long_px * short_px)), 2), "long_px": round(long_px, 1), "short_px": round(short_px, 1),
        "height_factor": cm_per_px_per_cm, "default_height_cm": DEFAULT_HEIGHT_CM,
        "lens_mm": round(lens, 1), "lens_source": "exif" if lens_mm else "assumed", "a4": None,
    }
    if sheet is not None:
        l, s = A4_CM
        flat = cv2.getPerspectiveTransform(sheet.astype(np.float32), np.float32([[0, 0], [l, 0], [l, s], [0, s]]))
        sides = cv2.minAreaRect(cv2.perspectiveTransform(hull, flat))[1]
        out["a4"] = {"length_cm": round(max(sides), 1), "width_cm": round(min(sides), 1), "corners": np.round(sheet, 1).tolist()}
    return out
