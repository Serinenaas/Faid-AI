"""Demonstration data. Workshops, people, prices and history are fictional.

    python seed.py           create the database if it is empty
    python seed.py --reset   erase everything and load the demo data again
"""
import random
import sys
from datetime import datetime, timedelta

from PIL import Image
from sqlalchemy import select

from app.config import SAMPLE_DIR
from app.database.session import Base, SessionLocal, engine
from app.models.entities import (InventoryItem, ListingInterest, MarketplaceListing, MaterialRequirement, RecoveryRecord,
                                 Scan, ScanDetection, User, WoodMaterial)
from app.services import valuation, vision_service, workflow_service

# density: typical values. price: starting assumptions, to be edited in Settings.
# carbon: kgCO2e per kg, ICE Database v3, no stored carbon. None = no suitable factor.
MATERIALS = [
    ("mdf", "MDF", "Medium-density fibreboard. Smooth, uniform core without grain.", 750, 1600, 0.857,
     "Contains resin. Send it to a panel recycler, and never burn it in the open."),
    ("plywood", "Plywood", "Cross-laminated veneers. The edge shows clear layers.", 600, 2900, 0.682,
     "Contains glue. Chip it for panels or packaging, and never burn it in the open."),
    ("solid_wood", "Solid wood", "Sawn timber with continuous grain through the piece.", 600, 5200, 0.263,
     "Untreated pieces can become animal bedding, mulch or energy wood."),
    ("particleboard", "Particleboard", "Pressed wood chips, with a coarse core and a fine surface.", 680, 1100, 0.664,
     "Contains resin. Send it to a panel recycler, and never burn it in the open."),
    ("wood_panel", "Faced panel", "Board with a melamine or laminate face, for furniture.", 690, 1700, None,
     "The coating limits recycling. Ask the recycler before you deliver it."),
    ("other_wood", "Other wood", "Pallets, crates, mouldings and mixed pieces.", 550, 1500, None,
     "Remove nails and metal first, then chip it."),
]
# name, workshop, activity, city
USERS = [
    ("Amine Cherif", "Atelier Nour Bois", "Kitchen and furniture workshop", "Blida"),
    ("Karim Haddad", "Menuiserie El Bahdja", "Interior joinery", "Algiers"),
    ("Lynda Aït Ouali", "Cuisines Djurdjura", "Kitchen manufacturer", "Tizi Ouzou"),
    ("Sofiane Merabet", "Mobilier Titteri", "Furniture maker", "Médéa"),
    ("Nadia Belkacem", "Ébénisterie Cirta", "Cabinet making", "Constantine"),
    ("Réda Benyahia", "Atelier El Hamri", "Shop fitting", "Oran"),
    ("Yasmine Hamdi", "Décor Soummam", "Decoration and small furniture", "Béjaïa"),
    ("Mourad Ziane", "Menuiserie Aïn Fouara", "Doors and windows", "Sétif"),
    ("Samia Toumi", "Bois & Formes Mitidja", "Design studio", "Algiers"),
]
# title, material, L, W, T, qty, condition, surface, image, days ago, notes
STOCK = [
    ("MDF panel from wardrobe order", "mdf", 120, 60, 18, 3, "good", "raw", "mdf_panel.jpg", 2, "Clean edges, stored flat."),
    ("MDF shelf offcuts", "mdf", 95, 50, 18, 6, "good", "raw", "mdf_stack.jpg", 6, "Left from a library fit-out."),
    ("Okoumé plywood sheets", "plywood", 80, 45, 18, 5, "good", "raw", "ply_stack.jpg", 4, "Exterior-grade glue according to the supplier."),
    ("Plywood strips", "plywood", 88, 8.5, 18, 14, "good", "raw", "ply_strips.jpg", 9, "Good for drawer runners and battens."),
    ("Beech planks", "solid_wood", 110, 10, 27, 10, "good", "raw", "beech_planks.jpg", 3, "Dry stock, planed on two faces."),
    ("Red pine boards", "solid_wood", 95, 12, 22, 7, "worn", "raw", "pine_planks.jpg", 12, "A few knots and light marks."),
    ("Oak blocks", "solid_wood", 15, 9, 50, 40, "good", "raw", "oak_blocks.jpg", 15, "Ends from table legs."),
    ("White melamine panels", "wood_panel", 90, 55, 18, 4, "good", "laminated", "melamine_white.jpg", 1, "One long edge is already banded."),
    ("Particleboard underlay", "particleboard", 85, 50, 18, 10, "worn", "raw", "chip_stack.jpg", 8, "Used once as packing."),
    ("Broken particleboard", "particleboard", 40, 24, 18, 5, "damaged", "raw", "chip_damaged.jpg", 11, "Broken corners, swollen by moisture."),
]
# owner index, title, material, L, W, T, qty, condition, surface, price, image, days ago, description
LISTINGS = [
    (1, "Walnut boards, planed", "solid_wood", 95, 15, 30, 5, "good", "raw", 2600, "walnut_boards.jpg", 1, "Five boards left from a reception desk. Straight and dry."),
    (2, "Oak-look melamine panels", "wood_panel", 80, 36, 18, 12, "good", "laminated", 380, "melamine_oak.jpg", 2, "Kitchen carcass offcuts. All pieces have the same decor."),
    (3, "MDF panels, 18 mm", "mdf", 122, 61, 18, 8, "good", "raw", 650, "mdf_stack.jpg", 3, "Quarter sheets from a cancelled order."),
    (4, "Beech offcuts for turning", "solid_wood", 60, 10, 27, 18, "good", "raw", 420, "beech_planks.jpg", 4, "Ideal for small furniture parts, handles and toys."),
    (5, "Reclaimed pallet wood", "other_wood", 110, 10, 20, 30, "worn", "raw", 0, "pallet_wood.jpg", 5, "Free to collect. Nails still have to be removed."),
    (6, "Birch plywood sheets", "plywood", 80, 45, 18, 6, "good", "raw", 890, "ply_stack.jpg", 6, "Light, even face. Suits visible furniture."),
    (7, "Red pine boards", "solid_wood", 100, 12, 22, 16, "good", "raw", 350, "pine_planks.jpg", 7, "Left from a window order. Sold as one lot or by the piece."),
    (8, "White panels with banded edge", "wood_panel", 90, 55, 18, 5, "good", "laminated", 520, "melamine_white.jpg", 9, "Shelving panels, never installed."),
    (1, "Particleboard, 18 mm", "particleboard", 85, 50, 18, 10, "good", "raw", 250, "chip_stack.jpg", 10, "Sub-base material, clean and dry."),
    (4, "Oak blocks, mixed grain", "solid_wood", 15, 9, 50, 40, "good", "raw", 90, "oak_blocks.jpg", 13, "Small blocks for craft work or parquet repairs."),
]
# owner index, title, purpose, material, L, W, T, qty, min condition, kind, max price, exchange, needed in days
NEEDS = [
    (0, "TV unit shelves", "Client order, living room set", "mdf", 100, 50, 18, 2, "good", "internal", None, "", 9),
    (0, "Drawer fronts, batch 14", "Kitchen order", "mdf", 50, 20, 18, 4, "good", "internal", None, "", 14),
    (0, "Bench slats", "Garden bench prototype", "solid_wood", 90, 9, 27, 6, "good", "internal", None, "", 20),
    (0, "Walnut shelf edge", "Client order, reception desk", "solid_wood", 80, 12, 30, 2, "good", "internal", None, "", 18),
    (1, "Radiator cover panels", "Apartment renovation", "mdf", 100, 50, 18, 3, "worn", "buy", 700, "", 7),
    (2, "Cabinet side panels", "Kitchen series", "wood_panel", 72, 50, 18, 4, "good", "buy", 900, "", 12),
    (3, "Stool seats", "Small production run", "plywood", 40, 40, 18, 8, "good", "buy", 600, "", 15),
    (3, "Craft blocks for toys", "Workshop for children", "solid_wood", 12, 8, 50, 30, "worn", "exchange", None, "beech dowels and edging strips", 25),
    (8, "Display plinth cores", "Exhibition stands", "particleboard", 80, 45, 18, 10, "worn", "exchange", None, "two sheets of white laminate", 10),
    (1, "Frame battens", "Shop fitting", "plywood", 80, 8, 18, 10, "worn", "buy", 150, "", 11),
    (1, "Door frame packers", "Site work", "solid_wood", 90, 10, 22, 6, "worn", "buy", 480, "", 8),
]
HISTORY_CYCLE = ["reuse", "sell", "reuse", "exchange", "recycle", "reuse", "sell", "reuse", "recycle", "sell"]
IMAGES = {"mdf": "mdf_stack.jpg", "plywood": "ply_stack.jpg", "solid_wood": "beech_planks.jpg", "particleboard": "chip_stack.jpg",
          "wood_panel": "melamine_white.jpg", "other_wood": "pallet_wood.jpg"}


def img(name: str) -> str:
    return f"/samples/{name}"


def seed(reset: bool = False) -> bool:
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if reset:  # same transaction as the inserts, so other requests never see an empty database
            for table in reversed(Base.metadata.sorted_tables):
                db.execute(table.delete())
        if db.scalar(select(User.id).limit(1)):
            return False
        now = datetime.now().replace(microsecond=0)
        rng = random.Random(14)

        for code, name, desc, density, price, carbon, note in MATERIALS:
            db.add(WoodMaterial(code=code, name=name, description=desc, density_kg_m3=density, price_dzd_m2_18mm=price,
                                carbon_kgco2e_per_kg=carbon, recycling_note=note))
        users = [User(name=n, workshop=w, activity=a, city=c, email="demo@faid.example", phone="", is_demo=True) for n, w, a, c in USERS]
        for user in users:  # one flush each keeps ids in order, so the demo user is id 1
            db.add(user)
            db.flush()
        me = users[0]

        # --- current stock ---
        items = []
        for title, mat, l, w, t, qty, cond, surf, image, days, notes in STOCK:
            item = InventoryItem(owner_id=me.id, material_code=mat, title=title, length_cm=l, width_cm=w, thickness_mm=t, quantity=qty,
                                 condition=cond, surface=surf, location=me.city, notes=notes, image_url=img(image),
                                 created_at=now - timedelta(days=days, hours=rng.randint(0, 6)), is_demo=True)
            workflow_service.measure(db, item)
            db.add(item)
            items.append(item)

        # --- six months of history ---
        sizes = [(120, 60, 18), (90, 45, 18), (75, 40, 18), (110, 30, 18), (60, 60, 18), (140, 50, 18)]
        partners = [u.workshop for u in users[1:]]
        names = {"mdf": "MDF offcuts", "plywood": "Plywood cuts", "solid_wood": "Solid wood ends", "particleboard": "Particleboard cuts",
                 "wood_panel": "Faced panel cuts", "other_wood": "Mixed wood"}
        for n in range(44):
            age = 172 - n * 3.8
            when = now - timedelta(days=age, hours=rng.randint(0, 8))
            mat = rng.choices(["mdf", "plywood", "solid_wood", "particleboard", "wood_panel", "other_wood"], [34, 17, 15, 16, 13, 5])[0]
            l, w, t = rng.choice(sizes)
            if mat == "solid_wood":
                l, w, t = rng.choice([(100, 12, 27), (80, 10, 27), (120, 14, 22)])
            action = HISTORY_CYCLE[n % len(HISTORY_CYCLE)]
            qty = rng.randint(3, 9) + n // 11
            item = InventoryItem(owner_id=me.id, material_code=mat, title=f"{names[mat]}, lot {n + 1}", length_cm=l, width_cm=w, thickness_mm=t,
                                 quantity=0, quantity_recovered=qty, condition="damaged" if action == "recycle" else "good",
                                 surface="laminated" if mat == "wood_panel" else "raw", location=me.city, image_url=img(IMAGES[mat]),
                                 created_at=when, is_demo=True)
            workflow_service.measure(db, item)
            db.add(item)
            db.flush()
            db.refresh(item)
            used = rng.uniform(0.62, 0.94) if action == "reuse" else 1.0  # cutting loss
            db.add(RecoveryRecord(
                item_id=item.id, action=action, material_code=mat, pieces=qty, area_m2=item.area_m2 * qty * used,
                mass_kg=item.mass_kg * qty * used, value_dzd=round(workflow_service.estimated_value(item, action) * qty * used, -1),
                value_basis="declared" if action == "sell" and n % 3 else "estimated",
                partner=rng.choice(partners) if action in ("sell", "exchange") else "",
                created_at=min(now - timedelta(hours=5), when + timedelta(days=rng.randint(1, 8))), is_demo=True))

        # --- requests and marketplace ---
        for o, title, purpose, mat, l, w, t, qty, cond, kind, price, swap, days in NEEDS:
            db.add(MaterialRequirement(owner_id=users[o].id, title=title, purpose=purpose, material_code=mat, length_cm=l, width_cm=w,
                                       thickness_mm=t, quantity=qty, min_condition=cond, kind=kind, max_price_dzd=price, exchange_offer=swap,
                                       city=users[o].city, needed_by=now + timedelta(days=days), created_at=now - timedelta(days=rng.randint(1, 9)),
                                       is_demo=True))
        for o, title, mat, l, w, t, qty, cond, surf, price, image, days, desc in LISTINGS:
            db.add(MarketplaceListing(owner_id=users[o].id, title=title, description=desc, material_code=mat, length_cm=l, width_cm=w,
                                      thickness_mm=t, quantity=qty, condition=cond, surface=surf, price_dzd=price, city=users[o].city,
                                      image_url=img(image), created_at=now - timedelta(days=days), is_demo=True))
        db.flush()
        for index, price in ((2, 780), (7, 560)):  # two of our own materials are already listed
            item = items[index]
            listing = MarketplaceListing(owner_id=me.id, item_id=item.id, title=item.title, description=item.notes, material_code=item.material_code,
                                         length_cm=item.length_cm, width_cm=item.width_cm, thickness_mm=item.thickness_mm, quantity=item.quantity,
                                         condition=item.condition, surface=item.surface, price_dzd=price, city=item.location,
                                         image_url=item.image_url, created_at=item.created_at + timedelta(hours=8), is_demo=True)
            db.add(listing)
            db.flush()
            buyer = users[3 if index == 2 else 2]
            db.add(ListingInterest(listing_id=listing.id, user_id=buyer.id, contact="demo@faid.example", is_demo=True,
                                   message="Is the lot still available? We can collect it this week.", created_at=now - timedelta(hours=9 + index)))

        # --- two real runs of the scanner on sample images ---
        for name, days in (("scan_ply.jpg", 4), ("scan_solid.jpg", 3)):
            if (SAMPLE_DIR / name).exists():
                with Image.open(SAMPLE_DIR / name) as im:
                    result = vision_service.analyze(im.convert("RGB"))
                dets = result.pop("detections")
                db.add(Scan(user_id=me.id, image_url=img(name), is_demo=True, created_at=now - timedelta(days=days), **result,
                            detections=[ScanDetection(**d) for d in dets]))
        db.flush()
        workflow_service.refresh_all(db)
        db.commit()
        return True


if __name__ == "__main__":
    created = seed(reset="--reset" in sys.argv)
    print("Demo data loaded." if created else "The database already has data. Use --reset to start again.")
