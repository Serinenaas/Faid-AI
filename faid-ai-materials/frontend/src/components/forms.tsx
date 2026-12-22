import { ImagePlus, X } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Switch, Textarea } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { useMeta } from "@/hooks/useMeta";
import { ACTIONS, cn, CONDITIONS, dzd, FINISHES, fullSize, gaugeName, MATERIALS } from "@/lib/utils";
import { api } from "@/services/api";
import type { Action, Condition, Item, Listing, MaterialCode, RecoveryRecord, Requirement, Surface } from "@/types";

export const materialOptions = () => Object.values(MATERIALS).map((m) => ({ value: m.code, label: m.name }));
export const conditionOptions = (Object.keys(CONDITIONS) as Condition[]).map((k) => ({ value: k, label: CONDITIONS[k] }));
const finishOptions = (code: MaterialCode) => (MATERIALS[code]?.finishes ?? []).map((k) => ({ value: k, label: FINISHES[k] }));
/** Keep the finish if the new material can have it, otherwise take its usual one. */
const finishFor = (code: MaterialCode, now: Surface) => (MATERIALS[code].finishes.includes(now) ? now : MATERIALS[code].finishes[0]);

/** Text state for the size fields, parsed on submit. Accepts a comma as decimal mark. */
export type DimText = { length: string; width: string; gauge: string; quantity: string };
export const parse = (s: string) => Number(s.trim().replace(",", "."));
export function dimsError(d: DimText, code: MaterialCode): string | null {
  const { unit } = MATERIALS[code], word = gaugeName(code).toLowerCase();
  for (const [k, name, max, u] of [["length", "length", 700, "cm"], ["width", "width", 700, "cm"], ["gauge", word, unit === "mm" ? 400 : 2000, unit]] as const) {
    const v = parse(d[k]);
    if (!d[k].trim() || !(v > 0) || v > max) return `Enter a ${name} between 0 and ${max} ${u}.`;
  }
  const q = parse(d.quantity);
  return Number.isInteger(q) && q >= 1 && q <= 10000 ? null : "Enter a whole number of pieces, at least 1.";
}
export const dimsPayload = (d: DimText) => ({ length_cm: parse(d.length), width_cm: parse(d.width), gauge: parse(d.gauge), quantity: parse(d.quantity) });

export function DimFields({ value, onChange, disabled, material }: { material: MaterialCode; value: DimText; onChange: (v: DimText) => void; disabled?: boolean }) {
  const f = (k: keyof DimText, label: string, unit: string) => (
    <Field label={label}>
      {(id) => (
        <div className="relative">
          <Input id={id} inputMode="decimal" value={value[k]} disabled={disabled && k !== "quantity"} onChange={(e) => onChange({ ...value, [k]: e.target.value })} className="tnum pr-11 disabled:bg-sand/50" />
          <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-soft">{unit}</span>
        </div>
      )}
    </Field>
  );
  return <div className="grid grid-cols-2 gap-3">{f("length", "Length", "cm")}{f("width", "Width", "cm")}{f("gauge", gaugeName(material), MATERIALS[material]?.unit ?? "mm")}{f("quantity", "Quantity", "pcs")}</div>;
}

export function ImageField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    try { onChange(await api.upload(file)); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <div>
      <span className="text-sm font-semibold">Photo</span>
      {value ? (
        <div className="relative mt-1.5"><img src={value} alt="Selected" className="h-36 w-full rounded-xl object-cover" />
          <button type="button" aria-label="Remove photo" onClick={() => onChange(null)} className="absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-forest/80 text-white"><X className="size-4" /></button></div>
      ) : (
        <label className={cn("mt-1.5 flex h-20 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#bfb397] text-[15px] text-soft transition focus-within:ring-3 focus-within:ring-moss/30 hover:border-moss hover:bg-sage-soft/40", busy && "animate-pulse")}>
          <ImagePlus className="size-5" />{busy ? "Uploading…" : "Add a photo"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      )}
    </div>
  );
}

function useSubmit(run: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return {
    busy, error, setError,
    submit: async (e: FormEvent) => {
      e.preventDefault();
      setBusy(true); setError(null);
      try { await run(); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
    },
  };
}
export const FormError = ({ children }: { children: ReactNode }) => children ? <p role="alert" className="rounded-xl bg-[#fbeee9] px-3.5 py-2.5 text-[15px] font-semibold text-danger">{children}</p> : null;

const text = (n: number | undefined) => (n === undefined ? "" : String(n));
const cityOptions = (c: string[] | undefined) => (c ?? []).map((x) => ({ value: x, label: x }));

/** Create or edit an inventory material. */
export function ItemDialog({ open, onClose, item, onSaved }: { open: boolean; onClose: () => void; item?: Item; onSaved: (i: Item) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={item ? "Edit material" : "Add material"} className="max-w-xl"
      description={item?.quantity_recovered ? "Part of this lot was recovered, so its material and size are locked." : undefined}>
      <ItemForm item={item} onSaved={(i) => { onSaved(i); onClose(); }} />
    </Dialog>
  );
}
function ItemForm({ item, onSaved }: { item?: Item; onSaved: (i: Item) => void }) {
  const { meta, profile } = useMeta();
  const locked = !!item?.quantity_recovered;
  const [f, setF] = useState({
    title: item?.title ?? "", material_code: item?.material_code ?? ("" as MaterialCode), condition: item?.condition ?? ("good" as Condition),
    surface: item?.surface ?? ("" as Surface), location: item?.location ?? profile?.city ?? "", notes: item?.notes ?? "", image_url: item?.image_url ?? null as string | null,
  });
  const [d, setD] = useState<DimText>({ length: text(item?.length_cm), width: text(item?.width_cm), gauge: text(item?.gauge), quantity: text(item?.quantity ?? 1) });
  const s = useSubmit(async () => {
    if (f.title.trim().length < 2) throw new Error("Give the material a name.");
    if (!f.material_code) throw new Error("Choose the material.");
    const err = dimsError(d, f.material_code);
    if (err) throw new Error(err);
    const changedMat = item && item.material_code !== f.material_code;
    const dims = dimsPayload(d);
    const changedSize = item && (dims.length_cm !== item.length_cm || dims.width_cm !== item.width_cm || dims.gauge !== item.gauge);
    const body = {
      ...f, ...dims, fill: item?.fill ?? 1,
      material_source: !item || changedMat ? "user_entered" : item.material_source,
      dimensions_source: item && !changedSize && ["a4_sheet", "phone_height"].includes(item.dimensions_source) ? item.dimensions_source : "user_entered",
    };
    const saved = item ? await api.put<Item>(`/inventory/${item.id}`, body) : await api.post<Item>("/inventory", body);
    toast.success(item ? "Changes saved" : "Material added to your inventory");
    onSaved(saved);
  });
  return (
    <form onSubmit={s.submit} className="grid gap-4" noValidate>
      <Field label="Name">{(id) => <Input id={id} value={f.title} maxLength={120} placeholder="Glass table offcuts" onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field>
      <div className="grid gap-4 sm:grid-cols-3">
        {locked ? <Field label="Material">{(id) => <Input id={id} disabled value={MATERIALS[f.material_code].name} className="bg-sand/50" />}</Field>
          : <Field label="Material">{(id) => <Select id={id} value={f.material_code} placeholder="Choose" onChange={(v) => setF({ ...f, material_code: v, surface: finishFor(v, f.surface) })} options={materialOptions()} />}</Field>}
        <Field label="Condition">{(id) => <Select id={id} value={f.condition} onChange={(v) => setF({ ...f, condition: v as Condition })} options={conditionOptions} />}</Field>
        <Field label="Finish">{(id) => <Select id={id} value={f.surface} onChange={(v) => setF({ ...f, surface: v as Surface })} options={finishOptions(f.material_code)} />}</Field>
      </div>
      <DimFields material={f.material_code} value={d} onChange={setD} disabled={locked} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Location">{(id) => <Select id={id} value={f.location} placeholder="Wilaya" onChange={(v) => setF({ ...f, location: v })} options={cityOptions(meta?.cities)} />}</Field>
        <ImageField value={f.image_url} onChange={(v) => setF((x) => ({ ...x, image_url: v }))} />
      </div>
      <Field label="Notes">{(id) => <Textarea id={id} value={f.notes} maxLength={1000} onChange={(e) => setF({ ...f, notes: e.target.value })} />}</Field>
      <FormError>{s.error}</FormError>
      <Button type="submit" loading={s.busy}>{item ? "Save changes" : "Add to inventory"}</Button>
    </form>
  );
}

/** Publish a new listing, optionally from an inventory item. */
export function PublishDialog({ open, onClose, item, onDone }: { open: boolean; onClose: () => void; item?: Item; onDone: (l: Listing) => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="Publish on the marketplace" className="max-w-xl"
      description={item ? `${item.title}, ${fullSize(item)}` : "The material is also added to your inventory, so its recovery is counted."}>
      <PublishForm item={item} onDone={(l) => { onDone(l); onClose(); }} />
    </Dialog>
  );
}
function PublishForm({ item, onDone }: { item?: Item; onDone: (l: Listing) => void }) {
  const { meta, profile } = useMeta();
  const [f, setF] = useState({
    title: item?.title ?? "", description: item?.notes ?? "", material_code: item?.material_code ?? ("" as MaterialCode), condition: item?.condition ?? ("good" as Condition),
    surface: item?.surface ?? ("" as Surface), city: item?.location ?? profile?.city ?? "", image_url: item?.image_url ?? null as string | null,
  });
  const [d, setD] = useState<DimText>({ length: text(item?.length_cm), width: text(item?.width_cm), gauge: text(item?.gauge), quantity: text(item?.quantity ?? 1) });
  const [free, setFree] = useState(false);
  const [price, setPrice] = useState(text(item?.estimated_unit_value_dzd));
  const s = useSubmit(async () => {
    if (f.title.trim().length < 2) throw new Error("Give the listing a title.");
    if (!f.material_code) throw new Error("Choose the material.");
    const err = dimsError(d, f.material_code);
    if (err) throw new Error(err);
    const p = free ? 0 : parse(price);
    if (!free && (!price.trim() || !Number.isInteger(p) || p < 1)) throw new Error("Enter a price in whole dinars, or mark the lot as free.");
    const l = await api.post<Listing>("/marketplace", { ...f, ...dimsPayload(d), price_dzd: p, item_id: item?.id ?? null });
    toast.success("Your listing is online");
    onDone(l);
  });
  return (
    <form onSubmit={s.submit} className="grid gap-4" noValidate>
      <Field label="Title">{(id) => <Input id={id} value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field>
      {!item && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Material">{(id) => <Select id={id} value={f.material_code} placeholder="Choose" onChange={(v) => setF({ ...f, material_code: v, surface: finishFor(v, f.surface) })} options={materialOptions()} />}</Field>
            <Field label="Condition">{(id) => <Select id={id} value={f.condition} onChange={(v) => setF({ ...f, condition: v as Condition })} options={conditionOptions} />}</Field>
            <Field label="Finish">{(id) => <Select id={id} value={f.surface} onChange={(v) => setF({ ...f, surface: v as Surface })} options={finishOptions(f.material_code)} />}</Field>
          </div>
          <DimFields material={f.material_code} value={d} onChange={setD} />
        </>
      )}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Price per piece" hint={item && !free ? `Suggested from your price assumptions: ${dzd(item.estimated_unit_value_dzd)}` : undefined}>
          {(id) => <div className="relative"><Input id={id} inputMode="numeric" disabled={free} value={free ? "0" : price} onChange={(e) => setPrice(e.target.value)} className="tnum pr-14 disabled:bg-sand/50" /><span className="absolute right-3 top-2.5 text-sm text-soft">DZD</span></div>}
        </Field>
        {item && <Field label="Pieces for sale" hint={`${item.quantity} in stock`}>{(id) => <Input id={id} inputMode="numeric" value={d.quantity} onChange={(e) => setD({ ...d, quantity: e.target.value })} />}</Field>}
        <label className="flex h-11 items-center gap-3 self-end font-semibold"><Switch checked={free} onCheckedChange={setFree} />Give it away for free</label>
        <Field label="Location">{(id) => <Select id={id} value={f.city} placeholder="Wilaya" onChange={(v) => setF({ ...f, city: v })} options={cityOptions(meta?.cities)} />}</Field>
      </div>
      <Field label="Description">{(id) => <Textarea id={id} value={f.description} maxLength={1000} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
      <ImageField value={f.image_url} onChange={(v) => setF((x) => ({ ...x, image_url: v }))} />
      <FormError>{s.error}</FormError>
      <Button type="submit" loading={s.busy}>Publish listing</Button>
    </form>
  );
}

/** Log a recovery that happened: moves pieces out of stock and updates the statistics. */
export function RecordDialog({ open, onClose, item, action: initial, onDone }: { open: boolean; onClose: () => void; item: Item; action?: Action; onDone: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="Record a recovery" description={`${item.title}, ${item.quantity} in stock`}>
      <RecordForm key={initial} item={item} initial={initial ?? "reuse"} onDone={() => { onDone(); onClose(); }} />
    </Dialog>
  );
}
function RecordForm({ item, initial, onDone }: { item: Item; initial: Action; onDone: () => void }) {
  const [action, setAction] = useState<Action>(initial);
  const [pieces, setPieces] = useState(String(item.quantity));
  const [value, setValue] = useState("");
  const [partner, setPartner] = useState("");
  const s = useSubmit(async () => {
    const n = parse(pieces), v = value.trim() ? parse(value) : null;
    if (!Number.isInteger(n) || n < 1 || n > item.quantity) throw new Error(`Enter between 1 and ${item.quantity} pieces.`);
    if (v !== null && (!Number.isInteger(v) || v < 0)) throw new Error("Enter the amount in whole dinars.");
    await api.post<RecoveryRecord>("/recovery/records", { item_id: item.id, action, pieces: n, value_dzd: v, partner });
    toast.success(`${ACTIONS[action].done}: ${n} ${n === 1 ? "piece" : "pieces"}. Your statistics are updated.`);
    onDone();
  });
  return (
    <form onSubmit={s.submit} className="grid gap-4" noValidate>
      <Field label="What happened?">{(id) => <Select id={id} value={action} onChange={(v) => setAction(v as Action)} options={(Object.keys(ACTIONS) as Action[]).map((a) => ({ value: a, label: ACTIONS[a].done }))} />}</Field>
      <div className="grid grid-cols-2 items-start gap-3">
        <Field label="Pieces">{(id) => <Input id={id} inputMode="numeric" value={pieces} onChange={(e) => setPieces(e.target.value)} />}</Field>
        <Field label="Real amount (DZD)" hint="Leave empty to use the estimate.">{(id) => <Input id={id} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />}</Field>
      </div>
      {action !== "reuse" && <Field label={action === "recycle" ? "Recycler" : "Workshop or buyer"}>{(id) => <Input id={id} value={partner} maxLength={120} onChange={(e) => setPartner(e.target.value)} />}</Field>}
      <FormError>{s.error}</FormError>
      <Button type="submit" loading={s.busy}>Record recovery</Button>
    </form>
  );
}

/** Add an own production order that leftovers could serve. */
export function RequirementDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="Add a production order" description="FAÏD AI checks your stock and the marketplace for pieces that fit.">
      <RequirementForm onDone={() => { onDone(); onClose(); }} />
    </Dialog>
  );
}
function RequirementForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ title: "", purpose: "", material_code: "" as MaterialCode, min_condition: "good" });
  const [d, setD] = useState<DimText>({ length: "", width: "", gauge: "", quantity: "1" });
  const s = useSubmit(async () => {
    if (f.title.trim().length < 2) throw new Error("Give the order a name.");
    if (!f.material_code) throw new Error("Choose the material.");
    const err = dimsError(d, f.material_code);
    if (err) throw new Error(err);
    await api.post<Requirement>("/requirements", { ...f, ...dimsPayload(d) });
    toast.success("Order added. Matches are updated.");
    onDone();
  });
  return (
    <form onSubmit={s.submit} className="grid gap-4" noValidate>
      <Field label="Part or order name">{(id) => <Input id={id} placeholder="Cabinet door panes" value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Material">{(id) => <Select id={id} value={f.material_code} placeholder="Choose" onChange={(v) => setF({ ...f, material_code: v })} options={materialOptions()} />}</Field>
        <Field label="Minimum condition">{(id) => <Select id={id} value={f.min_condition} onChange={(v) => setF({ ...f, min_condition: v })} options={[{ value: "good", label: "Good" }, { value: "worn", label: "Worn is fine" }]} />}</Field>
      </div>
      <DimFields material={f.material_code} value={d} onChange={setD} />
      <Field label="Used for">{(id) => <Input id={id} value={f.purpose} maxLength={200} onChange={(e) => setF({ ...f, purpose: e.target.value })} />}</Field>
      <FormError>{s.error}</FormError>
      <Button type="submit" loading={s.busy}>Find matching pieces</Button>
    </form>
  );
}
