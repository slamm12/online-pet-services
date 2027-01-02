import { createContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useRouteLoaderData } from "react-router";
import type { loader } from "../root";
import { fadesOut, leave } from "./motion";
import { useWide } from "./screen";

const CROSS = <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3 17 17M17 3 3 17" /></svg>;
export const BACK = <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13 2 5 10l8 8" /></svg>;
export const NEXT = <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 2 8 8-8 8" /></svg>;
export const BURGER = <svg viewBox="0 0 26 20" aria-hidden="true"><path d="M1 2h24M1 10h24M1 18h24" /></svg>;
export const CloseIcon = CROSS;

/** The name of the site. For someone who is logged in it opens their own first page. */
export const Brand = ({ to = "/" }: { to?: string }) => <Link className="home" to={to} aria-label="Home page"><span className="brand" /></Link>;
/** The name on the browser's tab, and the first thing a screen reader says. React moves it to the top of the page. */
export const PageTitle = ({ title, place }: { title: string; place?: string }) => <title>{`${title} | ${place || "Online Pet Services"}`}</title>;
/** The top of pages that belong to no shop, such as the home page and Log in. */
export function SiteTop({ title, login = true }: { title: string; login?: boolean }) {
  const inside = useRouteLoaderData<typeof loader>("root")?.inside;
  return <><PageTitle title={title} /><header className="top"><Brand />{login && <nav className="out"><Link className="btn alt" to="/login">{inside ? "Go to my pages" : "Log in"}</Link></nav>}</header></>;
}

export const Line = ({ name, children, className = "" }: { name: ReactNode; children: ReactNode; className?: string }) =>
  <div className={`line ${className}`}><span>{name}</span><span>{children}</span></div>;

/** "This is the base price. More words." with the first sentence in bold. */
export function FirstBold({ text }: { text: string }) {
  const first = /^[^.]*\./.exec(text)?.[0] ?? "";
  return <p className="pre"><strong>{first}</strong>{text.slice(first.length)}</p>;
}

/** A shop's Facebook page. It is a link when they gave the address, and plain words when they gave only its name. */
export const Facebook = ({ page }: { page: string }) => /^(https?:\/\/)?([a-z]+\.)?(facebook|fb)\.com\//i.test(page)
  ? <a href={`https://${page.replace(/^https?:\/\//i, "")}`} target="_blank" rel="noopener noreferrer">Facebook page</a> : <>Facebook: {page}</>;

/** A small window over the page. With `keep`, what is inside stays on the page while closed, such as fields of a form. */
export function Modal({ open, onClose, id, label, className, keep, children }: { open: boolean; onClose: () => void; id?: string; label?: string; className?: string; keep?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  // What was inside stays for the moment of closing, so that the window does not go empty before it fades.
  const last = useRef<ReactNode>(null);
  const [full, setFull] = useState(open);
  if (open && !full) setFull(true);
  useEffect(() => { if (open) last.current = children; });
  useLayoutEffect(() => {
    const window = box.current!;
    if (open && !window.open) window.showModal();
    if (!open && window.open) { leave(window); window.close(); }
    if (!open) setFull(false);
  }, [open]);
  useLayoutEffect(() => { const window = box.current!; return () => { if (window.open) leave(window); }; }, []);
  return (
    <dialog ref={box} id={id} className={className} aria-label={label} onClose={(event) => event.target === box.current && onClose()} onCancel={(event) => { if (event.target !== box.current) return; event.preventDefault(); onClose(); }} onMouseDown={(event) => {
      if (event.target !== box.current) return;
      const { left, right, top, bottom } = box.current.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
    }}>
      {open || keep ? children : full && last.current}
    </dialog>
  );
}

/** True inside pages that someone may only look at. */
export const Looking = createContext(false);

/** An orange line above a shop's booking page while a system administrator looks at it. */
export const ViewingAsAdmin = ({ title }: { title: string }) => (
  <div className="viewing" role="status"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M10.3 3.2a2 2 0 0 1 3.4 0l9 15.3a2 2 0 0 1-1.7 3H3a2 2 0 0 1-1.7-3zM11 8.5v6h2v-6zm0 8v2.2h2v-2.2z" /></svg>
    <p><strong>You’re viewing {title} as system administrator.</strong> You can look, but you cannot book.</p></div>
);

/** A wide table that scrolls sideways. When it is wider than the screen, the arrow keys can scroll it too. */
export function Scroll({ label, children, busy }: { label: string; children: ReactNode; busy?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [wider, setWider] = useState(false);
  useEffect(() => {
    const look = new ResizeObserver(() => box.current && setWider(box.current.scrollWidth > box.current.clientWidth + 1));
    look.observe(box.current!);
    return () => look.disconnect();
  }, []);
  return <div className="scroll" ref={box} aria-busy={busy} {...(wider && { tabIndex: 0, role: "region", "aria-label": label })}>{children}</div>;
}

/** Words that open a longer text in a small window. */
export function TextLink({ words, title, children }: { words: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="link" onClick={(event) => { event.preventDefault(); setOpen(true); }}>{words}</button>
      {/* Outside the label around these words, so a tap in the window does not tick its box. */}
      {open && createPortal(<Modal open onClose={() => setOpen(false)}>
        <div className="stack"><h2>{title}</h2><div className="stack scrolltext">{children}</div><div><button type="button" onClick={() => setOpen(false)}>Close</button></div></div>
      </Modal>, document.body)}
    </>
  );
}

/** A button that copies text and says so. */
export function CopyButton({ text, children }: { text: string; children: ReactNode }) {
  const [done, setDone] = useState("");
  const copy = async () => {
    setDone(await navigator.clipboard.writeText(text).then(() => "Copied", () => "Could not copy"));
    setTimeout(() => setDone(""), 2500);
  };
  return <button type="button" className="alt" onClick={copy}><span aria-live="polite">{done || children}</span></button>;
}

/** The four steps of a booking. */
const STEPS = ["Service", "Details", "Rules", "Pay"];
const DONE = <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8.5 3.5 3.5L13 4.5" /></svg>;
/** Numbered circles joined by a line. Finished steps have a check mark, and the step the customer is on is filled. */
const StepBar = ({ step }: { step: number }) => (
  <ol className="stepbar" aria-label={`Step ${step} of ${STEPS.length}`}>{STEPS.map((name, i) => (
    <li key={name} className={i + 1 < step ? "done" : undefined} aria-current={i + 1 === step ? "step" : undefined}><b>{i + 1 < step ? DONE : i + 1}</b><span>{name}{i + 1 < step && <span className="sr">, done</span>}</span></li>
  ))}</ol>
);

/**
 * The booking pop-up. It fills the screen on a phone and sits over the shop's home page on a computer.
 * "message" is for short pages, whose long title stays inside the page.
 */
export function Pop({ title, step, back, close, message, shop, children }: {
  title: string; step?: number; back?: (() => void) | null; close: string; message?: boolean; shop: string; children: ReactNode;
}) {
  // On a computer the shop's page stays where it was behind the window.
  const wide = useWide();
  const navigate = useNavigate();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (!wide) scrollTo(0, 0);
  }, [title, wide]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => event.key === "Escape" && !document.querySelector("dialog[open]") && navigate(close, { preventScrollReset: wide });
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [close, navigate, wide]);
  const name = <h1 tabIndex={-1} id={id} ref={heading}>{title}</h1>;
  const main = (
    <main id="page" className={`pop in ${wide ? "w" : ""} ${message ? "msg" : ""}`}>
      <div className="popbar">
        {back && !wide && <button type="button" className="pbtn bk" aria-label="Back" onClick={back}>{BACK}</button>}
        <div>{message ? <strong>{shop}</strong> : name}{!message && !step && <span>{shop}</span>}</div>
        <Link className="btn pbtn" to={close} preventScrollReset={wide} aria-label="Close">{CROSS}</Link>
      </div>
      {step && <StepBar step={step} />}
      <div className={`popbody ${wide && !message ? "wpage" : "stack phone"}`}>{message && name}{children}</div>
    </main>
  );
  return <div ref={fadesOut} className={wide ? "popw" : undefined} role="dialog" aria-modal="true" aria-labelledby={id}><PageTitle title={title} place={shop} />{main}</div>;
}

/** The page on the left and "Your booking" on the right, on a computer. */
export const Split = ({ side, children }: { side: ReactNode; children: ReactNode }) =>
  <div className="split"><div className="stack">{children}</div><aside className="box stack side">{side}</aside></div>;

/** Minutes and seconds until a time, such as 9:58. */
export function TimeLeft({ until }: { until: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = now === null ? 0 : Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));
  return <>{now === null ? "" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</>;
}

export const SHORTEST = 8;
export const PasswordFields = () => (
  <>
    <label className="f">New password<input name="password" type="password" required minLength={SHORTEST} autoComplete="new-password" /></label>
    <label className="f">Type it again<input name="again" type="password" required minLength={SHORTEST} autoComplete="new-password" /></label>
    <p className="muted">Use at least {SHORTEST} characters.</p>
  </>
);
