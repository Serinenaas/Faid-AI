"""Upload validation. The file is decoded and re-encoded, never stored as received."""
import io
import uuid

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import MAX_IMAGE_PIXELS, MAX_UPLOAD_BYTES, SAMPLE_DIR, UPLOAD_DIR

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_SIDE = 1600


def lens_mm(image: Image.Image) -> float | None:
    """35 mm equivalent focal length written by the phone, when it is plausible."""
    try:
        value = float(image.getexif().get_ifd(0x8769).get(41989) or 0)
    except (TypeError, ValueError, SyntaxError, OSError):
        return None
    return value if 10 <= value <= 200 else None


async def read_image(file: UploadFile, max_side: int = MAX_SIDE) -> tuple[Image.Image, float | None]:
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if not data:
        raise HTTPException(422, "The file is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "The image is larger than 12 MB.")
    try:
        image = Image.open(io.BytesIO(data))
        if image.format not in ALLOWED_FORMATS:
            raise HTTPException(415, "Use a JPEG, PNG or WebP image.")
        if image.width * image.height > MAX_IMAGE_PIXELS:
            raise HTTPException(413, "The image has too many pixels.")
        if min(image.size) < 160:
            raise HTTPException(422, "The image is too small. Use at least 160 pixels on each side.")
        lens = lens_mm(image)
        image = ImageOps.exif_transpose(image).convert("RGB")
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(415, "This file is not a readable image. Use JPEG, PNG or WebP.") from None
    image.thumbnail((max_side, max_side))
    return image, lens


def store(image: Image.Image) -> str:
    name = f"{uuid.uuid4().hex}.jpg"
    image.save(UPLOAD_DIR / name, quality=88)
    return f"/uploads/{name}"


async def save_upload(file: UploadFile) -> tuple[str, Image.Image]:
    image, _ = await read_image(file)
    return store(image), image


def open_sample(name: str) -> tuple[str, Image.Image]:
    allowed = {p.name for p in SAMPLE_DIR.glob("*.jpg")}
    if name not in allowed:
        raise HTTPException(404, "Unknown sample image.")
    return f"/samples/{name}", Image.open(SAMPLE_DIR / name).convert("RGB")
