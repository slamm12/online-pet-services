import type { Route } from "./+types/customers.list";
import { dayKey } from "../lib/format";
import { myShop } from "../server/branch";
import { must } from "../server/db";
import { findCustomers, type Customer } from "../server/customers";
import { signedIn } from "../server/session";

/** A spreadsheet must not run a customer's text as a formula, so such text gets a leading apostrophe. */
const cell = (value: string | number) => `"${(typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value)).replaceAll('"', '""')}"`;

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const me = await myShop(db, "list");
  const may = (what: string) => me.role === "owner" || me.can.includes(what);
  const list = await findCustomers(db, url.searchParams.get("q") ?? "");
  const columns: [string, (one: Customer) => string | number][] = [
    ...(may("contact") ? [["Customer", (one) => one.name], ["Mobile number", (one) => one.mobile.replace(/^\+63\s*/, "0")], ["Email", (one) => one.email]] as [string, (one: Customer) => string][] : []),
    ["Pets", (one) => one.pets], ["Visits", (one) => one.visits], ["Last visit", (one) => (one.last_visit ? dayKey(one.last_visit) : "")],
    ...(may("dash") ? [["Total paid", (one) => one.paid ?? 0] as [string, (one: Customer) => number]] : []),
  ];
  const rows = [columns.map(([name]) => cell(name)), ...list.map((one) => columns.map(([, get]) => cell(get(one))))];
  must(await db.rpc("list_downloaded"));
  return new Response("\ufeff" + rows.map((row) => row.join(",") + "\r\n").join(""), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="customers-${dayKey()}.csv"`, "Cache-Control": "no-store" },
  });
}
