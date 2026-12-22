import { Layers, Plus, ScanLine, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { conditionOptions, ItemDialog, materialOptions } from "@/components/forms";
import { Empty, Failed, Loading, PageHeader } from "@/components/states";
import { ActionTag, Basis, ConditionTag, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { useApi } from "@/hooks/useApi";
import { cn, dzd, fullSize, plural } from "@/lib/utils";
import type { Item } from "@/types";

const STATUS = { available: "In stock", listed: "On the marketplace", recovered: "Recovered" };

export default function Inventory() {
  const nav = useNavigate();
  const [f, setF] = useState({ q: "", material: "", condition: "", status: "in_stock" });
  const [adding, setAdding] = useState(false);
  const q = useDeferredValue(f.q);
  const { data, error, reload } = useApi<Item[]>(`/inventory?${new URLSearchParams({ ...f, q })}`);
  const filtered = !!(f.q || f.material || f.condition || f.status !== "in_stock");
  return (
    <>
      <PageHeader title="Your wood inventory" actions={<><Button variant="outline" onClick={() => setAdding(true)}><Plus /> Add by hand</Button><Button asChild><Link to="/app/scanner"><ScanLine /> Scan wood</Link></Button></>}>
        {data && f.status === "in_stock" ? `${plural(data.reduce((a, i) => a + i.quantity, 0), "piece")} ready for a second life.` : "Every leftover you recorded, with its best next step."}
      </PageHeader>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-soft" /><Input type="search" aria-label="Search the inventory" placeholder="Search by name, note or place" className="pl-10" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></div>
        <Select label="Material" value={f.material} onChange={(material) => setF({ ...f, material })} options={[{ value: "", label: "All materials" }, ...materialOptions]} />
        <Select label="Condition" value={f.condition} onChange={(condition) => setF({ ...f, condition })} options={[{ value: "", label: "Any condition" }, ...conditionOptions]} />
        <Select label="Status" value={f.status} onChange={(status) => setF({ ...f, status })} options={[{ value: "in_stock", label: "All in stock" }, { value: "available", label: "Not listed" }, { value: "listed", label: "On the marketplace" }, { value: "recovered", label: "Recovered" }]} />
      </div>
      {error && !data ? <Failed message={error.message} retry={reload} /> : !data ? <Loading rows={6} /> : !data.length ? (
        filtered ? <Empty title="Nothing matches these filters" action={<Button variant="outline" onClick={() => setF({ q: "", material: "", condition: "", status: "in_stock" })}>Clear filters</Button>}>Try another word or material.</Empty>
          : <Empty title="No wood recorded yet" action={<Button asChild><Link to="/app/scanner">Scan your first leftovers</Link></Button>}>Take a photo of the pieces that lean against the wall.</Empty>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((i) => (
            <li key={i.id} className="min-w-0"><Link to={`/app/inventory/${i.id}`} className={cn("group flex h-full flex-col overflow-hidden rounded-3xl border bg-card shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-lift", i.status === "recovered" && "[&_img]:opacity-60 [&_img]:grayscale-[.5]")}>
              <div className="relative h-44 overflow-hidden bg-sand">
                {i.image_url ? <img src={i.image_url} alt="" loading="lazy" className="size-full object-cover transition duration-700 group-hover:scale-105" /> : <div className="grid size-full place-items-center text-soft"><Layers className="size-9" /></div>}
                {i.status !== "available" && <span className="absolute right-3 top-3 rounded-full bg-forest px-3 py-1 text-[13px] font-semibold text-white">{STATUS[i.status]}</span>}
                {i.best_match_score !== null && <span className="absolute bottom-3 left-3 rounded-full bg-honey px-3 py-1 text-[13px] font-bold text-forest">{i.best_match_score}/100 match</span>}
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h2 className="font-sans text-[17px] font-semibold leading-snug tracking-normal">{i.title}</h2>
                <p className="tnum mt-1 text-[15px] text-soft">{fullSize(i)}, {i.quantity || i.quantity_recovered} pcs</p>
                <div className="mt-3 flex flex-wrap gap-1.5"><MaterialTag code={i.material_code} /><ConditionTag value={i.condition} />{i.is_demo && <Basis kind="demo" label="Demo" />}</div>
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">{i.recommended_action ? <ActionTag value={i.recommended_action} className="border-0 bg-transparent px-0" /> : <span className="text-sm text-soft">{i.usability.label}</span>}<span className="tnum text-sm text-soft">≈ {dzd(i.estimated_unit_value_dzd)} / piece</span></div>
              </div>
            </Link></li>
          ))}
        </ul>
      )}
      <ItemDialog open={adding} onClose={() => setAdding(false)} onSaved={(i) => nav(`/app/inventory/${i.id}`)} />
    </>
  );
}
