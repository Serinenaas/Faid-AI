import { Layers, MapPin, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { MaterialTag } from "@/components/tags";
import { ago, dzd, fullSize, plural } from "@/lib/utils";
import type { Listing } from "@/types";

export function ListingCard({ listing: l }: { listing: Listing }) {
  return (
    <Link to={`/app/marketplace/${l.id}`} className="group flex min-w-0 flex-col overflow-hidden rounded-3xl border bg-card shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-lift">
      <div className="relative aspect-[4/3] overflow-hidden bg-sand">
        {l.image_url ? <img src={l.image_url} alt={l.title} loading="lazy" className="size-full object-cover transition duration-700 group-hover:scale-[1.05]" /> : <div className="grid size-full place-items-center text-soft"><Layers className="size-10" /></div>}
        <MaterialTag code={l.material_code} className="absolute left-3 top-3 border-0 shadow-sm" />
        {(l.is_mine || l.interested) && <span className="absolute right-3 top-3 rounded-full bg-forest px-2.5 py-1 text-[13px] font-semibold text-white">{l.is_mine ? "Yours" : "Contacted"}</span>}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display text-2xl leading-none">{l.price_dzd ? dzd(l.price_dzd) : "Free"}</p>
          <span className="text-sm text-soft">{l.price_dzd ? "per piece" : "to collect"}</span>
        </div>
        <h3 className="mt-3 text-[17px] font-semibold leading-snug">{l.title}</h3>
        <p className="tnum mt-1 text-[15px] text-soft">{fullSize(l)}, {plural(l.quantity, "piece")}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-sm text-soft">
          <span className="flex min-w-0 items-center gap-1.5"><MapPin className="size-4 shrink-0 text-moss" /><span className="truncate">{l.city}{l.distance_km ? `, ~${Math.round(l.distance_km)} km` : ""}</span></span>
          {l.is_mine && l.interest_count > 0 ? <span className="flex items-center gap-1 font-semibold text-pine"><MessageCircle className="size-4" />{l.interest_count}</span> : <span className="whitespace-nowrap">{ago(l.created_at)}</span>}
        </div>
      </div>
    </Link>
  );
}
