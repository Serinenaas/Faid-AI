import { useState } from "react";
import { toast } from "sonner";
import { FormError, parse } from "@/components/forms";
import { Loading, PageHeader } from "@/components/states";
import { Basis, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Card, Field, Input } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { useApi } from "@/hooks/useApi";
import { useMeta } from "@/hooks/useMeta";
import { api } from "@/services/api";
import type { CatalogMaterial, Profile } from "@/types";

export default function Settings() {
  const { meta, profile, reload } = useMeta();
  const status = useApi<{ engine: string; kind: string; neural_available: boolean; material_model: string | null }>("/scanner/status");
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);
  async function doReset() {
    setBusy(true);
    try { await api.post("/settings/reset-demo"); toast.success("Demo data restored"); reload(); setReset(false); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <>
      <PageHeader title="Settings" />
      {!profile || !meta ? <Loading /> : (
        <div className="grid items-start gap-6 xl:grid-cols-[1fr_1.25fr]">
          <div className="grid gap-6">
            <ProfileForm key={JSON.stringify(profile)} profile={profile} cities={meta.cities} onSaved={reload} />
            <Card className="p-6 sm:p-7"><h2 className="text-[26px]">Scanner engine</h2>
              {status.data && <p className="mt-2 text-soft"><b className="text-ink">{status.data.engine}</b> finds the piece. {status.data.neural_available ? "It is a pretrained network that outlines any object. " : "The neural model could not be loaded. Classical image processing is used, without confidence scores."}</p>}
              {status.data && <p className="mt-3 text-soft">{status.data.material_model ? <><b className="text-ink">{status.data.material_model}</b> suggests the material. On test photos it had not seen, its first answer was right for 73% and one of its first two for 90%. Workshop photos may differ, so you always confirm.</> : "The material model could not be loaded. You choose the material yourself."}</p>}
            </Card>
            <Card className="p-6 sm:p-7"><h2 className="text-[26px]">Demo data</h2><p className="mt-2 text-soft">Start a presentation from a clean state. Everything you added is erased.</p><Button variant="outline" className="mt-4" onClick={() => setReset(true)}>Restore the demo data</Button></Card>
          </div>
          <Card className="p-6 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[26px]">Price and density</h2><Basis kind="estimate" label="Your assumptions" /></div>
            <p className="mt-2 text-soft">Set the price you really pay for new material. The starting values are placeholders, not a market survey. Past recoveries keep the value they had.</p>
            <ul className="mt-5 divide-y">{meta.materials.map((m) => <MaterialRow key={`${m.code}${m.density_kg_m3}${m.price_dzd_m2}`} m={m} onSaved={reload} />)}</ul>
          </Card>
        </div>
      )}
      <Dialog open={reset} onOpenChange={setReset} title="Restore the demo data?" description="Your scans, materials, listings and recoveries are erased from this computer. This cannot be undone.">
        <div className="flex gap-3"><Button variant="danger" loading={busy} onClick={doReset}>Erase and restore</Button><Button variant="outline" onClick={() => setReset(false)}>Cancel</Button></div>
      </Dialog>
    </>
  );
}

function ProfileForm({ profile, cities, onSaved }: { profile: Profile; cities: string[]; onSaved: () => void }) {
  const [f, setF] = useState({ ...profile, transport: String(profile.transport_dzd_per_km) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const t = parse(f.transport);
    if (!f.transport.trim() || !(t >= 0)) { setError("Enter the transport cost per kilometre."); return; }
    setBusy(true);
    try { await api.put("/settings/profile", { ...f, transport_dzd_per_km: t }); toast.success("Profile saved"); onSaved(); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  }
  const text = (k: "name" | "workshop" | "activity" | "email" | "phone", label: string) => <Field label={label}>{(i) => <Input id={i} value={f[k]} maxLength={k === "phone" ? 40 : 120} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>;
  return (
    <Card className="p-6 sm:p-7"><h2 className="text-[26px]">Workshop</h2>
      <form onSubmit={save} className="mt-4 grid gap-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">{text("name", "Your name")}{text("workshop", "Workshop")}{text("activity", "Activity")}<Field label="Wilaya">{(i) => <Select id={i} value={f.city} onChange={(city) => setF({ ...f, city })} options={cities.map((c) => ({ value: c, label: c }))} />}</Field>{text("email", "Email")}{text("phone", "Phone")}</div>
        <Field label="Transport cost (DZD per km)" hint="An assumption used to judge whether a distant partner is worth it.">{(i) => <Input id={i} inputMode="decimal" value={f.transport} onChange={(e) => setF({ ...f, transport: e.target.value })} />}</Field>
        <FormError>{error}</FormError><Button type="submit" loading={busy} className="justify-self-start">Save profile</Button>
      </form>
    </Card>
  );
}

function MaterialRow({ m, onSaved }: { m: CatalogMaterial; onSaved: () => void }) {
  const [price, setPrice] = useState(String(m.price_dzd_m2));
  const [density, setDensity] = useState(String(m.density_kg_m3 ?? ""));
  const [busy, setBusy] = useState(false);
  const changed = parse(price) !== m.price_dzd_m2 || (m.density_kg_m3 !== null && parse(density) !== m.density_kg_m3);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!price.trim() || Number.isNaN(parse(price)) || (m.density_kg_m3 !== null && (!density.trim() || Number.isNaN(parse(density))))) { toast.error("Enter a price and a density."); return; }
    setBusy(true);
    try { await api.put(`/settings/materials/${m.code}`, { price_dzd_m2: parse(price), density_kg_m3: m.density_kg_m3 === null ? null : parse(density) }); toast.success(`${m.name} updated`); onSaved(); } catch (x) { toast.error((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <li className="py-4"><form onSubmit={save} noValidate>
      <div className="flex items-center justify-between gap-3"><MaterialTag code={m.code} /><span className="tnum text-sm text-soft">{m.carbon_kgco2e_per_kg === null ? "no CO₂e factor" : `${m.carbon_kgco2e_per_kg} kgCO₂e/kg`}</span></div>
      <div className="mt-3 grid grid-cols-[1fr_1fr_auto] items-end gap-3"><Field label={m.price_by_gauge ? `DZD per m², ${m.ref_gauge} mm` : "DZD per m²"}>{(i) => <Input id={i} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />}</Field><Field label={m.density_kg_m3 === null ? "Density: not needed" : "Density, kg/m³"}>{(i) => <Input id={i} inputMode="decimal" disabled={m.density_kg_m3 === null} value={density} onChange={(e) => setDensity(e.target.value)} />}</Field><Button type="submit" variant="outline" disabled={!changed} loading={busy}>Save</Button></div>
    </form></li>
  );
}
