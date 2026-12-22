import { Layers, Plus, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ItemDialog } from "@/components/forms";
import { Empty, Failed } from "@/components/states";
import { ActionTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Card, Input, Skeleton } from "@/components/ui/misc";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApi } from "@/hooks/useApi";
import { cn, FAMILIES, MATERIALS, plural, size } from "@/lib/utils";
import type { Item } from "@/types";

export default function Inventory() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("in_stock");
  const [adding, setAdding] = useState(false);
  const [family, setFamily] = useState("");
  const { data: all, error, reload } = useApi<Item[]>(`/inventory?${new URLSearchParams({ q: useDeferredValue(q), status })}`);
  const data = all?.filter((i) => !family || MATERIALS[i.material_code].family === family);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <header className="flex items-center justify-between"><h1 className="text-[34px]">My stock</h1><Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus /> Add by hand</Button></header>
      <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-soft" /><Input type="search" aria-label="Search my stock" placeholder="Search" className="pl-10" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Tabs value={status} onValueChange={setStatus}><TabsList className="grid w-full grid-cols-3"><TabsTrigger value="in_stock">In stock</TabsTrigger><TabsTrigger value="listed">For sale</TabsTrigger><TabsTrigger value="recovered">Recovered</TabsTrigger></TabsList></Tabs>
      <div role="group" aria-label="Filter by material" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">{[["", "All"], ...Object.entries(FAMILIES)].map(([k, n]) => <button key={k} type="button" aria-pressed={family === k} onClick={() => setFamily(k)} className={cn("h-10 shrink-0 rounded-full border bg-card px-4 text-[15px] font-semibold", family === k && "border-pine bg-pine text-white")}>{n}</button>)}</div>
      {error && !data ? <Failed message={error.message} retry={reload} /> : !data ? <Skeleton className="h-96" /> : !data.length ? (
        q || family ? <Empty title="Nothing found" action={<Button variant="outline" onClick={() => { setQ(""); setFamily(""); }}>Show everything</Button>}>Try another word or material.</Empty>
          : <Empty title={status === "in_stock" ? "No stock yet" : "Nothing here yet"} action={status === "in_stock" ? <Button asChild><Link to="/app/scan">Scan a piece</Link></Button> : undefined}>{status === "in_stock" ? "Scan your first leftover." : status === "listed" ? "Open a piece and publish it on the market." : "Pieces appear here when you reuse, sell, swap or recycle them."}</Empty>
      ) : (
        <Card className="divide-y px-4">{data.map((i) => (
          <Link key={i.id} to={`/app/stock/${i.id}`} className="flex items-center gap-3.5 py-3.5">
            {i.image_url ? <img src={i.image_url} alt="" loading="lazy" className="size-[68px] shrink-0 rounded-2xl object-cover" /> : <span className="grid size-[68px] shrink-0 place-items-center rounded-2xl bg-sand text-soft"><Layers /></span>}
            <span className="min-w-0 flex-1"><b className="line-clamp-2 leading-snug">{i.title}</b><span className="tnum mt-0.5 block text-sm text-soft">{size(i)}</span><span className="block text-sm text-soft">{MATERIALS[i.material_code].name}, {plural(i.quantity || i.quantity_recovered, "piece")}</span></span>
            <span className="grid justify-items-end gap-1.5">{i.recommended_action && <ActionTag value={i.recommended_action} />}{i.best_match_score !== null && <span className="text-[13px] font-semibold text-pine">{i.best_match_score}/100 match</span>}</span>
          </Link>
        ))}</Card>
      )}
      <ItemDialog open={adding} onClose={() => setAdding(false)} onSaved={(i) => nav(`/app/stock/${i.id}`)} />
    </div>
  );
}
