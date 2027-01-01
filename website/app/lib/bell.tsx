import { useEffect, useRef, useState } from "react";
import { Link, useFetcher, useNavigate } from "react-router";
import type { Bell as Notes } from "../server/branch";
import type { loader } from "../routes/notifications";
import { ago, timeText, dayText } from "./format";
import { usePhone } from "./screen";

const KIND: Record<string, string> = { booking: "New booking", request: "Reschedule request", moved: "Booking rescheduled", cancel: "Booking cancelled", late: "Payment arrived late", refund: "Refund request" };
const ICON = <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M5 17V11a7 7 0 0 1 14 0v6l2 2H3z" /><path d="M10 22h4" /></svg>;

/** One line for each thing that happened. Pressing it marks it as read and opens the booking. */
export function NoteRows({ notes, branches, done }: { notes: Notes; branches: { id: string; name: string }[]; done?: () => void }) {
  const fetcher = useFetcher();
  const go = useNavigate();
  const open = (note: Notes["rows"][number]) => {
    if (note.unread) fetcher.submit({ note: note.id }, { method: "post", action: "/notifications" });
    done?.();
    go(note.kind === "request" && note.unread ? `/requests/${note.branch_id}` : `/visit/${note.visit_id}`);
  };
  if (!notes.rows.length) return <p>No notifications yet.</p>;
  return notes.rows.map((note) => (
    <button type="button" key={note.id} className={note.unread ? "new" : undefined} onClick={() => open(note)}>
      <span><b>{KIND[note.kind] ?? "News"}</b>{note.unread && <span className="sr">, unread</span>}<br />
        {branches.length > 1 && `${branches.find((one) => one.id === note.branch_id)?.name}: `}{note.pet_name}{["request", "moved"].includes(note.kind) ? ", to " : ", "}{dayText(note.starts_at)}, {timeText(note.starts_at)}<br />
        <small>{ago(note.created_at, notes.now)}</small></span>
    </button>
  ));
}
export function ReadAll() {
  const fetcher = useFetcher();
  return <button type="button" className="alt" disabled={fetcher.state !== "idle"} onClick={() => fetcher.submit({}, { method: "post", action: "/notifications" })}>Mark all as read</button>;
}

/** The bell in the bar. It looks for news every minute. On a phone it opens a page, on a computer a list. */
export function Bell({ start, branches }: { start: Notes; branches: { id: string; name: string }[] }) {
  const phone = usePhone();
  const { load, data } = useFetcher<typeof loader>({ key: "bell" });
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const notes = data && data.now > start.now ? data : start;
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && load("/notifications"), 60000);
    return () => clearInterval(timer);
  }, [load]);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => !box.current!.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("click", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("click", away); document.removeEventListener("keydown", key); };
  }, [open]);
  const face = <>{ICON}{notes.unread > 0 && <strong>{notes.unread > 99 ? "99+" : notes.unread}</strong>}</>;
  const label = `Notifications, ${notes.unread} unread`;
  const go = useNavigate();
  if (phone) return <span className="bell"><button type="button" aria-label={label} onClick={() => go("/notifications")}>{face}</button></span>;
  return (
    <span className="bell" ref={box}>
      <button type="button" ref={button} aria-expanded={open} aria-label={label} onClick={() => { setOpen(!open); if (!open) load("/notifications"); }}>{face}</button>
      {open && <div className="notes" role="region" aria-label="Notifications"><div className="row between"><h2>Notifications</h2>{notes.unread > 0 && <ReadAll />}</div>
        <NoteRows notes={{ ...notes, rows: notes.rows.slice(0, 20) }} branches={branches} done={() => setOpen(false)} />{notes.rows.length > 20 && <p><Link to="/notifications" onClick={() => setOpen(false)}>See more</Link></p>}</div>}
    </span>
  );
}
