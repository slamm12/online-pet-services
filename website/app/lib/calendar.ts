import { addDays, atManila, dayKey, minuteOf, type Hours, type SpecialDay, hoursOn } from "./format";

export type Block = { id: string; starts_at: string; ends_at: string; repeats: string; reason: string };
const DAY = 1440;

/** The part of a block that falls on one day, in minutes after midnight. */
export function blockOn(block: Omit<Block, "id" | "reason">, day: string): [number, number] | null {
  const [first, last] = [dayKey(block.starts_at), dayKey(block.ends_at)];
  const [start, end] = [minuteOf(block.starts_at), minuteOf(block.ends_at)];
  if (block.repeats !== "none") {
    const falls = day >= first && (block.repeats === "daily" || new Date(day).getUTCDay() === new Date(first).getUTCDay());
    return falls ? [start, end] : null;
  }
  if (day < first || day > last) return null;
  const part: [number, number] = [day === first ? start : 0, day === last ? end : DAY];
  return part[1] > part[0] ? part : null;
}
/** From midnight to 11:59 PM, which is how "All day" is saved. */
export const isAllDay = (block: Omit<Block, "id" | "reason">) => minuteOf(block.starts_at) === 0 && minuteOf(block.ends_at) === DAY - 1;

/** Blocked time on one day, inside the open hours. */
export const blocksOn = (blocks: Block[], open: [number, number], day: string) =>
  blocks.flatMap((block) => {
    const part = blockOn(block, day);
    if (!part) return [];
    const [start, end] = [Math.max(part[0], open[0]), Math.min(part[1], open[1])];
    return end > start ? [{ block, start, end }] : [];
  });

/** Free stretches of a day: not blocked, and fewer pets than the shop can take at once. */
export function freeOn(
  shop: { hours: Hours; special: SpecialDay[]; capacity: number; blocks: Block[] },
  visits: { starts_at: string; busy_until: string }[], day: string, now: number,
) {
  const open = hoursOn(shop.hours, shop.special, day);
  const today = dayKey(now);
  if (!open || day < today) return [];
  const blocked = blocksOn(shop.blocks, open, day);
  const busy = visits.map((visit) => [minuteOf(visit.starts_at), minuteOf(visit.starts_at) + (Date.parse(visit.busy_until) - Date.parse(visit.starts_at)) / 6e4]);
  const free = (minute: number) =>
    minute < open[1] && (day > today || minute >= minuteOf(now)) && !blocked.some((one) => minute >= one.start && minute < one.end)
    && busy.filter(([start, end]) => minute >= start && minute < end).length < shop.capacity;
  const list: { start: number; end: number }[] = [];
  let start: number | null = null;
  for (let minute = open[0]; minute <= open[1]; minute += 5) {
    const ok = free(minute);
    if (ok && start === null && minute % 30 === 0) start = minute;
    if (!ok && start !== null) {
      if (minute - start >= 15) list.push({ start, end: minute });
      start = null;
    }
  }
  return list;
}

export type Days = [string, string[]][];
/**
 * Start times that are gone because of other bookings. They follow the same rules as private.open_times in the database: every
 * 30 minutes from opening, and grooming ends before a break or closing time. Breaks and blocked time are not in the list, because nobody booked them.
 */
export function takenTimes(
  shop: { hours: Hours; special: SpecialDay[]; blocks: Omit<Block, "id" | "reason">[] },
  free: Days, minutes: number, from: string, to: string, earliest: number,
): Days {
  const open = new Set(free.flatMap(([, times]) => times.map((time) => Date.parse(time))));
  const list: Days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const hours = hoursOn(shop.hours, shop.special, day);
    if (!hours) continue;
    const blocks = shop.blocks.flatMap((block) => [blockOn(block, day) ?? []].filter((part) => part.length)) as [number, number][];
    const midnight = Date.parse(atManila(day));
    const times: string[] = [];
    for (let minute = hours[0]; minute <= hours[1] - minutes; minute += 30) {
      const at = midnight + minute * 6e4;
      if (at >= earliest && !open.has(at) && !blocks.some(([start, end]) => start < minute + minutes && end > minute)) times.push(new Date(at).toISOString());
    }
    if (times.length) list.push([day, times]);
  }
  return list;
}
/** Someone who reschedules sees their own time above the list, so it is not shown as taken. */
export const withoutOwn = (taken: Days, visit: { status: string; starts_at: string }): Days =>
  visit.status !== "booked" ? taken : taken.map(([day, times]): Days[number] => [day, times.filter((time) => Date.parse(time) !== Date.parse(visit.starts_at))]).filter(([, times]) => times.length);
