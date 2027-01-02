import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { addDays, dayKey, mondayOf, monthName } from "./format";
import { fadesOut } from "./motion";
import { useDrop } from "./top";
import { BACK, NEXT } from "./ui";

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const SPAN = 4;
export type Unit = "day" | "week" | "month";
/** The first day of the month that is some months away. */
export const addMonths = (day: string, count: number) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + count, 1)).toISOString().slice(0, 10);

/**
 * The same buttons above every calendar: back, the month with a list to jump to any other month or year, next, and Today.
 * `min` and `max` are the first and last day that can be opened. Months outside them stay in the list, but cannot be pressed.
 */
export function CalNav({ unit, on, go, min, max, limit, exact, children }: {
  unit: Unit; /** A day in what is shown now. */ on: string; go: (day: string) => void; min?: string; max?: string; /** Why later months are closed. */ limit?: string; /** Today can be pressed until that very day is shown. */ exact?: boolean; children?: ReactNode;
}) {
  const { open, setOpen, box, button } = useDrop();
  const today = dayKey();
  const [year, setYear] = useState(0);
  const [first, setFirst] = useState(0);
  const id = useId();
  const start = (day: string) => (unit === "day" ? day : unit === "week" ? mondayOf(day) : `${day.slice(0, 7)}-01`);
  const move = (by: number) => (unit === "month" ? addMonths(on, by) : addDays(start(on), unit === "week" ? by * 7 : by));
  const [before, after] = [move(-1), move(1)];
  const inside = (day: string) => (min && day < min ? min : day);
  const shut = (month: string) => (!!max && `${month}-01` > max) || (!!min && addDays(addMonths(`${month}-01`, 1), -1) < min);
  const show = () => { const now = Number(on.slice(0, 4)); setYear(now); setFirst(min ? Math.min(now, Number(min.slice(0, 4))) : now - 1); setOpen(!open); };
  const pick = (month: string) => { setOpen(false); button.current?.focus(); go(today.startsWith(month) ? today : inside(`${month}-01`)); };
  const late = !!max && `${year}-12-01` > max;
  return (
    <div className="cnav" role="group" aria-label="Move through the calendar">
      <button type="button" className="alt arr" aria-label={`Previous ${unit}`} disabled={!!min && start(on) <= start(min)} onClick={() => go(inside(before))}>{BACK}</button>
      <span className="drop" ref={box}>
        <button type="button" className="alt mon" ref={button} aria-expanded={open} aria-controls={open ? id : undefined} onClick={show}><span className="sr">Choose a month, now </span>{monthName(on)}<svg viewBox="0 0 12 8" aria-hidden="true"><path d="m1 1.5 5 5 5-5" /></svg></button>
        {open && <div ref={fadesOut} className="jump" id={id} role="group" aria-label="Choose a month">
          <div className="yrs">
            <button type="button" className="arr" aria-label="Earlier years" disabled={!!min && first <= Number(min.slice(0, 4))} onClick={() => setFirst(first - SPAN)}>{BACK}</button>
            {Array.from({ length: SPAN }, (_, i) => first + i).map((one) => <button key={one} type="button" aria-pressed={one === year} onClick={() => setYear(one)}>{one}</button>)}
            <button type="button" className="arr" aria-label="Later years" onClick={() => setFirst(first + SPAN)}>{NEXT}</button>
          </div>
          <div className="mons">{MONTHS.map((one) => {
            const month = `${year}-${one}`;
            return <button key={one} type="button" aria-label={monthName(`${month}-01`)} aria-pressed={on.startsWith(month)} aria-current={today.startsWith(month) ? "date" : undefined} disabled={shut(month)} onClick={() => pick(month)}>{monthName(`${month}-01`).slice(0, 3)}</button>;
          })}</div>
          {late && limit && <p role="status">{limit}</p>}
        </div>}
      </span>
      <button type="button" className="alt arr" aria-label={`Next ${unit}`} disabled={!!max && start(after) > max} onClick={() => go(after)}>{NEXT}</button>
      <button type="button" className="alt" disabled={exact ? on === today : start(on) === start(today)} onClick={() => go(today)}>Today</button>
      {children}
    </div>
  );
}

/** Arrow keys move between the days of a calendar, over the days that cannot be pressed. Each row has seven. */
export function arrowDays(event: KeyboardEvent<HTMLElement>) {
  const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
  const now = (event.target as HTMLElement).closest<HTMLElement>("[data-day]")?.dataset.day;
  if (!by || !now || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  for (let day = addDays(now, by), i = 0; i < 42; day = addDays(day, by), i++) {
    const next = event.currentTarget.querySelector<HTMLElement>(`[data-day="${day}"]:not(:disabled)`);
    if (next) return next.focus();
  }
}
