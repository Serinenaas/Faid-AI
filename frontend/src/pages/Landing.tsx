import { ArrowRight, Camera, CircleCheck, Handshake, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import hero from "@/assets/hero.jpg";
import { ListingCard } from "@/components/ListingCard";
import { Logo } from "@/components/Logo";
import { Basis, ConditionTag, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { CutPlan, DetectionOverlay, GrowthRings, ScoreRing, SplitBar } from "@/components/visuals";
import { useApi } from "@/hooks/useApi";
import { ACTION_KEYS, ACTIONS, cn, dzd, kg, num, pct } from "@/lib/utils";
import type { CutPlan as Plan, Listing, Overview, Scan } from "@/types";

const STEPS = [
  { icon: Camera, title: "Photograph the leftovers", text: "Lay the pieces flat and take one picture. A neural network outlines each piece." },
  { icon: CircleCheck, title: "Confirm what they are", text: "Texture rules suggest the material. You confirm it and add the size." },
  { icon: Handshake, title: "See who needs them", text: "Each piece is compared with your orders and with requests from other workshops." },
  { icon: TrendingUp, title: "Recover the value", text: "Reuse, sell, exchange or recycle. Every recovery updates your figures." },
];
// The example of the brief: a 120 × 60 leftover and a 100 × 50 request.
const EXAMPLE: Plan = { board: [120, 60], parts: [{ x: 0, y: 0, l: 100, w: 50 }], per_board: 1, offcut: [60, 19.6], offcut_side: "end", yield: 0.694 };

export default function Landing() {
  const scans = useApi<Scan[]>("/scanner/scans?limit=50");
  const listings = useApi<Listing[]>("/marketplace?owner=others");
  const stats = useApi<Overview>("/analytics/overview");
  const demos = (scans.data ?? []).filter((s) => s.is_demo && s.detections.length).filter((s, i, a) => a.findIndex((x) => x.image_url === s.image_url) === i);
  const o = stats.data;
  return (
    <div className="bg-paper">
      <div className="relative isolate overflow-hidden bg-forest text-white">
        <img src={hero} alt="" className="absolute inset-0 -z-20 size-full object-cover object-right" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(95deg,#12291f_12%,rgb(18_41_31/.86)_40%,rgb(18_41_31/.05)_82%)] max-lg:bg-forest/85" />
        <header className="mx-auto flex h-20 max-w-[1240px] items-center justify-between px-5 sm:px-8">
          <Logo />
          <nav className="flex items-center gap-7 text-[15px] font-medium" aria-label="Page">
            <a href="#how" className="hidden rounded hover:text-honey md:block">How it works</a><a href="#market" className="hidden rounded hover:text-honey md:block">Marketplace</a><a href="#impact" className="hidden rounded hover:text-honey md:block">Impact</a>
            <Button asChild variant="glass" size="sm"><Link to="/app">Open the app</Link></Button>
          </nav>
        </header>
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 pb-20 pt-10 sm:px-8 lg:min-h-[640px] lg:grid-cols-[1.05fr_1fr] lg:pb-24">
          <div className="animate-rise">
            <h1 className="text-[clamp(42px,6vw,74px)] leading-[1.01]">Turn Wood Waste Into Valuable Resources.</h1>
            <p className="mt-6 max-w-[46ch] text-[19px] leading-relaxed text-sage-soft">FAÏD AI finds wood leftovers in a photo, then connects each piece with an order, a buyer or a workshop that can use it.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild variant="honey" size="lg"><Link to="/app/scanner">Start Recovering Value <ArrowRight /></Link></Button>
              <Button asChild variant="glass" size="lg"><Link to="/app">See the live demo</Link></Button>
            </div>
          </div>
          <ScanPreview scans={demos} loading={scans.loading} />
        </div>
      </div>

      <section id="how" className="mx-auto max-w-[1240px] scroll-mt-6 px-5 py-20 sm:px-8 lg:py-28">
        <div className="grid gap-x-16 gap-y-5 lg:grid-cols-[1fr_1fr] lg:items-end">
          <h2 className="text-[clamp(32px,4.4vw,54px)] leading-[1.05]">A good offcut is lost when nobody knows it exists.</h2>
          <p className="max-w-[52ch] text-[18px] text-soft">Workshops cut full boards every day and set the rest aside. The next order often needs a piece that is already leaning against the wall. FAÏD AI makes that stock visible and puts it to work.</p>
        </div>
        <ol className="mt-14 grid gap-px overflow-hidden rounded-3xl border bg-line sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="bg-card p-7">
              <span className="grid size-12 place-items-center rounded-2xl bg-forest text-honey"><Icon className="size-6" /></span>
              <h3 className="mt-6 font-display text-[23px] leading-tight">{title}</h3><p className="mt-2 text-soft">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-sand/70">
        <div className="mx-auto grid max-w-[1240px] gap-5 px-5 py-20 sm:px-8 lg:grid-cols-12 lg:py-28">
          <h2 className="text-[clamp(32px,4.4vw,54px)] leading-[1.05] lg:col-span-12 lg:mb-6 lg:max-w-[18ch]">From a photo to a decision you can check.</h2>
          <article className="rings rounded-3xl bg-forest bg-[position:120%_-300px] p-7 text-white sm:p-9 lg:col-span-7">
            <div className="flex items-center gap-5"><ScoreRing dark value={95} size={88} /><div><h3 className="font-display text-[27px] leading-tight">Matching that shows its work</h3><p className="mt-1 text-sage-soft">Illustration: a 120 × 60 cm MDF leftover meets a request for 100 × 50 cm.</p></div></div>
            <CutPlan plan={EXAMPLE} dark className="mx-auto mt-6 max-h-72" />
            <p className="mt-5 max-w-[60ch] text-sage-soft">Material, size, thickness, condition, distance, quantity and price each earn points. The saw cut is counted, and the offcut goes back into your stock.</p>
          </article>
          <article className="flex flex-col rounded-3xl bg-card p-7 shadow-card sm:p-9 lg:col-span-5">
            <h3 className="font-display text-[27px] leading-tight">One clear recommendation</h3><p className="mt-2 text-soft">Four options are scored with rules you can read. Nothing is hidden in a black box.</p>
            <div className="mt-7 grid gap-7">
              {([["reuse", 99], ["sell", 74], ["exchange", 47], ["recycle", 5]] as const).map(([a, v]) => (
                <div key={a} className="grid grid-cols-[88px_1fr_30px] items-center gap-3"><b>{ACTIONS[a].name}</b><span className="h-4 rounded-full bg-sand"><span className="block h-full rounded-full" style={{ width: `${v}%`, background: ACTIONS[a].color }} /></span><span className="tnum text-right text-soft">{v}</span></div>
              ))}
            </div>
            <p className="mt-auto pt-7 text-[15px] text-soft">Example scores for a sound MDF panel that fits an open order.</p>
          </article>
          <article className="grid overflow-hidden rounded-3xl bg-card shadow-card sm:grid-cols-2 lg:col-span-12">
            <img src="/samples/oak_blocks.jpg" alt="Oak blocks on a workbench" loading="lazy" className="size-full max-h-80 object-cover" />
            <div className="self-center p-7 sm:p-10"><h3 className="font-display text-[27px] leading-tight">Honest about what a photo can tell</h3><p className="mt-3 text-soft">A picture has no scale and cannot prove what a board is made of. FAÏD AI labels every figure as a model output, a rule or an estimate, and you have the last word.</p><div className="mt-5 flex flex-wrap gap-2"><Basis kind="model" /><Basis kind="rule" /><Basis kind="estimate" /></div></div>
          </article>
        </div>
      </section>

      <section id="market" className="mx-auto max-w-[1240px] scroll-mt-6 px-5 py-20 sm:px-8 lg:py-28">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div><h2 className="text-[clamp(32px,4.4vw,54px)] leading-[1.05]">Wood that is looking for a workshop</h2><p className="mt-3 flex flex-wrap items-center gap-2 text-[17px] text-soft">Priced in dinars, sorted by distance if you like. <Basis kind="demo" /></p></div>
          <Button asChild variant="outline"><Link to="/app/marketplace">Browse the marketplace <ArrowRight /></Link></Button>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {listings.data ? listings.data.slice(0, 4).map((l) => <ListingCard key={l.id} listing={l} />) : listings.error ? <p className="text-soft">{listings.error.message}</p> : Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-96" />)}
        </div>
      </section>

      <section id="impact" className="scroll-mt-0 bg-forest-2 text-white">
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.15fr] lg:py-28">
          {o ? <GrowthRings rows={o.monthly} className="mx-auto w-full max-w-[440px]" /> : <Skeleton className="aspect-square bg-white/10" />}
          <div>
            <h2 className="text-[clamp(32px,4.4vw,54px)] leading-[1.05]">Six months of recovery, read like a tree.</h2>
            <p className="mt-4 max-w-[52ch] text-[18px] text-sage-soft">Each ring is a month. The thicker the ring, the more wood went back into use. This is the record of a demonstration workshop.</p>
            {o && (
              <>
                <dl className="mt-9 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-3">
                  {[["Wood recovered", kg(o.recovered.mass_kg)], ["Recovery rate", o.recovery_rate === null ? "–" : pct(o.recovery_rate)], ["Value recovered", dzd(o.value_dzd)]].map(([k, v]) => <div key={k}><dt className="text-sage">{k}</dt><dd className="tnum mt-1 font-display text-[30px] leading-none">{v}</dd></div>)}
                </dl>
                <SplitBar className="mt-9 [&_span]:text-sage-soft" parts={o.actions.map((a) => ({ label: ACTIONS[a.action].done, value: a.mass_kg, color: DARK[a.action], text: kg(a.mass_kg) }))} />
                <div className="mt-7 flex flex-wrap gap-2"><Basis kind="demo" /><Basis kind="estimate" label="Value is mostly estimated" /></div>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="relative isolate overflow-hidden bg-forest text-white">
        <img src={hero} alt="" loading="lazy" className="absolute inset-0 -z-20 size-full object-cover" /><div className="absolute inset-0 -z-10 bg-forest/55" />
        <div className="mx-auto max-w-[1240px] px-5 py-24 text-center sm:px-8 lg:py-32">
          <h2 className="mx-auto max-w-[16ch] text-[clamp(38px,5.6vw,68px)] leading-[1.02]">Give wood waste a second life.</h2>
          <Button asChild variant="honey" size="lg" className="mt-9"><Link to="/app/scanner">Start Recovering Value <ArrowRight /></Link></Button>
        </div>
      </section>
      <footer className="bg-forest text-sage"><div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[15px] sm:px-8"><Logo className="text-white" /><p>Hackathon MVP. Workshops, listings and history shown here are fictional, and the photos are 3D renders.</p></div></footer>
    </div>
  );
}
// Same hues as the light theme, lifted for the dark background.
const DARK = { reuse: "#4fa673", sell: "#e0a13a", exchange: "#6a9fd4", recycle: "#cf6f5c" } satisfies Record<(typeof ACTION_KEYS)[number], string>;

/** Shows stored results of real scans. Clicking a photo redraws its outlines. */
function ScanPreview({ scans, loading }: { scans: Scan[]; loading: boolean }) {
  const [i, setI] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const scan = scans[i % Math.max(1, scans.length)];
  useEffect(() => { setActive(null); }, [i]);
  if (!scan) return loading ? <Skeleton className="aspect-[4/3] bg-white/10" /> : <div className="overflow-hidden rounded-3xl shadow-lift"><img src="/samples/scan_mdf.jpg" alt="Wood offcuts on a workshop floor" /></div>;
  const d = scan.detections.find((x) => x.index === active) ?? scan.detections[0];
  return (
    <div className="animate-rise overflow-hidden rounded-[28px] bg-card text-ink shadow-[0_40px_80px_-30px_rgb(0_0_0/.7)] [animation-delay:120ms]">
      <div className="relative" key={scan.id}>
        <img src={scan.image_url} width={scan.width} height={scan.height} alt="Wood pieces outlined by the scanner" className="block h-auto w-full" />
        <DetectionOverlay width={scan.width} height={scan.height} detections={scan.detections} active={d.index} onPick={setActive} animate />
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 p-5">
        <div className="mr-auto"><p className="font-display text-[22px] leading-tight">{scan.detections.length} pieces found</p><p className="tnum text-[15px] text-soft">in {num(scan.duration_ms / 1000)} s on a standard CPU</p></div>
        <div className="flex gap-2">
          {scans.slice(0, 3).map((s, k) => <button key={s.id} type="button" aria-label={`Show scan ${k + 1}`} aria-pressed={k === i} onClick={() => setI(k)} className={cn("h-12 w-16 overflow-hidden rounded-lg ring-2 ring-transparent transition", k === i && "ring-honey")}><img src={s.image_url} alt="" className="size-full object-cover" /></button>)}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 border-t pt-4">
          <b>Piece {d.index}</b>{d.material_hint.material && <MaterialTag code={d.material_hint.material} />}<ConditionTag value={d.condition_hint.condition} /><Basis kind="rule" label="Suggested by rules" />
          
        </div>
      </div>
    </div>
  );
}
