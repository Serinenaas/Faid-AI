import { createContext, useContext, type ReactNode } from "react";
import { useApi } from "@/hooks/useApi";
import type { Meta, Profile } from "@/types";

const Ctx = createContext<{ meta: Meta | null; profile: Profile | null; reload: () => void }>({ meta: null, profile: null, reload: () => {} });

export function MetaProvider({ children }: { children: ReactNode }) {
  const meta = useApi<Meta>("/meta");
  const profile = useApi<Profile>("/settings/profile");
  return <Ctx.Provider value={{ meta: meta.data, profile: profile.data, reload: () => { void meta.reload(); void profile.reload(); } }}>{children}</Ctx.Provider>;
}
export const useMeta = () => useContext(Ctx);
