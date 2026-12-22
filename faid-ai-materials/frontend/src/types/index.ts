export type MaterialCode = string; // the list comes from the API (backend/app/catalog.py)
export type Condition = "good" | "worn" | "damaged" | "uncertain";
export type Surface = string;
export type Action = "reuse" | "sell" | "exchange" | "recycle";

export interface Material {
  code: MaterialCode; name: string; density_kg_m3: number | null;
  price_dzd_m2: number; carbon_kgco2e_per_kg: number | null;
}
/** A material with its own rules: how it is measured, sold and cut. */
export interface CatalogMaterial extends Material {
  family: string; swatch: string; unit: "mm" | "g/m²"; gauges: number[]; ref_gauge: number; price_by_gauge: boolean; finishes: Surface[]; warning: string;
}
export interface Meta { cities: string[]; conditions: Condition[]; finishes: Record<Surface, string>; families: Record<string, string>; materials: CatalogMaterial[] }
export interface User { id: number; name: string; workshop: string; activity: string; city: string; is_demo: boolean }
export interface Profile extends User { email: string; phone: string; transport_dzd_per_km: number }

export interface Dims { length_cm: number; width_cm: number; gauge: number }
export interface Item extends Dims {
  id: number; title: string; material_code: MaterialCode; material: Material; quantity: number; quantity_recovered: number;
  condition: Condition; surface: Surface; location: string; notes: string; image_url: string | null; scan_id: number | null;
  parent_id: number | null; material_source: string; dimensions_source: string; fill: number; area_m2: number; mass_kg: number;
  created_at: string; is_demo: boolean; status: "available" | "listed" | "recovered";
  usability: { grade: string; label: string; reason: string }; estimated_unit_value_dzd: number;
  best_match_score: number | null; recommended_action: Action | null;
}

export interface Detection {
  index: number; bbox: number[]; polygon: number[][]; object_confidence: number | null;
}
/** Scores of the material model, best first. A suggestion, never a decision. */
export interface Suggestion { candidates: { family: string; score: number }[]; confident: boolean }
export interface Measurement {
  corners: number[][]; fill: number; long_px: number; short_px: number; height_factor: number; default_height_cm: number;
  lens_mm: number; lens_source: "exif" | "assumed"; a4: { length_cm: number; width_cm: number; corners: number[][] } | null;
}
export interface Live { width: number; height: number; polygon: number[][] | null; measurement: Measurement | null; suggestion: Suggestion; duration_ms: number }
export interface Scan {
  id: number; image_url: string; width: number; height: number; engine: string; engine_kind: "neural" | "classical";
  duration_ms: number; quality: { ok: boolean; issues: string[]; summary: string };
  suggestion: Suggestion;
  pipeline: { step: string; kind: "model" | "rule"; detail: string }[]; created_at: string; is_demo: boolean; detections: Detection[]; measurement: Partial<Measurement>;
}

export interface Requirement extends Dims {
  id: number; title: string; purpose: string; material_code: MaterialCode; quantity: number; quantity_fulfilled: number;
  min_condition: Condition; kind: "internal" | "buy" | "exchange"; max_price_dzd: number | null; exchange_offer: string;
  city: string; needed_by: string | null; status: string; is_demo: boolean; owner: User;
}
export interface CutPlan {
  board: [number, number]; parts: { x: number; y: number; l: number; w: number }[]; per_board: number; kerf: number;
  offcut: [number, number] | null; offcut_side: "end" | "side" | null; yield: number;
}
export interface MatchDetails {
  score: number; breakdown: { key: string; points: number; max: number; ratio: number; reason: string }[];
  distance_km: number | null; cut_plan: CutPlan; pieces_covered: number; boards_used: number;
  benefit_dzd: number; benefit_label: string; action: Action | "source"; headline: string;
}
export interface Match { id: number; score: number; status: string; details: MatchDetails; item: Item; requirement: Requirement }
export interface Sourcing { requirement: Requirement; listing: Listing; details: MatchDetails }

export interface Interest { id: number; message: string; contact: string; created_at: string; is_demo: boolean; user: User }
export interface Listing extends Dims {
  id: number; title: string; description: string; material_code: MaterialCode; material: Material; quantity: number;
  condition: Condition; surface: Surface; price_dzd: number; city: string; image_url: string | null; status: string;
  item_id: number | null; created_at: string; is_demo: boolean; owner: User; is_mine: boolean; distance_km: number | null;
  interest_count: number; interested: boolean;
}
export interface ListingDetail extends Listing { interests: Interest[]; fits: { requirement: Requirement; details: MatchDetails }[] }

export interface Recommendation {
  action: Action; title: string; explanation: string; estimated_value_dzd: number; listing_price_dzd: number; mass_kg: number;
  scores: { action: Action; score: number; factors: { points: number; text: string }[] }[];
  usability: { grade: string; label: string; reason: string }; requirement_id: number | null;
}
export interface RecoveryRecord {
  id: number; item_id: number; action: Action; material_code: MaterialCode; pieces: number; area_m2: number; mass_kg: number;
  value_dzd: number; value_basis: "estimated" | "declared"; partner: string; note: string; created_at: string; is_demo: boolean;
}
export type MonthRow = { month: string; recorded: number; value_dzd: number } & Record<Action, number>;
export interface Overview {
  recorded: { mass_kg: number; area_m2: number; pieces: number };
  in_stock: { mass_kg: number; area_m2: number; pieces: number; items: number };
  recovered: { mass_kg: number; area_m2: number }; cutting_loss_kg: number;
  actions: { action: Action; mass_kg: number; area_m2: number; pieces: number; value_dzd: number; records: number }[];
  recovery_rate: number | null; value_dzd: number; value_declared_dzd: number; value_estimated_dzd: number;
  monthly: MonthRow[]; by_material: { code: MaterialCode; name: string; recorded_kg: number; recovered_kg: number }[];
  records: { demo: number; own: number };
}
export interface Impact {
  calculated: { kept_in_use_kg: number; kept_in_use_m2: number; recycled_kg: number };
  estimate: { co2e_upper_bound_kg: number; mass_without_factor_kg: number };
  lines: { material: string; mass_kg: number; area_m2: number; density_kg_m3: number | null; factor: number | null; co2e_kg: number | null }[];
  method: string[]; source: { name: string; url: string };
}
export interface Dashboard {
  user: Profile; stats: Overview; scans: Scan[]; opportunities: Match[]; recommendations: (Recommendation & { item: Item })[];
  interests: (Interest & { listing_id: number; listing_title: string })[]; new_listings: Listing[];
}
