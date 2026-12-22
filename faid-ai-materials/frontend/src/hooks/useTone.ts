import { useEffect } from "react";

/** Tells the phone frame which colour its status bar should take. */
export function useTone(tone: "dark" | "light") {
  useEffect(() => { if (window.self !== window.top) window.parent.postMessage({ faidTone: tone }, window.location.origin); }, [tone]);
}
