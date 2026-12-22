"""Mass and money estimates shared by the other services. `material` is a Material row."""

# Share of the new price a leftover may fetch. Business assumptions, not market data.
CONDITION_FACTOR = {"good": 0.60, "worn": 0.40, "uncertain": 0.30, "damaged": 0.10}


def area_m2(length_cm: float, width_cm: float) -> float:
    return length_cm * width_cm / 10_000


def kg_per_m2(material, gauge: float) -> float:
    """Fabric is described by its weight, everything else by its thickness."""
    return gauge / 1000 * (material.density_kg_m3 or 1)


def size_factor(length_cm: float, width_cm: float) -> float:
    """Narrow or tiny pieces are harder to place, so they lose value."""
    short, area = min(length_cm, width_cm), area_m2(length_cm, width_cm)
    if short < 10 or area < 0.04:
        return 0.35
    if short < 25 or area < 0.15:
        return 0.65
    return 1.0


def new_price(material, length_cm: float, width_cm: float, gauge: float) -> int:
    """Price of the same area bought new."""
    scale = gauge / material.spec.ref_gauge if material.spec.price_by_gauge else 1
    return round(area_m2(length_cm, width_cm) * material.price_dzd_m2 * scale)


def leftover_value(material, length_cm: float, width_cm: float, gauge: float, condition: str) -> int:
    raw = new_price(material, length_cm, width_cm, gauge)
    return int(round(raw * CONDITION_FACTOR[condition] * size_factor(length_cm, width_cm), -1))
