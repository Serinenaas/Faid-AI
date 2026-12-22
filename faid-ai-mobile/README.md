# FAÏD AI Mobile: give wood waste a second life

The mobile demo of FAÏD AI. Photograph one leftover, see its approximate size, and find the order, buyer or workshop that can use it. It covers wood only.

It is a web app designed for a phone screen, not an app from a store. On a laptop it appears inside a phone frame. On a phone it fills the screen. It is separate from the web version and uses its own port and database, so both can run together.

## Run it

You need **Python 3.11 or newer**. Node.js is only needed to change the interface, because the built interface is included. After the first installation, everything runs without internet.

### Windows, one step

Unzip the folder, open it and double-click **`start.bat`**. The browser opens at <http://127.0.0.1:8010>.

### On a real phone

Double-click **`start-on-phone.bat`** and open the address it shows on a phone on the same Wi-Fi. The app has no login, so use a network you trust.

Phone browsers allow live camera measuring only over HTTPS or on the computer itself. Over Wi-Fi, the app opens the normal phone camera instead and shows the measurements right after the photo.

### Windows, by hand (PowerShell)

```powershell
cd faid-ai-mobile\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8010
```

### macOS or Linux

```bash
./start.sh          # ./start.sh phone also accepts phones on the same Wi-Fi
```

The API documentation is at <http://127.0.0.1:8010/docs>.

### Work on the interface

Keep the backend running, then open a second terminal. Node.js 20.19+ or 22.12+ is required.

```powershell
cd faid-ai-mobile\frontend
npm install
npm run dev      # http://localhost:5174, with live reload
npm run build    # updates the version served on port 8010
```

### Demo data and tests

```powershell
cd faid-ai-mobile\backend
.\.venv\Scripts\python.exe seed.py --reset          # erase everything and reload the demo data
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest
```

The database is created and filled at the first start. **Settings > Restore the demo data** does the same as `seed.py --reset`.

## Demo in two minutes

1. **Start Recovering Value**, then **Sample photos** > "Board with A4 sheet". You can also use the camera.
2. The board is outlined with its size, about 65 × 45 cm. Say that it is an estimate and that every value can be edited.
3. Tap **MDF**, **Good** and **18**, then **Find its best use**.
4. The app advises reuse, because the board fits an order in the workshop. Open **Why this choice** for the points.
5. **Use it for this order**, then confirm. The offcut goes back into stock.
6. **Impact**: the figures have changed. "Mine" hides the demo data.

Restore the demo data in Settings (the round initial on Home) before each presentation.

## How the size is measured

A single photo has no scale, so the app needs one known distance:

- **A4 sheet in the photo (better).** The app finds the 29.7 × 21 cm sheet, corrects the tilt, and scales the wood from it. The sheet must lie flat next to the wood.
- **Phone height (no sheet).** The app assumes the phone is 1.0 m above the wood and looks straight down. Move the slider to the real height. The lens angle comes from the photo when it is recorded there, otherwise a typical 26 mm phone lens is assumed. A laptop webcam has another lens, so its sizes will be less reliable.

On the four rendered samples, the sizes shown are 2 to 9% above the real ones. **Real photos have not been tested** and will vary more. Thickness cannot be seen from above, so the user picks it. The app warns to measure the wood before cutting.

Only the main piece in each photo is measured.

## What is AI here, and what is not

| Part | What runs | Kind |
|---|---|---|
| Finding the piece | **FastSAM-s**, a pretrained YOLOv8-seg network, run on the CPU by OpenCV DNN | Neural model |
| Backup detector | OpenCV: background colour, Otsu threshold, contours | Image processing |
| Material and condition hints | Grain direction (structure tensor), contrast, outline shape | Written rules |
| Size | A4 sheet or phone height, applied to the outline | Geometry, estimate |
| Matching | Hard limits, then a weighted score out of 100 | Written rules |
| Recommendation | Points for and against four actions | Written rules |
| Analytics | SQL sums | Arithmetic |

- **FastSAM does not recognise wood or its type.** It outlines any object. The percentage on a piece is the network's score for "this is an object". Filters on size, shape and colour then keep the likely wood pieces.
- **No trained classifier for MDF, plywood, solid wood and particleboard is included.** A short search found no ready-to-use one, so the material is a hint that the user confirms.
- **No accuracy figure is given, because none was measured.** The thresholds were set on the rendered sample images. Test real workshop photos before you rely on the hints.
- **Sizes are geometry, not AI.** They come from an A4 sheet or a stated phone height, and are marked as estimates.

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

All the endpoints in the brief exist. The main additions are requirements, recovery records, live measuring, settings and dashboard.

### Add a trained wood model later

1. Create a class with `available()` and `detect()` that follows `app/services/vision/base.py`. Return `material` and `material_confidence` for each piece.
2. Put it first in `DETECTORS` in `vision_service.py`.
3. Use those two fields in place of `material_hint`, and label them as model output in the interface.

Confirmed scans are stored with their images, so they can become training data if users agree.

## Known limits

- Stacks and overlapping pieces are measured badly. Photograph one flat piece.
- Hints are weak on painted, coated or dirty wood.
- There is one demo user and no login. Run it on your own computer, not on a public server.
- "I'm interested" is saved in the app. No email or SMS is sent.
- Cutting plans use a simple grid and ignore grain direction.
- SQLite suits one workshop, not many users at once.

## Later

A detector trained on local wood photos, cutting optimisation, links with recyclers, road distances, user accounts, and other materials such as plastic or metal.

## Licence note

The FastSAM-s weights come from the Ultralytics release files. Ultralytics publishes its code and models under AGPL-3.0, with a paid licence as the alternative. That suits a hackathon demo, but check it before you sell the product. The OpenCV baseline works without the model.
