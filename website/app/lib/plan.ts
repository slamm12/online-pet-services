import { addDays, dayKey, longDay, peso, plural, shortDay } from "./format";

/** The numbers in a plan, in whole pesos. No limit on bookings when it is null. */
export type PlanNumbers = {
  logins: number; login_price: number; branches: number; branch_price: number; bookings: number | null; booking_price: number;
  price: number; trial_days: number; grace_days: number; discount: number; discount_ends: string | null;
};
export type Plan = PlanNumbers & { extra_logins: number; extra_branches: number; started_on: string; due_on: string; in_trial: boolean; over_until: string | null; paused_reason: string };
export type Client = {
  owner_name: string; mobile: string; email: string; best_way: string; best_time: string; second_name: string; second_mobile: string; facebook: string; client_since: string; about: string;
};
/** One shop, as the database gives it to an administrator. */
export type AdminShop = {
  id: string; name: string; paused: boolean; client: Client; plan: Plan; bookings: number;
  branches: { id: string; name: string; slug: string; phone: string }[];
  users: { id: string; name: string; role: "owner" | "staff"; email: string; branch: string | null; last_login: string | null }[];
  payments: { paid_on: string; amount: number; how: string }[];
};
type Used = { bookings: number; users: { length: number }; branches: { length: number } };

export const PAUSE_REASONS = ["Payment is late", "The owner asked for it", "Other"];
export const PAY_WAYS = ["Bank transfer", "QR Ph", "Cash"];

export const branchCount = (count: number) => `${count} ${count === 1 ? "branch" : "branches"}`;

export const limits = (plan: Plan) => ({ logins: plan.logins + plan.extra_logins, branches: plan.branches + plan.extra_branches });
/** How many logins and branches are above the plan. */
export const overBy = (shop: Used, plan: Plan) => ({ logins: Math.max(0, shop.users.length - limits(plan).logins), branches: Math.max(0, shop.branches.length - limits(plan).branches) });
export const isOver = (shop: Used, plan: Plan) => overBy(shop, plan).logins + overBy(shop, plan).branches > 0;

/** What a shop pays each month, line by line. */
export function bill(shop: Used, plan: Plan): { lines: [string, number][]; total: number } {
  const lines: [string, number][] = [["Monthly price", plan.price]];
  const above = plan.bookings === null ? 0 : Math.max(0, shop.bookings - plan.bookings);
  if (plan.extra_logins) lines.push([`${plural(plan.extra_logins, "extra login")} at ${peso(plan.login_price)}`, plan.extra_logins * plan.login_price]);
  if (plan.extra_branches) lines.push([`${plan.extra_branches} extra ${plan.extra_branches === 1 ? "branch" : "branches"} at ${peso(plan.branch_price)}`, plan.extra_branches * plan.branch_price]);
  if (above) lines.push([`${plural(above, "online booking")} above the plan at ${peso(plan.booking_price)}`, above * plan.booking_price]);
  const sum = lines.reduce((total, [, amount]) => total + amount, 0);
  const off = plan.discount_ends && plan.discount_ends < dayKey() ? 0 : Math.min(plan.discount, sum);
  if (off) lines.push([`Discount${plan.discount_ends ? `, until ${shortDay(plan.discount_ends)}` : ""}`, -off]);
  return { lines, total: sum - off };
}

export function subscription({ paused, plan }: Pick<AdminShop, "paused" | "plan">) {
  const today = dayKey();
  if (paused) return "Paused";
  if (plan.due_on >= today) return plan.in_trial ? "Free trial" : "Active";
  return addDays(plan.due_on, plan.grace_days) >= today ? "Payment due" : "Payment very late";
}

/** What an owner must see about the plan on every page, if anything. */
export function planNotes(shop: Used & Pick<AdminShop, "paused" | "plan">): string[] {
  const { plan } = shop;
  const over = overBy(shop, plan);
  const used = [over.logins && `${shop.users.length} of ${limits(plan).logins} logins`, over.branches && `${shop.branches.length} of ${limits(plan).branches} branches`].filter(Boolean);
  const grace = addDays(plan.due_on, plan.grace_days);
  return [
    used.length > 0 && `You use more than your plan includes: ${used.join(", ")}. ${plan.over_until && plan.over_until >= dayKey() ? `Please fix this by ${longDay(plan.over_until)}.` : "The 14 days are over, so we will contact you."} Everyone can still log in and all bookings stay.`,
    shop.paused ? "New online bookings are stopped for now. Paid bookings stay."
      : plan.due_on < dayKey() && `Your payment was due ${longDay(plan.due_on)}. We may stop new bookings ${grace >= dayKey() ? `after ${longDay(grace)}` : "at any time"}.`,
  ].filter((one) => one !== false);
}

/** Reads the plan's form. Fields that are empty or not numbers keep what was there. */
export function readPlan<T extends PlanNumbers>(form: FormData, before: T): T {
  const plan: Record<string, unknown> = { ...before };
  for (const name of ["logins", "extra_logins", "login_price", "branches", "extra_branches", "branch_price", "booking_price", "price", "trial_days", "grace_days", "discount"]) {
    const value = form.get(name);
    if (name in before && value && Number.isFinite(Number(value))) plan[name] = Math.min(1e6, Math.max(name === "logins" || name === "branches" ? 1 : 0, Math.floor(Number(value))));
  }
  const bookings = form.get("bookings");
  plan.bookings = bookings === "" ? null : Math.min(1e6, Math.max(0, Math.floor(Number(bookings ?? before.bookings) || 0)));
  const ends = String(form.get("discount_ends") ?? "");
  plan.discount_ends = /^\d{4}-\d\d-\d\d$/.test(ends) ? ends : null;
  return plan as T;
}
