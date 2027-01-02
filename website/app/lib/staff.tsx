import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Form, Link, useLocation, useNavigate, useRouteLoaderData } from "react-router";
import type { loader } from "../routes/staff";
import type { Can } from "../server/branch";
import { Bell } from "./bell";
import { usePhone } from "./screen";
import { BACK, Brand, BURGER, CloseIcon, Modal, PageTitle } from "./ui";

export const useStaff = () => useRouteLoaderData<typeof loader>("routes/staff")!;
/** What this person may do. Owners may do everything. */
export const useCan = () => { const { owner, can } = useStaff(); return (what: Can) => owner || can.includes(what); };
const LogOut = () => <Form method="post" action="/logout"><button>Log out</button></Form>;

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
  // Staff work at one branch, so its pages stay in their bar.
  const here = branch ?? (owner ? undefined : branches[0]?.id);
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
          {back && heading ? heading : <strong>{name}</strong>}{!back && <Bell start={bell} branches={branches} />}
        </header>
        {main(<>{!back && heading}{children}</>)}
      </>
    );
  const link = (to: string, words: string, count = 0) => <Link to={to} aria-current={words === on || (words === "All branches" && on === "Branches") ? "page" : undefined}>{words}{count > 0 && <strong aria-label={`, ${count} waiting`}>{count}</strong>}</Link>;
  return (
    <>
      <header className="top">
        <Brand />{name && <strong>{name}</strong>}
        <nav>
          {admin && link("/admin", "Administrator")}{owner && !branch && link("/dashboard", "Dashboard")}{owner && link("/branches", branch ? "All branches" : "Branches")}
          {!owner && can("dash") && link("/dashboard", "Dashboard")}
          {here && link(`/calendar/${here}`, "Calendar")}{here && can("checkin") && link(`/check-in/${here}`, "Check in")}{here && can("manage") && link(`/requests/${here}`, "Requests", asks[here])}
          {owner && link(branch ? `/bookings?place=${branch}` : "/bookings", "Bookings")}{(owner ? !branch : can("list")) && link("/customers", "Customers")}{owner && !branch && link("/staff", "Staff")}
          {owner && branches[0] && link(`/settings/${branch ?? branches[0].id}`, "Settings")}{owner && !branch && <>{link("/plan", "Your plan")}{link("/messages", "Messages", messages)}</>}<Bell start={bell} branches={branches} /><LogOut />
        </nav>
      </header>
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
  const now = branch ?? branches[0]?.id;
  const close = () => setOpen(false);
  const item = (to: string, words: string, count = 0) => <Link to={to} onClick={close} aria-current={pathname === to ? "page" : undefined}>{words}{count > 0 && <strong aria-label={`, ${count} waiting`}>{count}</strong>}</Link>;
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
