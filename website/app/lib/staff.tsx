import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Form, Link, useLocation, useNavigate, useRouteLoaderData } from "react-router";
import type { loader } from "../routes/staff";
import { usePhone } from "./screen";
import { BACK, Brand, BURGER, CloseIcon, Modal } from "./ui";

const useStaff = () => useRouteLoaderData<typeof loader>("routes/staff")!;
const LogOut = () => <Form method="post" action="/logout"><button>Log out</button></Form>;

/**
 * A page for owners and staff, with the bar on top. On a phone the bar is slim: the menu on main pages,
 * or Back and the page's title on the others.
 */
export function StaffPage({ branch, on, title, back, side, phone, children }: {
  branch?: string; on?: "Calendar" | "Branches" | "Check in" | "Requests" | "Settings"; title?: string; back?: string; side?: ReactNode; phone?: boolean; children: ReactNode;
}) {
  const { shop, owner, branches, asks } = useStaff();
  const small = usePhone();
  const name = branches.find((one) => one.id === branch)?.title ?? shop;
  const heading = title && <h1 tabIndex={-1}>{title}</h1>;
  const main = (inside: ReactNode) => <main className={`stack ${phone ? "phone" : ""}`}>{inside}</main>;
  if (small)
    return (
      <>
        <header className="top">
          {back ? <Link className="btn ibtn" to={back} aria-label="Back">{BACK}</Link> : <Menu branch={branch} />}
          {back && heading ? heading : <strong>{name}</strong>}
        </header>
        {main(<>{!back && heading}{children}</>)}
      </>
    );
  const link = (to: string, words: string, count = 0) => <Link to={to} aria-current={words === on || (words === "All branches" && on === "Branches") ? "page" : undefined}>{words}{count > 0 && <strong aria-label={`, ${count} waiting`}>{count}</strong>}</Link>;
  return (
    <>
      <header className="top">
        <Brand />{name && <strong>{name}</strong>}
        <nav>{owner && link("/branches", branch ? "All branches" : "Branches")}{branch && link(`/calendar/${branch}`, "Calendar")}{branch && link(`/check-in/${branch}`, "Check in")}{branch && link(`/requests/${branch}`, "Requests", asks[branch])}{owner && branch && link(`/settings/${branch}`, "Settings")}<LogOut /></nav>
      </header>
      {main(<>{side ? <div className="row between">{heading}<div className="row">{side}</div></div> : heading}{children}</>)}
    </>
  );
}

function Menu({ branch }: { branch?: string }) {
  const { shop, owner, name, branches, asks } = useStaff();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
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
        <nav className="mlinks" aria-label="Menu">{now && item(`/calendar/${now}`, "Calendar")}{now && item(`/check-in/${now}`, "Check in")}{now && item(`/requests/${now}`, "Requests", asks[now])}{owner && item("/branches", "Branches")}{owner && now && item(`/settings/${now}`, "Settings")}<LogOut /></nav>
      </Modal>, document.body)}
    </>
  );
}

export const Stats = ({ week, month }: { week: number; month: number }) =>
  <div className="stat"><div>Bookings this week<strong>{week}</strong></div><div>Bookings this month<strong>{month}</strong></div></div>;
