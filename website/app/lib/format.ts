/** All shops are in the Philippines, so every time on the website is Philippine time. */
const ZONE = "Asia/Manila";
const show = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, ...options });
  return (at: string | number | Date) => format.format(new Date(at));
};

export const peso = (amount: number) => "₱" + amount.toLocaleString("en-US");
export const dayText = show({ weekday: "short", month: "long", day: "numeric" });
export const timeText = show({ hour: "numeric", minute: "2-digit" });
export const whenText = (at: string) => `${dayText(at)}, ${timeText(at)}`;

const keyFormat = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
/** The day as YYYY-MM-DD, in Philippine time. */
export const dayKey = (at: string | number | Date = Date.now()) => keyFormat.format(new Date(at));
export const isDay = (value: string | null): value is string =>
  !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
export const addDays = (day: string, count: number) => new Date(Date.parse(day) + count * 864e5).toISOString().slice(0, 10);
/** The Philippines is always 8 hours ahead of UTC, with no daylight saving. */
export const atManila = (day: string, time = "00:00") => `${day}T${time}:00+08:00`;
export const mondayOf = (day: string) => addDays(day, -((new Date(day).getUTCDay() + 6) % 7));

export function lengthText(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} ${hours === 1 ? "hour" : "hours"}`, rest && `${rest} minutes`].filter(Boolean).join(" ");
}
/** "9 AM" or "9:30 AM" from minutes after midnight. */
export const clock = (minutes: number) => `${((Math.floor(minutes / 60) + 11) % 12) + 1}${minutes % 60 ? ":" + String(minutes % 60).padStart(2, "0") : ""} ${minutes % 1440 < 720 ? "AM" : "PM"}`;
/** "9:00 AM" */
export const clockFull = (minutes: number) => clock(minutes).replace(/^(\d+) /, "$1:00 ");
/** Minutes after midnight, in Philippine time. */
export const minuteOf = (at: string | number) => ((Math.floor(new Date(at).getTime() / 6e4) % 1440) + 480) % 1440;
export const dayNumber = (day: string) => Number(day.slice(8));
const weekdayFormat = show({ weekday: "short" });
export const weekday = (day: string) => weekdayFormat(atManila(day));
const shortDate = show({ month: "short", day: "numeric" });
/** Jan 13, 9:00 AM */
export const shortWhen = (at: string) => `${shortDate(at)}, ${timeText(at)}`;
/** Jan 13, 2027 */
export const shortDay = (day: string) => new Date(day).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
/** January 13, 2027 */
export const longDay = (day: string) => new Date(day).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
/** "December 2028" */
export const monthName = (day: string) => new Date(day).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const longDate = show({ month: "long", day: "numeric" });
/** "January 4 to 10, 2027" or "Jan 25 to Feb 1, 2027" */
export function weekName(monday: string, long = false) {
  const end = addDays(monday, 6);
  const sameMonth = monday.slice(0, 7) === end.slice(0, 7);
  if (long && !sameMonth) return `${longDate(atManila(monday))} to ${longDate(atManila(end))}, ${end.slice(0, 4)}`;
  const from = sameMonth ? longDate(atManila(monday)) : shortDate(atManila(monday)) + (monday.slice(0, 4) === end.slice(0, 4) ? "" : `, ${monday.slice(0, 4)}`);
  return `${from} to ${sameMonth ? dayNumber(end) : shortDate(atManila(end))}, ${end.slice(0, 4)}`;
}

export type Hours = ([number, number] | null)[];
export type SpecialDay = { start_date: string; end_date: string; opens: number | null; closes: number | null };
/** Opening and closing time on one day, or null when closed. Special days win. */
export function hoursOn(hours: Hours, special: SpecialDay[], day: string): [number, number] | null {
  const found = special.filter((one) => one.start_date <= day && one.end_date >= day).sort((a, b) => b.start_date.localeCompare(a.start_date))[0];
  return found ? (found.opens === null ? null : [found.opens, found.closes!]) : hours[new Date(day).getUTCDay()];
}
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Open hours in short lines, such as "Monday to Saturday, 9 AM to 5 PM". */
export function hoursText(hours: Hours) {
  const lines: { from: string; to: string; hours: string; last: number }[] = [];
  [1, 2, 3, 4, 5, 6, 0].forEach((day, i) => {
    const open = hours[day];
    if (!open) return;
    const text = `${clock(open[0])} to ${clock(open[1])}`;
    const last = lines.at(-1);
    if (last?.hours === text && last.last === i - 1) { last.to = DAYS[day]; last.last = i; }
    else lines.push({ from: DAYS[day], to: DAYS[day], hours: text, last: i });
  });
  return lines.map((line) => `${line.from === "Monday" && line.to === "Sunday" ? "Every day" : line.from + (line.to === line.from ? "" : ` to ${line.to}`)}, ${line.hours}`);
}
/** Coming holidays and special hours, such as "January 20: Closed". */
export const specialText = (special: SpecialDay[], from: string, to: string) =>
  special.filter((one) => one.end_date >= from && one.start_date <= to).sort((a, b) => a.start_date.localeCompare(b.start_date)).map((one) => ({
    dates: longDate(atManila(one.start_date)) + (one.end_date === one.start_date ? "" : ` to ${longDate(atManila(one.end_date))}`),
    hours: one.opens === null ? "Closed" : `${clock(one.opens)} to ${clock(one.closes!)}`,
  }));

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** How long grooming takes, without clean-up. "Not sure" saves the same time as a big pet. */
export function visitMinutes(branch: { big_minutes: number; xl_minutes: number }, service: { minutes: number }, extras: { minutes: number }[], size: string) {
  const more = size === "small" ? 0 : size === "xl" ? branch.xl_minutes : branch.big_minutes;
  return service.minutes + extras.reduce((sum, extra) => sum + extra.minutes, 0) + more;
}

export type Extra = { name: string; price: number };
/** What one visit costs online: the base price and extras, less the promo. */
export const onlinePrice = (visit: { base_price: number; extras: unknown; discount: number }) => (visit.extras as Extra[]).reduce((sum, extra) => sum + extra.price, visit.base_price) - visit.discount;
/** "₱50 off" or "10% off" */
export const offText = (promo: { percent: number | null; amount: number | null }) => (promo.amount ? `${peso(promo.amount)} off` : `${promo.percent}% off`);
/** "Full groom and teeth cleaning" */
export function serviceText(visit: { service_name: string; extras: unknown }) {
  const names = [visit.service_name, ...(visit.extras as Extra[]).map((extra) => extra.name.toLowerCase())];
  return names.length < 2 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
/** The branch name is only needed when the shop has more than one. */
export const shopTitle = (shop: { name: string; branches: number }, branch: { name: string }) => (shop.branches > 1 ? `${shop.name} ${branch.name}` : shop.name);

export const SIZES = ["small", "big", "xl", "unsure"] as const;
export type Size = (typeof SIZES)[number];
export function sizeText(size: string, branch: { kg_small: number; kg_big: number; kg_max: number | null }) {
  if (size === "small") return `Up to ${branch.kg_small} kg`;
  if (size === "big") return `${branch.kg_small} to ${branch.kg_big} kg`;
  if (size === "xl") return branch.kg_max ? `${branch.kg_big} to ${branch.kg_max} kg` : `Over ${branch.kg_big} kg`;
  return "Not sure";
}
/** "January", for day buttons that show only "Mon 4". */
export const monthOf = (day: string) => new Date(day).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
/** Visits that take a place on the calendar. */
export const LIVE = ["booked", "started", "ready", "declined", "done", "no_show"];
export const STATUS: Record<string, string> = { held: "Booking now", booked: "Booked", started: "Being groomed", ready: "Ready to pick up", declined: "Said no to the additional charge", done: "Done", ended: "Not groomed", no_show: "No-show", cancelled: "Cancelled", late: "Paid late, needs a new time" };

export const BREEDS = {
  Dog: ["Aspin", "Beagle", "Chihuahua", "Chow Chow", "Corgi", "Dachshund", "Golden Retriever", "Husky", "Labrador", "Maltese", "Pomeranian", "Poodle", "Pug", "Shiba Inu", "Shih Tzu", "Yorkshire Terrier", "Mixed", "Not sure"],
  Cat: ["British Shorthair", "Maine Coon", "Persian", "Puspin", "Scottish Fold", "Siamese", "Mixed", "Not sure"],
};
export const GENDERS = ["Male", "Female", "Not sure"];

/** "5 minutes ago". Both times come from the server, so the page says the same everywhere. */
export function ago(time: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(time)) / 6e4));
  const days = Math.round((Date.parse(dayKey(now)) - Date.parse(dayKey(time))) / 864e5);
  return minutes < 1 ? "Just now" : minutes < 60 ? `${plural(minutes, "minute")} ago` : days < 1 || minutes < 360 ? `${plural(Math.floor(minutes / 60), "hour")} ago` : days === 1 ? "Yesterday" : `${plural(days, "day")} ago`;
}

/** What a shop can answer on Facebook. */
export const replyOf = (link: string) => `Hi! You can see our prices and available times, and book online here: ${link}\nYou pay with QR Ph. To pay in cash, call or visit us.`;
