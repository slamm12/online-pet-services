import { expect, test } from "vitest";
import { takenTimes, withoutOwn, type Days } from "../app/lib/calendar";
import { atManila } from "../app/lib/format";

const day = "2027-01-05";
const at = (time: string) => new Date(atManila(day, time)).toISOString();
const shop = { hours: [null, null, [540, 780], null, null, null, null] as never, special: [], blocks: [{ starts_at: at("11:00"), ends_at: at("12:00"), repeats: "none" }] };

test("taken times are the open start times that nobody can book, without breaks and times that do not fit", () => {
  const free: Days = [[day, [at("09:00"), at("12:00")]]];
  expect(takenTimes(shop, free, 60, day, "2027-01-07", 0)).toEqual([[day, [at("09:30"), at("10:00")]]]);
  // Too late to book is not the same as taken.
  expect(takenTimes(shop, free, 60, day, day, Date.parse(at("09:45")))).toEqual([[day, [at("10:00")]]]);
  expect(takenTimes(shop, [], 60, "2027-01-06", "2027-01-06", 0)).toEqual([]);
});
test("someone who reschedules does not see their own time as taken", () => {
  const taken: Days = [[day, [at("09:30")]]];
  expect(withoutOwn(taken, { status: "booked", starts_at: at("09:30") })).toEqual([]);
  expect(withoutOwn(taken, { status: "cancelled", starts_at: at("09:30") })).toEqual(taken);
});
