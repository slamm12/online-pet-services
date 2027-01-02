import { questionsOf, serviceAsks, stillNeeded } from "../lib/settings";
import { takenTimes, type Days } from "../lib/calendar";
import { CREDITED, SAMPLES } from "../lib/samples";
import { must, serverDb } from "./db";
import { pictureUrl } from "./settings";
import { labelsOf } from "../lib/labels";
import { lookOf } from "../lib/theme";
import { addDays, dayKey, hoursOn, hoursText, minuteOf, mondayOf, shopTitle, specialText, type Hours } from "../lib/format";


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
  const { shops: shop, services, extras, special_days: special, notice_email, ...branch } = data;
  const needs = stillNeeded({ ...branch, notice_email }, services).map(([words]) => words);
  return {
    branch: { ...branch, hours: branch.hours as Hours },
    special,
    shop: { name: shop.name, code: shop.code, description: shop.description, terms: shop.terms, tick: shop.tick, paused: shop.paused, logo: shop.logo && pictureUrl(shop.logo), icon: shop.logo && `/shop-icon/${shop.logo}`,
      colors: { button_color: shop.button_color, button_text: shop.button_text, page_color: shop.page_color, text_color: shop.text_color, accent_color: shop.accent_color, theme: lookOf(shop.theme) },
      labels: labelsOf(shop.labels),
      /** What is asked with the service. Without the weight, every pet has the base price and length. */
      asks: serviceAsks(shop.questions),
      questions: questionsOf(shop.questions).filter((one) => !one.hidden && !["size", "extras"].includes(one.type)) },
    open: !shop.paused && needs.length === 0, needs,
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
  return Object.entries(Object.groupBy(times, (time) => dayKey(time))) as Days;
}

type Places = { id: string; hours: Hours; special: Parameters<typeof takenTimes>[0]["special"] };
/** Times that other bookings already took, for a visit of this many minutes. Nothing about those bookings is in the answer. */
export async function goneTimes({ id, hours, special }: Places, free: Days, minutes: number, { from = dayKey(), days, wait }: { from?: string; days: number; wait: number }) {
  const blocks = must(await serverDb().from("blocks").select("starts_at, ends_at, repeats").eq("branch_id", id));
  return takenTimes({ hours, special, blocks }, free, minutes, from, addDays(from, days), Date.now() + wait * 6e4);
}

/** What the shop's home page shows: services, open hours, and one week of free times. */
export async function shopHome(slug: string | null, asked: string | null) {
  const { branch, shop, title, services, extras, special, open, needs } = await findBranch(slug);
  const today = dayKey();
  const last = addDays(today, branch.ahead_days);
  // The times fit the shortest visit. The next step checks the full visit.
  const shortest = open ? Math.min(...services.map((service) => service.minutes)) : 0;
  const rounded = Math.ceil(shortest / 30) * 30;
  const [free, longer] = open ? await Promise.all([freeTimes(branch, shortest), rounded === shortest ? [] : freeTimes(branch, rounded)]) : [[], []];
  const gone = open ? await goneTimes({ ...branch, special }, free, shortest, { days: branch.ahead_days, wait: branch.lead_hours * 60 }) : [];
  const fitsLonger = new Set(longer.flatMap(([, times]) => times));
  const on = asked ?? free[0]?.[0] ?? today;
  const week = mondayOf(on);
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(week, i);
    const times = free.find(([key]) => key === day)?.[1] ?? [];
    // Start times in a row become one free stretch.
    const parts: { time: string; start: number; end: number }[] = [];
    for (const time of times) {
      const start = minuteOf(time);
      const end = start + (fitsLonger.has(time) ? rounded : shortest);
      const before = parts.at(-1);
      if (before && start - before.end <= Math.max(0, 30 - shortest)) before.end = end;
      else parts.push({ time, start, end });
    }
    const taken: { start: number; end: number }[] = [];
    const closes = hoursOn(branch.hours, special, day)?.[1] ?? 0;
    const full = gone.find(([key]) => key === day)?.[1] ?? [];
    for (const start of full.map(minuteOf)) {
      const before = taken.at(-1);
      if (before?.end === start) before.end = Math.min(start + 30, closes);
      else taken.push({ start, end: Math.min(start + 30, closes) });
    }
    // Why a day is empty, so an empty column does not look broken.
    const why = times.length || (full.length && day >= today) ? null : day < today ? "Past" : !hoursOn(branch.hours, special, day) ? "Closed" : day > last ? "Not open yet" : "No times left";
    return { day, times, full, parts, taken, why };
  });
  const hours = days.flatMap(({ day }) => hoursOn(branch.hours, special, day) ?? []);
  const varies = (service: (typeof services)[number]) => (shop.asks.size !== null && new Set([service.price_small, service.price_big, service.price_xl]).size > 1) || service.knots_some + service.knots_heavy > 0;
  return {
    slug: branch.slug, title, code: shop.code, labels: shop.labels, logo: shop.logo, icon: shop.icon, colors: shop.colors, photos: branch.photos.length ? branch.photos.map((photo, i) => ({ src: pictureUrl(photo), alt: `${title}, photo ${i + 1}` })) : SAMPLES[branch.slug] ?? [], credit: !branch.photos.length && CREDITED.includes(branch.slug), description: shop.description, info: branch.info, address: branch.address, phone: branch.phone, facebook: branch.facebook, map: branch.map_url,
    open, needs, paused: shop.paused, sizes: shop.asks.size !== null, today, last, on, week, days,
    // Where the next free time is, for a week that has none.
    nextFree: (free.find(([day]) => day >= addDays(week, 7)) ?? free[0])?.[0] ?? null,
    prices: [...services.map((one) => ({ name: one.name, price: one.price_small, from: varies(one) })), ...extras.map((one) => ({ name: one.name, price: one.price, from: false }))],
    hours: hoursText(branch.hours), special: specialText(special, today, last),
    axis: [Math.floor(Math.min(...(hours.length ? hours : [540])) / 60) * 60, Math.ceil(Math.max(...(hours.length ? hours : [1020])) / 60) * 60],
  };
}
export type Home = Awaited<ReturnType<typeof shopHome>>;
