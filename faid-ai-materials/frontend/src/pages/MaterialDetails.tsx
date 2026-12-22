import { ArrowLeft, ChevronDown, ClipboardCheck, Layers, Pencil, ShoppingBag, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ItemDialog, PublishDialog, RecordDialog } from "@/components/forms";
import { MatchCard, Advice } from "@/components/matching";
import { Empty, Failed } from "@/components/states";
import { Basis, ConditionTag, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Card, Skeleton } from "@/components/ui/misc";
import { useApi } from "@/hooks/useApi";
import { ACTIONS, CONDITIONS, date, dzd, FINISHES, fullSize, kg, MATERIALS, pct, plural } from "@/lib/utils";
import { api } from "@/services/api";
import type { Action, Item, Match, Recommendation, RecoveryRecord } from "@/types";

const MATERIAL_SOURCE: Record<string, string> = { user_entered: "Entered by you", user_confirmed_ai: "AI suggestion, confirmed by you", user_corrected_ai: "Chosen by you. The AI suggested another one" };
const DIM_SOURCE: Record<string, string> = { user_entered: "Measured by you", a4_sheet: "Estimated from an A4 sheet in the photo", phone_height: "Estimated from the phone height", calculated: "Calculated from the cutting plan" };

export default function MaterialDetails() {
  const { id } = useParams();
  const nav = useNavigate();
  const item = useApi<Item>(`/inventory/${id}`);
  const records = useApi<RecoveryRecord[]>(`/inventory/${id}/records`);
  const all = useApi<Match[]>("/matching/opportunities?limit=200");
  const recs = useApi<(Recommendation & { item: Item })[]>("/recovery/recommendations");
  const [dialog, setDialog] = useState<"edit" | "publish" | "record" | "delete" | null>(null);
  const [action, setAction] = useState<Action>("reuse");
  const [every, setEvery] = useState(false);
  const [busy, setBusy] = useState(false);
  const reload = () => { void item.reload(); void records.reload(); void all.reload(); void recs.reload(); };
  if (item.error && !item.data) return item.error.status === 404 ? <Empty title="This material does not exist" action={<Button asChild><Link to="/app/stock">Back to the inventory</Link></Button>}>It may have been deleted.</Empty> : <Failed message={item.error.message} retry={reload} />;
  const i = item.data;
  if (!i || String(i.id) !== id) return <Skeleton className="h-[70dvh]" />;
  const matches = all.data?.filter((m) => m.item.id === i.id);
  const rec = recs.data?.find((r) => r.item.id === i.id);
  async function remove() {
    setBusy(true);
    try { await api.del(`/inventory/${id}`); toast.success("Material deleted"); nav("/app/stock"); } catch (e) { toast.error((e as Error).message); setDialog(null); } finally { setBusy(false); }
  }
  const record = (a: Action) => { setAction(a); setDialog("record"); };
  const facts = [["In stock", plural(i.quantity, "piece")], ["Condition", CONDITIONS[i.condition]], ["Finish", FINISHES[i.surface]], ["Usable as", i.usability.label], ["Mass", `≈ ${kg(i.mass_kg)} each`], ["Resale", `≈ ${dzd(i.estimated_unit_value_dzd)} each`], ["Stored in", i.location], ["Material", MATERIAL_SOURCE[i.material_source] ?? i.material_source], ["Size", DIM_SOURCE[i.dimensions_source] ?? i.dimensions_source], ...(i.fill < 0.9 ? [["Outline", `Irregular, about ${pct(i.fill)} of its rectangle`]] : []), ...(MATERIALS[i.material_code].warning ? [["Safety", MATERIALS[i.material_code].warning]] : []), ["Added", date(i.created_at)]];
  const estimated = ["a4_sheet", "phone_height", "calculated"].includes(i.dimensions_source);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div className="relative -mx-4 -mt-4 h-64 bg-sand">
        {i.image_url ? <img src={i.image_url} alt={i.title} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-soft"><Layers className="size-12" /></div>}
        <Link to="/app/stock" aria-label="Back to my stock" className="absolute left-4 top-4 grid size-11 place-items-center rounded-full bg-forest/80 text-white"><ArrowLeft /></Link>
      </div>
      <header><h1 className="text-[30px] leading-[1.1]">{i.title}</h1><p className="tnum mt-1.5 text-[17px] text-soft">{estimated && "≈ "}{fullSize(i)}</p><div className="mt-3 flex flex-wrap gap-1.5"><MaterialTag code={i.material_code} /><ConditionTag value={i.condition} />{i.is_demo && <Basis kind="demo" />}{estimated && <Basis kind="estimate" label="Estimated size" />}</div></header>
      {i.quantity === 0 ? <Card className="p-6"><h2 className="text-[26px]">Fully recovered</h2><p className="mt-1 text-soft">All {plural(i.quantity_recovered, "piece")} went back into use or recycling.</p></Card> : rec ? (
        <Advice key={rec.action} rec={rec}>
          {rec.requirement_id && <Button asChild variant="honey"><a href="#matches">{rec.action === "reuse" ? "See where it fits" : "See who needs it"}</a></Button>}
          {rec.action === "sell" && i.status === "available" && <Button variant={rec.requirement_id ? "glass" : "honey"} onClick={() => setDialog("publish")}><ShoppingBag /> Put it on the market</Button>}
          {rec.action === "recycle" && <Button variant="honey" onClick={() => record("recycle")}><ClipboardCheck /> Record the recycling</Button>}
          {rec.action === "reuse" && !rec.requirement_id && <Button variant="honey" onClick={() => record("reuse")}><ClipboardCheck /> Record a reuse</Button>}
        </Advice>
      ) : recs.error ? <Failed message={recs.error.message} retry={reload} /> : <Skeleton className="h-56" />}
      {i.quantity > 0 && !!matches?.length && (
        <section id="matches" className="grid scroll-mt-4 grid-cols-[minmax(0,1fr)] gap-3"><h2 className="text-[26px]">Who can use it</h2>
          {(every ? matches : matches.slice(0, 2)).map((m) => <MatchCard key={m.id} match={m} onChange={reload} showItem={false} />)}
          {!every && matches.length > 2 && <Button variant="outline" onClick={() => setEvery(true)}>Show {matches.length - 2} more</Button>}
        </section>
      )}
      {i.quantity > 0 && matches && !matches.length && rec?.action !== "recycle" && <Card className="p-5"><h2 className="text-[22px]">No request fits yet</h2><p className="mt-1 text-[15px] text-soft">New orders are checked automatically.</p></Card>}
      {!!records.data?.length && <Card className="p-5"><h2 className="text-[22px]">History</h2><ul className="mt-2 divide-y">{records.data.map((r) => <li key={r.id} className="py-3 text-[15px]"><b>{ACTIONS[r.action].done}</b>, {plural(r.pieces, "piece")}{r.partner && `, ${r.partner}`}<span className="tnum block text-soft">{kg(r.mass_kg)}, {dzd(r.value_dzd)} {r.value_basis}, {date(r.created_at)}</span></li>)}</ul></Card>}
      <Card className="px-5"><details className="group"><summary className="flex h-14 cursor-pointer list-none items-center justify-between font-semibold">All details <ChevronDown className="size-4 transition group-open:rotate-180" /></summary>
        <dl className="divide-y pb-3 text-[15px]">{facts.map(([k, v]) => <div key={k} className="grid grid-cols-[92px_1fr] gap-3 py-2.5"><dt className="text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>{i.notes && <p className="pb-5 text-[15px]">{i.notes}</p>}</details></Card>
      <div className="flex flex-wrap gap-2">
        {i.quantity > 0 && <Button variant="outline" size="sm" onClick={() => setDialog("edit")}><Pencil /> Edit</Button>}
        {i.status === "available" && rec?.action !== "sell" && <Button variant="outline" size="sm" onClick={() => setDialog("publish")}><ShoppingBag /> Publish</Button>}
        {i.quantity > 0 && <Button variant="outline" size="sm" onClick={() => record(rec?.action ?? "reuse")}><ClipboardCheck /> Record a recovery</Button>}
        {i.scan_id && <Button asChild variant="ghost" size="sm"><Link to={`/app/scan?scan=${i.scan_id}`}>See the scan</Link></Button>}
        {i.quantity_recovered === 0 && <Button variant="ghost" size="sm" onClick={() => setDialog("delete")}><Trash2 /> Delete</Button>}
      </div>
      <ItemDialog open={dialog === "edit"} onClose={() => setDialog(null)} item={i} onSaved={reload} />
      <PublishDialog open={dialog === "publish"} onClose={() => setDialog(null)} item={i} onDone={reload} />
      <RecordDialog open={dialog === "record"} onClose={() => setDialog(null)} item={i} action={action} onDone={reload} />
      <Dialog open={dialog === "delete"} onOpenChange={(o) => !o && setDialog(null)} title="Delete this material?" description="It is removed from your inventory, and its listing is closed. This cannot be undone.">
        <div className="flex gap-3"><Button variant="danger" onClick={remove} loading={busy}>Delete</Button><Button variant="outline" onClick={() => setDialog(null)}>Keep it</Button></div>
      </Dialog>
    </div>
  );
}
