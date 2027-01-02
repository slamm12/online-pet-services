import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { Page } from "./settings";
import type { ToTrial, TrialData } from "./trial";
import { CloseIcon, Modal } from "./ui";

/** Where a page of Settings tells what is typed in it, and if that is not saved yet. */
const Report = createContext<(draft: { tab: Page; data: unknown; changed: boolean }) => void>(() => {});
export const Draft = Report.Provider;
export function useDraft(tab: Page, data: unknown, changed: boolean) {
  const report = useContext(Report);
  useEffect(() => report({ tab, data, changed }), [report, tab, data, changed]);
}

/** The shop's booking page with the settings as they are typed, before saving. A whole booking can be tried in it. Nothing in it is saved: see trial.tsx. */
export function TrialPanel({ data }: { data: TrialData }) {
  const [big, setBig] = useState(false);
  return (
    <aside className="trial" aria-label="Preview of your booking page">
      <button type="button" className="alt opens" onClick={() => setBig(true)}>Preview and try a booking</button>
      <div className="beside">
        <Screen data={data} side={<button type="button" className="alt" onClick={() => setBig(true)}>Make it bigger</button>} hidden={big} />
      </div>
      {big && <Modal open onClose={() => setBig(false)} label="Preview of your booking page" className="bigview"><Screen data={data} side={<button type="button" className="alt pbtn" aria-label="Close" onClick={() => setBig(false)}>{CloseIcon}</button>} /></Modal>}
    </aside>
  );
}

function Screen({ data, side, hidden }: { data: TrialData; side: React.ReactNode; hidden?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Only where the preview can be seen. On small screens it waits for its button.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const look = new IntersectionObserver(([one]) => one.isIntersecting && setSeen(true));
    look.observe(box.current!);
    return () => look.disconnect();
  }, []);
  const send = (trial: ToTrial["trial"]) => frame.current?.contentWindow?.postMessage({ trial, data } satisfies ToTrial, location.origin);
  const latest = useRef(send);
  latest.current = send;
  useEffect(() => {
    const hear = (event: MessageEvent) => { if (event.source === frame.current?.contentWindow && event.origin === location.origin && event.data?.trial === "ready") { latest.current("data"); setReady(true); } };
    addEventListener("message", hear);
    return () => removeEventListener("message", hear);
  }, []);
  const words = JSON.stringify(data);
  const { tab } = data;
  const last = useRef(tab);
  useEffect(() => {
    if (!ready || hidden) return;
    // Another page of Settings shows another part of the booking page at once. Typing waits for a short pause.
    if (last.current !== tab) { const soon = setTimeout(() => { last.current = tab; latest.current("show"); }, 30); return () => clearTimeout(soon); }
    const timer = setTimeout(() => latest.current("data"), 150);
    return () => clearTimeout(timer);
  }, [ready, hidden, words, tab]);
  return (
    <div className="screen" ref={box}>
      <div className="row between"><div><h2>Preview</h2><p className="muted">Changes show here before you save. You can also try a booking.</p></div>{side}</div>
      <div className="glass">{seen && <iframe ref={frame} title="Your booking page. This is a trial, and nothing is saved." src="/try" />}{seen && !ready && <p role="status">Opening your booking page…</p>}</div>
      <div><button type="button" className="alt" disabled={!ready} onClick={() => send("restart")}>Start from the first page</button></div>
    </div>
  );
}
