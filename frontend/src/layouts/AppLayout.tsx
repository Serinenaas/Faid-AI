import { ChartColumn, House, Layers, Menu, ScanLine, Settings, Shuffle, Signpost, Store, X } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { Loading } from "@/components/states";
import { useMeta } from "@/hooks/useMeta";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/app", label: "Dashboard", icon: House, end: true },
  { to: "/app/scanner", label: "AI scanner", icon: ScanLine },
  { to: "/app/inventory", label: "Inventory", icon: Layers },
  { to: "/app/matching", label: "Matching", icon: Shuffle },
  { to: "/app/recommendations", label: "Recommendations", icon: Signpost },
  { to: "/app/marketplace", label: "Marketplace", icon: Store },
  { to: "/app/analytics", label: "Analytics and impact", icon: ChartColumn },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

export default function AppLayout() {
  const { profile } = useMeta();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname.split("/").slice(0, 4).join("/")]);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-full focus:bg-honey focus:px-4 focus:py-2 focus:text-forest">Skip to content</a>
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between bg-forest px-4 text-white lg:hidden">
        <Link to="/"><Logo /></Link>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="nav" aria-label={open ? "Close menu" : "Open menu"} className="grid size-11 place-items-center rounded-full hover:bg-white/10">{open ? <X /> : <Menu />}</button>
      </header>
      <aside id="nav" className={cn("rings fixed inset-x-0 bottom-0 top-16 z-40 flex-col bg-forest bg-[position:-420px_62%] p-4 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh", open ? "flex" : "hidden")}>
        <Link to="/" className="hidden px-3 pb-7 pt-3 lg:block"><Logo /></Link>
        <nav className="grid gap-1" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => cn("flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium text-sage-soft transition hover:bg-white/8", isActive && "bg-white/12 font-semibold text-white [&_svg]:text-honey")}>
              <Icon className="size-[19px]" />{label}
            </NavLink>
          ))}
        </nav>
        {profile && (
          <Link to="/app/settings" className="mt-auto flex items-center gap-3 rounded-2xl bg-white/8 p-3 transition hover:bg-white/12">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-honey font-display text-lg text-forest">{profile.workshop.replace(/^Atelier /, "")[0]}</span>
            <span className="min-w-0 text-[15px] leading-tight"><b className="block truncate">{profile.workshop}</b><span className="text-sm text-sage">{profile.city}, demo account</span></span>
          </Link>
        )}
      </aside>
      <main id="main" className="mx-auto w-full min-w-0 max-w-[1320px] px-4 py-7 sm:px-8 sm:py-10"><Suspense fallback={<Loading />}><Outlet /></Suspense></main>
    </div>
  );
}
