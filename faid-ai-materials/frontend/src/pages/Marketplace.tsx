import { Check, MapPin, Plus, Search, SlidersHorizontal } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { conditionOptions, FormError, materialOptions, parse, PublishDialog } from "@/components/forms";
import { ListingCard } from "@/components/ListingCard";
import { Empty, Failed, Loading, PageHeader } from "@/components/states";
import { Basis, ConditionTag, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Skeleton, Switch, Textarea } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScoreRing } from "@/components/visuals";
import { useApi } from "@/hooks/useApi";
import { useMeta } from "@/hooks/useMeta";
import { ago, MATERIALS, cn, dzd, fullSize, kg, m2, plural, FINISHES } from "@/lib/utils";
import { api } from "@/services/api";
import type { Listing, ListingDetail } from "@/types";

const BLANK = { q: "", material: "", condition: "", city: "", max: "", free: false, sort: "newest" };

export default function Marketplace() {
  const { id } = useParams();
  const nav = useNavigate();
  const { meta } = useMeta();
  const [f, setF] = useState(BLANK);
  const [owner, setOwner] = useState("others");
  const [adding, setAdding] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const q = useDeferredValue(f.q), max = useDeferredValue(f.max);
  const p = new URLSearchParams({ q, material: f.material, condition: f.condition, city: f.city, owner, sort: f.sort, free: String(f.free) });
  if (/^\d+$/.test(max)) p.set("max_price", max);
  const { data, error, reload } = useApi<Listing[]>(`/marketplace?${p}`);
  const filtered = JSON.stringify({ ...f, sort: "" }) !== JSON.stringify({ ...BLANK, sort: "" });
  return (
    <>
      <PageHeader title="Market" actions={<Button size="sm" onClick={() => setAdding(true)}><Plus /> Publish</Button>} />
      <div className="grid gap-3">
        <div className="flex gap-2">
          <div className="relative flex-1"><Search className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-soft" /><Input type="search" aria-label="Search listings" placeholder="Search beech, shelves, Oran…" className="pl-10" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></div>
          <button type="button" aria-label="Filters" onClick={() => setFiltering(true)} className={cn("grid size-11 shrink-0 place-items-center rounded-xl border border-[#cfc5b0] bg-white", filtered && "border-pine bg-pine text-white")}><SlidersHorizontal className="size-5" /></button>
        </div>
        <Tabs value={owner} onValueChange={setOwner} className="mb-4"><TabsList className="grid w-full grid-cols-2"><TabsTrigger value="others">For you</TabsTrigger><TabsTrigger value="me">My listings</TabsTrigger></TabsList></Tabs>
      </div>
      <Dialog open={filtering} onOpenChange={setFiltering} title="Filters">
        <div className="grid gap-3">
          <Select label="Material" value={f.material} onChange={(material) => setF({ ...f, material })} options={[{ value: "", label: "All materials" }, ...materialOptions()]} />
          <Select label="Condition" value={f.condition} onChange={(condition) => setF({ ...f, condition })} options={[{ value: "", label: "Any condition" }, ...conditionOptions]} />
          <Select label="Location" value={f.city} onChange={(city) => setF({ ...f, city })} options={[{ value: "", label: "All of Algeria" }, ...(meta?.cities ?? []).map((c) => ({ value: c, label: c }))]} />
          <Select label="Sort by" value={f.sort} onChange={(sort) => setF({ ...f, sort })} options={[{ value: "newest", label: "Newest first" }, { value: "price", label: "Lowest price" }, { value: "distance", label: "Closest first" }, { value: "size", label: "Largest first" }]} />
          <Input aria-label="Maximum price per piece in dinars" inputMode="numeric" placeholder="Maximum price, DZD" value={f.max} disabled={f.free} onChange={(e) => setF({ ...f, max: e.target.value.replace(/\D/g, "").slice(0, 8) })} className="disabled:bg-sand/50" />
          <label className="flex h-11 items-center justify-between font-semibold">Free only<Switch checked={f.free} onCheckedChange={(free) => setF({ ...f, free })} /></label>
          <div className="mt-2 grid grid-cols-2 gap-3"><Button variant="outline" onClick={() => setF({ ...BLANK, q: f.q })}>Clear</Button><Button onClick={() => setFiltering(false)}>Show results</Button></div>
        </div>
      </Dialog>
      {error && !data ? <Failed message={error.message} retry={reload} /> : !data ? <Loading rows={6} /> : data.length ? (
        <><p className="mb-4 flex flex-wrap items-center gap-2 text-soft" aria-live="polite">{plural(data.length, "listing")}{data.some((l) => l.is_demo) && <Basis kind="demo" label="Includes demo listings" />}</p>
          <div className="grid grid-cols-2 gap-3">{data.map((l) => <ListingCard key={l.id} listing={l} />)}</div></>
      ) : filtered ? <Empty title="No listing matches" action={<Button variant="outline" onClick={() => setF(BLANK)}>Clear filters</Button>}>Widen the price, place or material.</Empty>
        : <Empty title={owner === "me" ? "You have no active listing" : "The marketplace is empty"} action={<Button onClick={() => setAdding(true)}>Publish a leftover</Button>}>Publish a leftover and other workshops can find it.</Empty>}
      <PublishDialog open={adding} onClose={() => setAdding(false)} onDone={() => { setOwner("me"); setF(BLANK); void reload(); }} />
      <Detail id={id} onClose={() => nav("/app/market")} onChange={reload} />
    </>
  );
}

function Detail({ id, onClose, onChange }: { id?: string; onClose: () => void; onChange: () => void }) {
  const { data, error, reload, setData } = useApi<ListingDetail>(id ? `/marketplace/${id}` : null);
  const l = data && String(data.id) === id ? data : null;
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()} title={l?.title ?? (error ? "Listing not available" : "Loading the listing")} className="max-w-3xl">
      {error && !l ? <Failed message={error.message} retry={reload} /> : !l ? <Skeleton className="h-72" /> : (
        <div className="grid gap-7 md:grid-cols-2">
          <div className="min-w-0">
            {l.image_url ? <img src={l.image_url} alt={l.title} className="aspect-[4/3] w-full rounded-2xl object-cover" /> : <div className="aspect-[4/3] rounded-2xl bg-sand" />}
            <div className="mt-4 flex flex-wrap gap-1.5"><MaterialTag code={l.material_code} /><ConditionTag value={l.condition} />{l.is_demo && <Basis kind="demo" />}</div>
            {l.description && <p className="mt-4">{l.description}</p>}
          </div>
          <div className="min-w-0">
            <p className="font-display text-[34px] leading-none">{l.price_dzd ? dzd(l.price_dzd) : "Free"}</p><p className="mt-1 text-soft">{l.price_dzd ? `per piece, ${dzd(l.price_dzd * l.quantity)} for the lot` : "to collect"}</p>
            <dl className="mt-4 divide-y text-[15px]">
              {([["Size", fullSize(l)], ["Quantity", plural(l.quantity, "piece")], ["Finish", FINISHES[l.surface]], ["Lot", `${MATERIALS[l.material_code].family === "leather" ? "at most " : ""}${m2((l.length_cm * l.width_cm * l.quantity) / 1e4)}, ≈ ${kg(((l.length_cm * l.width_cm * l.quantity) / 1e4) * (l.gauge / 1000) * (l.material.density_kg_m3 ?? 1))}`], ["Offered by", l.owner.workshop], ["Published", ago(l.created_at)]] as const).map(([k, v]) => <div key={k} className="grid grid-cols-[96px_1fr] gap-3 py-2"><dt className="text-soft">{k}</dt><dd className="tnum font-semibold">{v}</dd></div>)}
            </dl>
            <p className="mt-3 flex items-center gap-2"><MapPin className="size-4 text-moss" />{l.city}{l.distance_km ? `, about ${Math.round(l.distance_km)} km away in a straight line` : ""}</p>
            {l.fits.slice(0, 1).map((f) => <div key={f.requirement.id} className="mt-4 flex items-center gap-3 rounded-2xl bg-sage-soft p-3.5"><ScoreRing value={f.details.score} size={52} /><p className="text-[15px] leading-snug">Fits your order <b>{f.requirement.title}</b>. {f.details.breakdown[1].reason}</p></div>)}
            <div className="mt-5">{l.status !== "active" ? <p className="rounded-2xl bg-sand p-4 font-semibold">This listing is closed.</p> : l.is_mine ? <Owner l={l} onDone={() => { void reload(); onChange(); }} /> : l.interested ? <p className="flex items-center gap-2 rounded-2xl bg-sage-soft p-4 font-semibold text-pine"><Check className="size-5" />Your request was saved for {l.owner.workshop}.</p> : <InterestForm l={l} onDone={(d) => { setData(d); onChange(); }} />}</div>
          </div>
        </div>
      )}
    </Dialog>
  );
}

function InterestForm({ l, onDone }: { l: ListingDetail; onDone: (d: ListingDetail) => void }) {
  const { profile } = useMeta();
  const [contact, setContact] = useState(profile?.phone || profile?.email || "");
  const [message, setMessage] = useState("Hello, is this lot still available?");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (contact.trim().length < 5) { setError("Enter a phone number or an email."); return; }
    setBusy(true); setError(null);
    try { onDone(await api.post<ListingDetail>(`/marketplace/${l.id}/interest`, { contact, message })); toast.success("Interest saved", { description: "In this MVP it is stored in the app. No email or SMS is sent." }); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={send} className="grid gap-3" noValidate>
      <Field label="Your phone or email">{(i) => <Input id={i} value={contact} maxLength={120} onChange={(e) => setContact(e.target.value)} />}</Field>
      <Field label="Message">{(i) => <Textarea id={i} value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} />}</Field>
      <FormError>{error}</FormError><Button type="submit" loading={busy}>I'm interested</Button>
    </form>
  );
}

function Owner({ l, onDone }: { l: ListingDetail; onDone: () => void }) {
  const [sold, setSold] = useState({ open: false, action: "sell", pieces: String(l.quantity), value: String(l.price_dzd * l.quantity), partner: l.interests[0]?.user.workshop ?? "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function act(run: () => Promise<unknown>, ok: string) {
    setBusy(true); setError(null);
    try { await run(); toast.success(ok); setSold((s) => ({ ...s, open: false })); onDone(); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  }
  function complete() {
    const pieces = parse(sold.pieces), value = parse(sold.value);
    if (!Number.isInteger(pieces) || pieces < 1 || pieces > l.quantity) { setError(`Enter between 1 and ${l.quantity} pieces.`); return; }
    if (!sold.value.trim() || !Number.isInteger(value) || value < 0) { setError("Enter the amount in whole dinars."); return; }
    void act(() => api.post(`/marketplace/${l.id}/complete`, { pieces, action: sold.action, value_dzd: value, partner: sold.partner }), "Recorded. Your statistics are updated.");
  }
  return (
    <div className="grid gap-4">
      <div><h3 className="font-semibold">{l.interests.length ? plural(l.interests.length, "workshop is", "workshops are") + " interested" : "Nobody has contacted you yet"}</h3>
        {l.interests.map((i) => <div key={i.id} className="mt-2 rounded-2xl bg-sand/60 p-3.5 text-[15px]"><b>{i.user.workshop}</b>, {i.user.city}<p>{i.message}</p><p className="mt-1 text-soft">{i.contact}, {ago(i.created_at)}</p></div>)}</div>
      {sold.open && (
        <div className="grid animate-pop gap-3 rounded-2xl border p-4">
          <Field label="Outcome">{(i) => <Select id={i} value={sold.action} onChange={(action) => setSold({ ...sold, action })} options={[{ value: "sell", label: "Sold" }, { value: "exchange", label: "Exchanged" }]} />}</Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Pieces">{(i) => <Input id={i} inputMode="numeric" value={sold.pieces} onChange={(e) => setSold({ ...sold, pieces: e.target.value })} />}</Field><Field label="Total (DZD)">{(i) => <Input id={i} inputMode="numeric" value={sold.value} onChange={(e) => setSold({ ...sold, value: e.target.value })} />}</Field></div>
          <Field label="Partner">{(i) => <Input id={i} value={sold.partner} maxLength={120} onChange={(e) => setSold({ ...sold, partner: e.target.value })} />}</Field>
        </div>
      )}
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-2">
        {sold.open ? <Button onClick={complete} loading={busy}>Save the outcome</Button> : <Button onClick={() => setSold({ ...sold, open: true })}>It found a taker</Button>}
        <Button variant="outline" disabled={busy} onClick={() => void act(() => api.post(`/marketplace/${l.id}/close`), "Listing closed. The material stays in your inventory.")}>Close listing</Button>
        {l.item_id && <Button asChild variant="ghost"><Link to={`/app/stock/${l.item_id}`}>Open material</Link></Button>}
      </div>
    </div>
  );
}
