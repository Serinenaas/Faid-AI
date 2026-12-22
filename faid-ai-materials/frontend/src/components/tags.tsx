import { CircleAlert, CircleCheck, CircleHelp, CircleMinus, FlaskConical, PencilRuler, Repeat2, Recycle, Ruler, Scissors, ShoppingBag, Sparkles, SquareFunction, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Tip } from "@/components/ui/misc";
import { ACTIONS, cn, CONDITIONS, MATERIALS } from "@/lib/utils";
import type { Action, Condition, MaterialCode } from "@/types";

const pill = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold [&_svg]:size-3.5";

export const MaterialTag = ({ code, className }: { code: MaterialCode; className?: string }) => (
  <span className={cn(pill, "border bg-card text-ink", className)}>
    <i className="size-2.5 rounded-[3px] ring-1 ring-black/15" style={{ background: MATERIALS[code].swatch }} aria-hidden />{MATERIALS[code].name}
  </span>
);

const COND: Record<Condition, [LucideIcon, string]> = {
  good: [CircleCheck, "bg-sage-soft text-pine"], worn: [CircleMinus, "bg-[#f5e6c8] text-[#6d4a0c]"],
  damaged: [CircleAlert, "bg-[#f4dcd5] text-[#84271c]"], uncertain: [CircleHelp, "bg-sand text-soft"],
};
export function ConditionTag({ value }: { value: Condition }) {
  const [Icon, tone] = COND[value];
  return <span className={cn(pill, tone)}><Icon aria-hidden />{CONDITIONS[value]}</span>;
}

export const ACTION_ICONS: Record<Action, LucideIcon> = { reuse: Scissors, sell: ShoppingBag, exchange: Repeat2, recycle: Recycle };
export function ActionTag({ value, className }: { value: Action; className?: string }) {
  const Icon = ACTION_ICONS[value];
  return <span className={cn(pill, "border bg-card text-ink", className)}><Icon style={{ color: ACTIONS[value].color }} aria-hidden />{ACTIONS[value].name}</span>;
}

/** Says where a figure comes from. Used next to every number that could mislead. */
const BASIS = {
  model: [Sparkles, "Model output", "Returned by a neural network running on this computer. It can be wrong.", "bg-forest text-[#f3d9a4]"],
  rule: [SquareFunction, "Rule", "Calculated by fixed, readable rules. No trained model is involved.", "bg-sage-soft text-pine"],
  estimate: [Ruler, "Estimate", "Depends on assumptions you can change in Settings. It is not a measured value.", "bg-[#f5e6c8] text-[#6d4a0c]"],
  measured: [PencilRuler, "From records", "Added up from the materials and recoveries saved in FAÏD AI.", "bg-sage-soft text-pine"],
  demo: [FlaskConical, "Demo data", "Fictional example loaded with the application.", "bg-sand text-[#5b4a30]"],
} as const;
export function Basis({ kind, label, className }: { kind: keyof typeof BASIS; label?: ReactNode; className?: string }) {
  const [Icon, text, help, tone] = BASIS[kind];
  return (
    <Tip text={help}>
      <span tabIndex={0} className={cn(pill, "cursor-help px-2 py-0.5 text-xs", tone, className)}><Icon aria-hidden />{label ?? text}</span>
    </Tip>
  );
}
