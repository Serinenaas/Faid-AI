import { useId, useMemo, useState } from "react";
import { cn, month, num } from "@/lib/utils";
import type { CutPlan as Plan, Measurement, MonthRow } from "@/types";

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

/** Scale drawing of the leftover, the needed parts and the offcut that remains. */
export function CutPlan({ plan, className, dark }: { plan: Plan; className?: string; dark?: boolean }) {
  const id = useId();
  const [L, W] = plan.board;
  const pad = Math.max(L, W) * 0.09, f = Math.max(L, W * 1.6) * 0.045;
  const ink = dark ? "#f6f3ea" : "var(--color-ink)";
  const usedL = Math.max(...plan.parts.map((p) => p.x + p.l)), usedW = Math.max(...plan.parts.map((p) => p.y + p.w));
  const off = plan.offcut && (plan.offcut_side === "end" ? { x: usedL + plan.kerf, y: 0, w: L - usedL - plan.kerf, h: W } : { x: 0, y: usedW + plan.kerf, w: L, h: W - usedW - plan.kerf });
  const label = `${num(L)} by ${num(W)} cm piece with ${plan.parts.length} part(s) of ${num(plan.parts[0].l)} by ${num(plan.parts[0].w)} cm`;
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

/** The detected piece with its two dimensions, drawn like a tape measure over the picture. */
export function MeasureOverlay({ width, height, polygon, measurement, size, a4 = true, animate, slice }: {
  width: number; height: number; polygon: number[][]; measurement: Measurement; size: { l: number; w: number }; a4?: boolean; animate?: boolean; slice?: boolean;
}) {
  const u = Math.min(width, height) / 100;
  const c = measurement.corners, cx = (c[0][0] + c[2][0]) / 2, cy = (c[0][1] + c[2][1]) / 2;
  const edges = [0, 1, 2, 3].map((i) => ({ a: c[i], b: c[(i + 1) % 4] })).map((e) => ({ ...e, len: Math.hypot(e.a[0] - e.b[0], e.a[1] - e.b[1]) }));
  const pair = (k: 0 | 1) => [edges[k], edges[k + 2]].sort((p, q) => (q.a[1] + q.b[1] + (q.a[0] + q.b[0]) * 0.6) - (p.a[1] + p.b[1] + (p.a[0] + p.b[0]) * 0.6))[1];
  const long = edges[0].len >= edges[1].len ? 0 : 1;
  const right = width - u;
  const line = (e: (typeof edges)[number], label: string) => {
    const mx = (e.a[0] + e.b[0]) / 2, my = (e.a[1] + e.b[1]) / 2, d = Math.hypot(mx - cx, my - cy) || 1;
    let ox = ((mx - cx) / d) * u * 5, oy = ((my - cy) / d) * u * 5;
    // No room outside the piece: draw the line just inside its edge.
    if ([e.a, e.b].some((p) => p[0] + ox < u || p[0] + ox > right || p[1] + oy < u || p[1] + oy > height - u)) { ox = -ox; oy = -oy; }
    const t = 0.45;
    const lx = Math.min(width - 13 * u, Math.max(13 * u, mx + ox)), ly = Math.min(height - 6 * u, Math.max(6 * u, my + oy));
    return (
      <g key={label} stroke="#fff" strokeWidth={u * 0.6} strokeLinecap="round">
        <path d={`M${e.a[0] + ox} ${e.a[1] + oy}L${e.b[0] + ox} ${e.b[1] + oy}M${e.a[0] + ox * t} ${e.a[1] + oy * t}L${e.a[0] + ox * 1.4} ${e.a[1] + oy * 1.4}M${e.b[0] + ox * t} ${e.b[1] + oy * t}L${e.b[0] + ox * 1.4} ${e.b[1] + oy * 1.4}`} />
        <rect x={lx - u * 12} y={ly - u * 4.2} width={u * 24} height={u * 8.4} rx={u * 4.2} fill="#12291f" stroke="none" />
        <text x={lx} y={ly + u * 1.8} textAnchor="middle" fontSize={u * 5} fontWeight="700" fill="#fff" stroke="none">{label}</text>
      </g>
    );
  };
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio={slice ? "xMidYMid slice" : "xMidYMid meet"} className="absolute inset-0 size-full" role="img" aria-label={`About ${num(size.l)} by ${num(size.w)} centimetres`}>
      {a4 && measurement.a4 && <g><polygon points={measurement.a4.corners.map((p) => p.join(",")).join(" ")} fill="rgb(127 209 160 / .18)" stroke="#7fd1a0" strokeWidth={u * 0.6} strokeDasharray={`${u * 2} ${u * 1.4}`} />
        <text x={measurement.a4.corners.reduce((s, p) => s + p[0], 0) / 4} y={measurement.a4.corners.reduce((s, p) => s + p[1], 0) / 4 + u * 1.6} textAnchor="middle" fontSize={u * 4.6} fontWeight="700" fill="#1f5139">A4</text></g>}
      <polygon points={polygon.map((p) => p.join(",")).join(" ")} pathLength={1} className={animate ? "draw" : undefined} fill="rgb(224 161 58 / .22)" stroke="#ffc65c" strokeWidth={u * 0.9} strokeLinejoin="round" />
      <g className={animate ? "animate-rise [animation-delay:450ms]" : undefined}>{line(pair(long), `≈ ${num(size.l)} cm`)}{line(pair(long === 0 ? 1 : 0), `≈ ${num(size.w)} cm`)}</g>
    </svg>
  );
}

/** Six months of recovery drawn like a trunk: the thicker the ring, the more was recovered. */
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
      <svg viewBox="-196 -196 392 392" className="w-full" role="img" aria-label={`Material recovered per month: ${rings.map((r) => `${month(r.month)} ${Math.round(r.kg)} kg`).join(", ")}`}>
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
