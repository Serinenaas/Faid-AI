import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/services/api";

/** Loads a GET endpoint. Keeps the previous data on screen while it reloads. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(!!path);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!path) return;
    const id = ++latest.current;
    setLoading(true);
    try {
      const d = await api.get<T>(path);
      if (id === latest.current) { setData(d); setError(null); }
    } catch (e) {
      if (id === latest.current) setError(e as ApiError);
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => { void reload(); return () => { latest.current++; }; }, [reload]);
  return { data, error, loading, reload, setData };
}
