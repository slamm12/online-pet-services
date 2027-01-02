import { useRef, useState } from "react";
import { addMonths, arrowDays, CalNav } from "./cal-nav";
import type { Days } from "./calendar";
import { useGlide } from "./motion";
import { addDays, atManila, dayKey, dayNumber, dayText, lengthText, longDay, minuteOf, timeText } from "./format";

type Props = {
  branch: { ahead_days: number; phone?: string }; days: Days; taken: Days; wanted?: string | null; start: string | null; choose: (time: string | null) => void;
  /** How long the visit takes. */
  minutes: number; visit?: string;
};
/** "Monday, January 4" */
const fullDay = (day: string) => new Date(day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
/** What the colors mean. Shown above the times. */
export const TimeGuide = () => <p className="guide"><span className="key" aria-hidden="true" /> Available <span className="key gone" aria-hidden="true" /> Taken</p>;

const PARTS: [string, (hour: number) => boolean][] = [["Morning", (hour) => hour < 12], ["Afternoon", (hour) => hour >= 12 && hour < 18], ["Evening", (hour) => hour >= 18]];
/** The times of one day, in big buttons. A taken time stays in its place, says so, and cannot be pressed. */
export function Times({ free, taken, start, choose }: { free: string[]; taken: string[]; start: string | null; choose: (time: string) => void }) {
  const gone = new Set(taken);
  const all = [...free, ...taken].sort((a, b) => Date.parse(a) - Date.parse(b));
  return PARTS.map(([name, falls]) => {
    const times = all.filter((time) => falls(Math.floor(minuteOf(time) / 60)));
    return times.length > 0 && (
      <div key={name} className="part" role="group" aria-label={name}><strong>{name}</strong>
        <div className="times">{times.map((time) => gone.has(time)
          ? <button key={time} type="button" className="gone" disabled><span>{timeText(time)}</span><small>Taken</small></button>
          : <button key={time} type="button" className="can" aria-pressed={time === start} onClick={() => choose(time)}>{timeText(time)}<span className="sr">, available</span></button>)}</div></div>
    );
  });
}

/**
 * A month like the one on a wall, then the times of the day that was pressed. On a computer they stand beside each other.
 * One thing at a time: the times come only after a day is chosen, and what was chosen is said again in words.
 */
export function PickTime(props: Props) {
  const { branch, days, taken, wanted, start, choose, minutes } = props;
  const [open, gone] = [new Map(days), new Map(taken)];
  const first = days[0]?.[0];
  const [day, setDay] = useState<string | null>(wanted && open.has(dayKey(wanted)) ? dayKey(wanted) : null);
  const [on, setOn] = useState<string>(day ?? first ?? dayKey());
  const times = useRef<HTMLDivElement>(null);
  const glide = useGlide<HTMLDivElement>(on.slice(0, 7));
  if (!first) return <p><strong>No available times in the next {branch.ahead_days} days.</strong>{branch.phone && ` Please contact the shop: ${branch.phone}`}</p>;
  const last = addDays(dayKey(), branch.ahead_days);
  const month = on.slice(0, 7);
  const start1 = `${month}-01`;
  const count = Number(addDays(addMonths(start1, 1), -1).slice(8));
  const before = (new Date(start1).getUTCDay() + 6) % 7;
  const go = (to: string) => { setOn(to); setDay(null); choose(null); };
  const press = (one: string) => {
    setDay(one); setOn(one); choose(null);
    // On a small screen the times are below the month.
    requestAnimationFrame(() => times.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }));
  };
  const inMonth = days.some(([key]) => key.startsWith(month));
  const next = days.find(([key]) => key.slice(0, 7) > month)?.[0] ?? first;
  return (
    <div className="pick">
      <section className="stack">
        <h2 className="h">Choose a day</h2>
        <CalNav unit="month" on={on} go={go} min={dayKey()} max={last} limit={`Bookings are open until ${longDay(last)}. Later months are not open yet.`} />
        <div ref={glide} className="month" onKeyDown={arrowDays}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => <b key={name}>{name}</b>)}
          {Array.from({ length: before }, (_, i) => <span key={i} />)}
          {Array.from({ length: count }, (_, i) => addDays(start1, i)).map((one) => {
            const full = !open.has(one) && gone.has(one);
            return <button key={one} type="button" data-day={one} className={open.has(one) ? "can" : full ? "gone" : undefined} aria-label={`${dayText(atManila(one))}${open.has(one) ? "" : full ? ", fully booked" : ", not available"}`} aria-pressed={one === day} disabled={!open.has(one)} onClick={() => press(one)}><span>{dayNumber(one)}</span>{full && <small>Full</small>}</button>;
          })}
          {Array.from({ length: (7 - ((before + count) % 7)) % 7 }, (_, i) => <span key={`after-${i}`} />)}
        </div>
        <p className="guide"><span className="key" aria-hidden="true" /> Available <span className="key gone" aria-hidden="true" /> Full</p>
        {!inMonth && <div className="stack tight"><strong>No available days this month.</strong><div><button type="button" className="alt" onClick={() => go(next)}>Go to {dayText(atManila(next))}</button></div></div>}
      </section>
      <section className="stack" ref={times}>
        <h2 className="h">Choose a time</h2>
        {day ? (
          <>
            <p className="onday">{fullDay(day)}</p>
            <Times free={open.get(day) ?? []} taken={gone.get(day) ?? []} start={start} choose={choose} />
            <p>Each time fits {props.visit ?? "your visit"} of {lengthText(minutes)}.</p>
          </>
        ) : <p className="soft">Press a green day first. The times show here.</p>}
      </section>
      <p className={`chosen ${start ? "" : "sr"}`} role="status">{start && <><span>You chose</span> <strong>{fullDay(dayKey(start))}, {timeText(start)}</strong></>}</p>
    </div>
  );
}
