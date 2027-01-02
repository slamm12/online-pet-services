import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useFetcher, useRouteLoaderData } from "react-router";
import type { loader } from "../routes/admin";
import type { action } from "../routes/admin.shop";
import { dayKey, longDay, peso } from "./format";
import { bill, isOver, limits, PAUSE_REASONS, PAY_WAYS, type AdminShop } from "./plan";
import { usePhone } from "./screen";
import { ItemLink, LogOut, TopBar, type Item } from "./top";
import { BACK, BURGER, CloseIcon, CopyButton, Modal, PageTitle } from "./ui";

/** A page for the system administrator. Same bar as the owner's pages, with other links. */
export function AdminPage({ on, title, back, phone, head = true, viewing, tab, children }: { on?: "Shops" | "Messages" | "Default plan"; title: string; back?: string; phone?: boolean; head?: boolean; viewing?: { id: string; name: string; branches: { id: string }[] }; tab?: "Details" | "Bookings" | "Settings"; children: ReactNode }) {
  const { myShop, unread } = useRouteLoaderData<typeof loader>("routes/admin")!;
  const small = usePhone();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const heading = <h1 tabIndex={-1}>{title}</h1>;
  const items: Item[] = [{ to: "/admin", words: "Shops" }, { to: "/admin/messages", words: "Messages", count: unread, waiting: "new" }, { to: "/admin/default-plan", words: "Default plan" }].map((one) => ({ ...one, on: one.words === on }));
  const account = myShop ? [{ to: "/branches", words: "My shop" }] : [];
  return (
    <>
      <PageTitle title={title} place="System administrator" />
      {!small ? <TopBar place="System administrator" items={items} account={account} /> : <header className="top">
        {back ? <><Link className="btn ibtn" to={back} aria-label="Back">{BACK}</Link>{heading}</>
          : <><button type="button" className="ibtn" aria-label="Menu" aria-haspopup="dialog" onClick={() => setOpen(true)}>{BURGER}</button><strong>System administrator</strong></>}
      </header>}
      {open && createPortal(
        <Modal open onClose={close} id="menu" label="Menu">
          <div className="mhead"><div><strong>System administrator</strong><br /><span className="brand" /></div><button type="button" className="pbtn" aria-label="Close menu" onClick={close}>{CloseIcon}</button></div>
          <nav className="mlinks" aria-label="Menu">{[...items, ...account].map((one) => <ItemLink key={one.to} {...one} onClick={close} />)}<LogOut /></nav>
        </Modal>, document.body)}
      {viewing && <div className="viewing" role="status"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M10.3 3.2a2 2 0 0 1 3.4 0l9 15.3a2 2 0 0 1-1.7 3H3a2 2 0 0 1-1.7-3zM11 8.5v6h2v-6zm0 8v2.2h2v-2.2z" /></svg>
        <p><strong>You’re viewing this as the owner of {viewing.name}.</strong> You can look, but you cannot change anything.</p></div>}
      <main id="page" className={`stack ${phone ? "phone" : ""}`}>{viewing && <nav className="tabs" aria-label="Pages of this shop">{[["Details", ""], ["Bookings", "/bookings"], ...(viewing.branches[0] ? [["Settings", `/settings/${viewing.branches[0].id}`]] : [])].map(([words, path]) => <Link key={words} to={`/admin/shops/${viewing.id}${path}`} aria-current={words === tab ? "page" : undefined}>{words}</Link>)}</nav>}
        {head && !(small && back) && heading}{children}</main>
    </>
  );
}

export type Result = { notice?: string; error?: string; link?: string } | null | undefined;
/** A short message at the bottom after saving. An invite link stays on the page, because it has to be copied. */
export function Notice({ result }: { result: Result }) {
  const [shown, setShown] = useState<Result>(null);
  useEffect(() => {
    if (!result?.notice) return;
    setShown(result);
    const timer = setTimeout(() => setShown(null), 6000);
    return () => clearTimeout(timer);
  }, [result]);
  return (
    <>
      {result?.link && (
        <div className="soft stack tight"><strong>{result.notice}</strong><p>Copy this link and send it to them yourself. It works once, for 7 days. They use it to choose their password.</p>
          <div><CopyButton text={result.link}>Copy the invite link</CopyButton></div></div>
      )}
      <div className="toast" role="status">{shown && !shown.link && shown.notice}</div>
    </>
  );
}

/** A form in a small window that closes by itself after it is saved. */
export function FormWindow({ shop, what, title, save, close, children, onDone }: { shop: string; what: string; title: string; save: string; close: () => void; children: ReactNode; onDone: (result: Result) => void }) {
  const fetcher = useFetcher<typeof action>();
  const result = fetcher.data as Result;
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => { if (result && !result.error) done.current(result); }, [result]);
  return (
    <Modal open onClose={close}>
      <fetcher.Form method="post" action={`/admin/shops/${shop}`} className="stack">
        <h2>{title}</h2>{children}
        {result?.error && <p className="err" role="alert">{result.error}</p>}
        <div className="row"><button name="do" value={what} disabled={fetcher.state !== "idle"}>{save}</button><button type="button" className="alt" onClick={close}>Go back</button></div>
      </fetcher.Form>
    </Modal>
  );
}

/** What an administrator can change about a shop. Only on the list of shops. */
export function ShopButtons({ shop, onDone }: { shop: AdminShop; onDone: (result: Result) => void }) {
  const [open, setOpen] = useState<"branch" | "pause" | null>(null);
  const fetcher = useFetcher<typeof action>();
  const result = fetcher.data as Result;
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => { if (result) done.current(result); }, [result]);
  const close = () => setOpen(null);
  const finish = (result: Result) => { close(); onDone(result); };
  const at = `/admin/shops/${shop.id}`;
  const owner = shop.users.some((user) => user.role === "owner");
  const full = shop.branches.length >= limits(shop.plan).branches;
  return (
    <>
      <Link className="btn alt" to={`${at}/plan`} aria-label={`Plan of ${shop.name}`}>Plan</Link>
      <Link className="btn alt" to={`${at}/contact`} aria-label={`Contact details of ${shop.name}`}>Contact</Link>
      <Link className="btn alt" to={`${at}/users`} aria-label={`Users of ${shop.name}`}>Users</Link>
      <button type="button" className="alt" onClick={() => setOpen("branch")} aria-label={`Add branch to ${shop.name}`}>Add branch</button>
      <button type="button" className="alt" disabled={fetcher.state !== "idle"} aria-label={`${shop.paused ? "Resume" : "Pause"} ${shop.name}`}
        onClick={() => (shop.paused ? fetcher.submit({ do: "resume" }, { method: "post", action: at }) : setOpen("pause"))}>{shop.paused ? "Resume" : "Pause"}</button>
      {open === "branch" && (
        <FormWindow shop={shop.id} what="branch" title="Add a branch" save="Add branch" close={close} onDone={finish}>
          <label className="f">Branch name<input name="name" required maxLength={60} /></label>
          <label className="f">Address<input name="address" required maxLength={200} /></label>
          <label className="f">Phone number<input name="phone" type="tel" required maxLength={40} /></label>
          <p>Services, prices and open hours are copied from the first branch.</p>
          {full && <p><strong>This shop uses all its branches, so one more adds {peso(shop.plan.branch_price)} a month to its plan.</strong></p>}
        </FormWindow>
      )}
      {open === "pause" && (
        <FormWindow shop={shop.id} what="pause" title={`Pause ${shop.name}?`} save={owner ? "Pause and email the owner" : "Pause"} close={close} onDone={finish}>
          <ul><li>Customers cannot book online until you press Resume.</li><li>Bookings already made stay in place.</li><li>The owner and staff can still log in.</li></ul>
          <label className="f">Reason<select name="reason" required defaultValue={shop.plan.due_on < dayKey() ? PAUSE_REASONS[0] : ""}><option value="">Choose</option>{PAUSE_REASONS.map((one) => <option key={one}>{one}</option>)}</select></label>
          <label className="f">Message to the owner (optional)<textarea name="message" maxLength={500} rows={3} /></label>
          <p>{owner ? "We will email the owner the reason and how to resume." : "This shop has no owner yet, so no email is sent."}</p>
        </FormWindow>
      )}
    </>
  );
}

/** The monthly fee a shop pays for this website. Saving it moves the due date. */
export function FeeButton({ shop, onDone }: { shop: AdminShop; onDone: (result: Result) => void }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (<>
    <button type="button" className="alt fee" onClick={() => setOpen(true)} aria-label={`Record fee from ${shop.name}`}>Record fee</button>
    {open && (
    <FormWindow shop={shop.id} what="payment" title="Record the monthly fee" save="Save" close={close} onDone={(result) => { close(); onDone(result); }}>
      <p>What {shop.name} paid you for using this website, for the month due {longDay(shop.plan.due_on)}.</p>
      <input type="hidden" name="due" value={shop.plan.due_on} />
      <label className="f">Amount (₱)<input name="amount" type="number" min={0} max={10000000} required defaultValue={bill(shop, shop.plan).total} /></label>
      <label className="f">How they paid<select name="how">{PAY_WAYS.map((one) => <option key={one}>{one}</option>)}</select></label>
      <p className="muted">The due date moves forward one month.{shop.paused && (shop.plan.paused_reason === PAUSE_REASONS[0] ? " The shop takes new bookings again." : " The shop stays paused until you press Resume.")}</p>
    </FormWindow>
    )}
  </>);
}

export const OverNote = ({ shop }: { shop: AdminShop }) => isOver(shop, shop.plan) && (
  <p className="err">{shop.plan.over_until && shop.plan.over_until >= dayKey() ? `Over its limit. The owner has until ${longDay(shop.plan.over_until)}.` : "Still over its limit after 14 days. Decide what to do. Nothing was removed."}</p>
);
export const tel = (number: string) => `tel:${number.replace(/[^+\d]/g, "")}`;
export const SAMPLE_PRICES = <p className="small muted">Sample prices, not final.</p>;
