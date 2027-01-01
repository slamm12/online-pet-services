import { env } from "cloudflare:workers";
import { data } from "react-router";
import { blockOn } from "../lib/calendar";
import { addDays, atManila, dayKey, minuteOf, type Hours } from "../lib/format";
import type { Question, Settings } from "../lib/settings";
import { visitsBetween } from "./branch";
import { isId, must, serverDb } from "./db";
import type { SessionDb } from "./session";

const BUCKET = "shop-photos";
/** Pets' photos and vaccine cards. Nobody can open this folder from outside: see routes/visit.photo.ts. */
export const PRIVATE = "pet-photos";
/** The public address of a shop's picture. */
export const pictureUrl = (path: string) => `${env.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;

const COLUMNS = `id, name, slug, address, map_url, phone, facebook, notice_email, info, hours, photos, kg_small, kg_big, kg_max, big_minutes, xl_minutes, some_minutes, heavy_minutes, disclaimer, accepts, email_message, allow_biters, needs_card,
  capacity, clean_minutes, lead_hours, ahead_days, cutoff_hours, moves, services(*), extras(*), special_days(start_date, end_date, opens, closes)` as const;

/**
 * Everything on the settings pages. Only the shop's owner gets it, and staff see "We can't find that page".
 * "admin" is for a page that already checked for an administrator, with a connection that has full access.
 */
export async function mySettings(db: SessionDb, branchId: string, admin = false) {
  const missing = () => data(null, { status: 404 });
  if (!isId(branchId)) throw missing();
  const found = db.from("shops").select(`id, name, description, logo, button_color, button_text, page_color, text_color, questions, terms, tick, promos(id, code, percent, amount, start_date, end_date, active), members(role), branches(${COLUMNS})`);
  // An administrator may open every shop, so that page asks for this one only.
  const place = admin ? must(await db.from("branches").select("shop_id").eq("id", branchId).limit(1))[0] : null;
  if (admin && !place) throw missing();
  const shop = must(await (place ? found.eq("id", place.shop_id) : found.eq("members.role", "owner")))
    .find((one) => (admin || one.members.length > 0) && one.branches.some((branch) => branch.id === branchId));
  const branch = shop?.branches.find((one) => one.id === branchId);
  if (!shop || !branch) throw missing();
  const byPlace = (a: { position: number }, b: { position: number }) => a.position - b.position;
  const servicesOf = (one: typeof branch) => one.services.sort(byPlace).map(({ position: _, branch_id: __, ...service }) => service);
  const breaks = must(await db.from("blocks").select("id, starts_at, ends_at, repeats").eq("branch_id", branchId).eq("repeats", "daily")).filter(isLunch);
  const settings: Settings = {
    business: { name: shop.name, description: shop.description, logo: shop.logo, button_color: shop.button_color, button_text: shop.button_text, page_color: shop.page_color, text_color: shop.text_color },
    branch: {
      name: branch.name, address: branch.address, map_url: branch.map_url, phone: branch.phone, facebook: branch.facebook, notice_email: branch.notice_email, info: branch.info, hours: branch.hours as Hours, lunch: breaks.length > 0,
      special: branch.special_days.sort((a, b) => a.start_date.localeCompare(b.start_date)), photos: branch.photos,
    },
    services: {
      services: servicesOf(branch), extras: branch.extras.sort(byPlace).map(({ position: _, branch_id: __, ...extra }) => extra),
      kg_small: branch.kg_small, kg_big: branch.kg_big, big_minutes: branch.big_minutes, xl_minutes: branch.xl_minutes, some_minutes: branch.some_minutes, heavy_minutes: branch.heavy_minutes,
    },
    rules: {
      disclaimer: branch.disclaimer, accepts: branch.accepts, email_message: branch.email_message, kg_max: branch.kg_max, allow_biters: branch.allow_biters, needs_card: branch.needs_card, capacity: branch.capacity,
      clean_minutes: branch.clean_minutes, lead_hours: branch.lead_hours, ahead_days: branch.ahead_days, cutoff_hours: branch.cutoff_hours, moves: branch.moves,
    },
    form: { questions: shop.questions as Question[], terms: shop.terms, tick: shop.tick },
  };
  return {
    shop: shop.id, branch: branch.id, slug: branch.slug, settings,
    /** The newest end date first. */
    promos: shop.promos.sort((a, b) => b.end_date.localeCompare(a.end_date) || a.code.localeCompare(b.code)),
    branches: shop.branches.map((one) => ({ id: one.id, name: one.name, services: one.id === branch.id ? [] : servicesOf(one) })).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Lunch is a blocked hour that repeats every day, so the calendar and the free times already know it. */
const isLunch = (block: { starts_at: string; ends_at: string }) => minuteOf(block.starts_at) === 720 && minuteOf(block.ends_at) === 780;
/** Closes or opens the lunch hour. Returns how many bookings are already in it. */
export async function setLunch(db: SessionDb, branch: string, closed: boolean) {
  const blocks = must(await db.from("blocks").select("id, starts_at, ends_at").eq("branch_id", branch).eq("repeats", "daily")).filter(isLunch);
  if (!closed) {
    if (blocks.length) must(await db.from("blocks").delete().in("id", blocks.map((block) => block.id)).select("id"));
    return 0;
  }
  const today = dayKey();
  const lunch = { starts_at: atManila(today, "12:00"), ends_at: atManila(today, "13:00"), repeats: "daily" };
  if (!blocks.length) must(await db.from("blocks").insert({ branch_id: branch, ...lunch, reason: "Lunch" }).select("id"));
  const visits = must(await visitsBetween(db, branch, new Date().toISOString(), atManila(addDays(today, 366))).eq("status", "booked"));
  return visits.filter((visit) => {
    const [start, part] = [minuteOf(visit.starts_at), blockOn(lunch, dayKey(visit.starts_at))];
    return part && start < part[1] && start + (Date.parse(visit.ends_at) - Date.parse(visit.starts_at)) / 6e4 > part[0];
  }).length;
}

/** Saves a picture that the browser already made smaller. Call it only after a check that the person may add it. */
export async function addPicture(shop: string, file: unknown, bucket = BUCKET): Promise<{ path: string; error?: never } | { path?: never; error: string }> {
  const wrong = { error: "That file is not a picture we can open." };
  if (!(file instanceof File) || file.size > 2_000_000) return wrong;
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Every JPEG picture starts with these three numbers.
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return wrong;
  const path = `${shop}/${crypto.randomUUID()}.jpg`;
  const { error } = await serverDb().storage.from(bucket).upload(path, bytes, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) {
    console.error(`A picture was not saved: ${error.message}`);
    return { error: "We could not save that picture. Please try again." };
  }
  return { path };
}
export async function deletePictures(paths: string[], bucket = BUCKET) {
  if (!paths.length) return;
  const { error } = await serverDb().storage.from(bucket).remove(paths);
  if (error) console.error(`Old pictures were not deleted: ${error.message}`);
}
