import { ClipboardList, Plus, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { RequirementDialog } from "@/components/forms";
import { Breakdown, MatchCard } from "@/components/matching";
import { Empty, Failed, Loading, PageHeader } from "@/components/states";
import { Basis, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CutPlan, ScoreRing } from "@/components/visuals";
import { useApi } from "@/hooks/useApi";
import { ACTION_KEYS, ACTIONS, date, dzd, fullSize, num, plural } from "@/lib/utils";
import { api } from "@/services/api";
import type { Match, Requirement, Sourcing } from "@/types";

export default function Matching() {
  const matches = useApi<Match[]>("/matching/opportunities?limit=200");
  const sourcing = useApi<Sourcing[]>("/matching/sourcing");
  const needs = useApi<Requirement[]>("/requirements");
  const method = useApi<{ weights: Record<string, number>; min_score: number; kerf_cm: number }>("/matching/method");
  const [action, setAction] = useState("");
  const [limit, setLimit] = useState(8);
  const [adding, setAdding] = useState(false);
  const reload = () => { void matches.reload(); void sourcing.reload(); void needs.reload(); };
  const shown = matches.data?.filter((m) => !action || m.details.action === action);
  async function cancel(id: number) {
    try { await api.del(`/requirements/${id}`); toast("Order removed"); reload(); } catch (e) { toast.error((e as Error).message); }
  }
  const own = needs.data?.filter((n) => n.kind === "internal") ?? [], others = needs.data?.filter((n) => n.kind !== "internal") ?? [];
  return (
    <>
      <PageHeader title="Who needs your wood" actions={<Button onClick={() => setAdding(true)}><Plus /> Add a production order</Button>}>Your leftovers compared with open orders. The drawing shows how the needed part fits in your board.</PageHeader>
      <Tabs defaultValue="matches">
        <TabsList><TabsTrigger value="matches">Matches {matches.data && `(${matches.data.length})`}</TabsTrigger><TabsTrigger value="source">Wood for my orders {sourcing.data && `(${sourcing.data.length})`}</TabsTrigger><TabsTrigger value="needs">Open requests {needs.data && `(${needs.data.length})`}</TabsTrigger></TabsList>
        <TabsContent value="matches">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <Select label="Filter by action" className="w-56" value={action} onChange={setAction} options={[{ value: "", label: "Every opportunity" }, ...ACTION_KEYS.filter((a) => a !== "recycle").map((a) => ({ value: a, label: ACTIONS[a].name }))]} />
            {method.data && <p className="flex items-center gap-2 text-sm text-soft"><Basis kind="rule" />{Object.entries(method.data.weights).map(([k, v]) => `${k} ${v}`).join(", ")} points. Shown from {method.data.min_score}.</p>}
          </div>
          {matches.error && !matches.data ? <Failed message={matches.error.message} retry={reload} /> : !shown ? <Loading /> : shown.length ? (
            <div className="grid gap-5">{shown.slice(0, limit).map((m, i) => <MatchCard key={m.id} match={m} onChange={reload} open={i === 0} />)}{shown.length > limit && <Button variant="outline" className="justify-self-center" onClick={() => setLimit(limit + 8)}>Show {Math.min(8, shown.length - limit)} more</Button>}</div>
          ) : <Empty title="No match right now" action={<Button onClick={() => setAdding(true)}>Add a production order</Button>}>Add an order or scan more leftovers. Matches appear here as soon as something fits.</Empty>}
        </TabsContent>
        <TabsContent value="source">
          <p className="mb-5 max-w-2xl text-soft">Listings from other workshops that could supply your own production orders.</p>
          {!sourcing.data ? sourcing.error ? <Failed message={sourcing.error.message} retry={reload} /> : <Loading /> : sourcing.data.length ? (
            <div className="grid gap-5 lg:grid-cols-2">
              {sourcing.data.map((s) => (
                <Card key={`${s.listing.id}-${s.requirement.id}`} className="flex flex-col p-6">
                  <div className="flex gap-4"><ScoreRing value={s.details.score} /><div className="min-w-0"><h3 className="font-display text-[22px] leading-tight">{s.requirement.title}</h3><p className="mt-1 text-soft">{s.listing.title}, {s.listing.owner.workshop}, {s.listing.city}</p></div></div>
                  <CutPlan plan={s.details.cut_plan} className="mt-4 max-h-44" />
                  <details className="mt-3 rounded-2xl bg-paper px-4 py-3"><summary className="cursor-pointer font-semibold">Why it matches</summary><div className="mt-4"><Breakdown details={s.details} /></div></details>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5"><span className="text-[15px] text-soft">{s.details.benefit_label}: <b className="tnum text-ink">{dzd(s.details.benefit_dzd)}</b></span><Button asChild size="sm"><Link to={`/app/marketplace/${s.listing.id}`}>View listing</Link></Button></div>
                </Card>
              ))}
            </div>
          ) : <Empty title="Nothing on the marketplace fits">Your orders are checked against every active listing.</Empty>}
        </TabsContent>
        <TabsContent value="needs">
          {!needs.data ? needs.error ? <Failed message={needs.error.message} retry={reload} /> : <Loading /> : (
            <div className="grid gap-8">
              {([["Your production orders", own], ["Requests from other workshops", others]] as const).map(([t, list]) => (
                <section key={t}><h2 className="mb-4 text-[26px]">{t}</h2>
                  {list.length ? <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((n) => (
                    <li key={n.id}><Card className="h-full p-5">
                      <div className="flex items-start justify-between gap-2"><h3 className="text-[17px] font-semibold leading-snug">{n.title}</h3>{n.kind === "internal" ? <button type="button" aria-label={`Remove ${n.title}`} onClick={() => void cancel(n.id)} className="-mr-2 -mt-2 grid size-10 shrink-0 place-items-center rounded-full text-soft hover:bg-sand"><X className="size-4" /></button> : null}</div>
                      <p className="mt-0.5 text-[15px] text-soft">{n.kind === "internal" ? n.purpose || "Own production" : `${n.owner.workshop}, ${n.city}`}</p>
                      <p className="tnum mt-3 font-semibold">{plural(n.quantity - n.quantity_fulfilled, "piece")}, {fullSize(n)}</p>
                      <div className="mt-3 flex flex-wrap gap-1.5"><MaterialTag code={n.material_code} />{n.is_demo && <Basis kind="demo" label="Demo" />}</div>
                      <p className="mt-3 text-[15px] text-soft">{n.kind === "buy" ? `Pays up to ${num(n.max_price_dzd ?? 0)} DZD per piece` : n.kind === "exchange" ? `Offers ${n.exchange_offer}` : "For your own use"}{n.needed_by && `, needed by ${date(n.needed_by)}`}</p>
                    </Card></li>
                  ))}</ul> : <p className="flex items-center gap-2 text-soft"><ClipboardList className="size-5" />Nothing open.</p>}
                </section>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
      <RequirementDialog open={adding} onClose={() => setAdding(false)} onDone={reload} />
    </>
  );
}
