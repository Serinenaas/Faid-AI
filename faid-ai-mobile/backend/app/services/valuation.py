"""Physical quantities and money estimates shared by the other services."""

# Share of the new-board price a leftover may fetch. Business assumptions, not market data.
CONDITION_FACTOR = {"good": 0.60, "worn": 0.40, "uncertain": 0.30, "damaged": 0.10}


def area_m2(length_cm: float, width_cm: float) -> float:
    return length_cm * width_cm / 10_000


def mass_kg(length_cm: float, width_cm: float, thickness_mm: float, density: float) -> float:
    return area_m2(length_cm, width_cm) * thickness_mm / 1000 * density


def size_factor(length_cm: float, width_cm: float) -> float:
    """Narrow or tiny pieces are harder to place, so they lose value."""
    short, area = min(length_cm, width_cm), area_m2(length_cm, width_cm)
    if short < 10 or area < 0.04:
        return 0.35
    if short < 25 or area < 0.15:
        return 0.65
    return 1.0


def new_price(material, length_cm: float, width_cm: float, thickness_mm: float) -> int:
    """Price of the same area bought new, scaled linearly from the 18 mm reference price."""
    return round(area_m2(length_cm, width_cm) * material.price_dzd_m2_18mm * thickness_mm / 18)


def leftover_value(material, length_cm: float, width_cm: float, thickness_mm: float, condition: str) -> int:
    raw = new_price(material, length_cm, width_cm, thickness_mm)
    return int(round(raw * CONDITION_FACTOR[condition] * size_factor(length_cm, width_cm), -1))
