"""Database tables.

Quantities on an inventory item:
  quantity            pieces still available
  quantity_recovered  pieces that already left the stock through a recovery record
So "recorded" waste is always quantity + quantity_recovered. Offcuts that are put
back after a partial reuse have a parent_id and are not counted as new waste.
"""
from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def now() -> datetime:
    return datetime.now().replace(microsecond=0)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    workshop: Mapped[str] = mapped_column(String(120))
    activity: Mapped[str] = mapped_column(String(120), default="Carpentry workshop")
    city: Mapped[str] = mapped_column(String(60))
    email: Mapped[str] = mapped_column(String(120), default="")
    phone: Mapped[str] = mapped_column(String(40), default="")
    transport_dzd_per_km: Mapped[float] = mapped_column(Float, default=25)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)


class WoodMaterial(Base):
    """Reference catalogue. Prices are editable assumptions, not market data."""
    __tablename__ = "wood_materials"
    code: Mapped[str] = mapped_column(String(24), primary_key=True)
    name: Mapped[str] = mapped_column(String(60))
    description: Mapped[str] = mapped_column(Text)
    density_kg_m3: Mapped[float] = mapped_column(Float)
    price_dzd_m2_18mm: Mapped[float] = mapped_column(Float)
    carbon_kgco2e_per_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    recycling_note: Mapped[str] = mapped_column(Text, default="")


class Scan(Base):
    __tablename__ = "scans"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    image_url: Mapped[str] = mapped_column(String(255))
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    engine: Mapped[str] = mapped_column(String(40))
    engine_kind: Mapped[str] = mapped_column(String(20))
    duration_ms: Mapped[int] = mapped_column(Integer)
    quality: Mapped[dict] = mapped_column(JSON, default=dict)
    suggestion: Mapped[dict] = mapped_column(JSON, default=dict)
    pipeline: Mapped[list] = mapped_column(JSON, default=list)
    measurement: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    detections: Mapped[list["ScanDetection"]] = relationship(
        back_populates="scan", cascade="all, delete-orphan", order_by="ScanDetection.index")


class ScanDetection(Base):
    __tablename__ = "scan_detections"
    id: Mapped[int] = mapped_column(primary_key=True)
    scan_id: Mapped[int] = mapped_column(ForeignKey("scans.id", ondelete="CASCADE"))
    index: Mapped[int] = mapped_column(Integer)
    bbox: Mapped[list] = mapped_column(JSON)
    polygon: Mapped[list] = mapped_column(JSON)
    side_px: Mapped[list] = mapped_column(JSON)
    # Only set when a real model returned it. It scores "this is an object", not the material.
    object_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    material_hint: Mapped[dict] = mapped_column(JSON, default=dict)
    condition_hint: Mapped[dict] = mapped_column(JSON, default=dict)
    features: Mapped[dict] = mapped_column(JSON, default=dict)
    scan: Mapped[Scan] = relationship(back_populates="detections")


class InventoryItem(Base):
    __tablename__ = "inventory"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    material_code: Mapped[str] = mapped_column(ForeignKey("wood_materials.code"))
    scan_id: Mapped[int | None] = mapped_column(ForeignKey("scans.id", ondelete="SET NULL"), nullable=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("inventory.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(120))
    length_cm: Mapped[float] = mapped_column(Float)
    width_cm: Mapped[float] = mapped_column(Float)
    thickness_mm: Mapped[float] = mapped_column(Float)
    quantity: Mapped[int] = mapped_column(Integer)
    quantity_recovered: Mapped[int] = mapped_column(Integer, default=0)
    condition: Mapped[str] = mapped_column(String(20))
    surface: Mapped[str] = mapped_column(String(20), default="raw")
    location: Mapped[str] = mapped_column(String(60))
    notes: Mapped[str] = mapped_column(Text, default="")
    image_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    # Provenance: how the material and dimensions were established.
    material_source: Mapped[str] = mapped_column(String(30), default="user_entered")
    dimensions_source: Mapped[str] = mapped_column(String(30), default="user_entered")
    # Stored so analytics can be plain SQL sums. Recomputed on every write.
    area_m2: Mapped[float] = mapped_column(Float, default=0)
    mass_kg: Mapped[float] = mapped_column(Float, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    material: Mapped[WoodMaterial] = relationship()
    owner: Mapped[User] = relationship()
    listings: Mapped[list["MarketplaceListing"]] = relationship(back_populates="item")
    records: Mapped[list["RecoveryRecord"]] = relationship(back_populates="item", order_by="RecoveryRecord.created_at.desc()")


class MaterialRequirement(Base):
    """A piece somebody needs: an own production order or another workshop's request."""
    __tablename__ = "material_requirements"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    material_code: Mapped[str] = mapped_column(ForeignKey("wood_materials.code"))
    title: Mapped[str] = mapped_column(String(120))
    purpose: Mapped[str] = mapped_column(Text, default="")
    length_cm: Mapped[float] = mapped_column(Float)
    width_cm: Mapped[float] = mapped_column(Float)
    thickness_mm: Mapped[float] = mapped_column(Float)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    quantity_fulfilled: Mapped[int] = mapped_column(Integer, default=0)
    min_condition: Mapped[str] = mapped_column(String(20), default="worn")
    kind: Mapped[str] = mapped_column(String(20))  # internal | buy | exchange
    max_price_dzd: Mapped[int | None] = mapped_column(Integer, nullable=True)  # per piece
    exchange_offer: Mapped[str] = mapped_column(String(160), default="")
    city: Mapped[str] = mapped_column(String(60))
    needed_by: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="open")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    owner: Mapped[User] = relationship()
    material: Mapped[WoodMaterial] = relationship()


class MatchOpportunity(Base):
    __tablename__ = "matching_opportunities"
    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("inventory.id", ondelete="CASCADE"))
    requirement_id: Mapped[int] = mapped_column(ForeignKey("material_requirements.id", ondelete="CASCADE"))
    score: Mapped[int] = mapped_column(Integer)
    details: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20), default="suggested")  # suggested | accepted | dismissed
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    item: Mapped[InventoryItem] = relationship()
    requirement: Mapped[MaterialRequirement] = relationship()


class RecoveryRecommendation(Base):
    __tablename__ = "recovery_recommendations"
    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("inventory.id", ondelete="CASCADE"), unique=True)
    action: Mapped[str] = mapped_column(String(20))
    details: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)


class MarketplaceListing(Base):
    __tablename__ = "marketplace_listings"
    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    item_id: Mapped[int | None] = mapped_column(ForeignKey("inventory.id", ondelete="SET NULL"), nullable=True)
    material_code: Mapped[str] = mapped_column(ForeignKey("wood_materials.code"))
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text, default="")
    length_cm: Mapped[float] = mapped_column(Float)
    width_cm: Mapped[float] = mapped_column(Float)
    thickness_mm: Mapped[float] = mapped_column(Float)
    quantity: Mapped[int] = mapped_column(Integer)
    condition: Mapped[str] = mapped_column(String(20))
    surface: Mapped[str] = mapped_column(String(20), default="raw")
    price_dzd: Mapped[int] = mapped_column(Integer, default=0)  # per piece, 0 = free
    city: Mapped[str] = mapped_column(String(60))
    image_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | closed
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    owner: Mapped[User] = relationship()
    material: Mapped[WoodMaterial] = relationship()
    item: Mapped[InventoryItem | None] = relationship(back_populates="listings")
    interests: Mapped[list["ListingInterest"]] = relationship(
        back_populates="listing", cascade="all, delete-orphan", order_by="ListingInterest.created_at.desc()")


class ListingInterest(Base):
    __tablename__ = "listing_interests"
    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("marketplace_listings.id", ondelete="CASCADE"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    message: Mapped[str] = mapped_column(Text, default="")
    contact: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    listing: Mapped[MarketplaceListing] = relationship(back_populates="interests")
    user: Mapped[User] = relationship()


class RecoveryRecord(Base):
    """One completed recovery. This is the only source for the recovery statistics."""
    __tablename__ = "recovery_records"
    id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("inventory.id"))
    requirement_id: Mapped[int | None] = mapped_column(ForeignKey("material_requirements.id", ondelete="SET NULL"), nullable=True)
    action: Mapped[str] = mapped_column(String(20))  # reuse | sell | exchange | recycle
    material_code: Mapped[str] = mapped_column(ForeignKey("wood_materials.code"))
    pieces: Mapped[int] = mapped_column(Integer)
    area_m2: Mapped[float] = mapped_column(Float)
    mass_kg: Mapped[float] = mapped_column(Float)
    value_dzd: Mapped[int] = mapped_column(Integer, default=0)
    value_basis: Mapped[str] = mapped_column(String(20), default="estimated")  # estimated | declared
    partner: Mapped[str] = mapped_column(String(120), default="")
    note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=now)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    item: Mapped[InventoryItem] = relationship(back_populates="records")
