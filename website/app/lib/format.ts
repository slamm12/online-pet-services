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
const clock = (minutes: number) => `${((Math.floor(minutes / 60) + 11) % 12) + 1}${minutes % 60 ? ":" + String(minutes % 60).padStart(2, "0") : ""} ${minutes < 720 ? "AM" : "PM"}`;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Open hours in short lines, such as "Mon to Sat, 9 AM to 5 PM". */
export function hoursText(hours: ([number, number] | null)[]) {
  const lines: { from: string; to: string; hours: string }[] = [];
  [1, 2, 3, 4, 5, 6, 0].forEach((day) => {
    const open = hours[day];
    const text = open ? `${clock(open[0])} to ${clock(open[1])}` : "Closed";
    const last = lines.at(-1);
    if (last?.hours === text) last.to = DAYS[day];
    else lines.push({ from: DAYS[day], to: DAYS[day], hours: text });
  });
  return lines.map((line) => `${line.from}${line.to === line.from ? "" : ` to ${line.to}`}: ${line.hours}`);
}

export type Extra = { name: string; price: number };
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
export const STATUS: Record<string, string> = { held: "Booking now", booked: "Booked", done: "Done", no_show: "No-show", cancelled: "Cancelled", late: "Paid late, needs a new time" };

export const BREEDS = {
  Dog: ["Aspin", "Beagle", "Chihuahua", "Chow Chow", "Corgi", "Dachshund", "Golden Retriever", "Husky", "Labrador", "Maltese", "Pomeranian", "Poodle", "Pug", "Shiba Inu", "Shih Tzu", "Yorkshire Terrier", "Mixed", "Not sure"],
  Cat: ["British Shorthair", "Maine Coon", "Persian", "Puspin", "Scottish Fold", "Siamese", "Mixed", "Not sure"],
};
export const GENDERS = ["Male", "Female", "Not sure"];
