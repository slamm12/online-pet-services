import { createClient } from "@supabase/supabase-js";
import { env } from "cloudflare:workers";
import type { Database } from "./database.types";

/**
 * Full access to the database, for what customers do and for jobs. It skips the rules that separate shops,
 * so owner and staff pages must use the signed-in connection from session.ts instead.
 */
export const serverDb = () =>
  createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

/** Returns the data, or throws so the error page shows. */
export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

const MESSAGES: Record<string, string> = {
  time_taken: "That time was just taken. You have not paid anything. Please choose another time.",
  shop_paused: "This shop is not taking new online bookings right now.",
  bad_choice: "Something is missing or not allowed here. Please check your choices.",
  not_found: "We cannot find that.",
  not_allowed: "Your login cannot do this. Ask the owner if you need it.",
  already_asked: "You already asked for a new time. Please wait for the shop's answer.",
  too_many_pets: "One booking can have up to five pets. Please make another booking for the next one.",
  promo_exists: "You already have this code. Edit it in the list.",
  promo_too_much: "The amount must be less than your lowest base price.",
  promo_dates: "The end date cannot be before the start date.",
  too_many: "That was a lot of messages. Please wait an hour, then try again.",
  too_late: "It is too late to reschedule online. Please call the shop.",
};
/** Plain words for the errors the database raises on purpose. Anything else is a real fault. */
export function explain(error: { message: string }): string {
  const text = MESSAGES[error.message];
  if (!text) throw new Error(error.message);
  return text;
}

/** True when this visitor has done the same thing too often in the last minute. */
export async function tooMany(request: Request, what: string): Promise<boolean> {
  const who = request.headers.get("CF-Connecting-IP") ?? "local";
  return !(await env.LIMITER.limit({ key: `${what}:${who}` })).success;
}
export const SLOW_DOWN = "That was a lot of tries. Please wait a minute, then try again.";

export const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
export const isEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export const isId = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
