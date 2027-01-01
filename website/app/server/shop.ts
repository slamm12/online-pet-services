import { must, serverDb } from "./db";
import { addDays, dayKey, shopTitle } from "../lib/format";

export type Question = { id: string; question: string; type: "text" | "choice"; options?: string[]; required: boolean };

/** What a customer may see about one branch, found by the name in the booking link. */
export async function findBranch(slug: string | null) {
  const db = serverDb();
  const { data, error } = await db
    .from("branches")
    .select("*, shops(id, name, description, terms, questions, paused, branches(count)), services(*), extras(*)")
    .eq("slug", slug ?? "")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Response("Not found", { status: 404 });
  const { shops: shop, services, extras, notice_email: _private, ...branch } = data;
  return {
    branch: { ...branch, hours: branch.hours as ([number, number] | null)[] },
    shop: { name: shop.name, description: shop.description, terms: shop.terms, paused: shop.paused, questions: shop.questions as Question[] },
    title: shopTitle({ name: shop.name, branches: shop.branches[0].count }, branch),
    services: services.filter((service) => !service.hidden).sort((a, b) => a.position - b.position),
    extras: extras.sort((a, b) => a.position - b.position),
  };
}
export type Found = Awaited<ReturnType<typeof findBranch>>;

/** Free times for customers, in groups by day. */
export async function freeTimes(branch: { id: string; ahead_days: number }, minutes: number) {
  const today = dayKey();
  const times = must(
    await serverDb().rpc("customer_times", { p_branch: branch.id, p_minutes: minutes, p_from: today, p_to: addDays(today, branch.ahead_days) }).limit(5000),
  );
  return Object.entries(Object.groupBy(times, (time) => dayKey(time))) as [string, string[]][];
}

export function visitMinutes(branch: Found["branch"], service: { minutes: number }, extras: { minutes: number }[], size: string) {
  const more = size === "small" ? 0 : size === "xl" ? branch.xl_minutes : branch.big_minutes;
  return service.minutes + extras.reduce((sum, extra) => sum + extra.minutes, 0) + more;
}
