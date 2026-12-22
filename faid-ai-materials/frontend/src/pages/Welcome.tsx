import { ArrowRight, ScanLine } from "lucide-react";
import { Link } from "react-router-dom";
import hero from "@/assets/hero.jpg";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { useTone } from "@/hooks/useTone";

export default function Welcome() {
  useTone("dark");
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-forest px-6 pb-8 pt-6 text-white">
      <img src={hero} alt="" className="absolute inset-x-0 top-0 -z-20 h-[62%] w-full object-cover object-[70%_center]" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(18_41_31/.75)_0%,rgb(18_41_31/.1)_22%,rgb(18_41_31/.35)_38%,#12291f_60%)]" />
      <Logo />
      <div className="mt-auto animate-rise">
        <h1 className="text-[43px] leading-[1.02]">Turn Workshop Waste Into Valuable Resources.</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-sage-soft">Take a photo of a leftover. FAÏD AI suggests its material, estimates its size and finds who can use it.</p>
        <div className="mt-7 grid gap-3">
          <Button asChild variant="honey" size="lg"><Link to="/app/scan"><ScanLine /> Start Recovering Value</Link></Button>
          <Button asChild variant="glass" size="lg"><Link to="/app">Open my workshop <ArrowRight /></Link></Button>
        </div>
      </div>
    </main>
  );
}
