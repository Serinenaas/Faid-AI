"""Request and response contracts."""
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

from app.catalog import CATALOG, FINISHES
from app.utils.geo import WILAYAS

Condition = Literal["good", "worn", "damaged", "uncertain"]
Action = Literal["reuse", "sell", "exchange", "recycle"]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]
Length = Annotated[float, Field(gt=0, le=700, description="centimetres")]
Gauge = Annotated[float, Field(gt=0, le=2000, description="Thickness in mm, or g/m² for fabric")]
Count = Annotated[int, Field(ge=1, le=10_000)]
Price = Annotated[int, Field(ge=0, le=100_000_000)]


def _city(v: str) -> str:
    if v not in WILAYAS:
        raise ValueError("Choose a wilaya from the list.")
    return v


def _local_url(v: str | None) -> str | None:
    if v and (not v.startswith(("/uploads/", "/samples/")) or ".." in v):
        raise ValueError("Images must be uploaded first.")
    return v


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Dimensions(BaseModel):
    length_cm: Length
    width_cm: Length
    gauge: Gauge
    material_code: str

    @field_validator("material_code")
    @classmethod
    def known_material(cls, v: str) -> str:
        if v not in CATALOG:
            raise ValueError("Choose a material from the list.")
        return v

    @model_validator(mode="after")
    def order_sides(self):
        if CATALOG[self.material_code].unit == "mm" and self.gauge > 400:
            raise ValueError("The thickness must be 400 mm or less.")
        if hasattr(self, "surface"):
            allowed = CATALOG[self.material_code].finishes
            self.surface = self.surface or allowed[0]
            if self.surface not in allowed:
                raise ValueError(f"{CATALOG[self.material_code].name} cannot have the finish “{FINISHES.get(self.surface, self.surface)}”.")
        # Length is always the longer side.
        if self.width_cm > self.length_cm:
            self.length_cm, self.width_cm = self.width_cm, self.length_cm
        return self


class UserOut(Out):
    id: int
    name: str
    workshop: str
    activity: str
    city: str
    is_demo: bool


class ProfileOut(UserOut):
    email: str
    phone: str
    transport_dzd_per_km: float


class ProfileIn(BaseModel):
    name: Title
    workshop: Title
    activity: Title
    city: str
    email: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    phone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)] = ""
    transport_dzd_per_km: float = Field(ge=0, le=10_000)
    _c = field_validator("city")(_city)


class MaterialOut(Out):
    code: str
    name: str
    density_kg_m3: float | None
    price_dzd_m2: float
    carbon_kgco2e_per_kg: float | None


class MaterialIn(BaseModel):
    density_kg_m3: float | None = Field(default=None, ge=100, le=20_000)
    price_dzd_m2: float = Field(ge=0, le=1_000_000)


# --- inventory ---
class ItemIn(Dimensions):
    title: Title
    quantity: Count
    condition: Condition
    surface: str = ""
    location: str
    notes: Text = ""
    image_url: str | None = None
    scan_id: int | None = None
    material_source: Literal["user_entered", "user_confirmed_ai", "user_corrected_ai"] = "user_entered"
    fill: float = Field(default=1, gt=0.2, le=1)
    dimensions_source: Literal["user_entered", "a4_sheet", "phone_height"] = "user_entered"
    _c = field_validator("location")(_city)
    _u = field_validator("image_url")(_local_url)


class ItemUpdate(ItemIn):
    quantity: int = Field(ge=0, le=10_000)


class ItemOut(Out):
    id: int
    title: str
    material_code: str
    material: MaterialOut
    length_cm: float
    width_cm: float
    gauge: float
    quantity: int
    quantity_recovered: int
    condition: str
    surface: str
    location: str
    notes: str
    image_url: str | None
    scan_id: int | None
    parent_id: int | None
    material_source: str
    dimensions_source: str
    fill: float
    area_m2: float
    mass_kg: float
    created_at: datetime
    is_demo: bool
    status: str = ""
    usability: dict = {}
    estimated_unit_value_dzd: int = 0
    best_match_score: int | None = None
    recommended_action: str | None = None


# --- scanner ---
class DetectionOut(Out):
    index: int
    bbox: list
    polygon: list
    object_confidence: float | None


class ScanOut(Out):
    id: int
    image_url: str
    width: int
    height: int
    engine: str
    engine_kind: str
    duration_ms: int
    quality: dict
    suggestion: dict
    pipeline: list
    measurement: dict
    created_at: datetime
    is_demo: bool
    detections: list[DetectionOut]


# --- requirements and matching ---
class RequirementIn(Dimensions):
    title: Title
    purpose: Text = ""
    quantity: Count = 1
    min_condition: Literal["good", "worn", "uncertain"] = "worn"
    needed_by: datetime | None = None


class RequirementOut(Out):
    id: int
    title: str
    purpose: str
    material_code: str
    length_cm: float
    width_cm: float
    gauge: float
    quantity: int
    quantity_fulfilled: int
    min_condition: str
    kind: str
    max_price_dzd: int | None
    exchange_offer: str
    city: str
    needed_by: datetime | None
    status: str
    is_demo: bool
    owner: UserOut


class MatchOut(Out):
    id: int
    score: int
    status: str
    details: dict
    item: ItemOut
    requirement: RequirementOut


class MatchRequest(BaseModel):
    item_id: int


class AcceptIn(BaseModel):
    keep_offcut: bool = True
    value_dzd: Price | None = None


# --- marketplace ---
class ListingIn(Dimensions):
    title: Title
    description: Text = ""
    quantity: Count
    condition: Condition
    surface: str = ""
    price_dzd: Price
    city: str
    image_url: str | None = None
    item_id: int | None = None
    _c = field_validator("city")(_city)
    _u = field_validator("image_url")(_local_url)


class InterestIn(BaseModel):
    message: Text = ""
    contact: Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=120)]


class InterestOut(Out):
    id: int
    message: str
    contact: str
    created_at: datetime
    is_demo: bool
    user: UserOut


class ListingOut(Out):
    id: int
    title: str
    description: str
    material_code: str
    material: MaterialOut
    length_cm: float
    width_cm: float
    gauge: float
    quantity: int
    condition: str
    surface: str
    price_dzd: int
    city: str
    image_url: str | None
    status: str
    item_id: int | None
    created_at: datetime
    is_demo: bool
    owner: UserOut
    is_mine: bool = False
    distance_km: float | None = None
    interest_count: int = 0
    interested: bool = False


class ListingDetail(ListingOut):
    interests: list[InterestOut] = []
    fits: list[dict] = []


class CompleteIn(BaseModel):
    pieces: Count
    action: Literal["sell", "exchange"] = "sell"
    value_dzd: Price
    partner: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""


# --- recovery ---
class RecommendIn(BaseModel):
    item_id: int


class RecordIn(BaseModel):
    item_id: int
    action: Action
    pieces: Count
    value_dzd: Price | None = None
    partner: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    note: Text = ""


class RecordOut(Out):
    id: int
    item_id: int
    action: str
    material_code: str
    pieces: int
    area_m2: float
    mass_kg: float
    value_dzd: int
    value_basis: str
    partner: str
    note: str
    created_at: datetime
    is_demo: bool
