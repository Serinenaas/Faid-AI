import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Empty, Failed, PageHeader } from "@/components/states";
import { Basis } from "@/components/tags";
import { Card, Skeleton } from "@/components/ui/misc";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SplitBar } from "@/components/visuals";
import { useApi } from "@/hooks/useApi";
import { ACTION_KEYS, ACTIONS, dzd, kg, m2, month, num, pct, plural } from "@/lib/utils";
import type { Impact, Overview } from "@/types";

const axis = { tickLine: false, axisLine: false, tick: { fill: "var(--color-soft)", fontSize: 13 } } as const;
const tip = { contentStyle: { borderRadius: 14, border: "1px solid var(--color-line)", background: "var(--color-card)", boxShadow: "var(--shadow-lift)", fontSize: 14 }, labelStyle: { fontWeight: 700, color: "var(--color-ink)" }, itemStyle: { color: "var(--color-ink)" }, cursor: { fill: "rgb(107 74 46 / .08)" } } as const;

export default function Analytics() {
  const [scope, setScope] = useState("all");
  const overview = useApi<Overview>(`/analytics/overview?scope=${scope}`);
  const impact = useApi<Impact>(`/analytics/impact?scope=${scope}`);
  const [table, setTable] = useState(false);
  const o = overview.data, im = impact.data;
  return (
    <>
      <PageHeader title="Analytics and impact" actions={<Tabs value={scope} onValueChange={setScope}><TabsList><TabsTrigger value="all">All data</TabsTrigger><TabsTrigger value="mine">Only my entries</TabsTrigger></TabsList></Tabs>}>
        {o ? `Based on ${plural(o.records.own, "recovery", "recoveries")} of yours${scope === "all" ? ` and ${plural(o.records.demo, "demo record")}` : ""}.` : "What happened to the wood you recorded."}
      </PageHeader>
      {(overview.error && !o) || (impact.error && !im) ? <Failed message={(overview.error ?? impact.error)!.message} retry={() => { void overview.reload(); void impact.reload(); }} /> : !o || !im ? <div role="status" aria-label="Loading" className="grid gap-5"><Skeleton className="h-64" /><Skeleton className="h-96" /></div> : o.recorded.pieces === 0 ? <Empty title="Nothing recorded yet">Scan a leftover and record its recovery. Your own figures appear here, without demo data.</Empty> : (
        <div className="grid gap-6">
          <section className="rings grid overflow-hidden rounded-[32px] bg-forest bg-[position:-300px_center] text-white lg:grid-cols-[1fr_1.4fr]">
            <div className="p-7 sm:p-10">
              <p className="text-sage-soft">Recovery rate</p>
              <p className="mt-2 font-display text-[clamp(72px,9vw,120px)] leading-[.9]">{o.recovery_rate === null ? "–" : pct(o.recovery_rate)}</p>
              <p className="mt-4 max-w-[34ch] text-sage-soft">{kg(o.recovered.mass_kg)} recovered out of {kg(o.recorded.mass_kg)} recorded, recycling included.</p>
            </div>
            <dl className="grid grid-cols-2 gap-px bg-white/10">
              {([["Wood recorded", kg(o.recorded.mass_kg), `${plural(o.recorded.pieces, "piece")}, ${m2(o.recorded.area_m2)}`, "measured"], ["Wood recovered", kg(o.recovered.mass_kg), m2(o.recovered.area_m2), "measured"], ["Still in stock", kg(o.in_stock.mass_kg), `${plural(o.in_stock.items, "lot")}, ${plural(o.in_stock.pieces, "piece")}`, "measured"], ["Value recovered", dzd(o.value_dzd), `${dzd(o.value_declared_dzd)} declared, the rest estimated`, "estimate"]] as const).map(([k, v, s, b]) => (
                <div key={k} className="bg-forest-2 p-6"><dt className="flex flex-wrap items-center justify-between gap-2 text-sage-soft">{k}<Basis kind={b} className={b === "estimate" ? "bg-white/12 text-[#f3d9a4]" : "bg-white/12 text-sage-soft"} /></dt><dd className="tnum mt-3 whitespace-nowrap font-display text-[clamp(22px,2.6vw,32px)] leading-none">{v}</dd><dd className="mt-2 text-sm text-sage">{s}</dd></div>
              ))}
            </dl>
          </section>

          <Card className="p-6 sm:p-8">
            <h2 className="text-[26px]">Where the recorded wood is now</h2>
            <SplitBar className="mt-5" parts={[...o.actions.map((a) => ({ label: ACTIONS[a.action].done, value: a.mass_kg, color: ACTIONS[a.action].color, text: kg(a.mass_kg) })), { label: "In stock", value: o.in_stock.mass_kg, color: "#a9bfa4", text: kg(o.in_stock.mass_kg) }, { label: "Cutting loss", value: o.cutting_loss_kg, color: "#cfc5b0", text: kg(o.cutting_loss_kg) }]} />
          </Card>

          <Card className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-[26px]">Recovered per month, in kilograms</h2><button type="button" className="rounded font-semibold text-pine underline underline-offset-4" onClick={() => setTable(!table)}>{table ? "Show the chart" : "Show as a table"}</button></div>
            {table ? (
              <div className="mt-5 overflow-x-auto"><table className="tnum w-full min-w-[560px] text-right text-[15px]"><thead><tr className="border-b text-soft"><th className="py-2 text-left font-semibold">Month</th>{ACTION_KEYS.map((a) => <th key={a} className="font-semibold">{ACTIONS[a].done}</th>)}<th className="font-semibold">Newly recorded</th></tr></thead><tbody>{o.monthly.map((r) => <tr key={r.month} className="border-b last:border-0"><td className="py-2.5 text-left font-semibold">{month(r.month)} {r.month.slice(0, 4)}</td>{ACTION_KEYS.map((a) => <td key={a}>{num(r[a])}</td>)}<td>{num(r.recorded)}</td></tr>)}</tbody></table></div>
            ) : (
              <div className="mt-5 h-[320px]"><ResponsiveContainer><BarChart data={o.monthly} margin={{ left: -12, right: 4 }} barCategoryGap="38%"><CartesianGrid vertical={false} stroke="var(--color-line)" /><XAxis dataKey="month" tickFormatter={month} {...axis} /><YAxis {...axis} /><Tooltip {...tip} labelFormatter={(l) => month(String(l))} formatter={(v) => kg(Number(v))} /><Legend itemSorter={null} iconType="square" iconSize={11} formatter={(v) => <span className="text-[15px] text-ink">{v}</span>} />
                {ACTION_KEYS.map((a) => <Bar key={a} dataKey={a} name={ACTIONS[a].done} stackId="a" fill={ACTIONS[a].color} stroke="var(--color-card)" strokeWidth={2} isAnimationActive={false} />)}</BarChart></ResponsiveContainer></div>
            )}
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card className="p-6 sm:p-8">
              <h2 className="text-[26px]">Recovery by material</h2>
              <ul className="mt-5 grid gap-5">{o.by_material.map((r) => (
                <li key={r.code}><div className="flex justify-between gap-3"><b>{r.name}</b><span className="tnum text-[15px] text-soft">{kg(r.recovered_kg)} of {kg(r.recorded_kg)}</span></div>
                  <div className="mt-2 h-3 rounded-full" style={{ width: `${Math.max(6, (r.recorded_kg / o.by_material[0].recorded_kg) * 100)}%`, background: "#d5dfcd" }}><div className="h-full rounded-full bg-moss" style={{ width: `${Math.min(100, (r.recovered_kg / (r.recorded_kg || 1)) * 100)}%` }} /></div></li>
              ))}</ul>
              <p className="mt-5 text-sm text-soft">The pale bar is the recorded mass, and the dark part is recovered.</p>
            </Card>
            <Card className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[26px]">Value recovered per month</h2><Basis kind="estimate" label="Partly estimated" /></div>
              <div className="mt-5 h-[270px]"><ResponsiveContainer><LineChart data={o.monthly} margin={{ left: 0, right: 14, top: 8 }}><CartesianGrid vertical={false} stroke="var(--color-line)" /><XAxis dataKey="month" tickFormatter={month} padding={{ left: 14, right: 6 }} {...axis} /><YAxis {...axis} width={46} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : String(v))} /><Tooltip {...tip} cursor={{ stroke: "var(--color-soft)" }} labelFormatter={(l) => month(String(l))} formatter={(v) => dzd(Number(v))} /><Line dataKey="value_dzd" name="Value" stroke="var(--color-reuse)" strokeWidth={2.5} dot={{ r: 4, fill: "var(--color-reuse)", stroke: "var(--color-card)", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>
              <p className="mt-3 text-sm text-soft">In dinars. Reuse counts the new board you did not buy. Sales count the declared price, or an estimate if none was given. Recycling counts as zero.</p>
            </Card>
          </div>

          <section className="grid gap-px overflow-hidden rounded-[32px] border bg-line shadow-card lg:grid-cols-2">
            <div className="bg-card p-7 sm:p-9">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[28px]">Wood kept in use</h2><Basis kind="measured" label="Calculated from your sizes" /></div>
              <p className="tnum mt-5 font-display text-[56px] leading-none">{kg(im.calculated.kept_in_use_kg)}</p>
              <p className="mt-3 max-w-[44ch] text-[17px] text-soft">Reused, sold or exchanged. That is {m2(im.calculated.kept_in_use_m2)}, the area of {num(im.calculated.standard_boards)} full boards of 244 × 122 cm. Another {kg(im.calculated.recycled_kg)} went to recycling.</p>
            </div>
            <div className="bg-[#f8ecd2] p-7 sm:p-9">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[28px]">Possible CO₂e avoided</h2><Basis kind="estimate" label="Estimate, not verified" className="bg-card" /></div>
              <p className="tnum mt-5 font-display text-[56px] leading-none">≤ {num(Math.round(im.estimate.co2e_upper_bound_kg))} kg</p>
              <p className="mt-3 max-w-[46ch] text-[17px] text-[#5b4a30]">A ceiling: it would be reached only if every recovered kilogram replaced a new one.{im.estimate.mass_without_factor_kg > 0 && ` ${kg(im.estimate.mass_without_factor_kg)} is left out because no factor is available for it.`}</p>
            </div>
            <details className="bg-card p-7 sm:p-9 lg:col-span-2">
              <summary className="cursor-pointer text-[17px] font-semibold">How these figures are calculated</summary>
              <div className="mt-5 grid gap-8 lg:grid-cols-2"><ul className="grid list-disc content-start gap-2 pl-5 text-[15px]">{im.method.map((x) => <li key={x}>{x}</li>)}<li>Factors: <a href={im.source.url} target="_blank" rel="noreferrer" className="font-semibold text-pine underline underline-offset-4">{im.source.name}</a>.</li></ul>
                <div className="overflow-x-auto"><table className="tnum w-full min-w-[420px] text-right text-[15px]"><thead><tr className="border-b text-soft"><th className="py-2 text-left font-semibold">Material</th><th className="font-semibold">Mass</th><th className="font-semibold">kg/m³</th><th className="font-semibold">kgCO₂e/kg</th><th className="font-semibold">Ceiling</th></tr></thead><tbody>{im.lines.map((l) => <tr key={l.material} className="border-b last:border-0"><td className="py-2.5 text-left font-semibold">{l.material}</td><td>{kg(l.mass_kg)}</td><td>{l.density_kg_m3}</td><td>{l.factor ?? "none"}</td><td>{l.co2e_kg === null ? "–" : kg(l.co2e_kg)}</td></tr>)}</tbody></table></div></div>
            </details>
          </section>
        </div>
      )}
    </>
  );
}
