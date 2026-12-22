"""Explainable matching between available wood and a needed piece.

Hard rules first (a piece that cannot fit is never a match), then a weighted
similarity score out of 100. No model is trained: every point can be explained.
"""
from app.services import valuation
from app.utils.geo import distance_km

WEIGHTS = {"material": 30, "dimensions": 25, "thickness": 15, "condition": 10,
           "location": 10, "availability": 5, "price": 5}
CONDITION_RANK = {"damaged": 0, "uncertain": 1, "worn": 2, "good": 3}
KERF_CM = 0.4            # width lost to each saw cut
THICKNESS_LIMIT_MM = 3   # beyond this difference, the piece is rejected
MIN_SCORE = 65
MIN_OFFCUT_CM = 10

# Substitutions a workshop may accept. Anything missing is incompatible.
SUBSTITUTES = {
    frozenset(("mdf", "particleboard")): 0.55,
    frozenset(("mdf", "wood_panel")): 0.6,
    frozenset(("particleboard", "wood_panel")): 0.7,
    frozenset(("plywood", "wood_panel")): 0.6,
    frozenset(("plywood", "mdf")): 0.45,
    frozenset(("solid_wood", "other_wood")): 0.6,
}


def pieces_per_board(board: tuple[float, float], part: tuple[float, float]) -> tuple[int, bool]:
    """How many parts a simple grid layout yields, trying both orientations."""
    def grid(bl, bw, pl, pw):
        return int((bl + KERF_CM) // (pl + KERF_CM)) * int((bw + KERF_CM) // (pw + KERF_CM)) if (pl <= bl and pw <= bw) else 0
    straight, turned = grid(*board, *part), grid(*board, part[1], part[0])
    return (turned, True) if turned > straight else (straight, False)


def cut_plan(board: tuple[float, float], part: tuple[float, float], needed: int) -> dict:
    """Layout for one board and the largest offcut that stays usable."""
    capacity, rotated = pieces_per_board(board, part)
    pl, pw = (part[1], part[0]) if rotated else part
    cols = int((board[0] + KERF_CM) // (pl + KERF_CM))
    n = min(capacity, needed)
    parts = [{"x": round((i % cols) * (pl + KERF_CM), 1), "y": round((i // cols) * (pw + KERF_CM), 1), "l": pl, "w": pw}
             for i in range(n)]
    used_l = max(p["x"] + p["l"] for p in parts)
    used_w = max(p["y"] + p["w"] for p in parts)
    # After one full cut, either the end strip or the side strip keeps its full size.
    end = (board[0] - used_l - KERF_CM, board[1])
    side = (board[0], board[1] - used_w - KERF_CM)
    offcut = max((o for o in (end, side) if min(o) >= MIN_OFFCUT_CM), key=lambda o: o[0] * o[1], default=None)
    return {
        "board": [board[0], board[1]], "parts": parts, "rotated": rotated, "per_board": capacity,
        "offcut": [round(max(offcut), 1), round(min(offcut), 1)] if offcut else None,
        "offcut_side": None if not offcut else ("end" if offcut == end else "side"),
        "yield": round(sum(p["l"] * p["w"] for p in parts) / (board[0] * board[1]), 3),
    }


def score_match(supply, need, supply_city: str, unit_price: int | None = None) -> dict | None:
    """Score `supply` (inventory item or listing) against `need` (requirement).

    Returns None when a hard rule rules the match out.
    """
    remaining = need.quantity - need.quantity_fulfilled
    if supply.quantity < 1 or remaining < 1:
        return None

    # 1. Material
    if supply.material_code == need.material_code:
        material = 1.0
        material_text = f"Same material: {need.material.name}."
    else:
        material = SUBSTITUTES.get(frozenset((supply.material_code, need.material_code)), 0)
        if not material:
            return None
        material_text = f"{supply.material.name} can sometimes replace {need.material.name}. Confirm with the buyer."

    # 2. Dimensions: the part has to fit, then less waste scores higher
    board, part = (supply.length_cm, supply.width_cm), (need.length_cm, need.width_cm)
    board = (max(board), min(board))
    per_board, _ = pieces_per_board(board, part)
    if per_board < 1:
        return None
    plan = cut_plan(board, part, remaining)
    dimensions = 0.6 + 0.4 * min(1.0, plan["yield"] / 0.8)
    dims_text = (f"{need.length_cm:g} × {need.width_cm:g} cm fits in {supply.length_cm:g} × {supply.width_cm:g} cm "
                 f"and uses {plan['yield']:.0%} of the board.")

    # 3. Thickness
    gap = abs(supply.thickness_mm - need.thickness_mm)
    if gap > THICKNESS_LIMIT_MM:
        return None
    thickness = 1 - gap / (THICKNESS_LIMIT_MM + 1)
    thick_text = f"Same thickness: {need.thickness_mm:g} mm." if gap == 0 else f"{gap:g} mm thickness difference."

    # 4. Condition
    if supply.condition == "damaged":
        return None
    shortfall = CONDITION_RANK[need.min_condition] - CONDITION_RANK[supply.condition]
    condition = 1.0 if shortfall <= 0 else max(0.0, 0.5 - 0.25 * (shortfall - 1))
    cond_text = (f"Condition is {supply.condition}, which meets the requirement." if shortfall <= 0
                 else f"Condition is {supply.condition}. The request asks for {need.min_condition}.")

    # 5. Location
    km = distance_km(supply_city, need.city)
    internal = need.kind == "internal" and need.owner_id == supply.owner_id
    # Own need, somebody else's wood: the user would buy it on the marketplace.
    sourcing = need.kind == "internal" and not internal
    if internal:
        km, location, loc_text = 0.0, 1.0, "Already in your workshop, so there is no transport."
    elif km is None:
        location, loc_text = 0.4, "Distance unknown."
    else:
        location = max(0.0, 1 - km / 600)
        loc_text = f"Same city: {need.city}." if km == 0 else f"About {km:.0f} km in a straight line, {supply_city} to {need.city}."

    # 6. Availability
    producible = per_board * supply.quantity
    covered = min(producible, remaining)
    availability = covered / remaining
    avail_text = f"Covers {covered} of {remaining} pieces needed."

    # 7. Price
    unit_value = valuation.leftover_value(supply.material, need.length_cm, need.width_cm, supply.thickness_mm, supply.condition)
    asked = unit_price if unit_price is not None else unit_value
    new_unit = valuation.new_price(need.material, need.length_cm, need.width_cm, need.thickness_mm)
    boards_used = -(-covered // per_board)
    if sourcing:
        cost, new_cost = asked * boards_used, new_unit * covered
        price = 1.0 if cost <= new_cost else max(0.0, 1 - (cost - new_cost) / max(1, new_cost))
        price_text = (f"Asked {cost:,} DZD, about {new_cost:,} DZD for the same parts in new board.".replace(",", " ")
                      if cost else "Free of charge.")
    elif internal or need.kind == "exchange" or need.max_price_dzd is None:
        price, price_text = 1.0, "No payment involved." if need.kind != "buy" else "No price limit given."
    else:
        price = 1.0 if asked <= need.max_price_dzd else max(0.0, 1 - (asked - need.max_price_dzd) / need.max_price_dzd)
        price_text = f"Estimated {asked:,} DZD per piece, budget {need.max_price_dzd:,} DZD.".replace(",", " ")

    parts = {"material": (material, material_text), "dimensions": (dimensions, dims_text), "thickness": (thickness, thick_text),
             "condition": (condition, cond_text), "location": (location, loc_text),
             "availability": (availability, avail_text), "price": (price, price_text)}
    breakdown = [{"key": k, "points": round(WEIGHTS[k] * v, 1), "max": WEIGHTS[k], "ratio": round(v, 2), "reason": t}
                 for k, (v, t) in parts.items()]
    score = round(sum(WEIGHTS[k] * v for k, (v, _) in parts.items()))
    if score < MIN_SCORE:
        return None

    if sourcing:
        benefit, benefit_label = max(0, new_unit * covered - asked * boards_used), "Saving, estimate"
    elif need.kind == "buy":
        benefit, benefit_label = min(asked, need.max_price_dzd or asked) * covered, "Sale value, estimate"
    elif need.kind == "exchange":
        benefit, benefit_label = unit_value * covered, "Swap value, estimate"
    else:
        benefit, benefit_label = new_unit * covered, "New board saved, estimate"
    return {
        "score": score, "breakdown": breakdown, "distance_km": km, "cut_plan": plan,
        "pieces_covered": covered, "boards_used": boards_used,
        "benefit_dzd": int(round(benefit, -1)), "benefit_label": benefit_label,
        "action": "source" if sourcing else {"internal": "reuse", "buy": "sell", "exchange": "exchange"}[need.kind],
        "headline": f"Get wood for “{need.title}” from {supply.owner.workshop}" if sourcing else _headline(need, covered),
    }


def _headline(need, covered: int) -> str:
    noun = "piece" if covered == 1 else "pieces"
    if need.kind == "internal":
        return f"Cut {covered} {noun} for your order “{need.title}”"
    if need.kind == "exchange":
        return f"Swap {covered} {noun} with {need.owner.workshop}"
    return f"Supply {covered} {noun} to {need.owner.workshop}"
