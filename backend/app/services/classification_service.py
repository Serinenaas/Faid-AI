"""Rule-based wood classification.

Two separate jobs:
 1. *Hints* from image features (texture, grain, outline). They are rules written
    by hand, not a trained classifier, so they carry reasons and never a percentage.
 2. *Usability* of a piece once the user confirmed material, size and condition.
"""
from collections import Counter

MATERIAL_CODES = ["mdf", "plywood", "solid_wood", "particleboard", "wood_panel", "other_wood"]
CONDITIONS = ["good", "worn", "damaged", "uncertain"]
SURFACES = ["raw", "laminated", "veneered", "painted", "varnished", "stained"]

# Thresholds were set by eye on the bundled sample images. Real photos will need tuning.
PLAIN_CONTRAST = 1.6     # below: the surface looks uniform
SPECKLE_DIRECTION = 0.30  # below: texture has no direction (chips)
STRONG_GRAIN = 0.62      # above: clearly parallel fibres


def material_hint(f: dict) -> dict:
    """Suggest a category from texture. Returns material=None when rules do not agree."""
    contrast, direction = f["texture_contrast"], f["grain_direction"]
    if f["saturation"] < 0.15:
        return {"material": None, "reasons": ["The surface is coated or colourless, so texture says nothing about the core."]}
    if contrast < PLAIN_CONTRAST:
        return {"material": "mdf", "reasons": ["Uniform surface with no visible grain or chips."]}
    if direction < SPECKLE_DIRECTION:
        return {"material": "particleboard", "reasons": ["Speckled texture without a grain direction, like pressed chips."]}
    if direction >= STRONG_GRAIN and f["aspect"] >= 4:
        return {"material": "solid_wood", "reasons": ["Strong parallel grain.", "Long, narrow plank shape."]}
    if direction >= SPECKLE_DIRECTION:
        return {"material": "plywood", "reasons": ["Visible grain on a panel-shaped piece.",
                                                  "Check the edge: plywood shows layers, solid wood does not."]}
    return {"material": None, "reasons": ["The texture does not match any rule."]}


def condition_hint(f: dict, quality: dict) -> dict:
    """The outline can reveal broken corners. It cannot reveal warping, moisture or rot."""
    if not quality["ok"]:
        return {"condition": "uncertain", "reasons": quality["issues"]}
    if f["rectangularity"] < 0.87:
        return {"condition": "damaged", "reasons": ["The outline is irregular: a corner may be missing or cut."]}
    return {"condition": "good", "reasons": ["Straight, regular outline. Check the edges and moisture by hand."]}


def summarize(detections: list[dict]) -> dict:
    """One pre-filled suggestion for the whole scan, by majority."""
    if not detections:
        return {"material": None, "condition": "uncertain", "quantity": 0, "basis": "rule"}
    materials = Counter(d["material_hint"]["material"] for d in detections if d["material_hint"]["material"])
    conditions = Counter(d["condition_hint"]["condition"] for d in detections)
    top, votes = materials.most_common(1)[0] if materials else (None, 0)
    return {
        "material": top, "agreement": f"{votes} of {len(detections)} pieces",
        "condition": conditions.most_common(1)[0][0],
        "quantity": len(detections), "basis": "rule",
    }


def usability(material: str, length_cm: float, width_cm: float, thickness_mm: float, condition: str) -> dict:
    """Grade what a confirmed piece can still be used for."""
    short, area = min(length_cm, width_cm), length_cm * width_cm / 10_000
    if condition == "damaged" and (short < 20 or material in ("mdf", "particleboard")):
        return {"grade": "recycle", "label": "Recycling grade",
                "reason": "Damaged fibreboard and small damaged pieces rarely give a sound part."}
    if short < 6 or area < 0.012:
        return {"grade": "recycle", "label": "Recycling grade", "reason": "Too small to cut a useful part."}
    if condition == "damaged":
        return {"grade": "cut_down", "label": "Cut-down reuse", "reason": "Usable after the damaged zone is cut away."}
    if short >= 30 and area >= 0.25:
        return {"grade": "full", "label": "Full-panel reuse",
                "reason": "Large enough for furniture parts such as shelves, doors or sides."}
    if short >= 12 or length_cm >= 60:
        return {"grade": "cut_down", "label": "Cut-down reuse",
                "reason": "Fits smaller parts: drawer sides, plinths, battens or frames."}
    return {"grade": "small_parts", "label": "Small parts", "reason": "Suited to blocks, templates or craft work."}
