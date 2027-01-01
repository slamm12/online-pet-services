import { addDays, atManila, shopTitle } from "../lib/format";
import { isId } from "./db";
import type { SessionDb } from "./session";

/** One branch for its owner or staff. Anyone else gets "We can't find that page". */
export async function myBranch(db: SessionDb, id: string) {
  const { data, error } = isId(id) ? await db.from("branches").select("*, shops(name, paused, branches(count)), services(*), extras(*)").eq("id", id).maybeSingle() : { data: null, error: null };
  if (error) throw new Error(error.message);
  if (!data) throw new Response("Not found", { status: 404 });
  return {
    ...data,
    title: shopTitle({ name: data.shops.name, branches: Math.max(data.shops.branches[0].count, 2) }, data),
    services: data.services.sort((a, b) => a.position - b.position),
    extras: data.extras.sort((a, b) => a.position - b.position),
  };
}

/** Visits that touch any time from one day up to, but not including, another. */
export const visitsBetween = (db: SessionDb, branch: string, from: string, to: string) =>
  db
    .from("visits")
    .select("id, starts_at, ends_at, busy_until, status, service_name, extras, size, pet_name, pet_kind, bookings!inner(reference, customer_name, source)")
    .eq("branch_id", branch).lt("starts_at", to).gt("busy_until", from)
    .in("status", ["booked", "done", "no_show"]).order("starts_at");

export const weekRange = (monday: string) => [atManila(monday), atManila(addDays(monday, 7))] as const;
