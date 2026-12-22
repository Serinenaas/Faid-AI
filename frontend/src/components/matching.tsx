import { ArrowRight, Check, ChevronDown, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ACTION_ICONS, ActionTag, Basis, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Card, Field, Input, Switch } from "@/components/ui/misc";
import { CutPlan, ScoreRing } from "@/components/visuals";
import { ACTIONS, cn, dzd, num, plural, size } from "@/lib/utils";
import { api } from "@/services/api";
import type { Item, Match, MatchDetails, Recommendation, RecoveryRecord } from "@/types";

const KEYS: Record<string, string> = { material: "Material", dimensions: "Dimensions", thickness: "Thickness", condition: "Condition", location: "Location", availability: "Availability", price: "Price" };

export function Breakdown({ details }: { details: MatchDetails }) {
  return (
    <ul className="grid gap-3">
      {details.breakdown.map((b) => (
        <li key={b.key} className="grid gap-x-4 gap-y-1 sm:grid-cols-[104px_1fr]">
          <span className="text-sm font-semibold">{KEYS[b.key]}</span>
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

export function MatchCard({ match, onChange, showItem = true, open: initial = false }: { match: Match; onChange: () => void; showItem?: boolean; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const { details: d, requirement: r, item } = match;
  async function dismiss() {
    setBusy(true);
    try { await api.post(`/matching/${match.id}/dismiss`); toast("Match dismissed"); onChange(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Card className="animate-rise overflow-hidden">
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_270px]">
        <div className="flex min-w-0 flex-col">
          <div className="flex gap-4">
            <ScoreRing value={match.score} />
            <div className="min-w-0">
              <h3 className="font-display text-[22px] leading-tight">{d.headline}</h3>
              <p className="mt-1 text-soft">{r.purpose || r.title}{r.kind !== "internal" && `, ${r.city}`}</p>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-3 text-[15px] sm:grid-cols-3">
            {showItem && <div className="min-w-0"><dt className="text-sm text-soft">You have</dt><dd className="font-semibold"><Link className="underline decoration-sage underline-offset-4 hover:decoration-moss" to={`/app/inventory/${item.id}`}>{item.title}</Link></dd></div>}
            <div><dt className="text-sm text-soft">They need</dt><dd className="tnum font-semibold">{plural(r.quantity - r.quantity_fulfilled, "piece")}, {size(r)}</dd></div>
            <div><dt className="text-sm text-soft">{d.benefit_label}</dt><dd className="tnum font-semibold">{dzd(d.benefit_dzd)}</dd></div>
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <ActionTag value={d.action as Item["recommended_action"] & string} /><MaterialTag code={r.material_code} />
            {r.is_demo && <Basis kind="demo" />}
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
            <Button onClick={() => setConfirm(true)}><Check /> {d.action === "reuse" ? "Use it for this order" : d.action === "sell" ? "Record the sale" : "Record the swap"}</Button>
            <Button variant="outline" onClick={() => setOpen(!open)} aria-expanded={open}>Why it matches <ChevronDown className={cn("transition", open && "rotate-180")} /></Button>
            <Button variant="ghost" onClick={dismiss} loading={busy}><X /> Dismiss</Button>
          </div>
        </div>
        <CutPlan plan={d.cut_plan} className="max-h-56 self-center" />
      </div>
      {open && <div className="animate-pop border-t bg-paper/60 p-5 sm:p-6"><Breakdown details={d} /></div>}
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

/** The four options side by side, with the points behind each one. */
export function RecommendationPanel({ rec, children }: { rec: Recommendation; children?: React.ReactNode }) {
  const [view, setView] = useState(rec.action);
  const chosen = rec.scores.find((s) => s.action === view) ?? rec.scores[0];
  const Icon = ACTION_ICONS[rec.action];
  return (
    <Card className="overflow-hidden border-0 bg-forest text-white">
      <div className="rings bg-[position:115%_-240px] p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-honey text-forest"><Icon className="size-6" /></span>
          <h2 className="text-[28px] leading-tight">{rec.title}</h2><Basis kind="rule" className="ml-auto bg-white/12 text-sage-soft" />
        </div>
        <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed text-sage-soft">{rec.explanation}</p>
        {children && <div className="mt-5 flex flex-wrap gap-2.5">{children}</div>}
      </div>
      <div className="grid gap-6 border-t border-white/12 bg-forest-2 p-6 sm:p-8 md:grid-cols-[1fr_1.25fr]">
        <div role="group" aria-label="Compare the four options" className="grid content-start gap-1.5">
          {rec.scores.map((s) => (
            <button key={s.action} type="button" aria-pressed={view === s.action} onClick={() => setView(s.action)} className={cn("grid grid-cols-[84px_1fr_34px] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/8", view === s.action && "bg-white/12")}>
              <span className="font-semibold">{ACTIONS[s.action].name}</span>
              <span className="h-2 rounded-full bg-white/15"><span className={cn("block h-full rounded-full", s.action === rec.action ? "bg-honey" : "bg-sage")} style={{ width: `${s.score}%` }} /></span>
              <span className="tnum text-right text-sm">{s.score}</span>
            </button>
          ))}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-sage">Points for “{ACTIONS[chosen.action].name}”</h3>
          <ul className="mt-2.5 grid gap-2 text-[15px]">
            {chosen.factors.map((f) => (
              <li key={f.text} className="grid grid-cols-[38px_1fr] gap-2"><span className={cn("tnum font-bold", f.points > 0 ? "text-honey" : "text-sage")}>{f.points > 0 ? `+${f.points}` : f.points === 0 ? "0" : `−${-f.points}`}</span><span className="text-sage-soft">{f.text}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}

export const More = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <Link to={to} className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded font-semibold text-pine">{children}<ArrowRight className="size-4 transition group-hover:translate-x-1" /></Link>
);
