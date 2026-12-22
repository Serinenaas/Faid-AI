<<<<<<< HEAD
# FAÏD AI: give wood waste a second life

FAÏD AI finds wood leftovers in a photo, helps the user confirm what they are, and connects each piece with an order, a buyer or a workshop that can use it. This MVP covers wood only.

## Run it

You need **Python 3.11 or newer**. Node.js is only needed to change the interface, because the built interface is included. After the first installation, everything runs without internet.

### Windows, one step

Unzip the folder, open it and double-click **`start.bat`**. The browser opens at <http://127.0.0.1:8000>.

### Windows, by hand (PowerShell)

```powershell
cd faid-ai\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```

### macOS or Linux

```bash
./start.sh
```

The API documentation is at <http://127.0.0.1:8000/docs>.

### Work on the interface

Keep the backend running, then open a second terminal. Node.js 20.19+ or 22.12+ is required.

```powershell
cd faid-ai\frontend
npm install
npm run dev      # http://localhost:5173, with live reload
npm run build    # updates the version served on port 8000
```

### Demo data and tests

```powershell
cd faid-ai\backend
.\.venv\Scripts\python.exe seed.py --reset          # erase everything and reload the demo data
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest
```

The database is created and filled at the first start. **Settings > Restore the demo data** does the same as `seed.py --reset`.

## Demo in three minutes

1. **Settings**: restore the demo data.
2. **AI scanner**: choose "Three panel offcuts", or upload your own photo.
3. Select **Yes, use this** to accept the MDF hint. Point out that it is a rule, and that the user decides.
4. Enter 120 × 60 cm, 18 mm and 3 pieces, then **Add to Inventory**.
5. The material page recommends **Reuse**, because it fits the order "TV unit shelves" (100 × 50 cm). Open the points and the cutting plan.
6. **Use it for this order**, then confirm. The offcut goes back into stock.
7. **Analytics**: the figures have changed. "Only my entries" hides the demo data.

To show the photo scale: under "Measure one piece", enter 72 cm for piece 3. The other sizes are estimated from it.

## What is AI here, and what is not

| Part | What runs | Kind |
|---|---|---|
| Finding the pieces | **FastSAM-s**, a pretrained YOLOv8-seg network, run on the CPU by OpenCV DNN | Neural model |
| Backup detector | OpenCV: background colour, Otsu threshold, contours | Image processing |
| Material and condition hints | Grain direction (structure tensor), contrast, outline shape | Written rules |
| Matching | Hard limits, then a weighted score out of 100 | Written rules |
| Recommendation | Points for and against four actions | Written rules |
| Analytics | SQL sums | Arithmetic |

- **FastSAM does not recognise wood or its type.** It outlines any object. The percentage on a piece is the network's score for "this is an object". Filters on size, shape and colour then keep the likely wood pieces.
- **No trained classifier for MDF, plywood, solid wood and particleboard is included.** A short search found no ready-to-use one, so the material is a hint that the user confirms.
- **No accuracy figure is given, because none was measured.** The thresholds were set on the rendered sample images. Test real workshop photos before you rely on the hints.
- **Sizes are never guessed.** They are typed in, or scaled from one length the user measured.

### Matching

A match is rejected if the part does not fit in either direction (with a 4 mm saw cut), if the thickness differs by more than 3 mm, if the materials are incompatible, or if the piece is damaged. Otherwise it earns points: material 30, dimensions 25, thickness 15, condition 10, location 10, availability 5, price 5. Matches appear from 65. Distances are straight lines between wilaya capitals.

Scikit-learn is not used. The score is a weighted sum, so it would only add weight to the installation.

### Recommendation

Each action has a base score. Demand, condition, usable size, estimated value and transport cost then add or remove points. The highest score wins, and all the points are shown. The rules are in `backend/app/services/recommendation_service.py`.

### Value and environment

- **Prices are starting assumptions, not market data.** Edit them in Settings before you quote any amount. The MDF value (1 600 DZD/m²) was set from an unsourced online price guide, and the others are placeholders.
- **Mass** = confirmed size × typical density.
- **CO₂e is a ceiling, not a verified reduction.** It is the mass kept in use × the embodied carbon of new material, as if each kilogram replaced a new one. Factors, in kgCO₂e/kg without stored carbon: MDF 0.857, plywood 0.682, particleboard 0.664, sawn softwood 0.263. They are global averages from the ICE Database v3 (Circular Ecology, 2019), read through [Climatiq](https://www.climatiq.io/data/emission-factor/b98836cf-3d2a-4fe2-a504-230f453505a1) and [IStructE](https://istructe.org/resources/blog/mass-timber-embodied-carbon-factors). The softwood factor is applied to all solid wood. Faced panels, other wood and recycling have no factor and are left out.

Labels in the interface separate model outputs, rules, estimates, records and demo data.

## Structure

```
backend/
  app/api/          REST routes, one file per feature
  app/models/       SQLAlchemy tables
  app/schemas/      Pydantic validation
  app/services/     vision, classification, matching, recommendation, valuation, analytics, workflow
  app/services/vision/   detector interface, FastSAM, OpenCV baseline
  app/utils/        image checks, wilaya distances
  ai_models/        fastsam-s.onnx
  seed.py  tests/
frontend/src/       pages, layouts, components (ui/ follows shadcn/ui), hooks, services, types
sample_data/images/ rendered sample pictures
```

Tables: users, wood_materials, inventory, scans, scan_detections, material_requirements, matching_opportunities, recovery_recommendations, marketplace_listings, listing_interests, recovery_records.

All the endpoints in the brief exist. The main additions are requirements, recovery records, calibration, settings and dashboard.

### Add a trained wood model later

1. Create a class with `available()` and `detect()` that follows `app/services/vision/base.py`. Return `material` and `material_confidence` for each piece.
2. Put it first in `DETECTORS` in `vision_service.py`.
3. Use those two fields in place of `material_hint`, and label them as model output in the interface.

Confirmed scans are stored with their images, so they can become training data if users agree.

## Known limits

- Pieces that overlap, or stacks seen from the side, can be merged or split wrongly.
- Hints are weak on painted, coated or dirty wood.
- There is one demo user and no login. Run it on your own computer, not on a public server.
- "I'm interested" is saved in the app. No email or SMS is sent.
- Cutting plans use a simple grid and ignore grain direction.
- SQLite suits one workshop, not many users at once.

## Later

A detector trained on local wood photos, cutting optimisation, links with recyclers, road distances, user accounts, and other materials such as plastic or metal.

## Licence note

The FastSAM-s weights come from the Ultralytics release files. Ultralytics publishes its code and models under AGPL-3.0, with a paid licence as the alternative. That suits a hackathon demo, but check it before you sell the product. The OpenCV baseline works without the model.
=======
# Faid-AI
FAÏD AI is an intelligent wood waste recovery platform that helps individuals, carpentry workshops, furniture manufacturers, and businesses identify unused wood materials and discover opportunities to reuse, sell, exchange, or recycle them.
>>>>>>> 79b17dd50437da0bb7e1c4bbd247cd55c49b49bf
