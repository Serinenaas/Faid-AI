import { MessageCircle, ScanLine } from "lucide-react";
import { Link } from "react-router-dom";
import { More } from "@/components/matching";
import { Failed } from "@/components/states";
import { ActionTag, Basis, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/misc";
import { GrowthRings, ScoreRing, SplitBar } from "@/components/visuals";
import { useApi } from "@/hooks/useApi";
import { ACTIONS, ago, dzd, fullSize, kg, pct, plural } from "@/lib/utils";
import type { Dashboard as Data } from "@/types";

export default function Dashboard() {
  const { data, error, reload } = useApi<Data>("/dashboard");
  if (error && !data) return <Failed message={error.message} retry={reload} />;
  if (!data) return <div className="grid gap-5" role="status" aria-label="Loading"><Skeleton className="h-[420px]" /><div className="grid gap-5 lg:grid-cols-2"><Skeleton className="h-80" /><Skeleton className="h-80" /></div></div>;
  const { stats: s, user } = data;
  // Show each material once, with its best match.
  const seen = new Set<number>();
  const top = data.opportunities.filter((m) => !seen.has(m.item.id) && seen.add(m.item.id));
  const potential = data.recommendations.reduce((a, r) => a + r.estimated_value_dzd, 0);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section className="rings overflow-hidden rounded-[32px] bg-forest bg-[position:112%_center] text-white">
        <div className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <h1 className="text-[clamp(34px,4.4vw,52px)] leading-[1.04]">Hello {user.name.split(" ")[0]}, {top.length ? `${plural(top.length, "leftover")} already ${top.length === 1 ? "has" : "have"} a match.` : "scan a leftover to find it a use."}</h1>
            <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4">
              <Stat label="Recovered" value={kg(s.recovered.mass_kg)} />
              <Stat label="Recovery rate" value={s.recovery_rate === null ? "–" : pct(s.recovery_rate)} />
              <Stat label="In stock" value={plural(s.in_stock.pieces, "piece")} />
              <Stat label="Value recovered" value={dzd(s.value_dzd)} />
            </dl>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild variant="honey" size="lg"><Link to="/app/scanner"><ScanLine /> Scan new wood</Link></Button>
              <Button asChild variant="glass" size="lg"><Link to="/app/matching">Review matches</Link></Button>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">{s.records.demo > 0 && <Basis kind="demo" label={`Includes ${s.records.demo} demo records`} className="bg-white/12 text-sage-soft" />}<Basis kind="estimate" label="Value is partly estimated" className="bg-white/12 text-[#f3d9a4]" /></div>
          </div>
          <GrowthRings rows={s.monthly} className="mx-auto w-full max-w-[330px]" />
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[1.25fr_1fr]">
        <Card className="p-6 sm:p-7">
          <Head title="Best opportunities" to="/app/matching" link="All matches" />
          <ul className="mt-3 divide-y">
            {top.slice(0, 4).map((m) => (
              <li key={m.id}><Link to={`/app/inventory/${m.item.id}`} className="-mx-3 flex items-center gap-4 rounded-2xl px-3 py-4 transition hover:bg-sand/50">
                <ScoreRing value={m.score} size={58} />
                <div className="min-w-0 flex-1"><p className="font-semibold leading-snug">{m.details.headline}</p><p className="mt-0.5 text-[15px] text-soft">{m.item.title}</p></div>
                <div className="hidden text-right sm:block"><b className="tnum block">{dzd(m.details.benefit_dzd)}</b><span className="text-sm text-soft">estimate</span></div>
              </Link></li>
            ))}
            {!top.length && <li className="py-6 text-soft">No open match. Scan a leftover or add a production order.</li>}
          </ul>
        </Card>
        <Card className="p-6 sm:p-7">
          <Head title="What to do next" to="/app/recommendations" link="All advice" />
          {potential > 0 && <p className="mt-1 text-soft">About <b className="tnum text-ink">{dzd(potential)}</b> is waiting in these {data.recommendations.length} lots.</p>}
          <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-1">
            {data.recommendations.map((r) => (
              <li key={r.item.id}><Link to={`/app/inventory/${r.item.id}`} className="-mx-2 flex items-center gap-3 rounded-2xl p-2 transition hover:bg-sand/50">
                {r.item.image_url ? <img src={r.item.image_url} alt="" className="size-14 shrink-0 rounded-xl object-cover" /> : <span className="size-14 shrink-0 rounded-xl bg-sand" />}
                <span className="min-w-0 flex-1"><b className="block truncate">{r.item.title}</b><span className="tnum text-sm text-soft">{fullSize(r.item)}, {r.item.quantity} pcs</span></span><ActionTag value={r.action} />
              </Link></li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="p-6 sm:p-7">
        <Head title="Where the recovered wood went" to="/app/analytics" link="Full analytics" />
        <SplitBar className="mt-5" parts={s.actions.map((a) => ({ label: ACTIONS[a.action].done, value: a.mass_kg, color: ACTIONS[a.action].color, text: kg(a.mass_kg) }))} />
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Card className="p-6 sm:p-7">
          <Head title="Recent scans" to="/app/scanner" link="New scan" />
          <div className="mt-4 grid grid-cols-2 gap-4">
            {data.scans.slice(0, 4).map((x) => (
              <Link key={x.id} to={`/app/scanner?scan=${x.id}`} className="group min-w-0"><div className="overflow-hidden rounded-2xl"><img src={x.image_url} alt="" className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-105" /></div>
                <p className="mt-2 font-semibold">{plural(x.detections.length, "piece")} found</p><p className="text-sm text-soft">{ago(x.created_at)}</p></Link>
            ))}
          </div>
        </Card>
        <Card className="p-6 sm:p-7">
          <Head title="Marketplace activity" to="/app/marketplace" link="Marketplace" />
          <ul className="mt-3 divide-y">
            {data.interests.map((i) => (
              <li key={`i${i.id}`}><Link to={`/app/marketplace/${i.listing_id}`} className="flex gap-3 rounded-xl py-3.5 hover:text-pine"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-sage-soft text-pine"><MessageCircle className="size-5" /></span><span className="min-w-0"><b>{i.user.workshop}</b> asked about “{i.listing_title}”<span className="block text-sm text-soft">{ago(i.created_at)}</span></span></Link></li>
            ))}
            {data.new_listings.slice(0, 3).map((l) => (
              <li key={l.id}><Link to={`/app/marketplace/${l.id}`} className="flex items-center gap-3 rounded-xl py-3.5 hover:text-pine">{l.image_url && <img src={l.image_url} alt="" className="size-10 shrink-0 rounded-full object-cover" />}<span className="min-w-0 flex-1"><b className="block truncate">{l.title}</b><span className="text-sm text-soft">{l.price_dzd ? dzd(l.price_dzd) : "Free"}, {l.city}</span></span><MaterialTag code={l.material_code} className="hidden sm:inline-flex" /></Link></li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
const Stat = ({ label, value }: { label: string; value: string }) => <div><dt className="text-[15px] text-sage">{label}</dt><dd className="tnum mt-1 whitespace-nowrap font-display text-[26px] leading-none">{value}</dd></div>;
const Head = ({ title, to, link }: { title: string; to: string; link: string }) => <div className="flex items-baseline justify-between gap-4"><h2 className="text-[26px] leading-tight">{title}</h2><More to={to}>{link}</More></div>;
