# FAÏD AI Materials: give workshop waste a second life

Photograph one leftover of **wood, aluminium, acrylic, leather, fabric or glass**. The app suggests its material, estimates its size, and finds the order, buyer or workshop that can use it.

This is a phone-sized web app for a demo, not an app from a store. On a laptop it appears inside a phone frame. It uses its own port and database, so it can run next to the two wood-only versions.

## Run it

You need **Python 3.11 or newer**. Node.js is only needed to change the interface, because the built interface is included. After the first installation, everything runs without internet.

### Windows, one step

Unzip the folder, open it and double-click **`start.bat`**. The browser opens at <http://127.0.0.1:8020>.

### On a real phone

Double-click **`start-on-phone.bat`** and open the address it shows on a phone on the same Wi-Fi. The app has no login, so use a network you trust.

Phone browsers allow live camera measuring only over HTTPS or on the computer itself. Over Wi-Fi, the app opens the normal phone camera instead and shows the measurements right after the photo.

### Windows, by hand (PowerShell)

```powershell
cd faid-ai-materials\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8020
```

### macOS or Linux

```bash
./start.sh          # ./start.sh phone also accepts phones on the same Wi-Fi
```

The API documentation is at <http://127.0.0.1:8020/docs>.

### Work on the interface

Keep the backend running, then open a second terminal. Node.js 20.19+ or 22.12+ is required.

```powershell
cd faid-ai-materials\frontend
npm install
npm run dev      # http://localhost:5175, with live reload
npm run build    # updates the version served on port 8020
```

### Demo data and tests

```powershell
cd faid-ai-materials\backend
.\.venv\Scripts\python.exe seed.py --reset          # erase everything and reload the demo data
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest
```

The database is created and filled at the first start. **Settings > Restore the demo data** does the same as `seed.py --reset`.

## Demo in two minutes

1. **Start Recovering Value**, then **Sample photos** > "Leather hide".
2. The piece is outlined with its size, and the AI suggests leather. Say that it is a suggestion and that the user confirms.
3. Tap **Leather**, **Good** and **1.5**, then **Find its best use**. The app proposes a swap with a leather workshop.
4. Scan "Glass pane". The AI gets this one wrong, which shows why the user confirms. Choose **Glass**, **Good**, **6**.
5. The glass fits an order for cabinet doors. **Use it for this order**, and note the safety warning.
6. **Impact**: the figures have changed.

Restore the demo data in Settings (the round initial on Home) before each presentation.

## The AI, kept simple

| Step | What runs | Kind |
|---|---|---|
| Find the piece | **FastSAM-s**, pretrained, on the processor through OpenCV | Neural model |
| Suggest the material | **CLIP ViT-B/32**, pretrained, plus one small linear layer trained for this project | Neural model |
| Size | A4 sheet or phone height | Geometry, estimate |
| Matching and advice | Weighted score and points | Written rules |

**How good is the material suggestion?** The linear layer was trained on about 6 000 real photos in six classes from MINC-2500 (wood, metal, plastic, leather, fabric, glass). In 5-fold tests on photos it had not seen:

- the first answer was right for **73%**,
- the right answer was among the first two for **90%**,
- when the score was 0.6 or more (59% of the photos), the first answer was right for **88%**.

Below 0.6 the app says that it is not sure and shows two guesses. Be careful with these figures:

- MINC shows metal and plastic in general, not aluminium and acrylic only. The model cannot tell aluminium from steel, or acrylic from another plastic.
- The photos show rooms and objects, not workshop offcuts. **No real workshop photo has been tested**, so results there may be lower.
- Clear glass is hard, because the camera sees the floor through it.
- The kind of wood (MDF, plywood and so on) is not predicted. The user chooses it.

If the material model cannot be loaded, the app still works and the user chooses the material.

## How the size is measured

A single photo has no scale, so the app needs one known distance:

- **A4 sheet in the photo (better).** The app finds the 29.7 × 21 cm sheet, corrects the tilt, and scales the piece from it. The sheet must lie flat next to the piece.
- **Phone height (no sheet).** The app assumes the phone is 1.0 m above the piece and looks straight down. Move the slider to the real height. The lens angle comes from the photo when it is recorded there, otherwise a typical 26 mm phone lens is assumed. A laptop webcam has another lens, so its sizes will be less reliable.

On eight rendered samples of known size, the sizes shown are 1 to 10% above the real ones. **Real photos have not been tested** and will vary more. Thickness cannot be seen from above, so the user picks it. The app warns to measure the piece before cutting.

Only the main piece in each photo is measured.

## Rules for each material

All of them are in one file, `backend/app/catalog.py`. **To add a material, add one entry there and restore the demo data.** The interface needs no change. A new material family can be chosen by hand, but the AI will not suggest it until the linear layer is trained again.

| | Described by | Cut loss | Special rule |
|---|---|---|---|
| Wood (6 kinds) | mm | 4 mm | Some kinds can replace others |
| Aluminium | mm | 4 mm | Scrap has a value |
| Acrylic | mm | 3 mm | Can sometimes replace glass |
| Leather | mm | none | Irregular outline: only the real area counts, and fewer parts are planned |
| Fabric | g/m² | none | Mass comes from the weight per m² |
| Glass | mm | none | Tempered glass is never cut. A damaged pane is recycled |

- **Matching** rejects a piece that is too small, damaged, of the wrong material, or too different in thickness. It then scores material 30, dimensions 25, thickness 15, condition 10, location 10, availability 5 and price 5. Matches appear from 65.
- **Prices, resale shares and the aluminium scrap price are starting assumptions, not market data.** Edit the prices in Settings before you quote an amount.
- **CO₂e is a ceiling, not a verified reduction.** Factors in kgCO₂e/kg, from the ICE Database v3 (Circular Ecology, 2019): [aluminium 6.669](https://www.climatiq.io/data/emission-factor/b0635d03-98bb-4ff4-8955-ff515d754cc7) (European mix), [glass 1.437](https://www.climatiq.io/data/emission-factor/9ab3d163-4759-480a-b181-0aa84d994fc1), MDF 0.857, plywood 0.682, particleboard 0.664, solid wood 0.263. No verified factor was found for acrylic, leather and fabric, so they are left out of the CO₂e figure.

## Structure

```
backend/app/catalog.py              all materials and their rules
backend/app/api/                    REST routes
backend/app/services/               matching, advice, value, statistics
backend/app/services/vision/        outline, size, material suggestion
backend/ai_models/                  the two models and the linear layer
backend/seed.py  backend/tests/     demo data and tests
frontend/src/                       React interface
sample_data/images/                 rendered sample photos
```

## Known limits

- One demo user and no login. Do not put it on a public server.
- Photograph one flat piece. Stacks and folded fabric are measured badly.
- Cutting plans ignore grain, fabric pattern and stretch.
- Messages stay in the app. There is no payment.

## Licences

FastSAM-s comes from Ultralytics (AGPL-3.0, or a paid licence). CLIP is under the MIT licence, and OpenAI advises testing it for each use before real deployment. Check the terms of the MINC images, used here only to train the linear layer, before any commercial use.
