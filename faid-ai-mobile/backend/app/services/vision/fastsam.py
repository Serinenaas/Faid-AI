"""FastSAM-s: a pretrained YOLOv8-seg network that segments *any* object.

It is class-agnostic. It finds where the pieces are and returns an objectness
score. It has never been trained to tell MDF from plywood, so it says nothing
about the material. The ONNX file runs through OpenCV's DNN module on the CPU.
"""
import threading

import cv2
import numpy as np

from app.config import FASTSAM_PATH
from app.services.vision.base import RawDetection

SIZE = 640


class FastSamDetector:
    name = "FastSAM-s"
    kind = "neural"
    predicts_material = False

    def __init__(self, conf: float = 0.35, iou: float = 0.7):
        self.conf, self.iou = conf, iou
        self._net = None
        self._error: str | None = None
        self._lock = threading.Lock()  # cv2.dnn.Net is not thread-safe

    def available(self) -> bool:
        if self._net is None and self._error is None:
            with self._lock:
                try:
                    # Read the bytes in Python: OpenCV cannot open some non-ASCII Windows paths.
                    self._net = cv2.dnn.readNetFromONNX(np.frombuffer(FASTSAM_PATH.read_bytes(), np.uint8))
                except (cv2.error, OSError) as exc:
                    self._error = str(exc)
        return self._net is not None

    def detect(self, bgr: np.ndarray) -> list[RawDetection]:
        if not self.available():
            raise RuntimeError(self._error)
        h, w = bgr.shape[:2]
        # Letterbox to a square, as during training.
        scale = SIZE / max(h, w)
        nw, nh = round(w * scale), round(h * scale)
        px, py = (SIZE - nw) // 2, (SIZE - nh) // 2
        canvas = np.full((SIZE, SIZE, 3), 114, np.uint8)
        canvas[py:py + nh, px:px + nw] = cv2.resize(bgr, (nw, nh), interpolation=cv2.INTER_AREA)
        blob = cv2.dnn.blobFromImage(canvas, 1 / 255, swapRB=True)
        with self._lock:
            self._net.setInput(blob)
            outs = self._net.forward(self._net.getUnconnectedOutLayersNames())
        proto = next(o for o in outs if o.ndim == 4)[0]
        pred = next(o for o in outs if o.ndim == 3)[0].T
        pred = pred[pred[:, 4] > self.conf]  # cx, cy, w, h, score, 32 mask coefficients
        if not len(pred):
            return []
        boxes = np.column_stack([pred[:, 0] - pred[:, 2] / 2, pred[:, 1] - pred[:, 3] / 2, pred[:, 2], pred[:, 3]])
        keep = np.array(cv2.dnn.NMSBoxes(boxes.tolist(), pred[:, 4].tolist(), self.conf, self.iou)).flatten()
        found = []
        for i in keep:
            low = np.tensordot(pred[i, 5:], proto, axes=1)
            logits = cv2.resize(low.astype(np.float32), (SIZE, SIZE))
            x, y, bw, bh = boxes[i]
            window = np.zeros((SIZE, SIZE), bool)
            window[max(0, int(y)):int(np.ceil(y + bh)), max(0, int(x)):int(np.ceil(x + bw))] = True
            mask = ((logits > 0) & window).astype(np.uint8)[py:py + nh, px:px + nw]
            found.append(RawDetection(cv2.resize(mask, (w, h), interpolation=cv2.INTER_NEAREST), float(pred[i, 4])))
        return found
