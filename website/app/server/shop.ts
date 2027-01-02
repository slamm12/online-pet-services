import { takenTimes, type Days } from "../lib/calendar";
import { addDays, dayKey, type Hours } from "../lib/format";
import { foundOf, homeOf, shortestOf } from "../lib/home";
import { must, serverDb } from "./db";
import { pictureUrl } from "./settings";

/** What a customer may see about one branch, found by the name in the booking link. */
export async function findBranch(slug: string | null) {
  const db = serverDb();
  const { data, error } = await db
    .from("branches")
    .select("*, shops(id, name, code, description, terms, tick, questions, paused, logo, button_color, button_text, page_color, text_color, accent_color, theme, labels, branches(count)), services(*), extras(*), special_days(*)")
    .eq("slug", slug ?? "")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Response("Not found", { status: 404 });
  return foundOf(data, pictureUrl);
}

/** Free times for customers, in groups by day. */
export async function freeTimes(branch: { id: string; ahead_days: number }, minutes: number) {
  const today = dayKey();
  const times = must(
    await serverDb().rpc("customer_times", { p_branch: branch.id, p_minutes: minutes, p_from: today, p_to: addDays(today, branch.ahead_days) }).limit(5000),
  );
  return Object.entries(Object.groupBy(times, (time) => dayKey(time))) as Days;
}

type Places = { id: string; hours: Hours; special: Parameters<typeof takenTimes>[0]["special"] };
/** Times that other bookings already took, for a visit of this many minutes. Nothing about those bookings is in the answer. */
export async function goneTimes({ id, hours, special }: Places, free: Days, minutes: number, { from = dayKey(), days, wait }: { from?: string; days: number; wait: number }) {
  const blocks = must(await serverDb().from("blocks").select("starts_at, ends_at, repeats").eq("branch_id", id));
  return takenTimes({ hours, special, blocks }, free, minutes, from, addDays(from, days), Date.now() + wait * 6e4);
}

/** What the shop's home page shows, with the free times of now. */
export async function shopHome(slug: string | null, asked: string | null) {
  const found = await findBranch(slug);
  const { branch, special, open } = found;
  const { shortest, rounded } = shortestOf(found);
  const [free, longer] = open ? await Promise.all([freeTimes(branch, shortest), rounded === shortest ? [] : freeTimes(branch, rounded)]) : [[], []];
  const gone = open ? await goneTimes({ ...branch, special }, free, shortest, { days: branch.ahead_days, wait: branch.lead_hours * 60 }) : [];
  return homeOf(found, asked, { free, longer, gone }, pictureUrl);
}
