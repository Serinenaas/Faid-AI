import { createContext, useContext, useMemo, type ReactNode } from "react";
import { Failed } from "@/components/states";
import { useApi } from "@/hooks/useApi";
import { FAMILIES, FINISHES, MATERIALS } from "@/lib/utils";
import type { Meta, Profile } from "@/types";

const Ctx = createContext<{ meta: Meta | null; profile: Profile | null; reload: () => void }>({ meta: null, profile: null, reload: () => {} });

/** Loads the reference data. Screens wait for it, because every label depends on the materials. */
export function MetaProvider({ children }: { children: ReactNode }) {
  const meta = useApi<Meta>("/meta");
  const profile = useApi<Profile>("/settings/profile");
  useMemo(() => {
    if (!meta.data) return;
    Object.assign(FAMILIES, meta.data.families); Object.assign(FINISHES, meta.data.finishes);
    for (const m of meta.data.materials) MATERIALS[m.code] = m;
  }, [meta.data]);
  if (!meta.data) return meta.error ? <div className="p-6"><Failed message={meta.error.message} retry={meta.reload} /></div> : <div role="status" aria-label="Loading" className="min-h-dvh" />;
  return <Ctx.Provider value={{ meta: meta.data, profile: profile.data, reload: () => { void meta.reload(); void profile.reload(); } }}>{children}</Ctx.Provider>;
}
export const useMeta = () => useContext(Ctx);
