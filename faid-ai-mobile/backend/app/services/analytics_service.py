"""Dashboard statistics, calculated with SQL from inventory and recovery records.

`scope` is "all" (demo and own data) or "mine" (excludes seeded demo rows).
"""
from datetime import datetime

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.models.entities import InventoryItem as I, RecoveryRecord as R, WoodMaterial as M

ACTIONS = ["reuse", "sell", "exchange", "recycle"]
STANDARD_BOARD_M2 = 2.44 * 1.22


def _scope(query, scope: str, *tables):
    for t in tables:
        if scope == "mine":
            query = query.where(t.is_demo.is_(False))
    return query


def overview(db: Session, user_id: int, scope: str = "all") -> dict:
    pieces = I.quantity + I.quantity_recovered
    # Offcuts returned to stock have a parent and are not new waste.
    rec = db.execute(_scope(select(
        func.coalesce(func.sum(I.mass_kg * pieces), 0), func.coalesce(func.sum(I.area_m2 * pieces), 0),
        func.coalesce(func.sum(pieces), 0)).where(I.owner_id == user_id, I.parent_id.is_(None)), scope, I)).one()
    stock = db.execute(_scope(select(
        func.coalesce(func.sum(I.mass_kg * I.quantity), 0), func.coalesce(func.sum(I.area_m2 * I.quantity), 0),
        func.coalesce(func.sum(I.quantity), 0), func.coalesce(func.sum(case((I.quantity > 0, 1), else_=0)), 0),
    ).where(I.owner_id == user_id), scope, I)).one()

    actions = {a: {"action": a, "mass_kg": 0.0, "area_m2": 0.0, "pieces": 0, "value_dzd": 0, "records": 0} for a in ACTIONS}
    declared = 0
    for a, kg, m2, n, value, count, dec in db.execute(_scope(select(
            R.action, func.sum(R.mass_kg), func.sum(R.area_m2), func.sum(R.pieces), func.sum(R.value_dzd), func.count(),
            func.sum(case((R.value_basis == "declared", R.value_dzd), else_=0)))
            .join(I, R.item_id == I.id).where(I.owner_id == user_id).group_by(R.action), scope, R)):
        actions[a] = {"action": a, "mass_kg": round(kg, 1), "area_m2": round(m2, 2), "pieces": n, "value_dzd": value, "records": count}
        declared += dec
    recovered = sum(a["mass_kg"] for a in actions.values())
    value = sum(a["value_dzd"] for a in actions.values())

    monthly = _monthly(db, user_id, scope)
    by_material = _by_material(db, user_id, scope)
    demo_records = db.scalar(select(func.count()).select_from(R).join(I).where(I.owner_id == user_id, R.is_demo.is_(True)))
    own_records = db.scalar(select(func.count()).select_from(R).join(I).where(I.owner_id == user_id, R.is_demo.is_(False)))
    return {
        "scope": scope,
        "recorded": {"mass_kg": round(rec[0], 1), "area_m2": round(rec[1], 2), "pieces": rec[2]},
        "in_stock": {"mass_kg": round(stock[0], 1), "area_m2": round(stock[1], 2), "pieces": stock[2], "items": stock[3]},
        "recovered": {"mass_kg": round(recovered, 1), "area_m2": round(sum(a["area_m2"] for a in actions.values()), 2)},
        "cutting_loss_kg": round(max(0.0, rec[0] - recovered - stock[0]), 1),
        "actions": [actions[a] for a in ACTIONS],
        "recovery_rate": round(recovered / rec[0], 3) if rec[0] else None,
        "value_dzd": value, "value_declared_dzd": declared, "value_estimated_dzd": value - declared,
        "monthly": monthly, "by_material": by_material,
        "records": {"demo": demo_records, "own": own_records},
    }


def _monthly(db: Session, user_id: int, scope: str, months: int = 6) -> list[dict]:
    today = datetime.now()
    keys = []
    y, m = today.year, today.month
    for _ in range(months):
        keys.append(f"{y}-{m:02d}")
        y, m = (y - 1, 12) if m == 1 else (y, m - 1)
    keys.reverse()
    rows = {k: {"month": k, "recorded": 0.0, "value_dzd": 0, **{a: 0.0 for a in ACTIONS}} for k in keys}
    month = func.strftime("%Y-%m", R.created_at)
    for k, a, kg, v in db.execute(_scope(select(month, R.action, func.sum(R.mass_kg), func.sum(R.value_dzd)).join(I, R.item_id == I.id)
                                         .where(I.owner_id == user_id).group_by(month, R.action), scope, R)):
        if k in rows:
            rows[k][a] = round(kg, 1)
            rows[k]["value_dzd"] += v
    month = func.strftime("%Y-%m", I.created_at)
    for k, kg in db.execute(_scope(select(month, func.sum(I.mass_kg * (I.quantity + I.quantity_recovered)))
                                   .where(I.owner_id == user_id, I.parent_id.is_(None)).group_by(month), scope, I)):
        if k in rows:
            rows[k]["recorded"] = round(kg, 1)
    return list(rows.values())


def _by_material(db: Session, user_id: int, scope: str) -> list[dict]:
    rows = {}
    for code, name, kg in db.execute(_scope(select(M.code, M.name, func.sum(I.mass_kg * (I.quantity + I.quantity_recovered)))
                                            .join(I, I.material_code == M.code).where(I.owner_id == user_id, I.parent_id.is_(None))
                                            .group_by(M.code), scope, I)):
        rows[code] = {"code": code, "name": name, "recorded_kg": round(kg, 1), "recovered_kg": 0.0}
    for code, kg in db.execute(_scope(select(R.material_code, func.sum(R.mass_kg)).join(I, R.item_id == I.id)
                                      .where(I.owner_id == user_id).group_by(R.material_code), scope, R)):
        if code in rows:
            rows[code]["recovered_kg"] = round(kg, 1)
    return sorted(rows.values(), key=lambda r: -r["recorded_kg"])


def impact(db: Session, user_id: int, scope: str = "all") -> dict:
    """Environmental view. Mass comes from confirmed dimensions; CO2e is an upper bound.

    CO2e = mass kept in use x embodied carbon of the same mass of new material.
    It assumes one-to-one replacement, so the real figure is lower or equal.
    Recycling is excluded because no factor for the local process is available.
    """
    lines, covered, uncovered = [], 0.0, 0.0
    for name, density, factor, kg, m2 in db.execute(_scope(select(
            M.name, M.density_kg_m3, M.carbon_kgco2e_per_kg, func.sum(R.mass_kg), func.sum(R.area_m2))
            .join(R, R.material_code == M.code).join(I, R.item_id == I.id)
            .where(I.owner_id == user_id, R.action != "recycle").group_by(M.code), scope, R)):
        if factor is None:
            uncovered += kg
        else:
            covered += kg
        lines.append({"material": name, "mass_kg": round(kg, 1), "area_m2": round(m2, 2), "density_kg_m3": density,
                      "factor": factor, "co2e_kg": round(kg * factor, 1) if factor is not None else None})
    area = sum(x["area_m2"] for x in lines)
    recycled = db.scalar(_scope(select(func.coalesce(func.sum(R.mass_kg), 0)).join(I, R.item_id == I.id)
                                .where(I.owner_id == user_id, R.action == "recycle"), scope, R))
    return {
        "scope": scope,
        "calculated": {"kept_in_use_kg": round(covered + uncovered, 1), "kept_in_use_m2": round(area, 2),
                       "standard_boards": round(area / STANDARD_BOARD_M2, 1), "recycled_kg": round(recycled, 1)},
        "estimate": {"co2e_upper_bound_kg": round(sum(x["co2e_kg"] or 0 for x in lines), 1),
                     "mass_without_factor_kg": round(uncovered, 1)},
        "lines": sorted(lines, key=lambda x: -x["mass_kg"]),
        "method": [
            "Mass = length × width × thickness × quantity × typical density of the material. Dimensions are confirmed by the user.",
            "CO₂e = mass kept in use × embodied carbon of new material, cradle to gate, without stored carbon.",
            "It assumes each recovered kilogram replaces a new one. Real substitution is usually lower, so this is a ceiling, not a verified reduction.",
            "Transport, cutting and recycling effects are not included.",
        ],
        "source": {"name": "ICE Database v3 (Circular Ecology, 2019), global averages",
                   "url": "https://circularecology.com/embodied-carbon-footprint-database.html"},
    }
