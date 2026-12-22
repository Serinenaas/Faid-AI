"""Suggests the material family from the photo.

CLIP ViT-B/32 (OpenAI, pretrained) turns the picture into 512 numbers. A small linear
layer, trained for this project on about 6 000 real photos, turns those into six scores.
In 5-fold tests on photos it had not seen, the first answer was right for 73% and the
right one was among the first two for 90%. So it suggests, and the user decides.
"""
import threading

import cv2
import numpy as np

from app.config import CLIP_PATH, MATERIAL_HEAD_PATH

MEAN = np.float32([0.48145466, 0.4578275, 0.40821073])
STD = np.float32([0.26862954, 0.26130258, 0.27577711])
CONFIDENT = 0.6  # above this score the answer was right for 88% of the test photos


class MaterialModel:
    name = "CLIP"

    def __init__(self):
        self._session = self._head = None
        self._failed = False
        self._lock = threading.Lock()

    def available(self) -> bool:
        with self._lock:
            if self._session is None and not self._failed:
                try:
                    import onnxruntime
                    head = np.load(MATERIAL_HEAD_PATH)
                    self._head = head["w"], head["b"], [str(f) for f in head["families"]]
                    self._session = onnxruntime.InferenceSession(CLIP_PATH.read_bytes(), providers=["CPUExecutionProvider"])
                except Exception:  # missing file or package: the app works without suggestions
                    self._failed = True
        return self._session is not None

    def predict(self, bgr: np.ndarray, mask: np.ndarray) -> list[dict]:
        """Families with their scores, best first."""
        x, y, w, h = cv2.boundingRect(mask)
        side, cx, cy = max(w, h) * 0.5, x + w / 2, y + h / 2
        # A square of the piece itself, with a little context when the piece is narrow.
        x0, x1 = int(max(0, cx - side / 2)), int(min(bgr.shape[1], cx + side / 2))
        y0, y1 = int(max(0, cy - side / 2)), int(min(bgr.shape[0], cy + side / 2))
        crop = cv2.cvtColor(bgr[y0:y1, x0:x1], cv2.COLOR_BGR2RGB)
        k = 224 / min(crop.shape[:2])
        crop = cv2.resize(crop, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
        t, l = (crop.shape[0] - 224) // 2, (crop.shape[1] - 224) // 2
        pixels = (crop[t:t + 224, l:l + 224].astype(np.float32) / 255 - MEAN) / STD
        v = self._session.run(None, {"pixel_values": pixels.transpose(2, 0, 1)[None]})[0][0]
        weights, bias, families = self._head
        z = weights @ (v / np.linalg.norm(v)) * 30 + bias
        p = np.exp(z - z.max())
        p /= p.sum()
        return [{"family": families[i], "score": round(float(p[i]), 3)} for i in np.argsort(-p)]
