"""FAÏD AI backend. Run with: uvicorn app.main:app --reload"""
import mimetypes
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api import analytics, inventory, marketplace, matching, recovery, scanner, settings
from app.config import FRONTEND_DIST, SAMPLE_DIR, UPLOAD_DIR

# Windows can map .js to text/plain in the registry, and browsers then refuse the modules.
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("text/css", ".css")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    from seed import seed
    seed()  # creates the tables, and loads demo data only when the database is empty
    yield


app = FastAPI(title="FAÏD AI Materials", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5175", "http://127.0.0.1:5175"],
                   allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(RequestValidationError)
async def readable_validation_error(_request: Request, exc: RequestValidationError):
    """Return one clear sentence for the UI, plus the field list."""
    fields = [{"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"].removeprefix("Value error, ")} for e in exc.errors()]
    first = fields[0] if fields else {"field": "", "message": "Invalid data."}
    name = first["field"].replace("_", " ").capitalize()
    return JSONResponse(status_code=422, content={"detail": f"{name}: {first['message']}" if name else first["message"], "fields": fields})


for module in (scanner, inventory, matching, marketplace, recovery, analytics, settings):
    app.include_router(module.router)


@app.get("/api/health", tags=["system"])
def health():
    return {"status": "ok"}


app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
app.mount("/samples", StaticFiles(directory=SAMPLE_DIR), name="samples")

if (FRONTEND_DIST / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        """Serve the built interface. Unknown paths fall back to the React router."""
        if path.startswith(("api/", "uploads/", "samples/", "assets/")):
            raise HTTPException(404, "Not found")
        file = (FRONTEND_DIST / path).resolve()
        if path and file.is_file() and file.is_relative_to(FRONTEND_DIST.resolve()):
            return FileResponse(file)
        return FileResponse(FRONTEND_DIST / "index.html", headers={"Cache-Control": "no-cache"})
