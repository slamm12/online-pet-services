import { useState, type ReactNode } from "react";
import { Form, Link } from "react-router";
import { onlinePrice, peso, plural, serviceText, shortWhen, STATUS, type Extra } from "./format";
import { usePhone } from "./screen";
import { Pages, showing, useSearch } from "./search";
import { Modal, Scroll } from "./ui";

const PAY: [string, string][] = [["online", "Online"], ["shop", "At the shop"], ["none", "Not paid yet"]];
const DATES: [string, string][] = [["today", "Today"], ["week", "This week"], ["month", "This month"], ["pick", "Choose dates"]];
export type Found = { page: number; total: number; rows: Row[]; services: string[] };
type Row = { id: string; reference: string | null; branch: string; starts_at: string; customer?: string; pet_name: string; service_name: string; extras: Extra[]; status: string; online: boolean; base_price: number; discount: number; promo: string; refund: "asked" | "sent" | null; shop_paid: string | null; shop_due: number };

const Card = ({ to, children }: { to: string | null; children: ReactNode }) => (to ? <Link className="crd" to={to}>{children}</Link> : <div className="crd">{children}</div>);
const paid = (row: Row) => {
  return [row.online && `Online, ${peso(onlinePrice(row))}`, row.promo && `Promo ${row.promo}`, row.refund && (row.refund === "sent" ? "Refund sent" : "Asked for a refund"), row.shop_paid && row.shop_due > 0 && `${row.shop_paid === "qr" ? "QR Ph at the shop" : "Cash"}, ${peso(row.shop_due)}`].filter(Boolean) as string[];
};

/** The bookings of a shop. Without "open", for an administrator, the rows are not links and nothing says who the customer is. */
export function BookingsList({ data, branches, open, frame }: { data: Found; branches: { id: string; name: string }[]; open: boolean; frame: (children: ReactNode) => ReactNode }) {
  const { page, total, rows, services } = data;
  const phone = usePhone();
  const { params, form, onChange, to, send } = useSearch();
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
  const search = <label className="f" style={{ flex: "1 1 220px" }}>{!open ? "Search by pet or reference number" : phone ? "Search by pet, customer or reference" : "Search by name, mobile number, pet or reference number"}<input name="q" type="search" defaultValue={value("q")} maxLength={100} /></label>;
  const none = any ? <><strong>No bookings match.</strong> Press Clear filters to see every booking.</> : <strong>No bookings yet.</strong>;

  if (phone)
    return frame(
      <>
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
          <Card key={row.id} to={open ? `/visit/${row.id}` : null}><span className="line"><span>{row.pet_name}</span><span>{STATUS[row.status]}</span></span><span>{many && `${row.branch}, `}{shortWhen(row.starts_at)}</span><span>{[serviceText(row), row.customer].filter(Boolean).join(", ")}</span><span>{[...(paid(row).length ? paid(row) : ["Not paid yet"]), row.reference].join(", ")}</span></Card>
        ))}{rows.length === 0 && <p>{none}</p>}</div>
        <Pages page={page} total={total} to={to}>{null}</Pages>
      </>,
    );

  const sort = value("sort") || "date";
  const up = value("dir") === "up";
  const columns: [string, string, ReactNode][] = [["ref", "Reference", box("ref", "reference")], ...(many ? [["place", "Branch", choices.place] as [string, string, ReactNode]] : []), ["date", "Date and time", choices.date], ...(open ? [["cust", "Customer", box("cust", "customer")] as [string, string, ReactNode]] : []), ["pet", "Pet", box("pet", "pet")], ["svc", "Service", choices.svc], ["pay", "Payment", choices.pay], ["status", "Status", choices.status]];
  return frame(
    <>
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
              <tr key={row.id}><th scope="row">{open ? <Link className="link" to={`/visit/${row.id}`}>{row.reference ?? "Open"}</Link> : row.reference}</th>{many && <td>{row.branch}</td>}<td>{shortWhen(row.starts_at)}</td>{open && <td>{row.customer}</td>}<td>{row.pet_name}</td><td>{serviceText(row)}</td>
                <td>{paid(row).length ? paid(row).map((line, i) => <span key={line}>{i > 0 && <br />}{line}</span>) : "Not paid yet"}</td><td>{STATUS[row.status]}</td></tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={columns.length}>{none}</td></tr>}
          </tbody>
        </table></Scroll>
      </Form>
      <Pages page={page} total={total} to={to}>{rows.length > 0 && showing(page, total)}</Pages>
    </>,
  );
}
