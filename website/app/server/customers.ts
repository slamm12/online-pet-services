import { must } from "./db";
import type { SessionDb } from "./session";

export type Customer = { name: string; mobile: string; email: string; pets: string; records: { id: string; name: string }[]; visits: number; last_visit: string | null; paid: number | null };
const plain = (value: string) => value.trim().toLowerCase();
const digits = (value: string) => value.replace(/\D/g, "").replace(/^63/, "0");

/** Everyone who booked and matches the search. The database leaves out what this login may not see. */
export async function findCustomers(db: SessionDb, search: string) {
  const all = must(await db.rpc("customer_list")) as Customer[];
  const asked = plain(search);
  const number = /[a-z]/.test(asked) ? "" : digits(asked);
  return all.filter((one) => !asked || [one.name, one.email, one.mobile, one.pets].some((value) => plain(value).includes(asked)) || (number.length > 2 && digits(one.mobile).includes(number)));
}
