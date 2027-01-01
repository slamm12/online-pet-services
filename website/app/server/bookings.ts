import { addDays, dayKey, isDay, mondayOf } from "../lib/format";
import { pageOf } from "../lib/search";

const TEXTS = ["q", "ref", "cust", "pet", "place", "svc", "pay", "status", "sort", "dir"];
/** What the page's address asks for, in the form the database's search wants. */
export function readFilter({ searchParams: ask }: URL) {
  const today = dayKey();
  const month = today.slice(0, 8) + "01";
  const day = (name: string) => (isDay(ask.get(name)) ? ask.get(name) : null);
  const [from, to] = { today: [today, today], week: [mondayOf(today), addDays(mondayOf(today), 6)], month: [month, addDays(addDays(month, 32).slice(0, 8) + "01", -1)], pick: [day("from"), day("to")] }[ask.get("date") ?? ""] ?? [null, null];
  return { ...Object.fromEntries(TEXTS.map((name) => [name, (ask.get(name) ?? "").slice(0, 100)])), from, to, page: pageOf(ask) };
}
