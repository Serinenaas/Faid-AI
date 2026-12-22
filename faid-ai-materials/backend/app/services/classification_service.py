"""What a confirmed piece can still be used for. Plain rules, no model."""
from app.catalog import CATALOG

CONDITIONS = ["good", "worn", "damaged", "uncertain"]
BRITTLE = {"mdf", "particleboard", "glass"}  # damage spreads, so a damaged piece rarely gives a sound part


def usability(material: str, length_cm: float, width_cm: float, condition: str) -> dict:
    full, cut, small = CATALOG[material].uses
    short, area = min(length_cm, width_cm), length_cm * width_cm / 10_000
    if condition == "damaged" and (material in BRITTLE or short < 20):
        why = "Cracked glass is not safe to cut or use." if material == "glass" else "A damaged piece of this kind rarely gives a sound part."
        return {"grade": "recycle", "label": "Recycling grade", "reason": why}
    if short < 6 or area < 0.012:
        return {"grade": "recycle", "label": "Recycling grade", "reason": "Too small to cut a useful part."}
    if condition == "damaged":
        return {"grade": "cut_down", "label": "Smaller parts", "reason": "Usable after the damaged zone is cut away."}
    if short >= 30 and area >= 0.15:
        return {"grade": "full", "label": "Large parts", "reason": f"Large enough for {full}."}
    if short >= 12 or length_cm >= 60:
        return {"grade": "cut_down", "label": "Smaller parts", "reason": f"Fits {cut}."}
    return {"grade": "small_parts", "label": "Small items", "reason": f"Suited to {small}."}
