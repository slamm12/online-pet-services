import { useSyncExternalStore } from "react";

/** A time this customer is keeping, so the shop's home page can offer the way back to it. Saved in the browser only. */
export type Kept = { slug: string; link: string; until: string; when: string; paying: boolean };
const NAME = "kept-time";
const CHANGED = "kept-time-changed";

let off = false;
/** The trial in Settings keeps no time, and must not touch a real one. */
export const neverKeep = () => { off = true; };
export function keep(kept: Kept | null) {
  if (off) return;
  try {
    if (kept) localStorage.setItem(NAME, JSON.stringify(kept));
    else localStorage.removeItem(NAME);
  } catch { /* Private windows may not allow saving. The booking still works. */ }
  dispatchEvent(new Event(CHANGED));
}
const read = () => { if (off) return null; try { return localStorage.getItem(NAME); } catch { return null; } };
export function useKept(slug: string): Kept | null {
  const saved = useSyncExternalStore((changed) => {
    addEventListener(CHANGED, changed);
    addEventListener("storage", changed);
    return () => { removeEventListener(CHANGED, changed); removeEventListener("storage", changed); };
  }, read, () => null);
  if (!saved) return null;
  try {
    const kept = JSON.parse(saved) as Kept;
    return kept.slug === slug && Date.parse(kept.until) > Date.now() ? kept : null;
  } catch { return null; }
}
