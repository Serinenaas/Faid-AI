import { ArrowLeft, ClipboardCheck, Layers, Pencil, ShoppingBag, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ItemDialog, PublishDialog, RecordDialog } from "@/components/forms";
import { MatchCard, RecommendationPanel } from "@/components/matching";
import { Empty, Failed, Loading } from "@/components/states";
import { Basis, ConditionTag, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Card, Skeleton } from "@/components/ui/misc";
import { useApi } from "@/hooks/useApi";
import { ACTIONS, cn, date, dzd, fullSize, kg, m2, plural, SURFACES } from "@/lib/utils";
import { api } from "@/services/api";
import type { Action, Item, Match, Recommendation, RecoveryRecord } from "@/types";

const MATERIAL_SOURCE: Record<string, string> = { user_entered: "Entered by you", user_confirmed_hint: "Rule-based hint, confirmed by you", user_corrected_hint: "Rule-based hint, corrected by you" };
const DIM_SOURCE: Record<string, string> = { user_entered: "Measured by you", photo_reference: "Estimated from one measured piece", calculated: "Calculated from the cutting plan" };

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
  if (item.error && !item.data) return item.error.status === 404 ? <Empty title="This material does not exist" action={<Button asChild><Link to="/app/inventory">Back to the inventory</Link></Button>}>It may have been deleted.</Empty> : <Failed message={item.error.message} retry={reload} />;
  const i = item.data;
  if (!i || String(i.id) !== id) return <Loading />;
  const matches = all.data?.filter((m) => m.item.id === i.id);
  const rec = recs.data?.find((r) => r.item.id === i.id);
  const steps = [["Recorded", true], ["Confirmed", true], [i.quantity ? (matches?.length ? plural(matches.length, "match", "matches") : "No match yet") : "Matched", !i.quantity || !!matches?.length], [i.quantity_recovered ? `${i.quantity_recovered} recovered` : "Recovered", i.quantity_recovered > 0]] as const;
  async function remove() {
    setBusy(true);
    try { await api.del(`/inventory/${id}`); toast.success("Material deleted"); nav("/app/inventory"); } catch (e) { toast.error((e as Error).message); setDialog(null); } finally { setBusy(false); }
  }
  const record = (a: Action) => { setAction(a); setDialog("record"); };
  return (
    <>
      <Link to="/app/inventory" className="mb-5 inline-flex items-center gap-2 rounded font-semibold text-soft hover:text-ink"><ArrowLeft className="size-4" /> Inventory</Link>
      <div className="grid items-start gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        <Card className="overflow-hidden xl:sticky xl:top-6">
          {i.image_url ? <img src={i.image_url} alt={i.title} className="aspect-[4/3] w-full object-cover" /> : <div className="grid aspect-[4/3] place-items-center bg-sand text-soft"><Layers className="size-12" /></div>}
          <div className="p-6">
            <h1 className="text-[30px] leading-[1.1]">{i.title}</h1>
            <div className="mt-3 flex flex-wrap gap-1.5"><MaterialTag code={i.material_code} /><ConditionTag value={i.condition} />{i.is_demo && <Basis kind="demo" />}</div>
            <p className="tnum mt-4 font-display text-[22px]">{fullSize(i)}</p>
            <dl className="mt-3 divide-y text-[15px]">
              {([["In stock", plural(i.quantity, "piece")], ["Surface", SURFACES[i.surface]], ["Usable as", i.usability.label], ["Area and mass", `${m2(i.area_m2)}, ≈ ${kg(i.mass_kg)} each`], ["Resale estimate", `${dzd(i.estimated_unit_value_dzd)} each`], ["Stored in", i.location], ["Material", MATERIAL_SOURCE[i.material_source] ?? i.material_source], ["Size", DIM_SOURCE[i.dimensions_source] ?? i.dimensions_source], ["Added", date(i.created_at)]] as const).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[112px_1fr] gap-3 py-2.5"><dt className="text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>
              ))}
            </dl>
            {i.notes && <p className="mt-3 rounded-xl bg-sand/60 px-4 py-3 text-[15px]">{i.notes}</p>}
            <div className="mt-5 flex gap-2">
              {i.quantity > 0 && <Button variant="outline" size="sm" onClick={() => setDialog("edit")}><Pencil /> Edit</Button>}
              {i.quantity_recovered === 0 && <Button variant="ghost" size="sm" onClick={() => setDialog("delete")}><Trash2 /> Delete</Button>}
              {i.scan_id && <Button asChild variant="ghost" size="sm"><Link to={`/app/scanner?scan=${i.scan_id}`}>See the scan</Link></Button>}
            </div>
          </div>
        </Card>
        <div className="grid min-w-0 gap-6">
          <ol className="grid grid-cols-4 gap-1.5" aria-label="Progress of this material">
            {steps.map(([label, done]) => <li key={label}><span className={cn("block h-1.5 rounded-full", done ? "bg-moss" : "bg-line")} /><span className={cn("mt-2 block text-[13px] leading-tight sm:text-[15px]", done ? "font-semibold" : "text-soft")}>{label}</span></li>)}
          </ol>
          {i.quantity === 0 ? <Card className="p-8"><h2 className="text-[28px]">This lot is fully recovered</h2><p className="mt-1 text-soft">All {plural(i.quantity_recovered, "piece")} left the waste pile. The details are below.</p></Card> : rec ? (
            <RecommendationPanel key={rec.action} rec={rec}>
              {rec.action === "sell" && i.status === "available" && <Button variant="honey" onClick={() => setDialog("publish")}><ShoppingBag /> Publish on the marketplace</Button>}
              {rec.requirement_id && <Button asChild variant={rec.action === "sell" && i.status === "available" ? "glass" : "honey"}><a href="#matches">See the match</a></Button>}
              {rec.action === "recycle" && <Button variant="honey" onClick={() => record("recycle")}><ClipboardCheck /> Record the recycling</Button>}
              {rec.action !== "sell" && i.status === "available" && rec.action !== "recycle" && <Button variant="glass" onClick={() => setDialog("publish")}>Publish instead</Button>}
              {rec.action !== "recycle" && <Button variant="glass" onClick={() => record(rec.action)}>Record a recovery</Button>}
            </RecommendationPanel>
          ) : recs.error ? <Failed message={recs.error.message} retry={reload} /> : <Skeleton className="h-96" />}
          {i.quantity > 0 && (
            <section id="matches" className="grid scroll-mt-20 gap-4">
              <h2 className="text-[28px]">Who can use it</h2>
              {!matches ? <Skeleton className="h-60" /> : matches.length ? <>{(every ? matches : matches.slice(0, 3)).map((m, k) => <MatchCard key={m.id} match={m} onChange={reload} showItem={false} open={k === 0} />)}{!every && matches.length > 3 && <Button variant="outline" className="justify-self-center" onClick={() => setEvery(true)}>Show {matches.length - 3} more</Button>}</> : <Empty title="No request fits yet" action={i.status === "available" ? <Button variant="outline" onClick={() => setDialog("publish")}>Publish it</Button> : undefined}>Publish the piece so that workshops can find it. New production orders are checked automatically.</Empty>}
            </section>
          )}
          {!!records.data?.length && (
            <Card className="p-6"><h2 className="text-2xl">Recovery history</h2>
              <ul className="mt-3 divide-y">{records.data.map((r) => <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 py-3"><span><b>{ACTIONS[r.action].done}</b>, {plural(r.pieces, "piece")}{r.partner && `, ${r.partner}`}{r.note && <span className="text-soft"> · {r.note}</span>}</span><span className="tnum text-[15px] text-soft">{kg(r.mass_kg)}, {dzd(r.value_dzd)} {r.value_basis}, {date(r.created_at)}</span></li>)}</ul>
            </Card>
          )}
        </div>
      </div>
      <ItemDialog open={dialog === "edit"} onClose={() => setDialog(null)} item={i} onSaved={reload} />
      <PublishDialog open={dialog === "publish"} onClose={() => setDialog(null)} item={i} onDone={reload} />
      <RecordDialog open={dialog === "record"} onClose={() => setDialog(null)} item={i} action={action} onDone={reload} />
      <Dialog open={dialog === "delete"} onOpenChange={(o) => !o && setDialog(null)} title="Delete this material?" description="It is removed from your inventory, and its listing is closed. This cannot be undone.">
        <div className="flex gap-3"><Button variant="danger" onClick={remove} loading={busy}>Delete</Button><Button variant="outline" onClick={() => setDialog(null)}>Keep it</Button></div>
      </Dialog>
    </>
  );
}
