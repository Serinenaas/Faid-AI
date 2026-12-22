import { BatteryFull, Signal, Wifi } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import hero from "@/assets/hero.jpg";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";

const W = 390, H = 844, BEZEL = 12;

/** Presentation view for a laptop or projector. */
export default function PhoneStage() {
  const [scale, setScale] = useState(1);
  const [dark, setDark] = useState(true);
  const [clock, setClock] = useState(() => new Date());
  const src = useRef(window.location.pathname + window.location.search);
  useEffect(() => {
    const fit = () => setScale(Math.min(1.15, (window.innerHeight - 40) / (H + 2 * BEZEL)));
    const tone = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.faidTone) setDark(e.data.faidTone === "dark"); };
    fit();
    window.addEventListener("resize", fit); window.addEventListener("message", tone);
    const t = setInterval(() => setClock(new Date()), 15000);
    return () => { window.removeEventListener("resize", fit); window.removeEventListener("message", tone); clearInterval(t); };
  }, []);
  const w = W + 2 * BEZEL, h = H + 2 * BEZEL;
  return (
    <div className="relative isolate grid h-dvh place-items-center overflow-hidden bg-forest text-white">
      <img src={hero} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,#12291f_8%,rgb(18_41_31/.72)_50%,rgb(18_41_31/.25))]" />
      <div className="flex items-center gap-[7vw]">
        <div className="hidden max-w-[400px] lg:block">
          <Logo className="text-[30px]" />
          <p className="mt-9 font-display text-[clamp(38px,4.2vw,60px)] leading-[1.03]">Give workshop waste a second life.</p>
          <p className="mt-5 text-[19px] leading-relaxed text-sage-soft">Wood, aluminium, acrylic, leather, fabric and glass. Take a photo to see the size, the best use and who needs it.</p>
        </div>
        <div style={{ width: w * scale, height: h * scale }}>
          <div className="origin-top-left rounded-[58px] bg-[#0b0f0d] shadow-[0_50px_100px_-30px_rgb(0_0_0/.8),inset_0_0_0_2px_#4a524d]" style={{ width: w, height: h, padding: BEZEL, transform: `scale(${scale})` }}>
            <div className={cn("relative flex h-full flex-col overflow-hidden rounded-[46px] transition-colors", dark ? "bg-forest text-white" : "bg-paper text-ink")}>
              <div aria-hidden className="flex h-[50px] shrink-0 items-center justify-between px-8 pt-1 text-[15px] font-bold">
                <span className="tnum w-16">{clock.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
                <span className="h-[30px] w-[108px] rounded-full bg-black" />
                <span className="flex w-16 items-center justify-end gap-1"><Signal className="size-4" /><Wifi className="size-4" /><BatteryFull className="size-5" /></span>
              </div>
              <iframe title="FAÏD AI mobile app" src={src.current} allow="camera" className="-mt-px min-h-0 w-full flex-1 border-0" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
