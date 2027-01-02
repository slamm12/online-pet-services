import { Fragment, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Looking } from "./ui";

/**
 * Text with bold, italic and lists. It is saved as plain text with small marks: **bold**, __italic__, and "- " before each
 * line of a list. Nothing is ever saved or shown as HTML, so a shop cannot put other things on the page.
 */
type Run = { text: string; bold: boolean; italic: boolean };
type Line = { runs: Run[]; item: boolean };

const runsOf = (line: string): Run[] => line.split(/(\*\*.+?\*\*)/).filter(Boolean).flatMap((part) => {
  const bold = /^\*\*.+\*\*$/.test(part);
  return (bold ? part.slice(2, -2) : part).split(/(__.+?__)/).filter(Boolean).map((piece) => {
    const italic = /^__.+__$/.test(piece);
    return { text: italic ? piece.slice(2, -2) : piece, bold, italic };
  });
});
export const readRich = (text: string): Line[] => text.split("\n").map((line) => (line.startsWith("- ") ? { item: true, runs: runsOf(line.slice(2)) } : { item: false, runs: runsOf(line) }));

/** Puts the marks around the words, not around the spaces beside them. */
const mark = ({ text, bold, italic }: Run) => {
  const [, before, words, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  const [b, i] = words ? [bold ? "**" : "", italic ? "__" : ""] : ["", ""];
  return before + b + i + words + i + b + after;
};
export function writeRich(lines: Line[]) {
  return lines.map(({ runs, item }) => {
    const joined: Run[] = [];
    for (const run of runs) {
      const last = joined.at(-1);
      if (last && last.bold === run.bold && last.italic === run.italic) last.text += run.text; else joined.push({ ...run });
    }
    return (item ? "- " : "") + joined.map(mark).join("");
  }).join("\n").replace(/^\n+/, "").trimEnd();
}

/** Lines of a list together, and the lines between them together. */
function parts(text: string) {
  const found: { item: boolean; lines: Line[] }[] = [];
  for (const line of readRich(text)) {
    if (found.at(-1)?.item === line.item) found.at(-1)!.lines.push(line); else found.push({ item: line.item, lines: [line] });
  }
  return found;
}
const Words = ({ runs }: { runs: Run[] }) => runs.map(({ text, bold, italic }, i) => { const words: ReactNode = italic ? <i>{text}</i> : text; return <Fragment key={i}>{bold ? <b>{words}</b> : words}</Fragment>; });
export const RichText = ({ text }: { text: string }) => (
  <div className="rt">{parts(text).map(({ item, lines }, i) => item
    ? <ul key={i}>{lines.map((line, j) => <li key={j}><Words {...line} /></li>)}</ul>
    : <div key={i} className="pre">{lines.map((line, j) => <Fragment key={j}>{j > 0 && "\n"}<Words {...line} /></Fragment>)}</div>)}</div>
);

// ---------- the box to type in ----------

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const toHtml = (text: string) => (text ? parts(text).map(({ item, lines }) => {
  const html = lines.map(({ runs }) => runs.map(({ text, bold, italic }) => { const words = italic ? `<i>${escape(text)}</i>` : escape(text); return bold ? `<b>${words}</b>` : words; }).join("") || "<br>");
  return item ? `<ul>${html.map((one) => `<li>${one}</li>`).join("")}</ul>` : html.map((one) => `<div>${one}</div>`).join("");
}).join("") : "");

/** Reads what is in the box. Browsers write lines in different ways, so only words, bold, italic, lines and lists are kept. */
function fromBox(box: Element) {
  const lines: Line[] = [];
  let open = false;
  const line = (item: boolean) => { if (!open) lines.push({ runs: [], item }); open = true; return lines.at(-1)!; };
  const walk = (node: Node, look: Omit<Run, "text">, item: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) { const text = node.textContent!.replace(/[\u200b\n]/g, "").replaceAll("\u00a0", " "); if (text) line(item).runs.push({ ...look, text }); return; }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === "BR") { line(item); open = false; return; }
    const block = /^(DIV|P|LI|UL|OL|H\d)$/.test(node.tagName);
    const weight = node.style.fontWeight;
    const now = { bold: weight ? weight === "bold" || Number(weight) >= 600 : look.bold || /^(B|STRONG)$/.test(node.tagName), italic: look.italic || /^(I|EM)$/.test(node.tagName) || node.style.fontStyle === "italic" };
    if (block) open = false;
    node.childNodes.forEach((child) => walk(child, now, item || node.tagName === "LI"));
    if (block) open = false;
  };
  box.childNodes.forEach((node) => walk(node, { bold: false, italic: false }, false));
  return writeRich(lines);
}

const LIST = <svg width="20" height="16" viewBox="0 0 20 16" aria-hidden="true" fill="currentColor"><circle cx="2" cy="2" r="2" /><circle cx="2" cy="8" r="2" /><circle cx="2" cy="14" r="2" /><path d="M7 1h13v2H7zM7 7h13v2H7zM7 13h13v2H7z" /></svg>;
const TOOLS: [string, string, ReactNode][] = [["bold", "Bold", <b key="b">B</b>], ["italic", "Italic", <i key="i">I</i>], ["insertUnorderedList", "Bulleted list", LIST]];

type Area = { label: string; value: string; change: (value: string) => void; maxLength: number };
export const RichArea = (props: Area) => (useContext(Looking) ? <div className="rich"><strong className="small">{props.label}</strong><div className="edit"><RichText text={props.value || "Nothing yet."} /></div></div> : <Box {...props} />);
function Box({ label, value, change, maxLength }: Area) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [first] = useState(() => toHtml(value));
  const written = useRef(value);
  const [on, setOn] = useState<string[]>([]);
  // A change from outside, such as after saving, replaces what is in the box.
  useEffect(() => {
    if (value === written.current) return;
    written.current = value;
    if (fromBox(box.current!) !== value) box.current!.innerHTML = toHtml(value);
  }, [value]);
  useEffect(() => {
    const look = () => { if (box.current?.contains(getSelection()?.anchorNode ?? null)) setOn(TOOLS.map(([tool]) => tool).filter((tool) => document.queryCommandState(tool))); };
    document.addEventListener("selectionchange", look);
    return () => document.removeEventListener("selectionchange", look);
  }, []);
  // A list is not stopped here, because it only adds marks.
  useEffect(() => {
    const element = box.current!;
    const full = (event: InputEvent) => { if (/^insert(Text|Paragraph|LineBreak)/.test(event.inputType) && written.current.length >= maxLength) event.preventDefault(); };
    element.addEventListener("beforeinput", full);
    return () => element.removeEventListener("beforeinput", full);
  }, [maxLength]);
  const read = () => { written.current = fromBox(box.current!); change(written.current); };
  const use = (tool: string) => { if (!box.current!.contains(getSelection()?.anchorNode ?? null)) box.current!.focus(); document.execCommand("styleWithCSS", false, "false"); document.execCommand(tool); read(); setOn(TOOLS.map(([one]) => one).filter((one) => document.queryCommandState(one))); };
  return (
    <div className="rich"><strong id={id} className="small">{label}</strong>
      <div className="tools" role="group" aria-label={`Text formatting, ${label}`}>{TOOLS.map(([tool, words, face]) => <button key={tool} type="button" className="alt" aria-label={words} title={words} aria-pressed={on.includes(tool)} onMouseDown={(event) => event.preventDefault()} onClick={() => use(tool)}>{face}</button>)}</div>
      <div ref={box} className="edit rt" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-labelledby={id} spellCheck onInput={read} onDrop={(event) => event.preventDefault()}
        onPaste={(event) => { event.preventDefault(); document.execCommand("insertText", false, event.clipboardData.getData("text/plain").slice(0, Math.max(0, maxLength - written.current.length))); }} dangerouslySetInnerHTML={{ __html: first }} /></div>
  );
}
