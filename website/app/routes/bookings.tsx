import { useState } from "react";
import { Form, Link } from "react-router";
import type { Route } from "./+types/bookings";
import { addDays, dayKey, isDay, mondayOf, onlinePrice, peso, plural, serviceText, shortWhen, STATUS, type Extra } from "../lib/format";
import { usePhone } from "../lib/screen";
import { pageOf, Pages, showing, useSearch } from "../lib/search";
import { StaffPage } from "../lib/staff";
import { Modal, Scroll } from "../lib/ui";
import { keepList } from "../lib/keep";
import { useVisitWindow } from "../lib/visit";
import { myShop } from "../server/branch";
import { must } from "../server/db";
import { signedIn } from "../server/session";

const TEXTS = ["q", "ref", "cust", "pet", "place", "svc", "pay", "status", "sort", "dir"];
const PAY: [string, string][] = [["online", "Online"], ["shop", "At the shop"], ["none", "Not paid yet"]];
const DATES: [string, string][] = [["today", "Today"], ["week", "This week"], ["month", "This month"], ["pick", "Choose dates"]];
type Row = { id: string; reference: string | null; branch: string; starts_at: string; customer: string; pet_name: string; service_name: string; extras: Extra[]; status: string; online: boolean; base_price: number; discount: number; promo: string; refund: "asked" | "sent" | null; shop_paid: string | null; shop_due: number };

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const { shop_id } = await myShop(db, "owner");
  const ask = url.searchParams;
  const today = dayKey();
  const month = today.slice(0, 8) + "01";
  const day = (name: string) => (isDay(ask.get(name)) ? ask.get(name) : null);
  const [from, to] = { today: [today, today], week: [mondayOf(today), addDays(mondayOf(today), 6)], month: [month, addDays(addDays(month, 32).slice(0, 8) + "01", -1)], pick: [day("from"), day("to")] }[ask.get("date") ?? ""] ?? [null, null];
  const page = pageOf(ask);
  const found = must(await db.rpc("find_visits", { p_shop: shop_id, p_filter: { ...Object.fromEntries(TEXTS.map((name) => [name, (ask.get(name) ?? "").slice(0, 100)])), from, to, page } })) as { total: number; rows: Row[]; services: string[] };
  return { page, ...found, branches: must(await db.from("branches").select("id, name").order("name")) };
}

export const shouldRevalidate = keepList;

const paid = (row: Row) => {
  return [row.online && `Online, ${peso(onlinePrice(row))}`, row.promo && `Promo ${row.promo}`, row.refund && (row.refund === "sent" ? "Refund sent" : "Asked for a refund"), row.shop_paid && row.shop_due > 0 && `${row.shop_paid === "qr" ? "QR Ph at the shop" : "Cash"}, ${peso(row.shop_due)}`].filter(Boolean) as string[];
};

export default function Bookings({ loaderData }: Route.ComponentProps) {
  const { page, total, rows, services, branches } = loaderData;
  const phone = usePhone();
  const { params, form, onChange, to, send } = useSearch();
  const { link, show, visitWindow } = useVisitWindow();
  const [filtering, setFiltering] = useState(false);
  const value = (name: string) => params.get(name) ?? "";
  const many = branches.length > 1;
  const on = ["place", "date", "svc", "pay", "status"].filter(value).length;
  const any = on > 0 || ["q", "ref", "cust", "pet"].some(value);
  const box = (name: string, words: string) => <input id={`f-${name}`} name={name} defaultValue={value(name)} aria-label={`Filter by ${words}`} placeholder="Filter" maxLength={100} />;
  const pick = (name: string, words: string, options: [string, string][]) => <select id={`f-${name}`} name={name} defaultValue={value(name)} aria-label={`Filter by ${words}`}><option value="">All</option>{options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>;
  const choices = {
    place: pick("place", "branch", branches.map((one) => [one.id, one.name])), date: pick("date", "date", DATES), svc: pick("svc", "service", services.map((one) => [one, one])),
    pay: pick("pay", "payment", PAY), status: pick("status", "status", Object.entries(STATUS).filter(([key]) => key !== "held")),
  };
  const range = value("date") === "pick" && <div className={phone ? "two" : "row"}><label className="f">From<input name="from" type="date" defaultValue={value("from")} /></label><label className="f">To<input name="to" type="date" defaultValue={value("to")} /></label></div>;
  const search = <label className="f" style={{ flex: "1 1 220px" }}>{phone ? "Search by pet, customer or reference" : "Search by name, mobile number, pet or reference number"}<input name="q" type="search" defaultValue={value("q")} maxLength={100} /></label>;
  const none = any ? <><strong>No bookings match.</strong> Press Clear filters to see every booking.</> : <strong>No bookings yet.</strong>;

  if (phone)
    return (
      <StaffPage on="Bookings" title="Bookings">
        <Form ref={form} onChange={onChange} className="stack" role="search">
          <div className="row" style={{ alignItems: "end", flexWrap: "nowrap" }}>{search}<button type="button" className="alt" onClick={() => setFiltering(true)}>{on ? `Filter (${on})` : "Filter"}</button></div>
          {/* A window inside the form, so the search and the filters work together. */}
          <Modal keep open={filtering} onClose={() => setFiltering(false)} label="Filter">
            <div className="stack"><h2>Filter</h2>
              {many && <label className="f">Branch{choices.place}</label>}<label className="f">Date{choices.date}</label>{range}<label className="f">Service{choices.svc}</label><label className="f">Payment{choices.pay}</label><label className="f">Status{choices.status}</label>
              <div><button type="button" onClick={() => { send(); setFiltering(false); }}>Show bookings</button></div></div>
          </Modal>
        </Form>
        <div className="row between"><span role="status">{plural(total, "booking")}{total > rows.length && rows.length > 0 && `, ${showing(page, total).replace("S", "s").replace(/ of .*/, "")}`}</span>{any && <Link className="link" to="?">Clear filters</Link>}</div>
        <div>{rows.map((row) => (
          <Link key={row.id} className="crd" {...link(row.id)}><span className="line"><span>{row.pet_name || "No name yet"}</span><span>{STATUS[row.status]}</span></span><span>{many && `${row.branch}, `}{shortWhen(row.starts_at)}</span><span>{[serviceText(row), row.customer].filter(Boolean).join(", ")}</span><span>{[...(paid(row).length ? paid(row) : ["Not paid yet"]), row.reference].filter(Boolean).join(", ")}</span></Link>
        ))}{rows.length === 0 && <p>{none}</p>}</div>
        <Pages page={page} total={total} to={to}>{null}</Pages>
        {visitWindow}
      </StaffPage>
    );

  const sort = value("sort") || "date";
  const up = value("dir") === "up";
  const columns: [string, string, React.ReactNode][] = [["ref", "Reference", box("ref", "reference")], ...(many ? [["place", "Branch", choices.place] as [string, string, React.ReactNode]] : []), ["date", "Date and time", choices.date], ["cust", "Customer", box("cust", "customer")], ["pet", "Pet", box("pet", "pet")], ["svc", "Service", choices.svc], ["pay", "Payment", choices.pay], ["status", "Status", choices.status]];
  return (
    <StaffPage on="Bookings" title="Bookings">
      <Form ref={form} onChange={onChange} className="stack" role="search">
        <input type="hidden" name="sort" /><input type="hidden" name="dir" />
        <div className="row" style={{ alignItems: "end" }}>{search}{any ? <Link className="btn alt" to="?">Clear filters</Link> : <button type="button" className="alt" disabled>Clear filters</button>}</div>
        {range}
        <Scroll label="Bookings"><table className="book">
          <thead>
            <tr>{columns.map(([key, words]) => <th key={key} scope="col" aria-sort={sort === key ? (up ? "ascending" : "descending") : undefined}><Link className="sort" to={to({ sort: key, dir: sort === key && !up ? "up" : "", page: "" })} preventScrollReset>{words}</Link></th>)}</tr>
            <tr>{columns.map(([key, , field]) => <td key={key}>{field}</td>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="opens" onClick={(event) => { if (!(event.target as Element).closest("a") && !getSelection()?.toString()) show(row.id); }}><th scope="row"><Link className="link" {...link(row.id)}>{row.reference ?? "Open"}</Link></th>{many && <td>{row.branch}</td>}<td>{shortWhen(row.starts_at)}</td><td>{row.customer}</td><td>{row.pet_name}</td><td>{serviceText(row)}</td>
                <td>{paid(row).length ? paid(row).map((line, i) => <span key={line}>{i > 0 && <br />}{line}</span>) : "Not paid yet"}</td><td>{STATUS[row.status]}</td></tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={columns.length}>{none}</td></tr>}
          </tbody>
        </table></Scroll>
      </Form>
      <Pages page={page} total={total} to={to}>{rows.length > 0 && showing(page, total)}</Pages>
      {visitWindow}
    </StaffPage>
  );
}
