import { ChartColumn, House, Layers, ScanLine, Store } from "lucide-react";
import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useTone } from "@/hooks/useTone";
import { cn } from "@/lib/utils";

const TABS = [
  { to: "/app", label: "Home", icon: House, end: true }, { to: "/app/stock", label: "My stock", icon: Layers },
  null,
  { to: "/app/market", label: "Market", icon: Store }, { to: "/app/impact", label: "Impact", icon: ChartColumn },
];

export default function MobileLayout() {
  const { pathname } = useLocation();
  useTone("light");
  useEffect(() => { if (!/^\/app\/market\//.test(pathname)) window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="mx-auto min-h-dvh max-w-[560px]">
      <main className="px-4 pb-32 pt-4"><Outlet /></main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[560px] border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="grid h-[72px] grid-cols-5 items-center px-1">
          {TABS.map((t) => t ? (
            <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => cn("grid h-14 place-items-center content-center gap-1 rounded-2xl text-[12px] font-semibold text-soft", isActive && "text-pine [&_svg]:stroke-[2.4]")}><t.icon className="size-[23px]" />{t.label}</NavLink>
          ) : (
            <Link key="scan" to="/app/scan" aria-label="Scan a leftover" className="mx-auto -mt-8 grid size-[66px] place-items-center rounded-full bg-pine text-honey shadow-lift ring-[6px] ring-paper transition active:scale-95"><ScanLine className="size-7" /></Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
