import io

import pytest
from PIL import Image

from app.services import classification_service, matching_service

ITEM = {"title": "Test MDF", "material_code": "mdf", "length_cm": 120, "width_cm": 60, "thickness_mm": 18, "quantity": 1,
        "condition": "good", "location": "Blida"}


def approx(v):
    return pytest.approx(v, abs=0.15)


def test_full_journey(client):
    """Photo -> confirmation -> inventory -> match -> recommendation -> statistics."""
    before = client.get("/api/analytics/overview").json()
    scan = client.post("/api/scanner/analyze", data={"sample": "scan_mdf.jpg"}).json()
    assert len(scan["detections"]) == 3
    assert scan["suggestion"]["basis"] == "rule"
    item = client.post("/api/inventory", json={**ITEM, "scan_id": scan["id"], "material_source": "user_confirmed_hint"}).json()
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
                                                    "thickness_mm": 22, "quantity": 3, "condition": "good", "price_dzd": 0, "city": "Oran"}).json()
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


def test_calibration(client):
    scan = client.post("/api/scanner/analyze", data={"sample": "scan_mdf.jpg"}).json()
    r = client.post(f"/api/scanner/scans/{scan['id']}/calibrate", json={"reference_index": 3, "known_length_cm": 72}).json()
    first = r["dimensions"][0]  # rendered at 60 x 40 cm
    assert 54 < first["length_cm"] < 66 and 36 < first["width_cm"] < 46
    assert client.post(f"/api/scanner/scans/{scan['id']}/calibrate", json={"reference_index": 99, "known_length_cm": 72}).status_code == 422


def test_opencv_fallback(client, monkeypatch):
    from app.services import vision_service
    monkeypatch.setattr(vision_service, "DETECTORS", vision_service.DETECTORS[1:])
    scan = client.post("/api/scanner/analyze", data={"sample": "scan_ply.jpg"}).json()
    assert scan["engine_kind"] == "classical" and len(scan["detections"]) == 4
    assert all(d["object_confidence"] is None for d in scan["detections"])


def test_cutting_and_usability():
    assert matching_service.pieces_per_board((120, 60), (100, 50)) == (1, False)
    assert matching_service.pieces_per_board((120, 60), (60, 60))[0] == 1  # the saw cut is counted
    assert matching_service.pieces_per_board((100, 50), (40, 90)) == (1, True)
    assert matching_service.pieces_per_board((100, 50), (101, 10))[0] == 0
    plan = matching_service.cut_plan((120, 60), (100, 50), 1)
    assert plan["offcut"] == [60, 19.6]
    assert classification_service.usability("mdf", 100, 50, 18, "damaged")["grade"] == "recycle"


def test_settings(client):
    p = client.get("/api/settings/profile").json()
    assert client.put("/api/settings/profile", json={**p, "city": "Oran"}).json()["city"] == "Oran"
    r = client.put("/api/settings/materials/mdf", json={"density_kg_m3": 700, "price_dzd_m2_18mm": 2000})
    assert r.json()["price_dzd_m2_18mm"] == 2000
