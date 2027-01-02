import { useState } from "react";
import { addDays, atManila, dayKey, dayNumber, dayText, lengthText, mondayOf, timeText, weekday, weekName, monthOf } from "./format";

type Props = {
  branch: { ahead_days: number; phone?: string }; days: [string, string[]][]; wanted?: string | null; start: string | null; choose: (time: string | null) => void;
  /** How long the visit takes. */
  minutes: number; visit?: string;
};
const NoTimes = ({ branch }: Props) => <p><strong>No available times in the next {branch.ahead_days} days.</strong>{branch.phone && ` Please contact the shop: ${branch.phone}`}</p>;

/** Choosing a day and a time on a computer, one week at a time. */
export function DayTimes(props: Props) {
  const { branch, days, wanted, start, choose } = props;
  const open = new Map(days);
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
            <button key={one} type="button" className="dayb" aria-pressed={one === day} disabled={!open.has(one)} onClick={() => { setDay(one); choose(null); }}>{weekday(one)}<br /><span className="sr">{monthOf(one)} </span><strong>{dayNumber(one)}</strong></button>
          ))}
        </div>
      </section>
      <section className="stack" style={{ gap: 12 }}>
        {day ? (
          <>
            <h2 className="h">Choose a time for {dayText(atManila(day))}</h2>
            <div className="seven times">{open.get(day)?.map((time) => <button key={time} type="button" aria-pressed={time === start} onClick={() => choose(time)}>{timeText(time)}</button>)}</div>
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
  const open = new Map(days);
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
        {Array.from({ length: count }, (_, i) => addDays(`${month}-01`, i)).map((one) => <button key={one} type="button" aria-label={dayText(atManila(one))} aria-pressed={one === day} disabled={!open.has(one)} onClick={() => { setDay(one); choose(null); }}>{dayNumber(one)}</button>)}
      </div>
      <h2>{dayText(atManila(day))}</h2>
      <div className="times">{open.get(day)?.map((time) => <button key={time} type="button" aria-pressed={time === start} onClick={() => choose(time)}>{timeText(time)}</button>)}</div>
      <p>These times fit {props.visit ?? "your visit"} of {lengthText(minutes)}.</p>
    </div>
  );
}
