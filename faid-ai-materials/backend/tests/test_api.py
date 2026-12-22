import io

import pytest
from PIL import Image

from app.config import SAMPLE_DIR
from app.services import classification_service, matching_service

ITEM = {"title": "Test MDF", "material_code": "mdf", "length_cm": 120, "width_cm": 60, "gauge": 18, "quantity": 1,
        "condition": "good", "location": "Blida"}


def approx(v):
    return pytest.approx(v, abs=0.15)


def test_full_journey(client):
    """Photo -> confirmation -> inventory -> match -> recommendation -> statistics."""
    before = client.get("/api/analytics/overview").json()
    scan = client.post("/api/scanner/analyze", data={"sample": "one_mdf.jpg"}).json()
    assert len(scan["detections"]) == 1
    assert scan["suggestion"]["candidates"][0]["family"] == "wood"
    item = client.post("/api/inventory", json={**ITEM, "scan_id": scan["id"], "material_source": "user_confirmed_ai"}).json()
    assert item["mass_kg"] == approx(1.2 * .6 * .018 * 750)

    matches = client.post("/api/matching/recommend", json={"item_id": item["id"]}).json()
    reuse = next(m for m in matches if m["details"]["action"] == "reuse" and m["requirement"]["title"] == "TV unit shelves")
    assert reuse["details"]["cut_plan"]["per_board"] == 1
    assert client.post("/api/recovery/recommend", json={"item_id": item["id"]}).json()["action"] == "reuse"

    done = client.post(f"/api/matching/{reuse['id']}/accept", json={"keep_offcut": True})
    assert done.status_code == 200
    assert done.json()["offcut"]["parent_id"] == item["id"]
    after = client.get("/api/analytics/overview").json()
    part = 1.0 * .5 * .018 * 750
    assert after["recovered"]["mass_kg"] - before["recovered"]["mass_kg"] == approx(part)
    assert after["recorded"]["mass_kg"] - before["recorded"]["mass_kg"] == approx(item["mass_kg"])  # the offcut is not new waste
    assert after["value_dzd"] > before["value_dzd"]
    assert client.post(f"/api/matching/{reuse['id']}/accept", json={}).status_code == 409


def test_mass_balance(client):
    o = client.get("/api/analytics/overview").json()
    assert o["recorded"]["mass_kg"] == approx(o["recovered"]["mass_kg"] + o["in_stock"]["mass_kg"] + o["cutting_loss_kg"])
    assert sum(a["value_dzd"] for a in o["actions"]) == o["value_dzd"]
    mine = client.get("/api/analytics/overview?scope=mine").json()
    assert mine["recorded"]["mass_kg"] == 0 and mine["recovery_rate"] is None


def test_inventory_crud_and_validation(client):
    item = client.post("/api/inventory", json=ITEM).json()
    url = f"/api/inventory/{item['id']}"
    assert client.put(url, json={**ITEM, "quantity": 4}).json()["quantity"] == 4
    assert client.post("/api/inventory", json={**ITEM, "length_cm": -5}).status_code == 422
    assert client.post("/api/inventory", json={**ITEM, "location": "Paris"}).status_code == 422
    assert client.post("/api/inventory", json={**ITEM, "material_code": "plastic"}).status_code == 422
    assert client.post("/api/inventory", json={**ITEM, "image_url": "https://x.test/a.jpg"}).status_code == 422
    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404


def test_recovered_material_cannot_be_deleted(client):
    item = client.post("/api/inventory", json={**ITEM, "quantity": 2}).json()
    body = {"item_id": item["id"], "action": "recycle", "pieces": 1}
    assert client.post("/api/recovery/records", json=body).status_code == 201
    assert client.post("/api/recovery/records", json={**body, "pieces": 5}).status_code == 409
    assert client.delete(f"/api/inventory/{item['id']}").status_code == 409


def test_marketplace(client):
    listing = client.post("/api/marketplace", json={"title": "Pine lot", "material_code": "solid_wood", "length_cm": 100, "width_cm": 10,
                                                    "gauge": 22, "quantity": 3, "condition": "good", "price_dzd": 0, "city": "Oran"}).json()
    assert listing["item_id"] and listing["is_mine"]
    assert client.post(f"/api/marketplace/{listing['id']}/interest", json={"contact": "0550000000"}).status_code == 409
    assert all(x["price_dzd"] == 0 for x in client.get("/api/marketplace?free=true").json())
    other = client.get("/api/marketplace?owner=others&material=mdf").json()[0]
    assert client.post(f"/api/marketplace/{other['id']}/interest", json={"contact": "0550000000"}).status_code == 201
    assert client.post(f"/api/marketplace/{other['id']}/interest", json={"contact": "0550000000"}).status_code == 409
    assert client.post(f"/api/marketplace/{listing['id']}/complete", json={"pieces": 1, "value_dzd": 900}).json()["value_basis"] == "declared"
    assert client.get(f"/api/marketplace/{listing['id']}").json()["quantity"] == 2
    client.post(f"/api/marketplace/{listing['id']}/complete", json={"pieces": 2, "value_dzd": 1500})
    assert client.get(f"/api/marketplace/{listing['id']}").json()["status"] == "closed"


def test_upload_validation(client):
    def send(data, name="a.jpg"):
        return client.post("/api/scanner/analyze", files={"file": (name, data, "image/jpeg")})
    assert send(b"not an image").status_code == 415
    assert send(b"").status_code == 422
    small = io.BytesIO()
    Image.new("RGB", (50, 50)).save(small, "JPEG")
    assert send(small.getvalue()).status_code == 422
    plain = io.BytesIO()
    Image.new("RGB", (640, 480), (128, 128, 128)).save(plain, "PNG")
    r = send(plain.getvalue())
    assert r.status_code == 201 and r.json()["detections"] == []
    assert client.post("/api/scanner/analyze", data={"sample": "../../faid.db"}).status_code == 404


# True sizes come from the scene files that rendered these samples.
TRUE = {"one_mdf.jpg": (62, 43), "one_ply.jpg": (45, 36), "one_beech.jpg": (92, 12), "one_chip.jpg": (61, 40),
        "one_alu.jpg": (58, 34), "one_acrylic.jpg": (50, 30), "one_fabric.jpg": (64, 42), "one_glass.jpg": (52, 36)}


@pytest.mark.parametrize("name", TRUE)
def test_measurement(client, name):
    scan = client.post("/api/scanner/analyze", data={"sample": name}).json()
    m = scan["measurement"]
    assert len(scan["detections"]) == 1
    if name not in ("one_beech.jpg", "one_chip.jpg"):
        length, width = m["a4"]["length_cm"], m["a4"]["width_cm"]
    else:
        assert m["a4"] is None
        k = m["height_factor"] * 100  # the samples are rendered from one metre
        length, width = m["long_px"] * k, m["short_px"] * k
    print(name, round(length, 1), round(width, 1), "true", TRUE[name])
    assert length == pytest.approx(TRUE[name][0], rel=0.1)
    assert width == pytest.approx(TRUE[name][1], rel=0.16)


def test_live_frame_and_crop(client):
    data = (SAMPLE_DIR / "one_beech.jpg").read_bytes()
    r = client.post("/api/scanner/live", files={"file": ("f.jpg", data, "image/jpeg")}).json()
    assert r["polygon"] and max(r["width"], r["height"]) == 640
    half = client.post("/api/scanner/live", files={"file": ("f.jpg", data, "image/jpeg")}, data={"frame_fraction": 0.5}).json()
    assert half["measurement"]["height_factor"] == pytest.approx(r["measurement"]["height_factor"] / 2)
    n = len(client.get("/api/scanner/scans?limit=50").json())
    assert n == 2  # live frames are not stored


def test_opencv_fallback(client, monkeypatch):
    from app.services import vision_service
    monkeypatch.setattr(vision_service, "DETECTORS", vision_service.DETECTORS[1:])
    scan = client.post("/api/scanner/analyze", data={"sample": "one_ply.jpg"}).json()
    assert scan["engine_kind"] == "classical" and len(scan["detections"]) == 1
    assert all(d["object_confidence"] is None for d in scan["detections"])


def test_cutting_and_usability():
    assert matching_service.pieces_per_board((120, 60), (100, 50), 0.4) == (1, False)
    assert matching_service.pieces_per_board((120, 60), (60, 60), 0.4)[0] == 1  # the saw cut is counted
    assert matching_service.pieces_per_board((100, 50), (40, 90), 0.4) == (1, True)
    assert matching_service.pieces_per_board((100, 50), (101, 10), 0.4)[0] == 0
    plan = matching_service.cut_plan((120, 60), (100, 50), 1, 0.4)
    assert plan["offcut"] == [60, 19.6]
    assert classification_service.usability("mdf", 100, 50, "damaged")["grade"] == "recycle"


def test_settings(client):
    p = client.get("/api/settings/profile").json()
    assert client.put("/api/settings/profile", json={**p, "city": "Oran"}).json()["city"] == "Oran"
    r = client.put("/api/settings/materials/mdf", json={"density_kg_m3": 700, "price_dzd_m2": 2000})
    assert r.json()["price_dzd_m2"] == 2000


@pytest.mark.parametrize("name,family", [("one_alu.jpg", "aluminium"), ("one_acrylic.jpg", "acrylic"), ("one_leather.jpg", "leather"),
                                         ("one_fabric.jpg", "fabric"), ("one_glass.jpg", "glass"), ("one_mdf.jpg", "wood")])
def test_material_suggestion(client, name, family):
    """The right family is offered among the first three. The model is not always right first."""
    s = client.post("/api/scanner/analyze", data={"sample": name}).json()["suggestion"]
    print(name, s)
    assert family in [c["family"] for c in s["candidates"]]


def test_each_material_has_its_own_rules(client):
    def add(**kw):
        return client.post("/api/inventory", json={**ITEM, "surface": "", **kw})
    fabric = add(material_code="fabric", length_cm=100, width_cm=50, gauge=300).json()
    assert fabric["mass_kg"] == approx(0.5 * 0.3)  # weight per m2, not thickness
    alu = add(material_code="aluminium", length_cm=100, width_cm=50, gauge=2).json()
    assert alu["mass_kg"] == approx(0.5 * 0.002 * 2700)
    hide = add(material_code="leather", length_cm=60, width_cm=40, gauge=1.5, fill=0.75).json()
    assert hide["area_m2"] == pytest.approx(0.18)
    assert add(material_code="glass", gauge=6, surface="veneered").status_code == 422
    assert add(material_code="mdf", gauge=900).status_code == 422
    # Tempered glass cannot be cut, so it only fits a request of its own size.
    pane = {"material_code": "glass", "length_cm": 55, "width_cm": 38, "gauge": 6}
    def matches(item):
        return client.post("/api/matching/recommend", json={"item_id": item["id"]}).json()
    assert any(m["requirement"]["title"] == "Cabinet door panes" for m in matches(add(**pane, surface="clear").json()))
    assert not matches(add(**pane, surface="tempered").json())
    # A damaged pane is recycled, and scrap aluminium brings money.
    broken = add(**{**pane, "condition": "damaged"}).json()
    assert client.post("/api/recovery/recommend", json={"item_id": broken["id"]}).json()["action"] == "recycle"
    record = client.post("/api/recovery/records", json={"item_id": alu["id"], "action": "recycle", "pieces": 1}).json()
    assert record["value_dzd"] == round(2.7 * 150)


def test_irregular_piece_gives_fewer_parts():
    full = matching_service.cut_plan((60, 44), (20, 10), 99, 0)
    hide = matching_service.cut_plan((60, 44), (20, 10), 99, 0, fill=0.75)
    assert (full["per_board"], hide["per_board"], hide["offcut"]) == (12, 9, None)
