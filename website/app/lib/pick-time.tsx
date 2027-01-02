import { useState } from "react";
import { addMonths, arrowDays, CalNav } from "./cal-nav";
import type { Days } from "./calendar";
import { addDays, atManila, dayKey, dayNumber, dayText, lengthText, longDay, mondayOf, timeText, weekday, weekName, monthOf } from "./format";

type Props = {
  branch: { ahead_days: number; phone?: string }; days: Days; taken: Days; wanted?: string | null; start: string | null; choose: (time: string | null) => void;
  /** How long the visit takes. */
  minutes: number; visit?: string;
};
/** What the colors mean. Shown above the times. */
export const TimeGuide = () => <p className="guide"><span className="key" aria-hidden="true" /> Available <span className="key gone" aria-hidden="true" /> Taken</p>;
/** The times of one day. A taken time stays in its place, striped, and cannot be pressed. */
export function Times({ free, taken, start, choose, week }: { free: string[]; taken: string[]; start: string | null; choose: (time: string) => void; week?: boolean }) {
  const gone = new Set(taken);
  return (
    <div className={week ? "seven times" : "times"}>{[...free, ...taken].sort((a, b) => Date.parse(a) - Date.parse(b)).map((time) => gone.has(time)
      ? <button key={time} type="button" className="gone" disabled>{timeText(time)}<span className="sr">, taken</span></button>
      : <button key={time} type="button" className="can" aria-pressed={time === start} onClick={() => choose(time)}>{timeText(time)}<span className="sr">, available</span></button>)}</div>
  );
}
const NoTimes = ({ branch }: Props) => <p><strong>No available times in the next {branch.ahead_days} days.</strong>{branch.phone && ` Please contact the shop: ${branch.phone}`}</p>;

/** What both calendars share: the day that is shown, and how far ahead the shop takes bookings. */
function usePick({ branch, days, wanted, choose }: Props, start: (day: string) => string) {
  const first = days[0]?.[0];
  const [day, setDay] = useState<string | undefined>(wanted && days.some(([key]) => key === dayKey(wanted)) ? dayKey(wanted) : first);
  const [on, setOn] = useState<string>(day ?? dayKey());
  const last = addDays(dayKey(), branch.ahead_days);
  /** Opens another week or month, at its first free day from there on. */
  const go = (to: string) => {
    const inside = days.filter(([key]) => start(key) === start(to)).map(([key]) => key);
    setOn(to); setDay(inside.find((key) => key >= to) ?? inside[0]); choose(null);
  };
  const next = days.find(([key]) => key > on && start(key) !== start(on))?.[0] ?? first;
  return {
    day, on, go, choose: (one: string) => { setDay(one); setOn(one); choose(null); },
    nav: { on, go, min: dayKey(), max: last, limit: `Bookings are open until ${longDay(last)}. Later months are not open yet.` },
    jump: next && <button type="button" className="alt" onClick={() => go(next)}>Go to the next free day, {dayText(atManila(next))}</button>,
  };
}

/** Choosing a day and a time on a computer, one week at a time. */
export function DayTimes(props: Props) {
  const { start, choose } = props;
  const [open, gone] = [new Map(props.days), new Map(props.taken)];
  const pick = usePick(props, mondayOf);
  if (!props.days.length) return <NoTimes {...props} />;
  const week = mondayOf(pick.on);
  return (
    <>
      <section className="stack" style={{ gap: 12 }}>
        <div className="row between">
          <div><h2 className="h">Choose a day</h2><p>{weekName(week)}</p></div>
          <CalNav unit="week" {...pick.nav} />
        </div>
        <div className="seven" onKeyDown={arrowDays}>
          {Array.from({ length: 7 }, (_, i) => addDays(week, i)).map((one) => (
            <button key={one} type="button" data-day={one} className={`dayb ${open.has(one) ? "can" : gone.has(one) ? "gone" : ""}`} aria-pressed={one === pick.day} disabled={!open.has(one)} onClick={() => pick.choose(one)}>{weekday(one)}<br /><span className="sr">{monthOf(one)} </span><strong>{dayNumber(one)}</strong>{!open.has(one) && gone.has(one) && <span className="sr">, fully booked</span>}</button>
          ))}
        </div>
      </section>
      <section className="stack" style={{ gap: 12 }}>
        {pick.day ? (
          <>
            <h2 className="h">Choose a time for {dayText(atManila(pick.day))}</h2>
            <TimeGuide /><Times week free={open.get(pick.day) ?? []} taken={gone.get(pick.day) ?? []} start={start} choose={choose} />
            <p>These times fit your visit of {lengthText(props.minutes)}.</p>
          </>
        ) : <div className="row none"><strong>No available times this week.</strong>{pick.jump}</div>}
      </section>
    </>
  );
}

/** The same as a month, one page wide. For phones and for the shop's own pages. */
export function MonthTimes(props: Props) {
  const { start, choose, minutes } = props;
  const [open, gone] = [new Map(props.days), new Map(props.taken)];
  const pick = usePick(props, (day) => day.slice(0, 7));
  if (!props.days.length) return <NoTimes {...props} />;
  const first = `${pick.on.slice(0, 7)}-01`;
  const count = Number(addDays(addMonths(first, 1), -1).slice(8));
  return (
    <div className="stack fit">
      <CalNav unit="month" {...pick.nav} />
      <div className="month" onKeyDown={arrowDays}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => <b key={name}>{name}</b>)}
        {Array.from({ length: (new Date(first).getUTCDay() + 6) % 7 }, (_, i) => <span key={i} />)}
        {Array.from({ length: count }, (_, i) => addDays(first, i)).map((one) => <button key={one} type="button" data-day={one} className={open.has(one) ? "can" : gone.has(one) ? "gone" : undefined} aria-label={`${dayText(atManila(one))}${!open.has(one) && gone.has(one) ? ", fully booked" : ""}`} aria-pressed={one === pick.day} disabled={!open.has(one)} onClick={() => pick.choose(one)}>{dayNumber(one)}</button>)}
      </div>
      {pick.day ? (
        <>
          <h2>{dayText(atManila(pick.day))}</h2>
          <TimeGuide /><Times free={open.get(pick.day) ?? []} taken={gone.get(pick.day) ?? []} start={start} choose={choose} />
          <p>These times fit {props.visit ?? "your visit"} of {lengthText(minutes)}.</p>
        </>
      ) : <div className="row none"><strong>No available times this month.</strong>{pick.jump}</div>}
    </div>
  );
}
