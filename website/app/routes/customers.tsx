import { Form, Link, useNavigation } from "react-router";
import type { Route } from "./+types/customers";
import { dayKey, peso, shortDay, shortWhen } from "../lib/format";
import { usePhone } from "../lib/screen";
import { PAGE, pageOf, Pages, showing, useSearch } from "../lib/search";
import { StaffPage, useCan } from "../lib/staff";
import { myShop } from "../server/branch";
import { findCustomers, type Customer } from "../server/customers";
import { must } from "../server/db";
import { signedIn } from "../server/session";
import { Scroll } from "../lib/ui";

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "list");
  const all = await findCustomers(db, url.searchParams.get("q") ?? "");
  const page = Math.min(pageOf(url.searchParams), Math.max(0, Math.ceil(all.length / PAGE) - 1));
  const last = must(await db.rpc("last_download")) as unknown as { who: string; at: string } | null;
  return { last, page, total: all.length, rows: all.slice(page * PAGE, (page + 1) * PAGE) };
}

export default function Customers({ loaderData }: Route.ComponentProps) {
  const { last, page, total, rows } = loaderData;
  const phone = usePhone();
  const can = useCan();
  const { params, form, onChange, to } = useSearch();
  const loading = useNavigation().state !== "idle";
  const q = params.get("q") ?? "";
  const contact = can("contact");
  const line = (name: string) => (phone ? { "data-l": name } : {});
  return (
    <StaffPage on="Customers" title="Customers" side={<Download q={q} />}>
      <p>Everyone who booked with you.</p>
      <Form ref={form} onChange={onChange} role="search"><label className="f" style={{ maxWidth: 520 }}>Search by {contact ? "name, mobile number, email or pet" : "pet"}<input name="q" type="search" defaultValue={q} maxLength={100} /></label></Form>
      <Scroll label="Customers" busy={loading}><table className={phone ? "cards" : undefined} style={{ minWidth: 900 }}>
        <thead><tr>{contact && <><th>Customer</th><th>Mobile number</th><th>Email</th></>}<th>Pets</th><th>Visits</th><th>Last visit</th>{can("dash") && <th>Total paid</th>}</tr></thead>
        <tbody>
          {rows.map((one, i) => (
            <tr key={i}>{contact && <><th scope="row">{one.name}</th>{(one.mobile || !phone) && <td {...line("Mobile number")}>{one.mobile}</td>}{(one.email || !phone) && <td {...line("Email")} style={{ overflowWrap: "anywhere" }}>{one.email}</td>}</>}
              <td {...line("Pets")}><span><Pets {...one} /></span></td><td {...line("Visits")}>{one.visits}</td><td {...line("Last visit")}>{one.last_visit ? shortDay(dayKey(one.last_visit)) : "None yet"}</td>{can("dash") && <td {...line("Total paid")}>{peso(one.paid ?? 0)}</td>}</tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={7}><strong>{q ? "No customers match." : "No customers yet."}</strong></td></tr>}
        </tbody>
      </table></Scroll>
      <Pages page={page} total={total} to={to}>{total > 0 && `${showing(page, total)}. The list opens in Excel or Google Sheets.`}</Pages>
      {phone && <div><Download q={q} /></div>}
      {last && <p className="muted">Last download: {last.who}, {shortWhen(last.at)}.</p>}
      <p>Keep the list safe. Ask customers before you send them offers.</p>
    </StaffPage>
  );
}
/** Each pet opens its history. A pet that staff still have to confirm has none yet. */
function Pets({ pets, records }: Pick<Customer, "pets" | "records">) {
  const known = records.map((one) => one.name.toLowerCase());
  const rest = pets.split(", ").filter((name) => name && !known.includes(name.toLowerCase()));
  return <>{records.map((one, i) => <span key={one.id}>{i > 0 && ", "}<Link to={`/pets/${one.id}`}>{one.name}</Link></span>)}{records.length > 0 && rest.length > 0 && ", "}{rest.join(", ")}</>;
}
const Download = ({ q }: { q: string }) => <a className="btn" href={`/customers/list.csv${q && `?q=${encodeURIComponent(q)}`}`} download>Download list</a>;
