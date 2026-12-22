"""Classical OpenCV baseline, used when the neural model is unavailable or finds
nothing. No learning is involved, so it returns no confidence score."""
import cv2
import numpy as np

from app.services.vision.base import RawDetection


class ContourDetector:
    name = "OpenCV contours"
    kind = "classical"
    predicts_material = False

    def available(self) -> bool:
        return True

    def detect(self, bgr: np.ndarray) -> list[RawDetection]:
        h, w = bgr.shape[:2]
        scale = min(1.0, 900 / max(h, w))
        img = cv2.resize(bgr, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        lab = cv2.cvtColor(cv2.bilateralFilter(img, 9, 45, 45), cv2.COLOR_BGR2LAB).astype(np.float32)
        # 1. The image border usually shows the floor or the bench: use it as background.
        m = max(6, int(min(lab.shape[:2]) * 0.04))
        border = np.concatenate([lab[:m].reshape(-1, 3), lab[-m:].reshape(-1, 3), lab[:, :m].reshape(-1, 3), lab[:, -m:].reshape(-1, 3)])
        diff = lab - np.median(border, axis=0)
        # Chroma counts more than lightness, so cast shadows are not seen as pieces.
        dist = np.sqrt((0.45 * diff[..., 0]) ** 2 + (1.6 * diff[..., 1]) ** 2 + (1.6 * diff[..., 2]) ** 2)
        # 2. Otsu threshold on the distance to the background colour.
        d8 = np.clip(dist * 2, 0, 255).astype(np.uint8)
        _, mask = cv2.threshold(d8, 0, 1, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        k = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
        mask = cv2.morphologyEx(cv2.morphologyEx(mask, cv2.MORPH_OPEN, k), cv2.MORPH_CLOSE, k, iterations=2)
        # 3. One external contour per piece.
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        found = []
        for c in contours:
            if cv2.contourArea(c) < 0.004 * mask.size:
                continue
            piece = np.zeros_like(mask)
            cv2.drawContours(piece, [c], -1, 1, -1)
            found.append(RawDetection(cv2.resize(piece, (w, h), interpolation=cv2.INTER_NEAREST)))
        return found
