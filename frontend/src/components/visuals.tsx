import { useId, useMemo, useState } from "react";
import { cn, month, num } from "@/lib/utils";
import type { CutPlan as Plan, Detection, MonthRow } from "@/types";

/** Match score as a ring. The number is always written inside. */
export function ScoreRing({ value, size = 76, dark }: { value: number; size?: number; dark?: boolean }) {
  const r = 32, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 76 76" width={size} height={size} role="img" aria-label={`Match score ${value} out of 100`} className="shrink-0">
      <circle cx="38" cy="38" r={r} fill="none" strokeWidth="6" stroke={dark ? "rgb(255 255 255 / .16)" : "var(--color-sand)"} />
      <circle cx="38" cy="38" r={r} fill="none" strokeWidth="6" strokeLinecap="round" stroke={dark ? "var(--color-honey)" : "var(--color-moss)"}
        strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} transform="rotate(-90 38 38)" />
      <text x="38" y="45" textAnchor="middle" className="font-display" fontSize="22" fill={dark ? "#fff" : "var(--color-ink)"}>{value}</text>
    </svg>
  );
}

/** Scale drawing of the leftover board, the needed parts and the offcut that remains. */
export function CutPlan({ plan, className, dark }: { plan: Plan; className?: string; dark?: boolean }) {
  const id = useId();
  const [L, W] = plan.board;
  const pad = Math.max(L, W) * 0.09, f = Math.max(L, W * 1.6) * 0.045;
  const ink = dark ? "#f6f3ea" : "var(--color-ink)";
  const usedL = Math.max(...plan.parts.map((p) => p.x + p.l)), usedW = Math.max(...plan.parts.map((p) => p.y + p.w));
  const off = plan.offcut && (plan.offcut_side === "end" ? { x: usedL + 0.4, y: 0, w: L - usedL - 0.4, h: W } : { x: 0, y: usedW + 0.4, w: L, h: W - usedW - 0.4 });
  const label = `${num(L)} by ${num(W)} cm board with ${plan.parts.length} part(s) of ${num(plan.parts[0].l)} by ${num(plan.parts[0].w)} cm`;
  return (
    <svg viewBox={`${-pad} ${-pad} ${L + 2 * pad} ${W + 2 * pad}`} role="img" aria-label={label} className={cn("w-full", className)}>
      <defs><pattern id={id} width={f * 0.7} height={f * 0.7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d={`M0 0V${f}`} stroke="#8a6238" strokeOpacity=".45" strokeWidth={f * 0.12} /></pattern></defs>
      <rect width={L} height={W} fill="#d9bd93" />
      <rect width={L} height={W} fill={`url(#${id})`} />
      {off && <rect x={off.x} y={off.y} width={off.w} height={off.h} fill="#ead6b4" stroke="#8a6238" strokeWidth={f * 0.06} strokeDasharray={`${f * 0.35} ${f * 0.25}`} />}
      {plan.parts.map((p, i) => <rect key={i} x={p.x} y={p.y} width={p.l} height={p.w} fill="var(--color-moss)" stroke="#fffdf8" strokeWidth={f * 0.1} />)}
      {plan.parts[0].l > f * 6 && plan.parts[0].w > f * 1.4 &&
        <text x={plan.parts[0].x + plan.parts[0].l / 2} y={plan.parts[0].y + plan.parts[0].w / 2 + f * 0.35} textAnchor="middle" fontSize={f} fontWeight="700" fill="#fff">{num(plan.parts[0].l)} × {num(plan.parts[0].w)}</text>}
      <text x={L / 2} y={-pad * 0.3} textAnchor="middle" fontSize={f} fill={ink}>{num(L)} cm</text>
      <text x={-pad * 0.3} y={W / 2} textAnchor="middle" fontSize={f} fill={ink} transform={`rotate(-90 ${-pad * 0.3} ${W / 2})`}>{num(W)} cm</text>
      {off && off.w > f * 6 && off.h > f * 1.3 && <text x={off.x + off.w / 2} y={off.y + off.h / 2 + f * 0.35} textAnchor="middle" fontSize={f * 0.85} fill="#4d361d">Offcut to keep</text>}
    </svg>
  );
}

/** Outlines returned by the detector, drawn over the photo. */
export function DetectionOverlay({ width, height, detections, active, onPick, animate }: {
  width: number; height: number; detections: Detection[]; active?: number | null; onPick?: (i: number) => void; animate?: boolean;
}) {
  const u = width / 100;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 size-full">
      {detections.map((d, i) => {
        const on = active === d.index;
        const [x, y] = d.bbox;
        const score = d.object_confidence !== null ? ` ${Math.round(d.object_confidence * 100)}%` : "";
        const w = u * (score ? 10.5 : 5);
        return (
          <g key={d.index} onClick={() => onPick?.(d.index)} role={onPick ? "button" : undefined} tabIndex={onPick ? 0 : undefined} aria-label={`Piece ${d.index}`}
            onKeyDown={(e) => { if (onPick && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onPick(d.index); } }}
            className={cn("outline-none", onPick && "cursor-pointer [&:focus-visible_polygon]:stroke-white")}>
            <polygon points={d.polygon.map((p) => p.join(",")).join(" ")} pathLength={1} className={animate ? "draw" : undefined} style={{ animationDelay: `${i * 130}ms` }}
              fill={on ? "rgb(224 161 58 / .38)" : "rgb(224 161 58 / .12)"} stroke="#ffc65c" strokeWidth={u * (on ? 0.75 : 0.45)} strokeLinejoin="round" />
            <g className={animate ? "animate-rise" : undefined} style={{ animationDelay: `${300 + i * 130}ms` }}>
              <rect x={x} y={y} width={w} height={u * 4} rx={u * 0.8} fill="#12291f" />
              <text x={x + w / 2} y={y + u * 2.85} textAnchor="middle" fontSize={u * 2.4} fontWeight="700" fill="#fff">{d.index}<tspan fill="#f3d9a4" fontWeight="600">{score}</tspan></text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Six months of recovery drawn like a trunk: the thicker the ring, the more wood was recovered. */
export function GrowthRings({ rows, className }: { rows: MonthRow[]; className?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const rings = useMemo(() => {
    const totals = rows.map((r) => r.reuse + r.sell + r.exchange + r.recycle);
    const sum = totals.reduce((a, b) => a + b, 0) || 1;
    let r = 24;
    return rows.map((row, i) => {
      const inner = r;
      r += 7 + (totals[i] / sum) * 124;
      return { month: row.month, kg: totals[i], inner, outer: r, d: `${wobble(r, i)}${wobble(inner, i - 1)}` };
    });
  }, [rows]);
  const shown = hover ?? rings.length - 1;
  const tones = ["#7d5530", "#a3713f", "#8f6137", "#bd8d55", "#a87a46", "#d2a66d"];
  return (
    <figure className={cn("relative", className)}>
      <svg viewBox="-196 -196 392 392" className="w-full" role="img" aria-label={`Wood recovered per month: ${rings.map((r) => `${month(r.month)} ${Math.round(r.kg)} kg`).join(", ")}`}>
        <path d={wobble(192, 5)} fill="#3d2816" />
        {[...rings].reverse().map((r) => {
          const i = rings.indexOf(r);
          return <path key={r.month} d={r.d} fillRule="evenodd" fill={i === shown ? "#efc274" : tones[i % 6]} stroke="#3d2816" strokeWidth="1.4" tabIndex={0} className="outline-none transition-[fill] duration-200"
            aria-label={`${month(r.month)}: ${Math.round(r.kg)} kg`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />;
        })}
        <path d={wobble(24, -1)} fill="#5a3a20" /><circle r="3.5" fill="#efc274" />
        <path d="M22 4 L188 26" stroke="#3d2816" strokeWidth="1.6" pointerEvents="none" />
      </svg>
      {rings.length > 0 && <figcaption className="mt-2 text-center text-[15px]"><b>{month(rings[shown].month)}</b> · <span className="tnum">{Math.round(rings[shown].kg)} kg</span> recovered</figcaption>}
    </figure>
  );
}
function wobble(r: number, seed: number) {
  const pts = Array.from({ length: 72 }, (_, k) => {
    const a = (k / 72) * 2 * Math.PI;
    const q = r * (1 + 0.018 * Math.sin(2 * a + 0.6) + 0.011 * Math.sin(5 * a + seed * 0.35) + 0.006 * Math.sin(9 * a - seed));
    return `${(q * Math.cos(a)).toFixed(1)} ${(q * Math.sin(a)).toFixed(1)}`;
  });
  return `M${pts.join("L")}Z`;
}

/** One wide bar split by category, with a 2px gap. Labels sit in the legend below. */
export function SplitBar({ parts, className }: { parts: { label: string; value: number; color: string; text: string }[]; className?: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className={className}>
      <div className="flex h-7 gap-0.5 overflow-hidden rounded-lg" aria-hidden>
        {parts.filter((p) => p.value > 0).map((p) => <div key={p.label} className="min-w-1 transition-all duration-500" style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-[repeat(auto-fit,minmax(110px,1fr))]">
        {parts.map((p) => (
          <li key={p.label} className="min-w-0">
            <span className="flex items-center gap-2 text-sm text-soft"><i className="size-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} aria-hidden />{p.label}</span>
            <b className="tnum text-lg">{p.text}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
