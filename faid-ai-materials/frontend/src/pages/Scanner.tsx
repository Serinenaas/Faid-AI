import { Camera, Check, ImageUp, Info, Minus, Plus, RotateCcw, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { conditionOptions, FormError, parse } from "@/components/forms";
import { Basis } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Input, Switch } from "@/components/ui/misc";
import { MeasureOverlay } from "@/components/visuals";
import { useApi } from "@/hooks/useApi";
import { useMeta } from "@/hooks/useMeta";
import { useTone } from "@/hooks/useTone";
import { cn, FAMILIES, gaugeName, MATERIALS, materialsOf, num } from "@/lib/utils";
import { api } from "@/services/api";
import type { Condition, Item, Live, MaterialCode, Measurement, Scan } from "@/types";

const round = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 2) / 2);

/** Size from the A4 sheet when there is one, otherwise from the stated phone height. */
export function sizeOf(m: Measurement, heightCm: number, useA4: boolean) {
  if (m.a4 && useA4) return { l: round(m.a4.length_cm), w: round(m.a4.width_cm) };
  return { l: round(m.long_px * m.height_factor * heightCm), w: round(m.short_px * m.height_factor * heightCm) };
}
const name = (family: string) => FAMILIES[family].toLowerCase();
const metres = (cm: number) => `${(cm / 100).toFixed(cm % 10 ? 2 : 1)} m`;

type Shot = { file: File; fraction: number } | { name: string; url: string };

export default function Scanner() {
  useTone("dark");
  const [params, setParams] = useSearchParams();
  const [scan, setScan] = useState<Scan | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [height, setHeight] = useState(100);
  const wanted = params.get("scan");
  useEffect(() => {
    if (!wanted || String(scan?.id) === wanted) return;
    api.get<Scan>(`/scanner/scans/${wanted}`).then(setScan).catch((e: Error) => { setError(e.message); setParams({}, { replace: true }); });
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = useCallback(async (shot: Shot) => {
    const url = "file" in shot ? URL.createObjectURL(shot.file) : shot.url;
    setError(null); setPreview(url);
    const form = new FormData();
    if ("file" in shot) { form.append("file", shot.file); form.append("frame_fraction", String(shot.fraction)); } else form.append("sample", shot.name);
    try {
      const s = await api.post<Scan>("/scanner/analyze", form);
      setScan(s); setParams({ scan: String(s.id) }, { replace: true });
    } catch (e) { setError((e as Error).message); } finally { setPreview(null); if ("file" in shot) URL.revokeObjectURL(url); }
  }, [setParams]);
  const reset = () => { setScan(null); setError(null); setParams({}, { replace: true }); };

  if (scan) return <Result key={scan.id} scan={scan} height={height} setHeight={setHeight} reset={reset} />;
  if (preview) return (
    <div role="status" aria-label="Measuring" className="relative h-dvh overflow-hidden bg-forest">
      <img src={preview} alt="" className="size-full object-cover opacity-80" />
      <div className="absolute inset-x-0 h-28 -translate-y-full animate-sweep border-b-2 border-honey bg-gradient-to-b from-transparent to-honey/35" />
      <p className="absolute inset-x-0 bottom-12 mx-auto w-fit rounded-full bg-forest px-5 py-2.5 font-semibold text-white">Looking at the piece…</p>
    </div>
  );
  return <Viewfinder height={height} setHeight={setHeight} onShot={run} error={error} />;
}

function Viewfinder({ height, setHeight, onShot, error }: { height: number; setHeight: (h: number) => void; onShot: (s: Shot) => void; error: string | null }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"starting" | "on" | "off">("starting");
  const [live, setLive] = useState<Live | null>(null);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const samples = useApi<{ name: string; label: string; url: string }[]>("/scanner/samples");

  useEffect(() => {
    let stream: MediaStream | null = null, gone = false;
    if (!navigator.mediaDevices?.getUserMedia) { setState("off"); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1600 } } }).then((s) => {
      if (gone) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      if (video.current) video.current.srcObject = s;
    }).catch(() => !gone && setState("off"));
    return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  /** Copies the visible part of the camera picture, so the photo equals what the user sees. */
  const grab = useCallback((maxSide: number, quality: number) => new Promise<{ blob: Blob; fraction: number } | null>((done) => {
    const v = video.current;
    if (!v?.videoWidth || !v.clientWidth) { done(null); return; }
    const k = Math.max(v.clientWidth / v.videoWidth, v.clientHeight / v.videoHeight);
    const sw = v.clientWidth / k, sh = v.clientHeight / k, z = Math.min(1, maxSide / Math.max(sw, sh));
    const c = document.createElement("canvas");
    c.width = Math.round(sw * z); c.height = Math.round(sh * z);
    c.getContext("2d")!.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    c.toBlob((blob) => done(blob && { blob, fraction: Math.min(1, Math.hypot(sw, sh) / Math.hypot(v.videoWidth, v.videoHeight)) }), "image/jpeg", quality);
  }), []);

  // Measure one frame after another. The next frame waits for the previous answer.
  useEffect(() => {
    if (state !== "on" || samplesOpen) return;
    let stop = false;
    void (async () => {
      while (!stop) {
        const shot = document.hidden ? null : await grab(640, 0.7);
        if (shot && !stop) {
          const f = new FormData();
          f.append("file", shot.blob, "frame.jpg"); f.append("frame_fraction", String(shot.fraction));
          try { const r = await api.post<Live>("/scanner/live", f); if (!stop) setLive(r); } catch { if (!stop) setLive(null); await new Promise((r) => setTimeout(r, 1500)); }
        }
        await new Promise((r) => setTimeout(r, shot ? 120 : 400));
      }
    })();
    return () => { stop = true; };
  }, [state, samplesOpen, grab]);

  async function shoot() {
    const s = await grab(1600, 0.92);
    if (s) onShot({ file: new File([s.blob], "photo.jpg", { type: "image/jpeg" }), fraction: s.fraction });
  }
  function pick(f?: File) {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) { toast.error("Use a JPEG, PNG or WebP image."); return; }
    if (f.size > 12 * 1024 * 1024) { toast.error("The image is larger than 12 MB."); return; }
    onShot({ file: f, fraction: 1 });
  }
  const m = live?.measurement, size = m && sizeOf(m, height, true);
  const file = (label: string, capture: boolean) => <input type="file" aria-label={label} accept="image/jpeg,image/png,image/webp" {...(capture ? { capture: "environment" as const } : {})} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />;
  return (
    <main className="relative flex h-dvh flex-col overflow-hidden bg-forest text-white">
      <h1 className="sr-only">Scan a leftover</h1>
      {state !== "off" && <video ref={video} autoPlay playsInline muted onLoadedMetadata={() => setState("on")} className="absolute inset-0 size-full object-cover" />}
      {state === "on" && live?.polygon && m && size && <MeasureOverlay slice width={live.width} height={live.height} polygon={live.polygon} measurement={m} size={size} />}
      <div className="relative flex items-center justify-between bg-gradient-to-b from-forest/80 to-transparent p-4 pb-10">
        <Link to="/app" aria-label="Close the scanner" className="grid size-11 place-items-center rounded-full bg-forest/70"><X /></Link>
        <button type="button" onClick={() => setSamplesOpen(!samplesOpen)} aria-expanded={samplesOpen} className="h-11 rounded-full bg-forest/70 px-4 text-[15px] font-semibold">{samplesOpen ? "Back to the camera" : "Sample photos"}</button>
      </div>
      {error && <p role="alert" className="relative mx-4 flex items-center gap-2 rounded-2xl bg-[#fbeee9] px-4 py-3 font-semibold text-danger"><TriangleAlert className="size-5 shrink-0" />{error}</p>}
      {state === "off" && !samplesOpen && (
        <div className="relative flex flex-1 flex-col justify-center px-6 text-center">
          <Camera className="mx-auto size-12 text-honey" strokeWidth={1.4} />
          <h2 className="mt-4 text-[28px] leading-tight">Take a photo of one piece</h2>
          <p className="mt-2 text-sage-soft">Lay it flat and hold the phone above it. Live measuring needs access to the camera.</p>
          <span className="relative mt-6"><Button variant="honey" size="lg" className="w-full" tabIndex={-1}><Camera /> Take a photo</Button>{file("Take a photo", true)}</span>
          <span className="relative mt-3"><Button variant="glass" size="lg" className="w-full" tabIndex={-1}><ImageUp /> Choose a photo</Button>{file("Choose a photo", false)}</span>
        </div>
      )}
      {samplesOpen && (
        <div className="absolute inset-x-0 bottom-0 top-[76px] animate-rise overflow-y-auto rounded-t-[28px] bg-paper p-5 text-ink">
          <h2 className="text-[26px]">Try a sample photo</h2><p className="mt-1 text-[15px] text-soft">3D renders, taken from one metre. They go through the same analysis as your own photos.</p>
          <div className="mt-4 grid grid-cols-2 gap-3">{samples.data?.map((s) => <button key={s.name} type="button" onClick={() => onShot(s)} className="overflow-hidden rounded-2xl border bg-card text-left shadow-card"><img src={s.url} alt="" className="aspect-square w-full object-cover" /><span className="block px-3 py-2.5 text-[15px] font-semibold leading-tight">{s.label}</span></button>)}</div>
        </div>
      )}
      {state !== "off" && !samplesOpen && (
        <div className="relative mt-auto rounded-t-[28px] bg-forest/90 px-5 pb-6 pt-5 backdrop-blur-sm">
          <div aria-live="polite" className="text-center">
            {state === "starting" ? <p className="font-semibold">Starting the camera…</p> : size && m ? (
              <><p className="tnum font-display text-[36px] leading-none">≈ {num(size.l)} × {num(size.w)} cm</p><p className="mt-1.5 text-[15px] text-sage-soft">{live?.suggestion.confident && <b className="text-honey">Looks like {FAMILIES[live.suggestion.candidates[0].family].toLowerCase()}. </b>}{m.a4 ? "Scaled from the A4 sheet" : `If the phone is ${metres(height)} above it`}</p></>
            ) : <><p className="text-[18px] font-semibold">Point at one piece</p><p className="mt-1 text-[15px] text-sage-soft">Put an A4 sheet next to it for a better size.</p></>}
          </div>
          <div className="mt-4 grid grid-cols-3 items-center">
            <span className="relative grid size-13 place-items-center justify-self-start rounded-full bg-white/15"><ImageUp className="size-6" />{file("Choose a photo", false)}</span>
            <button type="button" aria-label="Take the photo" disabled={state !== "on"} onClick={() => void shoot()} className="grid size-[76px] place-items-center justify-self-center rounded-full border-4 border-white transition active:scale-95 disabled:opacity-40"><span className="size-[58px] rounded-full bg-honey" /></button>
            <div className={cn("flex items-center justify-self-end rounded-full bg-white/15", m?.a4 && "invisible")} role="group" aria-label="Phone height">
              <button type="button" aria-label="Lower" onClick={() => setHeight(Math.max(30, height - 10))} className="grid h-11 w-8 place-items-center"><Minus className="size-4" /></button><span className="tnum text-sm font-semibold">{metres(height)}</span><button type="button" aria-label="Higher" onClick={() => setHeight(Math.min(200, height + 10))} className="grid h-11 w-8 place-items-center"><Plus className="size-4" /></button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Result({ scan, height, setHeight, reset }: { scan: Scan; height: number; setHeight: (h: number) => void; reset: () => void }) {
  const nav = useNavigate();
  const { profile } = useMeta();
  const found = scan.detections[0];
  const m = found ? (scan.measurement as Measurement) : null;
  const guesses = scan.suggestion.candidates.slice(0, scan.suggestion.confident ? 1 : 2);
  const [useA4, setUseA4] = useState(true);
  const [edited, setEdited] = useState<{ l: string; w: string } | null>(null);
  const [material, setMaterial] = useState<MaterialCode | null>(null);
  const [condition, setCondition] = useState<Condition | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const [gauge, setGauge] = useState("");
  const [tempered, setTempered] = useState(false);
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const auto = m ? sizeOf(m, height, useA4) : null;
  const l = edited?.l ?? (auto ? String(auto.l) : ""), w = edited?.w ?? (auto ? String(auto.w) : "");
  const shown = { l: parse(l) || 0, w: parse(w) || 0 };
  const canTemper = !!material && MATERIALS[material].finishes.includes("tempered");
  function choose(f: string) {
    const kinds = materialsOf(f);
    setFamily(f); setGauge(""); setTempered(false); setError(null);
    setMaterial(kinds.length === 1 ? kinds[0].code : null);
  }
  const byA4 = !!m?.a4 && useA4;

  async function save() {
    const L = parse(l), W = parse(w), T = parse(gauge);
    if (!(L > 0 && L <= 700 && W > 0 && W <= 700)) { setError("Enter a length and a width between 0 and 700 cm."); return; }
    if (!material) { setError(family ? "Choose the kind of wood." : "Confirm the material."); return; }
    if (!condition) { setError("Choose the condition."); return; }
    if (!gauge.trim() || !(T > 0)) { setError(`Choose the ${gaugeName(material).toLowerCase()}. A photo from above cannot show it.`); return; }
    if (!profile) { setError("Your workshop is still loading. Try again in a moment."); return; }
    setBusy(true); setError(null);
    try {
      const item = await api.post<Item>("/inventory", {
        title: `${MATERIALS[material].name} ${num(Math.max(L, W))} × ${num(Math.min(L, W))}`, material_code: material, condition, location: profile.city,
        length_cm: L, width_cm: W, gauge: T, fill: m && m.fill < 0.9 ? m.fill : 1, surface: tempered && canTemper ? "tempered" : "", quantity: count, image_url: scan.image_url, scan_id: scan.id,
        material_source: !guesses.length ? "user_entered" : guesses.some((g) => g.family === family) ? "user_confirmed_ai" : "user_corrected_ai",
        dimensions_source: edited || !m ? "user_entered" : byA4 ? "a4_sheet" : "phone_height",
      });
      toast.success("Added to your stock");
      nav(`/app/stock/${item.id}`, { replace: true });
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  const chip = "h-11 rounded-full border bg-white px-4 text-[15px] font-semibold transition aria-pressed:border-pine aria-pressed:bg-pine aria-pressed:text-white";
  return (
    <main className="mx-auto min-h-dvh max-w-[560px] bg-paper pb-28">
      <div className="relative bg-forest">
        <img src={scan.image_url} width={scan.width} height={scan.height} alt="Scanned piece" className="mx-auto block max-h-[56dvh] w-full object-contain" />
        {found && m && <MeasureOverlay animate width={scan.width} height={scan.height} polygon={found.polygon} measurement={m} size={shown} a4={useA4} />}
        <Link to="/app" aria-label="Close" className="absolute left-4 top-4 grid size-11 place-items-center rounded-full bg-white shadow-card text-forest"><X /></Link>
        <button type="button" onClick={reset} className="absolute right-4 top-4 flex h-11 items-center gap-2 rounded-full bg-white shadow-card px-4 text-[15px] font-semibold text-forest"><RotateCcw className="size-4" /> Retake</button>
      </div>
      <div className="relative -mt-5 grid gap-7 rounded-t-[28px] bg-paper px-5 pt-6">
        {m ? (
          <section>
            <div className="flex items-start justify-between gap-3"><h1 className="tnum text-[36px] leading-none">≈ {num(shown.l)} × {num(shown.w)} cm</h1><Basis kind="estimate" label={edited ? "Edited by you" : "Estimate"} className="mt-1.5" /></div>
            {!byA4 && !edited && (
              <label className="mt-4 block"><span className="flex justify-between text-[15px]"><span>Phone height above the piece</span><b className="tnum">{metres(height)}</b></span>
                <input type="range" min={30} max={200} step={5} value={height} onChange={(e) => setHeight(Number(e.target.value))} className="mt-2 h-8 w-full accent-[#1f5139]" /></label>
            )}
            {m.a4 && <label className="mt-4 flex items-center justify-between gap-3 text-[15px]"><span>A4 sheet used as the scale</span><Switch checked={useA4} onCheckedChange={(v) => { setUseA4(v); setEdited(null); }} /></label>}
            <div className="mt-3 grid grid-cols-2 gap-3">{([["Length", l, "l"], ["Width", w, "w"]] as const).map(([name, v, k]) => <label key={k} className="text-sm font-semibold">{name}, cm<Input inputMode="decimal" value={v} className="tnum mt-1.5" onChange={(e) => setEdited({ l, w, [k]: e.target.value })} /></label>)}</div>
            {m.fill < 0.9 && <p className="mt-3 rounded-xl bg-sand/70 px-3.5 py-2.5 text-[15px]">The outline is irregular. It covers about {Math.round(m.fill * 100)}% of this rectangle, and the app counts only that area.</p>}
            <p className="mt-3 flex gap-2 text-sm text-soft"><Info className="mt-0.5 size-4 shrink-0" />{edited ? <span>Your own values are used. <button type="button" className="font-semibold text-pine underline underline-offset-4" onClick={() => setEdited(null)}>Go back to the estimate</button></span> : byA4 ? "Rough size, from the sheet of known size in the photo. Tap a value to correct it." : "Rough size, from the phone height and the lens angle. For a better one, put an A4 sheet next to the piece."}</p>
          </section>
        ) : (
          <section><h1 className="text-[28px] leading-tight">No clear piece</h1><p className="mt-1 text-soft">Try again with a plain floor and more light, or enter the size yourself.</p>
            <div className="mt-4 grid grid-cols-2 gap-3">{([["Length", l, "l"], ["Width", w, "w"]] as const).map(([name, v, k]) => <label key={k} className="text-sm font-semibold">{name}, cm<Input inputMode="decimal" value={v} className="mt-1.5" onChange={(e) => setEdited({ l, w, [k]: e.target.value })} /></label>)}</div></section>
        )}
        <fieldset><legend className="font-display text-[22px]">What is it made of?</legend>
          {!!guesses.length && <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[15px] text-soft">{scan.suggestion.confident ? `The AI suggests ${name(guesses[0].family)}.` : `The AI is not sure. Its best guesses are ${guesses.map((g) => name(g.family)).join(" and ")}.`} <Basis kind="model" label="AI, please confirm" /></p>}
          <div className="mt-3 flex flex-wrap gap-2">{Object.keys(FAMILIES).map((k) => <button key={k} type="button" aria-pressed={family === k} onClick={() => choose(k)} className={cn(chip, "flex items-center gap-2", !family && guesses.some((g) => g.family === k) && "border-2 border-honey")}><i aria-hidden className="size-4 rounded ring-1 ring-black/15" style={{ background: materialsOf(k)[0].swatch }} />{FAMILIES[k]}</button>)}</div>
          {family && materialsOf(family).length > 1 && <div role="group" aria-label={`Kind of ${name(family)}`} className="mt-3 flex animate-pop flex-wrap gap-2 rounded-2xl bg-sand/60 p-3">{materialsOf(family).map((k) => <button key={k.code} type="button" aria-pressed={material === k.code} onClick={() => { setMaterial(k.code); setError(null); }} className={chip}>{k.name}</button>)}</div>}
          {canTemper && <label className="mt-4 flex items-center justify-between gap-3 text-[15px]"><span>Tempered glass<span className="block text-sm text-soft">Look for a small stamp in a corner. It cannot be cut.</span></span><Switch checked={tempered} onCheckedChange={setTempered} /></label>}
        </fieldset>
        <fieldset><legend className="font-display text-[22px]">Condition</legend><div className="mt-3 flex flex-wrap gap-2">{conditionOptions.map((c) => <button key={c.value} type="button" aria-pressed={condition === c.value} onClick={() => { setCondition(c.value); setError(null); }} className={chip}>{c.label}</button>)}</div></fieldset>
        {material && <fieldset className="animate-pop"><legend className="font-display text-[22px]">{gaugeName(material)}, {MATERIALS[material].unit}</legend><div className="mt-3 flex flex-wrap gap-2">{MATERIALS[material].gauges.map(String).map((t) => <button key={t} type="button" aria-pressed={gauge === t} onClick={() => { setGauge(t); setError(null); }} className={cn(chip, "tnum px-3.5")}>{t}</button>)}<Input aria-label={`Other ${gaugeName(material).toLowerCase()} in ${MATERIALS[material].unit}`} placeholder="Other" inputMode="decimal" value={MATERIALS[material].gauges.map(String).includes(gauge) ? "" : gauge} onChange={(e) => setGauge(e.target.value)} className="w-20 rounded-full" /></div></fieldset>}
        <div className="flex items-center justify-between"><span className="font-display text-[22px]">Identical pieces</span><div className="flex items-center rounded-full border bg-white"><button type="button" aria-label="Fewer" disabled={count <= 1} onClick={() => setCount(count - 1)} className="grid size-11 place-items-center disabled:opacity-30"><Minus className="size-4" /></button><b className="tnum w-8 text-center" aria-live="polite">{count}</b><button type="button" aria-label="More" onClick={() => setCount(Math.min(999, count + 1))} className="grid size-11 place-items-center"><Plus className="size-4" /></button></div></div>
        <details className="text-[15px]"><summary className="cursor-pointer font-semibold">How this photo was analysed</summary><ul className="mt-3 grid gap-2.5">{scan.pipeline.map((p) => <li key={p.step} className="flex items-start justify-between gap-3"><span><b>{p.step}</b><span className="block text-sm text-soft">{p.detail}</span></span><Basis kind={p.kind} /></li>)}</ul></details>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto grid max-w-[560px] gap-2 border-t bg-card/95 p-4 backdrop-blur"><FormError>{error}</FormError><Button size="lg" loading={busy} onClick={() => void save()}><Check /> Find its best use</Button></div>
    </main>
  );
}
