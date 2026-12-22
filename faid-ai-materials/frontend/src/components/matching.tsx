import { ArrowRight, Check, ChevronDown, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ACTION_ICONS, Basis } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Card, Field, Input, Switch } from "@/components/ui/misc";
import { CutPlan, ScoreRing } from "@/components/visuals";
import { ACTIONS, cn, dzd, MATERIALS, num, plural, size } from "@/lib/utils";
import { api } from "@/services/api";
import type { Item, Match, MatchDetails, Recommendation, RecoveryRecord } from "@/types";

const KEYS: Record<string, string> = { material: "Material", dimensions: "Dimensions", gauge: "Thickness", condition: "Condition", location: "Location", availability: "Availability", price: "Price" };

export function Breakdown({ details, weight }: { details: MatchDetails; weight?: boolean }) {
  return (
    <ul className="grid gap-3">
      {details.breakdown.map((b) => (
        <li key={b.key} className="grid gap-x-4 gap-y-1 sm:grid-cols-[104px_1fr]">
          <span className="text-sm font-semibold">{b.key === "gauge" && weight ? "Weight" : KEYS[b.key]}</span>
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 rounded-full bg-sand"><div className="h-full rounded-full bg-moss" style={{ width: `${b.ratio * 100}%` }} /></div>
              <span className="tnum w-14 text-right text-[13px] text-soft">{num(b.points)} / {b.max}</span>
            </div>
            <p className="mt-1 text-[15px] leading-snug text-soft">{b.reason}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function MatchCard({ match, onChange, showItem = true }: { match: Match; onChange: () => void; showItem?: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const { details: d, requirement: r, item } = match;
  async function dismiss() {
    setBusy(true);
    try { await api.post(`/matching/${match.id}/dismiss`); toast("Match dismissed"); onChange(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Card className="overflow-hidden p-5">
      <div className="flex items-center gap-3.5">
        <ScoreRing value={match.score} size={60} />
        <div className="min-w-0"><h3 className="font-display text-[20px] leading-tight">{d.headline}</h3>
          <p className="mt-0.5 text-[15px] text-soft">{showItem ? <>From <Link className="font-semibold text-ink underline decoration-sage underline-offset-4" to={`/app/stock/${item.id}`}>{item.title}</Link></> : r.kind === "internal" ? r.purpose : `${r.city}${d.distance_km ? `, ~${Math.round(d.distance_km)} km` : ""}`}</p></div>
      </div>
      <CutPlan plan={d.cut_plan} className="mt-3 max-h-40" />
      <div className="mt-3 flex items-baseline justify-between gap-3 text-[15px]"><span className="text-soft">{plural(r.quantity - r.quantity_fulfilled, "piece")} of {size(r)}</span><b className="tnum">≈ {dzd(d.benefit_dzd)}</b></div>
      <Button className="mt-4 w-full" onClick={() => setConfirm(true)}><Check /> {d.action === "reuse" ? "Use it for this order" : d.action === "sell" ? "Record the sale" : "Record the swap"}</Button>
      <div className="mt-1 grid grid-cols-2"><Button variant="ghost" size="sm" onClick={() => setOpen(!open)} aria-expanded={open}>Why it fits <ChevronDown className={cn("transition", open && "rotate-180")} /></Button><Button variant="ghost" size="sm" onClick={dismiss} loading={busy}><X /> Dismiss</Button></div>
      {open && <div className="mt-4 animate-pop border-t pt-4"><Breakdown details={d} weight={MATERIALS[item.material_code].unit === "g/m²"} /></div>}
      <AcceptDialog match={match} open={confirm} onClose={() => setConfirm(false)} onDone={onChange} />
    </Card>
  );
}

function AcceptDialog({ match, open, onClose, onDone }: { match: Match; open: boolean; onClose: () => void; onDone: () => void }) {
  const [keep, setKeep] = useState(true);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const d = match.details;
  async function accept() {
    const v = value.trim() ? Number(value) : null;
    if (v !== null && (!Number.isInteger(v) || v < 0)) { toast.error("Enter the amount in whole dinars."); return; }
    setBusy(true);
    try {
      const r = await api.post<{ record: RecoveryRecord; offcut: Item | null }>(`/matching/${match.id}/accept`, { keep_offcut: keep, value_dzd: v });
      toast.success(`${plural(d.pieces_covered, "piece")} ${ACTIONS[r.record.action].done.toLowerCase()}`, { description: `${num(r.record.mass_kg)} kg recovered, ${dzd(r.record.value_dzd)} ${r.record.value_basis}.${r.offcut ? " The offcut is back in your stock." : ""}` });
      onClose(); onDone();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} title={d.headline} description={`This takes ${plural(d.boards_used, "piece")} of “${match.item.title}” out of stock.`}>
      <CutPlan plan={d.cut_plan} className="max-h-52" />
      <div className="mt-5 grid gap-4">
        {["a4_sheet", "phone_height"].includes(match.item.dimensions_source) && <p className="rounded-xl bg-[#f5e6c8] px-3.5 py-2.5 text-[15px] font-semibold text-[#6d4a0c]">This size was estimated from a photo. Measure the piece before you cut it.</p>}
        {match.item.fill < 0.9 && <p className="rounded-xl bg-sand/70 px-3.5 py-2.5 text-[15px]">The drawing assumes a full rectangle, but this piece is irregular. Try a paper template first.</p>}
        {MATERIALS[match.item.material_code].warning && <p className="rounded-xl bg-[#fbeee9] px-3.5 py-2.5 text-[15px] font-semibold text-danger">{MATERIALS[match.item.material_code].warning}</p>}
        {d.cut_plan.offcut && (
          <label className="flex items-center gap-3"><Switch checked={keep} onCheckedChange={setKeep} /><span>Keep the {size({ length_cm: d.cut_plan.offcut[0], width_cm: d.cut_plan.offcut[1] })} offcut in my inventory</span></label>
        )}
        <Field label={d.action === "sell" ? "Agreed price, total (DZD)" : "Real value, if known (DZD)"} hint={`Leave empty to save the estimate of ${dzd(d.benefit_dzd)}.`}>
          {(id) => <Input id={id} inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />}
        </Field>
        <Button onClick={accept} loading={busy}>Confirm and update my statistics</Button>
      </div>
    </Dialog>
  );
}

/** One clear answer. The four scores and their points open on demand. */
export function Advice({ rec, children }: { rec: Recommendation; children?: React.ReactNode }) {
  const [view, setView] = useState(rec.action);
  const chosen = rec.scores.find((s) => s.action === view) ?? rec.scores[0];
  const Icon = ACTION_ICONS[rec.action];
  return (
    <section className="rings overflow-hidden rounded-[28px] bg-forest bg-[position:120%_-320px] p-5 text-white">
      <div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-honey text-forest"><Icon className="size-6" /></span><h2 className="text-[24px] leading-tight">{rec.title}</h2></div>
      <p className="mt-3 text-[16px] leading-relaxed text-sage-soft">{rec.explanation}</p>
      {children && <div className="mt-4 grid gap-2">{children}</div>}
      <details className="group mt-4 border-t border-white/15 pt-3">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 font-semibold">Why this choice <Basis kind="rule" className="bg-white/12 text-sage-soft" /><ChevronDown className="ml-auto size-4 transition group-open:rotate-180" /></summary>
        <div role="group" aria-label="Compare the four options" className="mt-2 grid">
          {rec.scores.map((s) => (
            <button key={s.action} type="button" aria-pressed={view === s.action} onClick={() => setView(s.action)} className={cn("grid h-11 grid-cols-[84px_1fr_30px] items-center gap-3 rounded-xl px-2.5 text-left", view === s.action && "bg-white/12")}>
              <span className="font-semibold">{ACTIONS[s.action].name}</span>
              <span className="h-2 rounded-full bg-white/15"><span className={cn("block h-full rounded-full", s.action === rec.action ? "bg-honey" : "bg-sage")} style={{ width: `${s.score}%` }} /></span>
              <span className="tnum text-right text-sm">{s.score}</span>
            </button>
          ))}
        </div>
        <ul className="mt-3 grid gap-1.5 text-[15px]">
          {chosen.factors.map((f) => <li key={f.text} className="grid grid-cols-[36px_1fr] gap-2"><span className={cn("tnum font-bold", f.points > 0 ? "text-honey" : "text-sage")}>{f.points > 0 ? `+${f.points}` : f.points === 0 ? "0" : `−${-f.points}`}</span><span className="text-sage-soft">{f.text}</span></li>)}
        </ul>
      </details>
    </section>
  );
}

export const More = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <Link to={to} className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded font-semibold text-pine">{children}<ArrowRight className="size-4 transition group-hover:translate-x-1" /></Link>
);
