"""Transparent decision engine: reuse, sell, exchange or recycle.

Each action starts at a base score, then rules add or remove points. The factors
are returned with the result, so the user sees exactly why an action won.
"""
from app.services import classification_service, valuation

ACTIONS = ["reuse", "sell", "exchange", "recycle"]
TITLES = {"reuse": "Reuse it in production", "sell": "Sell it on the marketplace",
          "exchange": "Exchange it with another workshop", "recycle": "Send it for recycling"}


def recommend(item, matches: list[dict], transport_dzd_per_km: float) -> dict:
    """`matches` are score_match() results, each with its requirement under "requirement"."""
    m = item.material
    use = classification_service.usability(m.code, item.length_cm, item.width_cm, item.condition)
    unit = valuation.leftover_value(m, item.length_cm, item.width_cm, item.gauge, item.condition)
    value = unit * item.quantity
    mass = item.mass_kg * item.quantity
    # Best partner per action: mostly the match score, with a small bonus for the larger benefit.
    top_benefit = max((x["benefit_dzd"] for x in matches), default=0) or 1
    best = {a: max((x for x in matches if x["action"] == a), key=lambda x: x["score"] + 10 * x["benefit_dzd"] / top_benefit, default=None)
            for a in ACTIONS[:3]}
    factors: dict[str, list[dict]] = {a: [] for a in ACTIONS}
    scores = {"reuse": 20, "sell": 20, "exchange": 15, "recycle": 5}

    def add(action: str, points: int, text: str):
        scores[action] += points
        factors[action].append({"points": points, "text": text})

    # --- Demand: is somebody asking for this piece? ---
    # A request for another material counts half: the substitution may be refused.
    def demand(match: dict, weight: float) -> tuple[int, str]:
        same = match["requirement"].material_code == m.code
        return round(match["score"] * weight * (1 if same else 0.5)), "" if same else " The order asks for another material."

    if best["reuse"]:
        pts, extra = demand(best["reuse"], 0.65)
        add("reuse", pts, f"Fits your order “{best['reuse']['requirement'].title}” ({best['reuse']['score']}/100 match).{extra}")
    else:
        add("reuse", -5, "None of your open orders needs this piece.")
    buyers = sum(1 for x in matches if x["action"] == "sell")
    if best["sell"]:
        pts, extra = demand(best["sell"], 0.45)
        add("sell", pts, f"{buyers} buyer request{'s match' if buyers > 1 else ' matches'}, best {best['sell']['score']}/100.{extra}")
    else:
        add("sell", 0, "No buyer request matches yet.")
    if best["exchange"]:
        pts, extra = demand(best["exchange"], 0.55)
        add("exchange", pts, f"{best['exchange']['requirement'].owner.workshop} offers a swap ({best['exchange']['score']}/100 match).{extra}")
    else:
        add("exchange", 0, "No workshop is asking for a swap.")

    # --- Condition ---
    if item.condition == "good":
        add("reuse", 10, "Good condition.")
        add("sell", 15, "Good condition sells more easily.")
        add("exchange", 5, "Good condition.")
    elif item.condition == "damaged":
        add("recycle", 40, "The piece is damaged.")
        add("reuse", -10, "Damaged zones must be cut away first.")
        add("sell", -25, "Damaged pieces are hard to sell.")
        add("exchange", -15, "Damaged pieces are hard to swap.")
    elif item.condition == "uncertain":
        add("recycle", 5, "Condition is not confirmed.")
        add("sell", -10, "Buyers need a confirmed condition.")

    # --- Usable size ---
    if use["grade"] == "full":
        add("sell", 10, use["reason"])
        add("reuse", 5, use["reason"])
    elif use["grade"] == "small_parts":
        add("recycle", 12, "Only small parts can be cut.")
        add("sell", -10, "Small pieces attract few buyers.")
        add("exchange", 5, "Small lots are easier to swap than to sell.")
    elif use["grade"] == "recycle":
        add("recycle", 40, use["reason"])
        for a in ("reuse", "sell", "exchange"):
            add(a, -20, use["reason"])

    # --- Value and handling ---
    if value >= 3000:
        add("sell", 10, f"Estimated value of {_dzd(value)} justifies a listing.")
    elif value < 500:
        add("sell", -15, f"Estimated value is only {_dzd(value)}.")
        add("recycle", 8, "Low resale value.")
    if m.spec.scrap_dzd_kg:
        add("recycle", 10, f"Scrap dealers buy it, for about {m.spec.scrap_dzd_kg:.0f} DZD per kg.")
    costly: set[str] = set()
    for a in ("sell", "exchange"):
        km = best[a]["distance_km"] if best[a] else None
        if km:
            cost = round(km * transport_dzd_per_km)
            if cost > best[a]["benefit_dzd"]:
                costly.add(a)
                add(a, -20, f"Transport over about {km:.0f} km (~{_dzd(cost)}) may cost more than the piece is worth.")
            elif km <= 60:
                add(a, 5, f"The partner is close, about {km:.0f} km away.")
    if mass > 80:
        add("sell", -3, f"Heavy lot, about {mass:.0f} kg. Plan the loading.")

    scores = {a: max(0, min(100, s)) for a, s in scores.items()}
    action = max(ACTIONS, key=lambda a: scores[a])
    top = best.get(action)
    recovered = {"reuse": top["benefit_dzd"] if top else 0, "sell": top["benefit_dzd"] if top else value,
                 "exchange": top["benefit_dzd"] if top else 0, "recycle": round(mass * m.spec.scrap_dzd_kg)}[action]
    return {
        "action": action, "title": TITLES[action], "explanation": _explain(action, item, top, use, value)
        + (" Transport may cost more than the piece is worth, so ask the partner to collect it." if top and action in costly else ""),
        "scores": [{"action": a, "score": scores[a], "factors": sorted(factors[a], key=lambda f: -abs(f["points"]))} for a in
                   sorted(ACTIONS, key=lambda a: -scores[a])],
        "usability": use, "estimated_value_dzd": recovered, "listing_price_dzd": unit, "mass_kg": round(mass, 1),
        "requirement_id": top["requirement"].id if top else None, "method": "rules",
    }


def _dzd(v: int) -> str:
    return f"{v:,}".replace(",", " ") + " DZD"


def _explain(action, item, top, use, value) -> str:
    name = item.material.name if item.material.code == "mdf" else item.material.name.lower()
    if action == "reuse" and top:
        return (f"Your {name} leftover is in {item.condition} condition and fits your order “{top['requirement'].title}”. "
                "Using it may avoid buying new material.")
    if action == "reuse":
        return f"Your {name} leftover is still sound. Keep it for the next order: {use['reason'].lower()}"
    if action == "sell" and top:
        return (f"{top['requirement'].owner.workshop} in {top['requirement'].city} is looking for this. "
                f"None of your own orders is a better fit, and the sale could bring about {_dzd(top['benefit_dzd'])}.")
    if action == "sell":
        return f"No open order needs it, but the piece is in {item.condition} condition and worth about {_dzd(value)}. List it so workshops can find it."
    if action == "exchange" and top:
        offer = top["requirement"].exchange_offer
        return f"{top['requirement'].owner.workshop} needs this piece and offers {offer or 'material'} in return."
    if action == "exchange":
        return "The resale value is low, but the piece is usable. Offer it to a nearby workshop in a swap."
    return f"Reuse is not practical. {use['reason']} {item.material.spec.recycling}"
