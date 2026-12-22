import { useState } from "react";
import { Link } from "react-router-dom";
import { RecommendationPanel } from "@/components/matching";
import { Empty, Failed, Loading, PageHeader } from "@/components/states";
import { ActionTag, Basis } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/useApi";
import { ACTION_KEYS, ACTIONS, cn, dzd, fullSize } from "@/lib/utils";
import type { Action, Item, Recommendation } from "@/types";

export default function Recommendations() {
  const { data, error, reload } = useApi<(Recommendation & { item: Item })[]>("/recovery/recommendations");
  const [filter, setFilter] = useState<Action | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  if (error && !data) return <Failed message={error.message} retry={reload} />;
  const list = data?.filter((r) => !filter || r.action === filter) ?? [];
  const current = list.find((r) => r.item.id === picked) ?? list[0];
  return (
    <>
      <PageHeader title="The best next step for each lot">Four options are scored for every leftover. Pick a lot to see where the points come from.</PageHeader>
      {!data ? <Loading /> : !data.length ? <Empty title="No wood in stock" action={<Button asChild><Link to="/app/scanner">Scan leftovers</Link></Button>}>Recommendations appear as soon as a material is in your inventory.</Empty> : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {ACTION_KEYS.map((a) => {
              const group = data.filter((r) => r.action === a);
              return (
                <button key={a} type="button" aria-pressed={filter === a} disabled={!group.length} onClick={() => { setFilter(filter === a ? null : a); setPicked(null); }} className={cn("rounded-3xl border bg-card p-5 text-left shadow-card transition enabled:hover:-translate-y-0.5 disabled:opacity-60", filter === a && "border-pine ring-2 ring-pine")}>
                  <span className="flex items-center gap-2 font-semibold"><i className="size-3 rounded-[4px]" style={{ background: ACTIONS[a].color }} aria-hidden />{ACTIONS[a].name}</span>
                  <span className="mt-3 block font-display text-[34px] leading-none">{group.length}</span><span className="tnum mt-1.5 block text-sm text-soft">{a === "recycle" ? "value not estimated" : `≈ ${dzd(group.reduce((s, r) => s + r.estimated_value_dzd, 0))}`}</span>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
            <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 max-xl:order-2">
              {list.map((r) => (
                <li key={r.item.id}><button type="button" aria-pressed={current?.item.id === r.item.id} onClick={() => { setPicked(r.item.id); if (window.innerWidth < 1280) document.getElementById("advice")?.scrollIntoView(); }} className={cn("flex w-full items-center gap-3 rounded-2xl border border-transparent p-2.5 text-left transition hover:bg-sand/60", current?.item.id === r.item.id && "border-line bg-card shadow-card")}>
                  {r.item.image_url ? <img src={r.item.image_url} alt="" className="size-14 shrink-0 rounded-xl object-cover" /> : <span className="size-14 shrink-0 rounded-xl bg-sand" />}
                  <span className="min-w-0 flex-1"><b className="block truncate">{r.item.title}</b><span className="tnum text-sm text-soft">{fullSize(r.item)}</span></span><ActionTag value={r.action} />
                </button></li>
              ))}
            </ul>
            {current && (
              <div id="advice" className="min-w-0 scroll-mt-20" key={current.item.id}>
                <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2"><h2 className="mr-auto text-[28px]">{current.item.title}</h2>{current.action !== "recycle" && <span className="flex items-center gap-2">≈ <b className="tnum">{dzd(current.estimated_value_dzd)}</b><Basis kind="estimate" /></span>}</div>
                <RecommendationPanel rec={current}><Button asChild variant="honey"><Link to={`/app/inventory/${current.item.id}`}>Open this material and act</Link></Button></RecommendationPanel>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
