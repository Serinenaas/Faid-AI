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
from app.catalog import CATALOG
from app.database.session import Base, SessionLocal, engine
from app.models.entities import (InventoryItem, ListingInterest, MarketplaceListing, MaterialRequirement, RecoveryRecord,
                                 Scan, ScanDetection, User, Material)
from app.services import valuation, vision_service, workflow_service

# density: typical values. price: starting assumptions, to be edited in Settings.
# carbon: kgCO2e per kg, ICE Database v3, no stored carbon. None = no suitable factor.
# name, workshop, activity, city
USERS = [
    ("Amine Cherif", "Atelier Nour", "Furniture and interior fitting", "Blida"),
    ("Karim Haddad", "Alu El Bahdja", "Aluminium windows and joinery", "Algiers"),
    ("Lynda Aït Ouali", "Cuisines Djurdjura", "Kitchen manufacturer", "Tizi Ouzou"),
    ("Sofiane Merabet", "Mobilier Titteri", "Furniture maker", "Médéa"),
    ("Nadia Belkacem", "Vitrerie Cirta", "Glass cutting and mirrors", "Constantine"),
    ("Réda Benyahia", "Enseignes El Hamri", "Signs and shop fitting", "Oran"),
    ("Yasmine Hamdi", "Cuir Soummam", "Leather goods", "Béjaïa"),
    ("Mourad Ziane", "Menuiserie Aïn Fouara", "Doors and windows", "Sétif"),
    ("Samia Toumi", "Tapisserie Mitidja", "Upholstery and curtains", "Algiers"),
]
# title, material, L, W, T, qty, condition, surface, image, days ago, notes
STOCK = [
    ("Brushed aluminium sheets", "aluminium", 60, 40, 2, 6, "good", "brushed", "alu_stack.jpg", 1, "Left from a shop front. Film still on one face."),
    ("Blue acrylic sheets", "acrylic", 50, 32, 5, 4, "good", "coloured", "acrylic_stack.jpg", 2, "Clean laser-cut edges."),
    ("Brown leather hides", "leather", 60, 44, 1.5, 3, "good", "smooth", "leather_stack.jpg", 3, "Left from a sofa order. Irregular outline."),
    ("Striped cotton fabric", "fabric", 56, 38, 300, 8, "good", "patterned", "fabric_stack.jpg", 2, "End of roll, washed once."),
    ("Clear glass panes", "glass", 55, 38, 6, 3, "good", "clear", "glass_stack.jpg", 4, "Not tempered. Stored upright."),
    ("Dented aluminium strips", "aluminium", 70, 5, 3, 14, "damaged", "mill", "alu_strips.jpg", 10, "Bent while being removed."),
    ("MDF panel from wardrobe order", "mdf", 120, 60, 18, 3, "good", "raw", "mdf_panel.jpg", 2, "Clean edges, stored flat."),
    ("MDF shelf offcuts", "mdf", 95, 50, 18, 6, "good", "raw", "mdf_stack.jpg", 6, "Left from a library fit-out."),
    ("Okoumé plywood sheets", "plywood", 80, 45, 18, 5, "good", "raw", "ply_stack.jpg", 4, "Exterior-grade glue according to the supplier."),
    ("Beech planks", "solid_wood", 110, 10, 27, 10, "good", "raw", "beech_planks.jpg", 3, "Dry stock, planed on two faces."),
    ("Oak blocks", "solid_wood", 15, 9, 50, 40, "good", "raw", "oak_blocks.jpg", 15, "Ends from table legs."),
    ("White melamine panels", "wood_panel", 90, 55, 18, 4, "good", "laminated", "melamine_white.jpg", 1, "One long edge is already banded."),
    ("Particleboard underlay", "particleboard", 85, 50, 18, 10, "worn", "raw", "chip_stack.jpg", 8, "Used once as packing."),
    ("Broken particleboard", "particleboard", 40, 24, 18, 5, "damaged", "raw", "chip_damaged.jpg", 11, "Broken corners, swollen by moisture."),
]
# owner index, title, material, L, W, T, qty, condition, surface, price, image, days ago, description
LISTINGS = [
    (4, "Clear glass, 6 mm", "glass", 55, 38, 6, 5, "good", "clear", 210, "glass_stack.jpg", 1, "Offcuts from table tops. Edges are not polished."),
    (6, "Leather pieces, brown shades", "leather", 60, 44, 1.5, 10, "good", "smooth", 480, "leather_stack.jpg", 1, "Good for wallets, straps and patches."),
    (5, "Acrylic offcuts, mixed colours", "acrylic", 50, 32, 5, 9, "good", "coloured", 690, "acrylic_stack.jpg", 2, "Left from shop signs. Protective film on both faces."),
    (1, "Aluminium flat strips", "aluminium", 70, 5, 3, 20, "good", "mill", 90, "alu_strips.jpg", 2, "Straight strips for edging or brackets."),
    (8, "Upholstery fabric, 300 g/m²", "fabric", 56, 38, 300, 15, "good", "patterned", 0, "fabric_stack.jpg", 3, "Free to a craft workshop or an association."),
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
    (0, "Cabinet door panes", "Kitchen order", "glass", 40, 30, 6, 2, "good", "internal", None, "", 10),
    (0, "Cushion fronts", "Bench seating order", "fabric", 36, 36, 300, 4, "good", "internal", None, "", 12),
    (0, "Drawer pull strips", "Kitchen order", "aluminium", 25, 4, 2, 8, "good", "internal", None, "", 16),
    (5, "Menu holder fronts", "Restaurant order", "acrylic", 30, 21, 5, 6, "good", "buy", 420, "", 6),
    (1, "Bracket plates", "Window repairs", "aluminium", 20, 15, 2, 12, "worn", "buy", 260, "", 9),
    (6, "Wallet panels", "Small leather goods", "leather", 20, 10, 1.5, 12, "good", "exchange", None, "finished key rings and straps", 14),
    (4, "Picture frame glass", "Framing order", "glass", 30, 20, 5.5, 5, "good", "buy", 150, "", 13),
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
HISTORY_MIX = {"mdf": 20, "plywood": 10, "solid_wood": 9, "particleboard": 8, "wood_panel": 5, "aluminium": 13, "acrylic": 9, "leather": 8, "fabric": 10, "glass": 12}
HISTORY_CYCLE = ["reuse", "sell", "reuse", "exchange", "recycle", "reuse", "sell", "reuse", "recycle", "sell"]
IMAGES = {"aluminium": "alu_stack.jpg", "acrylic": "acrylic_stack.jpg", "leather": "leather_stack.jpg", "fabric": "fabric_stack.jpg", "glass": "glass_stack.jpg",
          "mdf": "mdf_stack.jpg", "plywood": "ply_stack.jpg", "solid_wood": "beech_planks.jpg", "particleboard": "chip_stack.jpg",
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

        for code, m in CATALOG.items():
            db.add(Material(code=code, name=m.name, density_kg_m3=m.density, price_dzd_m2=m.price, carbon_kgco2e_per_kg=m.carbon))
        users = [User(name=n, workshop=w, activity=a, city=c, email="demo@faid.example", phone="", is_demo=True) for n, w, a, c in USERS]
        for user in users:  # one flush each keeps ids in order, so the demo user is id 1
            db.add(user)
            db.flush()
        me = users[0]

        # --- current stock ---
        items = []
        for title, mat, l, w, t, qty, cond, surf, image, days, notes in STOCK:
            item = InventoryItem(owner_id=me.id, material_code=mat, title=title, length_cm=l, width_cm=w, gauge=t, quantity=qty,
                                 condition=cond, surface=surf, fill=0.8 if mat == "leather" else 1, location=me.city, notes=notes, image_url=img(image),
                                 created_at=now - timedelta(days=days, hours=rng.randint(0, 6)), is_demo=True)
            workflow_service.measure(db, item)
            db.add(item)
            items.append(item)

        # --- six months of history ---
        sizes = [(120, 60, 18), (90, 45, 18), (75, 40, 18), (110, 30, 18), (60, 60, 18), (140, 50, 18)]
        partners = [u.workshop for u in users[1:]]
        names = {"mdf": "MDF offcuts", "plywood": "Plywood cuts", "solid_wood": "Solid wood ends", "particleboard": "Particleboard cuts",
                 "wood_panel": "Faced panel cuts", "other_wood": "Mixed wood", "aluminium": "Aluminium cuts", "acrylic": "Acrylic cuts", "leather": "Leather pieces",
                 "fabric": "Fabric ends", "glass": "Glass cuts"}
        for n in range(44):
            age = 172 - n * 3.8
            when = now - timedelta(days=age, hours=rng.randint(0, 8))
            mat = rng.choices(list(HISTORY_MIX), list(HISTORY_MIX.values()))[0]
            l, w, t = rng.choice(sizes)
            if mat == "solid_wood":
                l, w, t = rng.choice([(100, 12, 27), (80, 10, 27), (120, 14, 22)])
            if CATALOG[mat].family != "wood":
                l, w, t = (*rng.choice([(100, 60), (80, 50), (60, 40)]), CATALOG[mat].gauges[2])
            action = HISTORY_CYCLE[n % len(HISTORY_CYCLE)]
            qty = rng.randint(3, 9) + n // 11
            item = InventoryItem(owner_id=me.id, material_code=mat, title=f"{names[mat]}, lot {n + 1}", length_cm=l, width_cm=w, gauge=t,
                                 quantity=0, quantity_recovered=qty, condition="damaged" if action == "recycle" else "good",
                                 surface="laminated" if mat == "wood_panel" else CATALOG[mat].finishes[0], location=me.city, image_url=img(IMAGES[mat]),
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
                                       gauge=t, quantity=qty, min_condition=cond, kind=kind, max_price_dzd=price, exchange_offer=swap,
                                       city=users[o].city, needed_by=now + timedelta(days=days), created_at=now - timedelta(days=rng.randint(1, 9)),
                                       is_demo=True))
        for o, title, mat, l, w, t, qty, cond, surf, price, image, days, desc in LISTINGS:
            db.add(MarketplaceListing(owner_id=users[o].id, title=title, description=desc, material_code=mat, length_cm=l, width_cm=w,
                                      gauge=t, quantity=qty, condition=cond, surface=surf, price_dzd=price, city=users[o].city,
                                      image_url=img(image), created_at=now - timedelta(days=days), is_demo=True))
        db.flush()
        for title, price, buyer_no in (("Okoumé plywood sheets", 780, 3), ("White melamine panels", 560, 2)):  # two of our own materials are already listed
            item = next(i for i in items if i.title == title)
            listing = MarketplaceListing(owner_id=me.id, item_id=item.id, title=item.title, description=item.notes, material_code=item.material_code,
                                         length_cm=item.length_cm, width_cm=item.width_cm, gauge=item.gauge, quantity=item.quantity,
                                         condition=item.condition, surface=item.surface, price_dzd=price, city=item.location,
                                         image_url=item.image_url, created_at=item.created_at + timedelta(hours=8), is_demo=True)
            db.add(listing)
            db.flush()
            buyer = users[buyer_no]
            db.add(ListingInterest(listing_id=listing.id, user_id=buyer.id, contact="demo@faid.example", is_demo=True,
                                   message="Is the lot still available? We can collect it this week.", created_at=now - timedelta(hours=9 + buyer_no)))

        # --- two real runs of the scanner on sample images ---
        for name, days in (("one_leather.jpg", 4), ("one_mdf.jpg", 3)):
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
