import { Layers } from "lucide-react";
import { Link } from "react-router-dom";
import { dzd, MATERIALS, size } from "@/lib/utils";
import type { Listing } from "@/types";

export function ListingCard({ listing: l }: { listing: Listing }) {
  return (
    <Link to={`/app/market/${l.id}`} className="flex h-full min-w-0 flex-col overflow-hidden rounded-[22px] border bg-card shadow-card transition active:scale-[.98]">
      <div className="relative aspect-[5/4] bg-sand">
        {l.image_url ? <img src={l.image_url} alt="" loading="lazy" className="size-full object-cover" /> : <div className="grid size-full place-items-center text-soft"><Layers /></div>}
        {(l.is_mine || l.interested) && <span className="absolute left-2 top-2 rounded-full bg-forest px-2.5 py-0.5 text-xs font-semibold text-white">{l.is_mine ? (l.interest_count ? `Yours, ${l.interest_count} interested` : "Yours") : "Contacted"}</span>}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="font-display text-[20px] leading-none">{l.price_dzd ? dzd(l.price_dzd) : "Free"}</p>
        <h3 className="mt-2 text-[15px] font-semibold leading-snug">{l.title}</h3>
        <p className="tnum mt-1 text-[13px] text-soft">{MATERIALS[l.material_code].name}, {size(l)}</p>
        <p className="mt-auto truncate pt-2 text-[13px] text-soft">{l.city}{l.distance_km ? `, ~${Math.round(l.distance_km)} km` : ""}</p>
      </div>
    </Link>
  );
}
