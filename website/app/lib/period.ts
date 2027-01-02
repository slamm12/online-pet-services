import { addMonths } from "./cal-nav";
import { addDays, isDay, longDay, mondayOf, monthName, shortDay, weekName } from "./format";

export type View = "week" | "month" | "year" | "dates";
export const VIEWS: [View, string][] = [["week", "Week"], ["month", "Month"], ["year", "Year"], ["dates", "Your dates"]];
/** One line of numbers from the database: visit_totals. */
export type Total = { day: string; service: string; result: "booked" | "cancelled" | "missed"; visits: number; income: number };
/** The longest time someone can choose, in days. */
export const LONGEST = 731;
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const daysFrom = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;

/** The days to show, the days just before them to compare with, and how they are called. */
export function periodOf(ask: URLSearchParams, today: string) {
  const asked = ask.get("view");
  const on = isDay(ask.get("day")) ? ask.get("day")! : today;
  let [from, to] = [ask.get("from"), ask.get("to")];
  if (asked === "dates" && isDay(from) && isDay(to)) {
    if (to < from) [from, to] = [to, from];
    if (daysFrom(from, to) > LONGEST) to = addDays(from, LONGEST - 1);
    const days = daysFrom(from, to);
    return { view: "dates" as View, from, to, on, before: addDays(from, -days), name: from === to ? longDay(from) : `${longDay(from)} to ${longDay(to)}`, past: days === 1 ? "The day before" : `The ${days} days before`, step: days <= 31 ? "day" : days <= 182 ? "week" : "month" } as const;
  }
  const view: View = asked === "week" || asked === "year" ? asked : "month";
  const past = `The ${view} before`;
  if (view === "week") { const start = mondayOf(on); return { view, from: start, to: addDays(start, 6), on, before: addDays(start, -7), name: weekName(start), past, step: "day" } as const; }
  const start = view === "month" ? `${on.slice(0, 7)}-01` : `${on.slice(0, 4)}-01-01`;
  const count = view === "month" ? 1 : 12;
  return { view, from: start, to: addDays(addMonths(start, count), -1), on, before: addMonths(start, -count), name: view === "month" ? monthName(start) : start.slice(0, 4), past, step: view === "month" ? "day" : "month" } as const;
}
export type Period = ReturnType<typeof periodOf>;
/** The same view, one step back or on. */
export const moveBy = (view: View, on: string, by: number) => (view === "week" ? addDays(on, by * 7) : addMonths(on, view === "month" ? by : by * 12));

type Sum = { visits: number; income: number; cancelled: number; missed: number };
const none = (): Sum => ({ visits: 0, income: 0, cancelled: 0, missed: 0 });
/** A missed visit was booked too. A cancelled one is counted only as cancelled. */
function add(sum: Sum, one: Total) {
  if (one.result === "cancelled") sum.cancelled += one.visits;
  else { sum.visits += one.visits; sum.income += one.income; if (one.result === "missed") sum.missed += one.visits; }
  return sum;
}

/** Everything the charts show. "totals" also holds the days before the period. */
export function chartsOf(totals: Total[], { from, to, step }: Pick<Period, "from" | "to" | "step">) {
  const now = totals.filter((one) => one.day >= from && one.day <= to);
  const startOf = (day: string) => (step === "day" ? day : step === "month" ? `${day.slice(0, 7)}-01` : mondayOf(day));
  const times = new Map<string, Sum>();
  for (let day = startOf(from); day <= to; day = step === "month" ? addMonths(day, 1) : addDays(day, step === "week" ? 7 : 1)) times.set(day, none());
  const week = WEEKDAYS.map(none);
  const services = new Map<string, Sum>();
  for (const one of now) {
    add(times.get(startOf(one.day))!, one);
    add(week[(new Date(one.day).getUTCDay() + 6) % 7], one);
    if (one.result !== "cancelled") services.set(one.service, add(services.get(one.service) ?? none(), one));
  }
  const popular = [...services].map(([name, sum]) => ({ name, ...sum })).sort((a, b) => b.visits - a.visits || b.income - a.income || a.name.localeCompare(b.name));
  // A long list ends in one line for all the others.
  const rest = popular.length > 8 ? popular.splice(7).reduce((sum, one) => ({ ...sum, visits: sum.visits + one.visits, income: sum.income + one.income }), { name: "All others", ...none() }) : null;
  return {
    now: now.reduce(add, none()), before: totals.filter((one) => one.day < from).reduce(add, none()),
    times: [...times].map(([day, sum]) => ({
      ...sum,
      short: step === "month" ? monthName(day).slice(0, 3) : step === "week" ? shortDay(day).replace(/,.*/, "") : String(Number(day.slice(8))),
      long: step === "month" ? monthName(day) : step === "week" ? `Week of ${longDay(day)}` : longDay(day),
    })),
    week: week.map((sum, i) => ({ ...sum, short: WEEKDAYS[i].slice(0, 3), long: WEEKDAYS[i] })),
    services: rest ? [...popular, rest] : popular,
  };
}
export type Charts = ReturnType<typeof chartsOf>;

/** Round numbers for the side of a chart, from 0 to just above the highest. */
export function marksFor(highest: number) {
  const rough = Math.max(1, highest) / 4;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const size = Math.max(1, [1, 2, 2.5, 5, 10].map((one) => one * unit).find((one) => one >= rough && Number.isInteger(one)) ?? Math.ceil(rough));
  return Array.from({ length: Math.max(1, Math.ceil(highest / size)) + 1 }, (_, i) => i * size);
}
