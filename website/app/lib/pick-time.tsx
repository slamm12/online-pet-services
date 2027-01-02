import { useState } from "react";
import type { Days } from "./calendar";
import { addDays, atManila, dayKey, dayNumber, dayText, lengthText, mondayOf, timeText, weekday, weekName, monthOf } from "./format";

type Props = {
  branch: { ahead_days: number; phone?: string }; days: Days; taken: Days; wanted?: string | null; start: string | null; choose: (time: string | null) => void;
  /** How long the visit takes. */
  minutes: number; visit?: string;
};
/** What the colors mean. Shown above the times. */
export const TimeGuide = () => <p className="guide"><span className="key" aria-hidden="true" /> Available <span className="key gone" aria-hidden="true" /> <s>Taken</s></p>;
/** The times of one day. A taken time stays in its place, crossed out, and cannot be pressed. */
export function Times({ free, taken, start, choose, week }: { free: string[]; taken: string[]; start: string | null; choose: (time: string) => void; week?: boolean }) {
  const gone = new Set(taken);
  return (
    <div className={week ? "seven times" : "times"}>{[...free, ...taken].sort((a, b) => Date.parse(a) - Date.parse(b)).map((time) => gone.has(time)
      ? <button key={time} type="button" className="gone" disabled><s>{timeText(time)}</s><span className="sr">, taken</span></button>
      : <button key={time} type="button" className="can" aria-pressed={time === start} onClick={() => choose(time)}>{timeText(time)}<span className="sr">, available</span></button>)}</div>
  );
}
const NoTimes = ({ branch }: Props) => <p><strong>No available times in the next {branch.ahead_days} days.</strong>{branch.phone && ` Please contact the shop: ${branch.phone}`}</p>;

/** Choosing a day and a time on a computer, one week at a time. */
export function DayTimes(props: Props) {
  const { branch, days, wanted, start, choose } = props;
  const [open, gone] = [new Map(days), new Map(props.taken)];
  const first = days[0]?.[0];
  const [day, setDay] = useState<string | undefined>(wanted && open.has(dayKey(wanted)) ? dayKey(wanted) : first);
  const [week, setWeek] = useState<string>(mondayOf(day ?? dayKey()));
  if (!first) return <NoTimes {...props} />;
  const thisWeek = mondayOf(dayKey());
  const show = (monday: string) => { setWeek(monday); setDay(days.find(([key]) => mondayOf(key) === monday)?.[0]); choose(null); };
  return (
    <>
      <section className="stack" style={{ gap: 12 }}>
        <div className="row between">
          <div><h2 className="h">Choose a day</h2><p>{weekName(week)}</p></div>
          <div className="row">
            {week > thisWeek && <button type="button" className="alt" onClick={() => show(thisWeek)}>This week</button>}
            <button type="button" className="alt" disabled={addDays(week, 7) > addDays(dayKey(), branch.ahead_days)} onClick={() => show(addDays(week, 7))}>Next week</button>
          </div>
        </div>
        <div className="seven">
          {Array.from({ length: 7 }, (_, i) => addDays(week, i)).map((one) => (
            <button key={one} type="button" className={`dayb ${open.has(one) ? "can" : gone.has(one) ? "gone" : ""}`} aria-pressed={one === day} disabled={!open.has(one)} onClick={() => { setDay(one); choose(null); }}>{weekday(one)}<br /><span className="sr">{monthOf(one)} </span><strong>{dayNumber(one)}</strong>{!open.has(one) && gone.has(one) && <span className="sr">, fully booked</span>}</button>
          ))}
        </div>
      </section>
      <section className="stack" style={{ gap: 12 }}>
        {day ? (
          <>
            <h2 className="h">Choose a time for {dayText(atManila(day))}</h2>
            <TimeGuide /><Times week free={open.get(day) ?? []} taken={gone.get(day) ?? []} start={start} choose={choose} />
            <p>These times fit your visit of {lengthText(props.minutes)}.</p>
          </>
        ) : <p><strong>No available times this week.</strong></p>}
      </section>
    </>
  );
}

/** The same as a month, one page wide. For phones and for the shop's own pages. */
export function MonthTimes(props: Props) {
  const { days, wanted, branch, start, choose, minutes } = props;
  const [open, gone] = [new Map(days), new Map(props.taken)];
  const first = days[0]?.[0];
  const [day, setDay] = useState<string | undefined>(wanted && open.has(dayKey(wanted)) ? dayKey(wanted) : first);
  const [month, setMonth] = useState<string>((day ?? dayKey()).slice(0, 7));
  if (!first || !day) return <NoTimes {...props} />;
  const start1 = new Date(`${month}-01`);
  const count = new Date(Date.UTC(start1.getUTCFullYear(), start1.getUTCMonth() + 1, 0)).getUTCDate();
  const move = (by: number) => setMonth(new Date(Date.UTC(start1.getUTCFullYear(), start1.getUTCMonth() + by, 1)).toISOString().slice(0, 7));
  return (
    <div className="stack fit">
      <div className="row between"><h2>{start1.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
        <div className="row"><button type="button" className="alt" disabled={month <= dayKey().slice(0, 7)} onClick={() => move(-1)}>Previous</button>
          <button type="button" className="alt" disabled={addDays(`${month}-01`, count) > addDays(dayKey(), branch.ahead_days)} onClick={() => move(1)}>Next</button></div>
      </div>
      <div className="month">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((name) => <b key={name}>{name}</b>)}
        {Array.from({ length: start1.getUTCDay() }, (_, i) => <span key={i} />)}
        {Array.from({ length: count }, (_, i) => addDays(`${month}-01`, i)).map((one) => <button key={one} type="button" className={open.has(one) ? "can" : gone.has(one) ? "gone" : undefined} aria-label={`${dayText(atManila(one))}${!open.has(one) && gone.has(one) ? ", fully booked" : ""}`} aria-pressed={one === day} disabled={!open.has(one)} onClick={() => { setDay(one); choose(null); }}>{dayNumber(one)}</button>)}
      </div>
      <h2>{dayText(atManila(day))}</h2>
      <TimeGuide /><Times free={open.get(day) ?? []} taken={gone.get(day) ?? []} start={start} choose={choose} />
      <p>These times fit {props.visit ?? "your visit"} of {lengthText(minutes)}.</p>
    </div>
  );
}
