import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useRouteLoaderData } from "react-router";
import type { loader } from "../routes/staff";
import type { Can } from "../server/branch";
import { Bell } from "./bell";
import { usePhone } from "./screen";
import { ItemLink, LogOut, TopBar, type Item } from "./top";
import { BACK, BURGER, CloseIcon, Modal, PageTitle } from "./ui";

export const useStaff = () => useRouteLoaderData<typeof loader>("routes/staff")!;
/** What this person may do. Owners may do everything. */
export const useCan = () => { const { owner, can } = useStaff(); return (what: Can) => owner || can.includes(what); };

/** The branch someone looked at last, so Calendar, Requests and Settings keep opening that one from pages about all branches. */
function useLastBranch(branch: string | undefined, branches: { id: string }[]) {
  const [last, setLast] = useState(branch);
  useEffect(() => {
    if (branch) sessionStorage.setItem("branch", branch);
    else setLast(sessionStorage.getItem("branch") ?? undefined);
  }, [branch]);
  return branch ?? (branches.find((one) => one.id === last) ?? branches[0])?.id;
}

/** The menu, the same on computers and phones: the day's work first, then looking back, and setting up last. */
function useMenu(branch?: string) {
  const { owner, branches, asks, messages } = useStaff();
  const can = useCan();
  const now = useLastBranch(branch, branches);
  const list = (items: (Item | false | undefined)[]) => items.filter((one) => !!one);
  return {
    now,
    items: list([
      !!now && { to: `/calendar/${now}`, words: "Calendar" },
      !!now && can("checkin") && { to: `/check-in/${now}`, words: "Check in" },
      owner && { to: branch ? `/bookings?place=${branch}` : "/bookings", words: "Bookings" },
      !!now && can("manage") && { to: `/requests/${now}`, words: "Requests", count: asks[now] },
      can("list") && { to: "/customers", words: "Customers" },
      can("dash") && { to: "/dashboard", words: "Dashboard" },
      owner && { to: "/branches", words: "Branches", apart: true },
      owner && { to: "/staff", words: "Staff" },
      owner && !!now && { to: `/settings/${now}`, words: "Settings" },
    ]),
    account: list([owner && { to: "/plan", words: "Your plan", apart: true }, owner && { to: "/messages", words: "Messages", count: messages }]),
  };
}

/**
 * A page for owners and staff, with the bar on top. On a phone the bar is slim: the menu on main pages,
 * or Back and the page's title on the others.
 */
export function StaffPage({ branch, on, title, back, side, phone, children }: {
  branch?: string; on?: "Calendar" | "Branches" | "Check in" | "Requests" | "Bookings" | "Dashboard" | "Customers" | "Staff" | "Settings" | "Your plan" | "Messages"; title?: string; back?: string; side?: ReactNode; phone?: boolean; children: ReactNode;
}) {
  const { shop, owner, branches, notes, bell } = useStaff();
  const small = usePhone();
  const name = (branches.find((one) => one.id === branch) ?? (owner ? undefined : branches[0]))?.title ?? shop;
  const menu = useMenu(branch);
  const heading = title && <h1 tabIndex={-1}>{title}</h1>;
  const main = (inside: ReactNode) => (
    <>
      <PageTitle title={title ?? on ?? "Calendar"} place={name} />
      {!branch && !back && notes.length > 0 && <div className="bar" role="status">{notes.map((note) => <p key={note}><strong>{note}</strong> <Link to="/plan">See your plan</Link></p>)}</div>}
      <main id="page" className={`stack ${phone ? "phone" : ""}`}>{inside}</main>
    </>
  );
  if (small)
    return (
      <>
        <header className="top">
          {back ? <Link className="btn ibtn" to={back} aria-label="Back">{BACK}</Link> : <Menu branch={branch} on={on} />}
          {back && heading ? heading : <strong>{name}</strong>}<Bell start={bell} branches={branches} />
        </header>
        {main(<>{!back && heading}{children}</>)}
      </>
    );
  const { items, account } = menu;
  const shown = (list: Item[]) => list.map((one) => ({ ...one, on: one.words === on }));
  return (
    <>
      <TopBar place={name} home="/branches" items={shown(items)} account={shown(account)} bell={<Bell start={bell} branches={branches} />} />
      {main(<>{side ? <div className="row between">{heading}<div className="row">{side}</div></div> : heading}{children}</>)}
    </>
  );
}

function Menu({ branch, on }: { branch?: string; on?: string }) {
  const { shop, owner, name, branches } = useStaff();
  const [open, setOpen] = useState(false);
  const go = useNavigate();
  const { now, items, account } = useMenu(branch);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className="ibtn" aria-label="Menu" aria-haspopup="dialog" onClick={() => setOpen(true)}>{BURGER}</button>
      {/* Outside the bar, so the bar's styles do not reach it. */}
      {open && createPortal(<Modal open onClose={close} id="menu" label="Menu">
        <div className="mhead"><div><strong>{owner ? shop : branches[0]?.title ?? shop}</strong><br /><span>{owner ? "Owner" : name || "Staff"}</span></div>
          <button type="button" className="pbtn" aria-label="Close menu" onClick={close}>{CloseIcon}</button></div>
        {owner && branches.length > 1 && (
          <div className="mbranch"><label className="f">Branch
            <select value={now} onChange={(event) => { close(); go(`/calendar/${event.target.value}`); }}>{branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select></label></div>
        )}
        <nav className="mlinks" aria-label="Menu">{[...items, ...account].map((one) => <ItemLink key={one.words} {...one} on={one.words === on} onClick={close} />)}<LogOut /></nav>
      </Modal>, document.body)}
    </>
  );
}

export const Stats = ({ week, month }: { week: number; month: number }) =>
  <div className="stat"><div>Bookings this week<strong>{week}</strong></div><div>Bookings this month<strong>{month}</strong></div></div>;
