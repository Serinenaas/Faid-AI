"""Paths and tunable constants. Everything runs locally; there are no API keys."""
import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
UPLOAD_DIR = BACKEND_DIR / "uploads"
SAMPLE_DIR = ROOT_DIR / "sample_data" / "images"
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
FASTSAM_PATH = BACKEND_DIR / "ai_models" / "fastsam-s.onnx"
CLIP_PATH = BACKEND_DIR / "ai_models" / "clip-vit-b32-int8.onnx"
MATERIAL_HEAD_PATH = BACKEND_DIR / "ai_models" / "material-head.npz"
DATABASE_URL = os.getenv("FAID_DATABASE_URL", f"sqlite:///{(BACKEND_DIR / 'faid.db').as_posix()}")

MAX_UPLOAD_BYTES = 12 * 1024 * 1024
MAX_IMAGE_PIXELS = 50_000_000
DEMO_USER_ID = 1  # The MVP has a single demo session, so no authentication.

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
