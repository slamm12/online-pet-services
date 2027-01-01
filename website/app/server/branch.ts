import { env } from "cloudflare:workers";
import { addDays, atManila, dayKey, LIVE, mondayOf, shopTitle } from "../lib/format";
import type { Plan } from "../lib/plan";
import { isId, must } from "./db";
import type { SessionDb } from "./session";

/** One branch for its owner or staff. Anyone else gets "We can't find that page". */
export async function myBranch(db: SessionDb, id: string) {
  const { data, error } = isId(id) ? await db.from("branches").select("*, shops(name, code, paused, branches(count)), services(*), extras(*), special_days(*)").eq("id", id).maybeSingle() : { data: null, error: null };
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
    .select("id, starts_at, ends_at, busy_until, status, service_name, extras, size, pet_name, pet_kind, bookings!inner(reference, source)")
    .eq("branch_id", branch).lt("starts_at", to).gt("busy_until", from)
    .in("status", LIVE).order("starts_at");

/** Adds customers' names, emails and mobile numbers. They are empty when this login may not see them. */
export async function withContacts<T extends { bookings: { id: string } }>(db: SessionDb, visits: T[]) {
  const found = visits.length ? must(await db.rpc("contacts", { p_bookings: [...new Set(visits.map((visit) => visit.bookings.id))] })) : [];
  return visits.map((visit) => {
    const { name = "", email = "", mobile = "", has_email = false } = found.find((one) => one.booking === visit.bookings.id) ?? {};
    return { ...visit, bookings: { ...visit.bookings as T["bookings"], customer_name: name, customer_email: email, customer_mobile: mobile, has_email } };
  });
}

/** What a staff login may do. The database checks the same. Owners may do everything. */
export type Can = "checkin" | "manage" | "contact" | "dash" | "list";
/** The shop this person belongs to. Stops with "You cannot open this page" when they may not do this. */
export async function myShop(db: SessionDb, what: Can | "owner" | "any") {
  const me = must(await db.from("members").select("shop_id, role, branch_id, can").limit(1))[0];
  if (!me) throw new Response("Not found", { status: 404 });
  if (me.role !== "owner" && what !== "any" && !me.can.includes(what)) throw new Response("Not allowed", { status: 403 });
  return me;
}

export const weekRange = (monday: string) => [atManila(monday), atManila(addDays(monday, 7))] as const;

/** Bookings this week and this month. Cancelled ones do not count. */
export async function countVisits(db: SessionDb, branch: string) {
  const today = dayKey();
  const week = mondayOf(today);
  const month = today.slice(0, 8) + "01";
  const count = async (from: string, to: string) => {
    const { count, error } = await db.from("visits").select("id", { count: "exact", head: true }).eq("branch_id", branch)
      .in("status", LIVE).gte("starts_at", atManila(from)).lt("starts_at", atManila(to));
    if (error) throw new Error(error.message);
    return count ?? 0;
  };
  const [thisWeek, thisMonth] = await Promise.all([count(week, addDays(week, 7)), count(month, addDays(month, 32).slice(0, 8) + "01")]);
  return { thisWeek, thisMonth };
}

/** The owner's own plan, in the same shape the administrator's pages use. Staff have none. */
export async function readMyPlan(db: SessionDb) {
  const mine = must(await db.rpc("my_plan")) as { paused: boolean; plan: Plan; users: number; branches: number; bookings: number } | null;
  return mine && { ...mine, users: { length: mine.users }, branches: { length: mine.branches } };
}

export type Bell = { unread: number; now: number; rows: { id: string; branch_id: string; visit_id: string; kind: string; pet_name: string; starts_at: string; created_at: string; unread: boolean }[] };
/** What happened lately at the branches this login may see. */
export async function myBell(db: SessionDb, limit: number): Promise<Bell> {
  return { ...(must(await db.rpc("my_notes", { p_limit: limit })) as Pick<Bell, "unread" | "rows">), now: Date.now() };
}

export type Match = { id: string; name: string; breed: string; gender: string; email: string | null; mobile: string | null; same_email: boolean; same_mobile: boolean; same_name: boolean; same_breed: boolean; same_gender: boolean; last: string | null; came: boolean | null };
/** Pets that came before and may be the one in this booking. Empty when there is nothing to ask. */
export const matchesFor = async (db: SessionDb, visit: string) => must(await db.rpc("pet_matches", { p_visit: visit })) as Match[];

export const bookingLink = (slug: string) => `${env.APP_URL}/book?shop=${slug}`;
