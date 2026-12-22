import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Action, CatalogMaterial, Condition, Dims, MaterialCode, Surface } from "@/types";

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
export const dzd = (v: number) => `${nf.format(v).replace(/[\u202f\u00a0]/g, "\u00a0")}\u00a0DZD`;
export const num = (v: number) => n1.format(v).replace(/,/g, "\u00a0");
export const kg = (v: number) => `${num(v >= 100 ? Math.round(v) : v)}\u00a0kg`;
export const m2 = (v: number) => `${num(v)}\u00a0m²`;
export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const size = (d: Pick<Dims, "length_cm" | "width_cm">) => `${num(d.length_cm)} × ${num(d.width_cm)} cm`;
export const fullSize = (d: Dims & { material_code: MaterialCode }) => { const u = MATERIALS[d.material_code].unit; return `${size(d)}${u === "mm" ? " ×" : ","} ${num(d.gauge)} ${u}`; };
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const date = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const month = (s: string) => new Date(`${s}-15T00:00`).toLocaleDateString("en-GB", { month: "short" });
export function ago(s: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(s).getTime()) / 60000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.round(min / 60)} h ago`;
  return `${plural(Math.round(min / 1440), "day")} ago`;
}

/** Filled once at start-up from the API, before any screen is drawn. */
export const MATERIALS: Record<MaterialCode, CatalogMaterial> = {};
export const FAMILIES: Record<string, string> = {};
export const FINISHES: Record<Surface, string> = {};
export const materialsOf = (family: string) => Object.values(MATERIALS).filter((m) => m.family === family);
/** "Thickness, mm", or "Weight, g/m²" for fabric. */
export const gaugeName = (code: MaterialCode) => (MATERIALS[code]?.unit === "g/m²" ? "Weight" : "Thickness");

export const CONDITIONS: Record<Condition, string> = { good: "Good", worn: "Worn", damaged: "Damaged", uncertain: "Uncertain" };
export const ACTIONS: Record<Action, { name: string; done: string; color: string }> = {
  reuse: { name: "Reuse", done: "Reused", color: "var(--color-reuse)" },
  sell: { name: "Sell", done: "Sold", color: "var(--color-sell)" },
  exchange: { name: "Exchange", done: "Exchanged", color: "var(--color-exchange)" },
  recycle: { name: "Recycle", done: "Recycled", color: "var(--color-recycle)" },
};
export const ACTION_KEYS = Object.keys(ACTIONS) as Action[];
