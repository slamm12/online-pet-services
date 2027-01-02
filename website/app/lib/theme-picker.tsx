import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePhone } from "./screen";
import { themeCss, type Colors } from "./theme";
import { THEMES, themeName } from "./themes";
import { CloseIcon, Modal } from "./ui";

const Dots = ({ colors }: { colors: Omit<Colors, "theme"> }) => <span className="dotsof" aria-hidden="true">{[colors.page_color, colors.button_color, colors.accent_color].filter(Boolean).map((color, i) => <i key={i} style={{ background: color }} />)}</span>;

/** The button in Settings, and the window where the owner tries themes on their own booking page. Nothing changes before "Use this theme". */
export function ThemePicker({ data, slug, use }: { data: Colors; slug: string; use: (colors: Omit<Colors, "theme">) => void }) {
  const [open, setOpen] = useState(false);
  const name = themeName(data);
  const [used, setUsed] = useState("");
  return (
    <>
      <div className="row themenow"><Dots colors={data} /><span>Theme: <strong>{name ?? "Your own colors"}</strong></span><button type="button" className="alt" onClick={() => setOpen(true)}>Choose a theme</button></div>
      <p role="status" hidden={!used || used !== name}>{used && used === name && <>To put {name} on your booking page, press <strong>Save</strong> below.</>}</p>
      {/* Outside the form of the page, so Enter on a theme does not save the settings. */}
      {open && createPortal(<Window data={data} slug={slug} now={name} close={() => setOpen(false)} use={(colors) => { use(colors); setUsed(themeName(colors) ?? ""); setOpen(false); }} />, document.body)}
    </>
  );
}

function Window({ data, slug, now, close, use }: { data: Colors; slug: string; now?: string; close: () => void; use: (colors: Omit<Colors, "theme">) => void }) {
  const [picked, setPicked] = useState<string>(now ?? "");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { const frame = requestAnimationFrame(() => list.current?.querySelector<HTMLInputElement>("input:checked")?.focus()); return () => cancelAnimationFrame(frame); }, []);
  const found = THEMES.flatMap(([, list]) => list).find(([name]) => name === picked)?.[1];
  // A theme brings its own line color. The border size and the font stay.
  const shown: Colors = !found || picked === now ? data : { ...found, theme: data.theme && { ...data.theme, border_color: "" } };
  const option = (name: string, words: string, colors: Omit<Colors, "theme">) => (
    <label key={name} style={{ background: colors.page_color, color: colors.text_color }}><input type="radio" className="sr" name="theme-choice" checked={picked === name} onChange={() => setPicked(name)} /><Dots colors={colors} /><span>{words}</span></label>
  );
  return (
    <Modal open onClose={close} label="Choose a theme" className="themes">
      <h2>Choose a theme</h2>
      <div className="themelist" ref={list}>
        {!now && <fieldset><legend>Yours</legend><div>{option("", "Your colors now", data)}</div></fieldset>}
        {THEMES.map(([group, list]) => <fieldset key={group}><legend>{group}</legend><div>{list.map(([name, colors]) => option(name, name, colors))}</div></fieldset>)}
      </div>
      <Preview colors={shown} slug={slug} close={close} />
      <div className="themeend"><p aria-live="polite">{picked === (now ?? "") ? "These are your colors now." : <>Trying <strong>{picked}</strong>. Customers do not see it yet.</>}</p>
        <div className="row"><button type="button" className="alt" onClick={close}>Keep my colors</button><button type="button" disabled={!found || picked === now} onClick={() => use(found!)}>Use this theme</button></div></div>
      <button type="button" className="alt pbtn shutw" aria-label="Close" onClick={close}>{CloseIcon}</button>
    </Modal>
  );
}

/** The shop's real booking page, made smaller. It can be scrolled, but nothing in it can be pressed. */
function Preview({ colors, slug, close }: { colors: Colors; slug: string; close: () => void }) {
  const phone = usePhone();
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const look = new ResizeObserver(([one]) => setSize({ width: one.contentRect.width, height: one.contentRect.height }));
    look.observe(box.current!);
    return () => look.disconnect();
  }, []);
  const latest = useRef(close);
  latest.current = close;
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []);
  /** The page must finish starting before anything in it is changed. React marks each part once it has. */
  const started = (tries = 0) => {
    const page = frame.current?.contentDocument;
    const shop = page?.querySelector(".shop");
    if (tries < 60 && !(shop && Object.keys(shop).some((key) => key.startsWith("__react")))) { wait.current = setTimeout(() => started(tries + 1), 50); return; }
    // After a press on the preview, Escape goes to the page in it.
    page?.addEventListener("keydown", (event) => { if (event.key === "Escape") latest.current(); });
    setReady(true);
  };
  const css = themeCss(colors, true);
  const accent = !!colors.accent_color;
  useEffect(() => {
    const page = frame.current?.contentDocument;
    if (!ready || !page?.head || !css) return;
    const style = page.getElementById("try") ?? page.head.appendChild(Object.assign(page.createElement("style"), { id: "try" }));
    // Stronger than the page's own colors, wherever those stand.
    style.textContent = `:root:root{${css}}`;
    page.querySelector(".shop")?.classList.toggle("acc", accent);
    page.body.inert = true;
  }, [ready, css, accent]);
  const wide = phone ? 390 : 1180;
  const scale = size.width / wide || 1;
  return (
    <div className="themeview" ref={box}>
      {!ready && <p role="status">Opening your booking page…</p>}
      {size.width > 0 && <iframe ref={frame} title="Preview of your booking page" src={`/book?shop=${slug}`} onLoad={() => started()} style={{ width: wide, height: size.height / scale, transform: `scale(${scale})`, opacity: ready ? 1 : 0 }} />}
    </div>
  );
}
