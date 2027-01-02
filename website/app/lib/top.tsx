import { useEffect, useRef, useState, type ReactNode } from "react";
import { Form, Link, useNavigation } from "react-router";
import { fadesOut } from "./motion";
import { Brand } from "./ui";

export const LogOut = () => <Form method="post" action="/logout"><button>Log out</button></Form>;

/** A list that opens under a button in the bar. A press outside it, or Escape, closes it. */
export function useDrop() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => !box.current!.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("click", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("click", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return { open, setOpen, box, button };
}

export type Item = { to: string; words: string; count?: number; waiting?: string; on?: boolean; /** Starts a new group of links. */ apart?: boolean };
export const ItemLink = ({ to, words, count = 0, waiting = "waiting", on, apart, onClick }: Item & { onClick?: () => void }) =>
  // Reads the page early, when someone points at the link. Not Messages of an owner: reading it marks them as read.
  <Link to={to} onClick={onClick} prefetch={to === "/messages" ? "none" : "intent"} className={useNavigation().location?.pathname === to.split("?")[0] ? "going" : undefined} aria-current={on ? "page" : undefined} data-apart={apart || undefined}>{words}{count > 0 && <strong aria-label={`, ${count} ${waiting}`}>{count}</strong>}</Link>;

/**
 * The bar on a computer, for owners, staff and the administrator. The same links stay at the same place on every page:
 * nothing is added, left out or made wider when another page opens or something new arrives.
 */
export function TopBar({ place, home, items, account, bell }: { place: string; home: string; items: Item[]; account: Item[]; bell?: ReactNode }) {
  const { open, setOpen, box, button } = useDrop();
  const news = account.reduce((sum, one) => sum + (one.count ?? 0), 0);
  return (
    <header className="topbar">
      <div className="who">
        <Brand to={home} /><strong>{place}</strong>{bell}
        <span className="drop" ref={box}>
          <button type="button" ref={button} aria-expanded={open} onClick={() => setOpen(!open)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
            Account{news > 0 && <strong aria-label={`, ${news} new`}>{news}</strong>}
          </button>
          {open && <nav ref={fadesOut} className="mlinks" aria-label="Account">{account.map((one) => <ItemLink key={one.to} {...one} onClick={() => setOpen(false)} />)}<LogOut /></nav>}
        </span>
      </div>
      <nav className="go" aria-label="Main menu">{items.map((one) => <ItemLink key={one.words} {...one} />)}</nav>
    </header>
  );
}
