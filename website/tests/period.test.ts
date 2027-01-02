import { expect, test } from "vitest";
import { labelsOf, ownLabels } from "../app/lib/labels";
import { chartsOf, marksFor, moveBy, periodOf, type Total } from "../app/lib/period";

const of = (ask: string) => { const { from, to, before, step } = periodOf(new URLSearchParams(ask), "2027-01-02"); return [from, to, before, step]; };
test("the dashboard shows the asked days, and compares with the days before", () => {
  expect(of("")).toEqual(["2027-01-01", "2027-01-31", "2026-12-01", "day"]);
  expect(of("view=week")).toEqual(["2026-12-28", "2027-01-03", "2026-12-21", "day"]);
  expect(of("view=year&day=2026-05-05")).toEqual(["2026-01-01", "2026-12-31", "2025-01-01", "month"]);
  expect(of("view=dates&from=2027-01-10&to=2027-01-01")).toEqual(["2027-01-01", "2027-01-10", "2026-12-22", "day"]);
  expect(of("view=dates&from=2000-01-01&to=2027-01-01").slice(0, 2)).toEqual(["2000-01-01", "2001-12-31"]);
  expect(of("view=dates&from=x&to=2027-01-01&day=2027-99-99")).toEqual(of(""));
  expect([moveBy("month", "2027-01-31", 1), moveBy("year", "2027-01-02", -1), moveBy("week", "2027-01-02", 1)]).toEqual(["2027-02-01", "2026-01-01", "2027-01-09"]);
});
test("numbers go to the right day, service and weekday", () => {
  const one = (day: string, service: string, result: Total["result"], visits: number, income = 0): Total => ({ day, service, result, visits, income });
  const charts = chartsOf([one("2026-12-31", "Bath", "booked", 9, 900), one("2027-01-02", "Bath", "booked", 2, 800), one("2027-01-02", "Groom", "missed", 1, 700), one("2027-01-09", "Groom", "cancelled", 3)], { from: "2027-01-01", to: "2027-01-31", step: "day" });
  expect([charts.now, charts.before.income, charts.times.length]).toEqual([{ visits: 3, income: 1500, cancelled: 3, missed: 1 }, 900, 31]);
  expect(charts.times[1]).toMatchObject({ long: "January 2, 2027", visits: 3, missed: 1 });
  expect(charts.week[5]).toMatchObject({ long: "Saturday", visits: 3, cancelled: 3 });
  expect(charts.services.map((service) => [service.name, service.visits])).toEqual([["Bath", 2], ["Groom", 1]]);
  for (const [from, to, step, count] of [["2027-01-02", "2027-03-31", "week", 14], ["2026-02-03", "2027-02-02", "month", 13]] as const) expect(chartsOf([one(from, "Bath", "booked", 1), one(to, "Bath", "booked", 1)], { from, to, step }).times).toHaveLength(count);
});
test("the side of a chart has round numbers up to the highest", () => {
  for (const highest of [0, 1, 3, 7, 23, 99, 1260, 48000]) { const marks = marksFor(highest); expect(marks.at(-1)).toBeGreaterThanOrEqual(Math.max(1, highest)); expect(marks.length).toBeLessThanOrEqual(6); expect(marks.every(Number.isInteger)).toBe(true); }
});
test("only names that a shop changed are saved", () => {
  expect(ownLabels({ ...labelsOf({}), about_help: " Since 2010 ", about: " Our story ", where: "", bad: "x" })).toEqual({ about: "Our story", about_help: "Since 2010" });
  expect(labelsOf({ about: "Our story", where: 5 })).toMatchObject({ about: "Our story", where: "Where we are" });
});
