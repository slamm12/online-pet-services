import { useId, useState, type KeyboardEvent } from "react";
import { usePhone } from "./screen";
import { Scroll } from "./ui";
import { marksFor } from "./period";

type Row = { short: string; long: string };
type Series<T> = { name: string; color: string; of: (row: T) => number };
const small = (value: number) => (value >= 10000 ? `${+(value / 1000).toFixed(1)}K` : value.toLocaleString("en-US"));

/**
 * Columns next to each other, one for each day, week or month. With more than one series the parts stand on top of each other.
 * Pointing at a column, a touch, or the arrow keys show its exact numbers. Every chart also has the numbers as a table.
 */
export function Columns<T extends Row>({ title, note, rows, series, show = (value) => value.toLocaleString("en-US"), sign = "", empty }: {
  title: string; note?: string; rows: T[]; series: Series<T>[]; show?: (value: number) => string; sign?: string; empty: string;
}) {
  const id = useId();
  const phone = usePhone();
  const [on, setOn] = useState<number | null>(null);
  const sums = rows.map((row) => series.reduce((sum, one) => sum + one.of(row), 0));
  const marks = marksFor(Math.max(...sums));
  const top = marks.at(-1)!;
  const every = Math.ceil(rows.length / (phone ? 7 : 16));
  const keys = (event: KeyboardEvent) => {
    const next = { ArrowLeft: (on ?? rows.length) - 1, ArrowRight: (on ?? -1) + 1, Home: 0, End: rows.length - 1 }[event.key];
    if (event.key === "Escape") setOn(null);
    if (next === undefined) return;
    event.preventDefault();
    setOn(Math.min(rows.length - 1, Math.max(0, next)));
  };
  const said = (row: T) => `${row.long}: ${series.map((one) => `${show(one.of(row))}${series.length > 1 ? ` ${one.name.toLowerCase()}` : ""}`).join(", ")}`;
  return (
    <section className="chart" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>{note && <p className="muted">{note}</p>}
      {sums.every((sum) => sum === 0) ? <p className="soft nochart">{empty}</p> : (
        <>
          {series.length > 1 && <p className="legend">{series.map((one) => <span key={one.name}><i style={{ background: one.color }} />{one.name}</span>)}</p>}
          <div className="plot" tabIndex={0} role="group" aria-label={`${title}. Use the arrow keys to read each column.`} onKeyDown={keys} onBlur={() => setOn(null)} onPointerLeave={() => setOn(null)}>
            <div className="grid" aria-hidden="true">{marks.map((mark) => <div key={mark} style={{ bottom: `${(100 * mark) / top}%` }}><span>{sign}{small(mark)}</span></div>)}</div>
            <div className="colsin" aria-hidden="true">{rows.map((row, i) => (
              <div key={row.long} className={on === i ? "on" : undefined} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)}>
                <div className="stackup">{series.map((one) => one.of(row) > 0 && <b key={one.name} style={{ height: `${(100 * one.of(row)) / top}%`, background: one.color }} />)}</div>
                {i % every === 0 && <span>{row.short}</span>}
              </div>
            ))}</div>
            {on !== null && rows[on] && <div className="tip" aria-hidden="true" style={{ "--at": (on + 0.5) / rows.length } as React.CSSProperties}><span>{rows[on].long}</span>{series.map((one) => <strong key={one.name}>{series.length > 1 && <i style={{ background: one.color }} />}{show(one.of(rows[on]))}{series.length > 1 && ` ${one.name.toLowerCase()}`}</strong>)}</div>}
            <p className="sr" role="status">{on !== null && rows[on] && said(rows[on])}</p>
          </div>
          <Numbers title={title} head={["", ...series.map((one) => one.name)]} rows={rows.map((row) => [row.long, ...series.map((one) => show(one.of(row)))])} />
        </>
      )}
    </section>
  );
}

/** Names with a bar behind each, the longest first. The number stands at the end of its bar. */
export function Ranks({ title, rows, color, empty, more }: { title: string; rows: { name: string; value: number; more: string }[]; color: string; empty: string; /** What the second number is. */ more: string }) {
  const id = useId();
  const top = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="chart" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {rows.length === 0 ? <p className="soft nochart">{empty}</p> : (
        <>
          <ul className="ranks">{rows.map((row) => <li key={row.name}><span>{row.name}</span><div><b style={{ width: `${(85 * row.value) / top}%`, background: color }} /><strong>{row.value.toLocaleString("en-US")}</strong></div></li>)}</ul>
          <Numbers title={title} head={["", "Bookings", more]} rows={rows.map((row) => [row.name, row.value.toLocaleString("en-US"), row.more])} />
        </>
      )}
    </section>
  );
}

const Numbers = ({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) => (
  <details className="nums"><summary>Show the numbers<span className="sr"> of {title}</span></summary>
    <Scroll label={`Numbers of ${title}`}><table><thead><tr>{head.map((one, i) => i ? <th key={one}>{one}</th> : <td key="none" />)}</tr></thead>
      <tbody>{rows.map(([name, ...values]) => <tr key={name}><th scope="row">{name}</th>{values.map((value, i) => <td key={i}>{value}</td>)}</tr>)}</tbody></table></Scroll></details>
);
