"""Contract every detector follows. A trained wood model can be added by
implementing `Detector` and registering it in vision_service.DETECTORS."""
from dataclasses import dataclass, field
from typing import Protocol

import numpy as np


@dataclass
class RawDetection:
    mask: np.ndarray  # uint8 0/1, same size as the image
    # Score returned by a real model, or None for classical image processing.
    confidence: float | None = None
    # A trained wood classifier would fill these. The bundled engines never do.
    material: str | None = None
    material_confidence: float | None = None
    extra: dict = field(default_factory=dict)


class Detector(Protocol):
    name: str
    kind: str  # "neural" or "classical"
    predicts_material: bool

    def available(self) -> bool: ...
    def detect(self, bgr: np.ndarray) -> list[RawDetection]: ...
