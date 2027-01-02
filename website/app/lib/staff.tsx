import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate, useRouteLoaderData } from "react-router";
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

/**
 * A page for owners and staff, with the bar on top. On a phone the bar is slim: the menu on main pages,
 * or Back and the page's title on the others.
 */
export function StaffPage({ branch, on, title, back, side, phone, children }: {
  branch?: string; on?: "Calendar" | "Branches" | "Check in" | "Requests" | "Bookings" | "Dashboard" | "Customers" | "Staff" | "Settings" | "Your plan" | "Messages"; title?: string; back?: string; side?: ReactNode; phone?: boolean; children: ReactNode;
}) {
  const { shop, owner, admin, branches, asks, notes, messages, bell } = useStaff();
  const small = usePhone();
  const can = useCan();
  const name = (branches.find((one) => one.id === branch) ?? (owner ? undefined : branches[0]))?.title ?? shop;
  const here = useLastBranch(branch, branches);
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
          {back ? <Link className="btn ibtn" to={back} aria-label="Back">{BACK}</Link> : <Menu branch={branch} />}
          {back && heading ? heading : <strong>{name}</strong>}<Bell start={bell} branches={branches} />
        </header>
        {main(<>{!back && heading}{children}</>)}
      </>
    );
  const items: (Item | false | undefined)[] = [
    !!here && { to: `/calendar/${here}`, words: "Calendar" },
    !!here && can("checkin") && { to: `/check-in/${here}`, words: "Check in" },
    !!here && can("manage") && { to: `/requests/${here}`, words: "Requests", count: asks[here] },
    owner && { to: branch ? `/bookings?place=${branch}` : "/bookings", words: "Bookings" },
    can("dash") && { to: "/dashboard", words: "Dashboard" },
    owner && { to: "/branches", words: "Branches" },
    can("list") && { to: "/customers", words: "Customers" },
    owner && { to: "/staff", words: "Staff" },
    owner && !!here && { to: `/settings/${here}`, words: "Settings" },
  ];
  const account = [owner && { to: "/plan", words: "Your plan" }, owner && { to: "/messages", words: "Messages", count: messages }, admin && { to: "/admin", words: "Administrator" }];
  const shown = (list: (Item | false | undefined)[]) => list.filter((one) => !!one).map((one) => ({ ...one, on: one.words === on }));
  return (
    <>
      <TopBar place={name} items={shown(items)} account={shown(account)} bell={<Bell start={bell} branches={branches} />} />
      {main(<>{side ? <div className="row between">{heading}<div className="row">{side}</div></div> : heading}{children}</>)}
    </>
  );
}

function Menu({ branch }: { branch?: string }) {
  const { shop, owner, admin, name, branches, asks, messages } = useStaff();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const can = useCan();
  const go = useNavigate();
  const now = useLastBranch(branch, branches);
  const close = () => setOpen(false);
  const item = (to: string, words: string, count = 0) => <ItemLink to={to} words={words} count={count} on={pathname === to} onClick={close} />;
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
        <nav className="mlinks" aria-label="Menu">{now && item(`/calendar/${now}`, "Calendar")}{now && can("checkin") && item(`/check-in/${now}`, "Check in")}{now && can("manage") && item(`/requests/${now}`, "Requests", asks[now])}{owner && item("/bookings", "Bookings")}{can("dash") && item("/dashboard", "Dashboard")}{owner && item("/branches", "Branches")}{can("list") && item("/customers", "Customers")}{owner && item("/staff", "Staff")}{owner && now && item(`/settings/${now}`, "Settings")}{owner && item("/plan", "Your plan")}{owner && item("/messages", "Messages", messages)}{admin && item("/admin", "Administrator")}<LogOut /></nav>
      </Modal>, document.body)}
    </>
  );
}

export const Stats = ({ week, month }: { week: number; month: number }) =>
  <div className="stat"><div>Bookings this week<strong>{week}</strong></div><div>Bookings this month<strong>{month}</strong></div></div>;
