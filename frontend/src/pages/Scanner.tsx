import { Camera, Check, ImageUp, RotateCcw, Ruler, ScanLine, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { conditionOptions, DimFields, dimsError, dimsPayload, FormError, parse, surfaceOptions, type DimText } from "@/components/forms";
import { PageHeader } from "@/components/states";
import { Basis, ConditionTag, MaterialTag } from "@/components/tags";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Card, Field, Input, Switch, Tip } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { DetectionOverlay } from "@/components/visuals";
import { useApi } from "@/hooks/useApi";
import { useMeta } from "@/hooks/useMeta";
import { cn, CONDITIONS, MATERIAL_KEYS, MATERIALS, plural } from "@/lib/utils";
import { api } from "@/services/api";
import type { Condition, Item, MaterialCode, Scan, Surface } from "@/types";

type Status = { engine: string; kind: "neural" | "classical"; neural_available: boolean };

export default function Scanner() {
  const [params, setParams] = useSearchParams();
  const status = useApi<Status>("/scanner/status");
  const samples = useApi<{ name: string; label: string; url: string }[]>("/scanner/samples");
  const [scan, setScan] = useState<Scan | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [camera, setCamera] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // A scan can be reopened from the dashboard with ?scan=ID.
  const wanted = params.get("scan");
  useEffect(() => {
    if (!wanted || String(scan?.id) === wanted) return;
    api.get<Scan>(`/scanner/scans/${wanted}`).then(setScan).catch((e: Error) => setError(e.message));
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = useCallback(async (source: File | { name: string; url: string }) => {
    const isFile = source instanceof File;
    if (isFile && !["image/jpeg", "image/png", "image/webp"].includes(source.type)) { setError("Use a JPEG, PNG or WebP image."); return; }
    if (isFile && source.size > 12 * 1024 * 1024) { setError("The image is larger than 12 MB."); return; }
    const url = isFile ? URL.createObjectURL(source) : source.url;
    setError(null); setScan(null); setActive(null); setPreview(url);
    const form = new FormData();
    if (isFile) form.append("file", source); else form.append("sample", source.name);
    try {
      const s = await api.post<Scan>("/scanner/analyze", form);
      setScan(s);
      setParams({ scan: String(s.id) }, { replace: true });
    } catch (e) { setError((e as Error).message); } finally { setPreview(null); if (isFile) URL.revokeObjectURL(url); }
  }, [setParams]);

  function reset() { setScan(null); setError(null); setActive(null); setParams({}, { replace: true }); }
  const picker = <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choose a photo" onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(f); e.target.value = ""; }} />;

  return (
    <>
      <PageHeader title={scan ? "Check the result" : "Scan your wood leftovers"} actions={scan ? <Button variant="outline" onClick={reset}><RotateCcw /> Scan another photo</Button> : undefined}>
        {scan ? "The outlines come from the scanner. The material, size and condition are yours to confirm." : "One photo from above, with the pieces flat and slightly apart, works best."}
      </PageHeader>
      {picker}
      {!scan && !preview && (
        <>
          <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void run(f); }}
            className={cn("rings relative grid min-h-[430px] place-items-center rounded-[32px] bg-forest bg-center p-6 text-center text-white transition", over && "bg-pine ring-4 ring-honey")}>
            <Corners />
            <div className="relative">
              <ScanLine className="mx-auto size-14 text-honey" strokeWidth={1.4} />
              <h2 className="mt-5 text-[32px] leading-tight">{over ? "Drop it here" : "Drop a photo of your offcuts"}</h2>
              <p className="mt-2 text-sage-soft">JPEG, PNG or WebP, up to 12 MB. The photo stays on this computer.</p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Button variant="honey" size="lg" onClick={() => input.current?.click()}><ImageUp /> Choose a photo</Button>
                <Button variant="glass" size="lg" onClick={() => setCamera(true)}><Camera /> Use the camera</Button>
              </div>
              {status.data && <p className="mt-8 flex flex-wrap items-center justify-center gap-2 text-sm text-sage"><span className="size-2 rounded-full bg-[#7fd1a0]" />{status.data.engine} ready{status.data.kind === "classical" && ". The neural model could not be loaded, so image processing is used instead."}</p>}
            </div>
          </div>
          {error && <p role="alert" className="mt-4 flex items-center gap-2 rounded-2xl bg-[#fbeee9] px-5 py-4 font-semibold text-danger"><TriangleAlert className="size-5 shrink-0" />{error}</p>}
          <h2 className="mt-10 text-2xl">No photo at hand? Try one of these</h2>
          <p className="mt-1 text-soft">Rendered sample images. They go through exactly the same analysis as your own photo.</p>
          <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {samples.data?.map((s) => (
              <button key={s.name} type="button" onClick={() => void run(s)} className="group overflow-hidden rounded-2xl border bg-card text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
                <img src={s.url} alt="" className="aspect-[4/3] w-full object-cover" /><span className="flex items-center justify-between px-4 py-3 font-semibold">{s.label}<ScanLine className="size-4 text-moss" /></span>
              </button>
            ))}
          </div>
        </>
      )}
      {preview && (
        <div className="relative overflow-hidden rounded-[32px] bg-forest" role="status" aria-label="Analysing the photo">
          <img src={preview} alt="" className="mx-auto max-h-[68vh] w-auto opacity-80" />
          <div className="absolute inset-0 bg-forest/25" />
          <div className="absolute inset-x-0 h-28 -translate-y-full animate-sweep border-b-2 border-honey bg-gradient-to-b from-transparent to-honey/35" />
          <Corners />
          <p className="absolute inset-x-0 bottom-8 mx-auto w-fit rounded-full bg-forest px-5 py-2.5 font-semibold text-white">Looking for wood pieces…</p>
        </div>
      )}
      {scan && <Result key={scan.id} scan={scan} active={active} setActive={setActive} />}
      <CameraDialog open={camera} onClose={() => setCamera(false)} onShot={(f) => { setCamera(false); void run(f); }} />
    </>
  );
}

const Corners = () => (
  <div aria-hidden className="pointer-events-none absolute inset-5 sm:inset-7">
    {["left-0 top-0 border-l-2 border-t-2 rounded-tl-2xl", "right-0 top-0 border-r-2 border-t-2 rounded-tr-2xl", "bottom-0 left-0 border-b-2 border-l-2 rounded-bl-2xl", "bottom-0 right-0 border-b-2 border-r-2 rounded-br-2xl"].map((c) => <i key={c} className={cn("absolute size-10 border-honey", c)} />)}
  </div>
);

function Result({ scan, active, setActive }: { scan: Scan; active: number | null; setActive: (i: number | null) => void }) {
  const n = scan.detections.length;
  const picked = scan.detections.find((d) => d.index === active) ?? null;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(380px,1fr)]">
      <div className="grid min-w-0 gap-5 xl:sticky xl:top-6">
        <div className="overflow-hidden rounded-[28px] bg-forest text-white shadow-lift">
          <div className="relative">
            <img src={scan.image_url} alt="Scanned wood" width={scan.width} height={scan.height} className="block h-auto w-full" />
            <DetectionOverlay width={scan.width} height={scan.height} detections={scan.detections} active={active} onPick={(i) => setActive(active === i ? null : i)} animate />
          </div>
          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="mr-auto text-[26px] leading-none">{n ? `${plural(n, "wood piece")} found` : "No piece found"}</h2>
              <Basis kind={scan.engine_kind === "neural" ? "model" : "rule"} label={scan.engine} className="bg-white/12" />
            </div>
            {scan.engine_kind === "neural" && n > 0 && <p className="mt-2 text-[15px] text-sage-soft">The percentage says how sure the network is that this is a separate object. It says nothing about the material.</p>}
            {n > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {scan.detections.map((d) => <button key={d.index} type="button" aria-pressed={active === d.index} onClick={() => setActive(active === d.index ? null : d.index)} className={cn("h-10 rounded-full border border-white/25 px-4 text-[15px] font-semibold transition hover:bg-white/10", active === d.index && "border-honey bg-honey text-forest hover:bg-honey")}>Piece {d.index}</button>)}
              </div>
            )}
            {picked && (
              <div className="mt-4 animate-pop rounded-2xl bg-white/8 p-4 text-[15px]">
                <div className="flex flex-wrap items-center gap-2">{picked.material_hint.material ? <MaterialTag code={picked.material_hint.material} /> : <b>No material hint</b>}<ConditionTag value={picked.condition_hint.condition} /><Basis kind="rule" className="bg-white/12 text-sage-soft" /></div>
                <ul className="mt-3 grid gap-1 text-sage-soft">{[...picked.material_hint.reasons, ...picked.condition_hint.reasons].map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
            )}
          </div>
        </div>
        <ol className="grid gap-3 sm:grid-cols-2">
          {scan.pipeline.map((p) => (
            <li key={p.step} className="rounded-2xl border bg-card px-4 py-3"><span className="flex items-start justify-between gap-2"><b className="text-[15px] leading-snug">{p.step}</b><Basis kind={p.kind} /></span><span className="mt-1 block text-sm text-soft">{p.detail}</span></li>
          ))}
        </ol>
      </div>
      <ConfirmForm scan={scan} active={active} setActive={setActive} />
    </div>
  );
}

type Row = { index: number; length: string; width: string };

function ConfirmForm({ scan, active, setActive }: { scan: Scan; active: number | null; setActive: (i: number | null) => void }) {
  const nav = useNavigate();
  const { meta, profile } = useMeta();
  const hint = scan.suggestion, n = scan.detections.length;
  const [material, setMaterial] = useState<MaterialCode | null>(null);
  const [condition, setCondition] = useState<Condition | "">("");
  const [surface, setSurface] = useState<Surface>("raw");
  const [title, setTitle] = useState("");
  const [city, setCity] = useState("");
  const [d, setD] = useState<DimText>({ length: "", width: "", thickness: "", quantity: String(Math.max(1, n)) });
  const [ref, setRef] = useState({ index: String(scan.detections[0]?.index ?? ""), length: "" });
  const [rows, setRows] = useState<Row[] | null>(null);
  const [separate, setSeparate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const split = !!rows && separate;
  const location = city || profile?.city || "";

  async function measure() {
    const v = parse(ref.length);
    if (!(v > 0) || v > 700) { toast.error("Enter the measured length in centimetres."); return; }
    setMeasuring(true);
    try {
      const r = await api.post<{ dimensions: { index: number; length_cm: number; width_cm: number }[] }>(`/scanner/scans/${scan.id}/calibrate`, { reference_index: Number(ref.index), known_length_cm: v });
      setRows(r.dimensions.map((x) => ({ index: x.index, length: String(x.length_cm), width: String(x.width_cm) })));
      setSeparate(r.dimensions.length > 1);
      const first = r.dimensions.find((x) => x.index === Number(ref.index))!;
      setD((o) => ({ ...o, length: String(first.length_cm), width: String(first.width_cm) }));
    } catch (e) { toast.error((e as Error).message); } finally { setMeasuring(false); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const fail = (m: string) => setError(m);
    if (!material) return fail("Confirm the material first.");
    if (!condition) return fail("Confirm the condition first.");
    if (!location) return fail("Choose where the wood is stored.");
    const lots: DimText[] = split ? rows.map((r) => ({ length: r.length, width: r.width, thickness: d.thickness, quantity: "1" })) : [d];
    for (const [i, l] of lots.entries()) { const err = dimsError(l); if (err) return fail(split ? `Piece ${rows[i].index}: ${err}` : err); }
    const name = title.trim() || `${MATERIALS[material].name} leftovers`;
    setBusy(true);
    let saved = 0;
    try {
      const items: Item[] = [];
      for (const [i, l] of lots.entries()) {
        items.push(await api.post<Item>("/inventory", {
          title: split ? `${name}, piece ${rows[i].index}` : name, material_code: material, condition, surface, location, ...dimsPayload(l),
          image_url: scan.image_url, scan_id: scan.id,
          material_source: !hint.material ? "user_entered" : hint.material === material ? "user_confirmed_hint" : "user_corrected_hint",
          dimensions_source: split || rows?.some((r) => r.length === l.length && r.width === l.width) ? "photo_reference" : "user_entered",
        }));
        saved++;
      }
      toast.success(`${plural(items.length, "material")} added to your inventory`, { description: "Matches and recommendations are ready." });
      nav(items.length === 1 ? `/app/inventory/${items[0].id}` : "/app/inventory");
    } catch (x) { fail(`${(x as Error).message}${saved ? ` ${plural(saved, "piece")} already saved.` : ""}`); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} noValidate className="grid min-w-0 gap-5">
      {n === 0 && <Card className="p-6"><h2 className="text-2xl">The scanner found no clear piece</h2><p className="mt-1.5 text-soft">Try a plain background and more light. You can also describe the wood yourself below.</p></Card>}
      {hint.material && (
        <Card className="border-moss/40 bg-sage-soft/60 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl">Looks like {MATERIALS[hint.material].name}</h2><Basis kind="rule" /></div>
          <p className="mt-1.5 text-[15px] text-soft">{hint.agreement} show this texture, and the outline suggests “{CONDITIONS[hint.condition].toLowerCase()}”. This is a hint from texture rules, not an identification. Check the edge of the board.</p>
          <Button className="mt-4" onClick={() => { setMaterial(hint.material); setCondition(hint.condition); setError(null); }}><Check /> Yes, use this</Button>
        </Card>
      )}
      <Card className="grid gap-6 p-6">
        <fieldset>
          <legend className="font-display text-2xl">Material</legend>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
            {MATERIAL_KEYS.map((k) => (
              <Tip key={k} text={meta?.materials.find((m) => m.code === k)?.description ?? MATERIALS[k].name}>
                <button type="button" aria-pressed={material === k} onClick={() => { setMaterial(k); setError(null); }} className={cn("flex h-12 items-center gap-2.5 rounded-xl border bg-white px-3 text-left text-[15px] font-semibold leading-tight transition hover:border-moss", material === k && "border-pine bg-pine text-white")}>
                  <i className="size-5 shrink-0 rounded-md ring-1 ring-black/15" style={{ background: MATERIALS[k].swatch }} aria-hidden />{MATERIALS[k].name}
                </button>
              </Tip>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Condition">{(id) => <Select id={id} value={condition} placeholder="Confirm" onChange={(v) => setCondition(v as Condition)} options={conditionOptions} />}</Field>
          <Field label="Surface">{(id) => <Select id={id} value={surface} onChange={(v) => setSurface(v as Surface)} options={surfaceOptions} />}</Field>
        </div>
      </Card>
      <Card className="grid gap-5 p-6">
        <div><h2 className="text-2xl">Size</h2><p className="mt-1 text-[15px] text-soft">A photo has no scale, so FAÏD AI never guesses the size.</p></div>
        {n > 0 && (
          <div className="rounded-2xl bg-sand/60 p-4">
            <p className="flex items-center gap-2 font-semibold"><Ruler className="size-4 text-moss" />Measure one piece, get the others</p>
            <div className="mt-3 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <Field label="Piece">{(id) => <Select id={id} value={ref.index} onChange={(v) => { setRef({ ...ref, index: v }); setActive(Number(v)); }} options={scan.detections.map((x) => ({ value: String(x.index), label: `Piece ${x.index}` }))} />}</Field>
              <Field label="Long side (cm)">{(id) => <Input id={id} inputMode="decimal" value={ref.length} onFocus={() => setActive(Number(ref.index))} onChange={(e) => setRef({ ...ref, length: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void measure(); } }} />}</Field>
              <Button variant="outline" onClick={measure} loading={measuring}>Estimate</Button>
            </div>
            {rows && (
              <div className="mt-4 animate-pop">
                <div className="mb-2 flex items-center justify-between gap-2"><span className="text-sm text-soft">Correct any value. They hold for flat pieces seen from above.</span><Basis kind="estimate" /></div>
                {rows.length > 1 && <label className="mb-3 flex items-center gap-3 text-[15px] font-semibold"><Switch checked={separate} onCheckedChange={setSeparate} />Save each piece separately</label>}
                {split && <ul className="grid gap-2">{rows.map((r, i) => (
                  <li key={r.index} onFocus={() => setActive(r.index)} className={cn("grid grid-cols-[68px_1fr_1fr] items-center gap-2 rounded-xl text-[15px]", active === r.index && "font-semibold")}>Piece {r.index}
                    {(["length", "width"] as const).map((k) => <Input key={k} aria-label={`Piece ${r.index} ${k} in cm`} inputMode="decimal" value={r[k]} className="tnum" onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))} />)}
                  </li>
                ))}</ul>}
              </div>
            )}
          </div>
        )}
        {split ? <Field label="Thickness, same for all pieces (mm)">{(id) => <Input id={id} inputMode="decimal" value={d.thickness} onChange={(e) => setD({ ...d, thickness: e.target.value })} />}</Field> : <DimFields value={d} onChange={setD} />}
      </Card>
      <Card className="grid gap-4 p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name">{(id) => <Input id={id} value={title} maxLength={100} placeholder={material ? `${MATERIALS[material].name} leftovers` : "Leftovers from…"} onChange={(e) => setTitle(e.target.value)} />}</Field>
          <Field label="Stored in">{(id) => <Select id={id} value={location} placeholder="Wilaya" onChange={setCity} options={(meta?.cities ?? []).map((c) => ({ value: c, label: c }))} />}</Field>
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" loading={busy}>Add to Inventory{split ? ` (${rows.length})` : ""}</Button>
      </Card>
    </form>
  );
}

function CameraDialog({ open, onClose, onShot }: { open: boolean; onClose: () => void; onShot: (f: File) => void }) {
  return <Dialog open={open} onOpenChange={(o) => !o && onClose()} title="Take a photo" description="Hold the camera above the pieces, pointing straight down." className="max-w-2xl"><CameraView onShot={onShot} /></Dialog>;
}
function CameraView({ onShot }: { onShot: (f: File) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | null = null, gone = false;
    if (!navigator.mediaDevices?.getUserMedia) { setError("This browser cannot open the camera here. Choose a photo instead."); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1600 } } }).then((s) => {
      if (gone) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      if (video.current) video.current.srcObject = s;
    }).catch(() => setError("The camera is not available. Allow access in the browser, or choose a photo instead."));
    return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  function shoot() {
    const v = video.current!;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => b && onShot(new File([b], "camera.jpg", { type: "image/jpeg" })), "image/jpeg", 0.92);
  }
  if (error) return <p role="alert" className="rounded-2xl bg-[#fbeee9] p-5 font-semibold text-danger">{error}</p>;
  return (
    <div className="grid gap-4">
      <video ref={video} autoPlay playsInline muted onLoadedMetadata={() => setReady(true)} className="aspect-[4/3] w-full rounded-2xl bg-forest object-cover" />
      <Button size="lg" onClick={shoot} disabled={!ready}><Camera /> {ready ? "Take the photo" : "Starting the camera…"}</Button>
    </div>
  );
}
