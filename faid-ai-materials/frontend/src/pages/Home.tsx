import { ChevronRight, MessageCircle, ScanLine } from "lucide-react";
import { Link } from "react-router-dom";
import { ListingCard } from "@/components/ListingCard";
import { More } from "@/components/matching";
import { Failed } from "@/components/states";
import { ActionTag, Basis } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/misc";
import { useApi } from "@/hooks/useApi";
import { dzd, kg, pct, plural, size } from "@/lib/utils";
import type { Dashboard } from "@/types";

export default function Home() {
  const { data, error, reload } = useApi<Dashboard>("/dashboard");
  if (error && !data) return <Failed message={error.message} retry={reload} />;
  if (!data) return <div role="status" aria-label="Loading" className="grid gap-4"><Skeleton className="h-14" /><Skeleton className="h-52" /><Skeleton className="h-80" /></div>;
  const { stats: s, user } = data;
  const matched = new Set(data.opportunities.map((m) => m.item.id)).size;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <header className="flex items-center justify-between"><div><p className="text-soft">{user.workshop}</p><h1 className="text-[32px] leading-tight">Hello {user.name.split(" ")[0]}</h1></div>
        <Link to="/app/settings" aria-label="Settings" className="grid size-12 place-items-center rounded-full bg-honey font-display text-xl text-forest">{user.name[0]}</Link></header>

      <section className="rings overflow-hidden rounded-[28px] bg-forest bg-[position:75%_40%] p-6 text-white">
        <h2 className="text-[28px] leading-[1.1]">Found a leftover?</h2>
        <p className="mt-1.5 text-sage-soft">One photo gives its size, a material suggestion and its best use.</p>
        <Button asChild variant="honey" size="lg" className="mt-5 w-full"><Link to="/app/scan"><ScanLine /> Scan a leftover</Link></Button>
      </section>

      <Link to="/app/impact" className="grid grid-cols-3 divide-x rounded-3xl border bg-card py-4 shadow-card">
        {[["Recovered", kg(s.recovered.mass_kg)], ["Rate", s.recovery_rate === null ? "–" : pct(s.recovery_rate)], ["Value, DZD", dzd(s.value_dzd).replace(/\sDZD$/, "")]].map(([k, v]) => <div key={k} className="px-2 text-center"><b className="tnum block whitespace-nowrap font-display text-[21px] font-normal leading-none">{v}</b><span className="mt-1.5 block text-[13px] text-soft">{k}</span></div>)}
      </Link>
      {s.records.demo > 0 && <div className="-mt-3 flex flex-wrap gap-1.5"><Basis kind="demo" label="Includes demo data" /><Basis kind="estimate" label="Value partly estimated" /></div>}

      {matched > 0 && <Link to="/app/matches" className="flex items-center gap-4 rounded-3xl bg-sage-soft p-4 pl-5"><span className="font-display text-[40px] leading-none text-pine">{matched}</span><span className="min-w-0 flex-1 leading-snug"><b>{matched === 1 ? "leftover has" : "leftovers have"} a match</b><span className="block text-[15px] text-soft">See who needs {matched === 1 ? "it" : "them"}</span></span><ChevronRight className="text-pine" /></Link>}

      <section><Head title="What to do next" to="/app/stock" />
        <Card className="mt-3 divide-y px-4">
          {data.recommendations.slice(0, 4).map((r) => (
            <Link key={r.item.id} to={`/app/stock/${r.item.id}`} className="flex items-center gap-3 py-3">
              {r.item.image_url ? <img src={r.item.image_url} alt="" className="size-14 shrink-0 rounded-xl object-cover" /> : <span className="size-14 shrink-0 rounded-xl bg-sand" />}
              <span className="min-w-0 flex-1"><b className="block truncate">{r.item.title}</b><span className="tnum text-sm text-soft">{size(r.item)}, {plural(r.item.quantity, "piece")}</span></span><ActionTag value={r.action} />
            </Link>
          ))}
          {!data.recommendations.length && <p className="py-5 text-soft">Nothing in stock. Scan your first leftover.</p>}
        </Card>
      </section>

      {data.interests.length > 0 && <section><h2 className="text-[24px]">Messages</h2><Card className="mt-3 divide-y px-4">{data.interests.slice(0, 2).map((i) => <Link key={i.id} to={`/app/market/${i.listing_id}`} className="flex items-center gap-3 py-3.5"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-sage-soft text-pine"><MessageCircle className="size-5" /></span><span className="min-w-0 text-[15px] leading-snug"><b>{i.user.workshop}</b> asked about “{i.listing_title}”</span></Link>)}</Card></section>}

      <section className="min-w-0"><Head title="New on the market" to="/app/market" />
        <div className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-3">{data.new_listings.map((l) => <div key={l.id} className="w-44 shrink-0 snap-start scroll-ml-4"><ListingCard listing={l} /></div>)}</div>
      </section>
    </div>
  );
}
const Head = ({ title, to }: { title: string; to: string }) => <div className="flex items-baseline justify-between gap-4"><h2 className="text-[24px]">{title}</h2><More to={to}>See all</More></div>;
