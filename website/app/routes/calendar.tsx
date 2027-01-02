import { useEffect, useState } from "react";
import { Form, Link, Outlet, redirect, useFetcher, useNavigate } from "react-router";
import type { Route } from "./+types/calendar";
import { addMonths, arrowDays, CalNav, type Unit } from "../lib/cal-nav";
import { blockOn, blocksOn, freeOn, isAllDay, type Block } from "../lib/calendar";
import { addDays, atManila, clock, clockFull, dayKey, dayNumber, dayText, hoursOn, isDay, lengthText, LIVE, longDay, minuteOf, mondayOf, monthName, plural, serviceText, STATUS, timeText, weekday, weekName, whenText, type Hours, monthOf } from "../lib/format";
import { usePhone } from "../lib/screen";
import { StaffPage, Stats, useCan } from "../lib/staff";
import { Modal, Scroll } from "../lib/ui";
import { VisitActions, VisitInfo } from "../lib/visit";
import { countVisits, myBranch, visitsBetween, weekRange } from "../server/branch";
import { isId, must, text } from "../server/db";
import { signedIn } from "../server/session";
import type { loader as visitLoader } from "./visit";

export async function loader({ context, params, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const branch = await myBranch(db, params.branch);
  const find = url.searchParams.get("find")?.trim().toUpperCase().slice(0, 20);
  if (find) {
    const found = must(await db.from("visits").select("id, bookings!inner(reference)").eq("branch_id", branch.id).eq("bookings.reference", find));
    // Several pets in one booking: the check-in page lists them.
    if (found.length > 1) throw redirect(`/check-in/${branch.id}?find=${encodeURIComponent(find)}`);
    if (found[0]) throw redirect(`/visit/${found[0].id}`);
  }
  const asked = url.searchParams.get("day");
  const day = isDay(asked) ? asked : null;
  const week = mondayOf(day ?? dayKey());
  const look = url.searchParams.get("view");
  const view = look === "day" || look === "month" ? look : null;
  // A month shows whole weeks. Each week is read by itself, so a busy month stays complete.
  const start = (day ?? dayKey()).slice(0, 8) + "01";
  const weeks: string[] = view === "month" ? [mondayOf(start)] : [week];
  if (view === "month") while (addDays(weeks.at(-1)!, 7) < addMonths(start, 1)) weeks.push(addDays(weeks.at(-1)!, 7));
  const [from, to] = [weekRange(weeks[0])[0], weekRange(weeks.at(-1)!)[1]];
  const [visits, blocks, counts, asks] = await Promise.all([
    Promise.all(weeks.map(async (one) => must(await visitsBetween(db, branch.id, ...weekRange(one))))),
    db.from("blocks").select("id, starts_at, ends_at, repeats, reason").eq("branch_id", branch.id).lt("starts_at", to).or(`repeats.neq.none,ends_at.gt.${from}`).order("starts_at"),
    countVisits(db, branch.id),
    db.from("visits").select("id, pet_name, ask_starts_at, ask_ends_at, ask_busy_until").eq("branch_id", branch.id).gte("ask_starts_at", from).lt("ask_starts_at", to),
  ]);
  return {
    id: branch.id, view, weeks, services: branch.services.map((one) => one.name), week, day, today: dayKey(), now: Date.now(), notFound: find ?? null, counts, visits: [...new Map(visits.flat().map((visit) => [visit.id, visit])).values()],
    // Times customers asked for. They are kept until the shop answers.
    asks: must(asks).map((ask) => ({ id: ask.id, pet_name: ask.pet_name, starts_at: ask.ask_starts_at!, ends_at: ask.ask_ends_at!, busy_until: ask.ask_busy_until! })),
    shop: { hours: branch.hours as Hours, special: branch.special_days, capacity: branch.capacity, blocks: must(blocks) },
  };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const id = text(await request.formData(), "remove");
  if (isId(id)) {
    const { error } = await db.from("blocks").delete().eq("id", id).eq("branch_id", params.branch);
    if (error) throw new Error(error.message);
  }
  return null;
}

type Data = Route.ComponentProps["loaderData"];
type Visit = Data["visits"][number];
type Ask = Data["asks"][number];
type Open = { visit: string } | { block: Block } | { day: string; minute: number | null };

export default function Calendar({ loaderData }: Route.ComponentProps) {
  const phone = usePhone();
  const manage = useCan()("manage");
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const view = loaderData.view ?? (phone ? "day" : "week");
  const Shape = { day: DayCalendar, week: WeekCalendar, month: MonthCalendar }[view];
  // The filters stay while moving through the calendar.
  const [service, setService] = useState("");
  const [status, setStatus] = useState("");
  const [filters, setFilters] = useState(false);
  const filtered = !!(service || status);
  const visits = loaderData.visits.filter((visit) => (!service || visit.service_name === service) && (!status || visit.status === status));
  const navigate = useNavigate();
  const on = loaderData.day ?? loaderData.today;
  const to = (day: string, other: Unit = view) => `?view=${other}&day=${day}`;
  const services = [...new Set([...loaderData.services, ...loaderData.visits.map((visit) => visit.service_name)])];
  const choices = (
    <>
      <select aria-label="Service" value={service} onChange={(event) => setService(event.target.value)}><option value="">All services</option>{services.map((one) => <option key={one}>{one}</option>)}</select>
      <select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All bookings</option>{LIVE.map((one) => <option key={one} value={one}>{STATUS[one]}</option>)}</select>
    </>
  );
  const bar = (
    <>
      <div className="calbar">
        <CalNav unit={view === "day" ? "week" : view} on={on} go={(day) => void navigate(to(day))} exact={view === "day"} />
        <div className="seg" role="group" aria-label="Show">{(phone ? ["day", "month"] as const : ["day", "week", "month"] as const).map((one) => <Link key={one} to={to(on, one)} aria-current={one === view || undefined} preventScrollReset>{{ day: "Day", week: "Week", month: "Month" }[one]}</Link>)}</div>
        {phone ? <button type="button" className="alt" aria-expanded={filters} onClick={() => setFilters(!filters)}>{filtered ? "Filter is on" : "Filter"}</button> : <div className="filt">{choices}</div>}
        {phone && filters && <div className="filt">{choices}</div>}
      </div>
      {filtered && <p role="status">Showing {visits.length} of {plural(loaderData.visits.length, "booking")}. <button type="button" className="link" onClick={() => { setService(""); setStatus(""); }}>Show all</button></p>}
    </>
  );
  return (
    <>
      <StaffPage branch={loaderData.id} on="Calendar"><Shape {...loaderData} view={view} visits={visits} asks={filtered ? [] : loaderData.asks} filtered={filtered} bar={bar} phone={phone} open={(what) => { if (manage || "visit" in what) setOpen(what); }} /></StaffPage>
      <Modal open={open !== null} onClose={close}>
        {open && "visit" in open && <VisitWindow id={open.visit} close={close} />}
        {open && "block" in open && <BlockWindow block={open.block} close={close} />}
        {open && "day" in open && <AddWindow {...open} view={view} id={loaderData.id} close={close} />}
      </Modal>
      <Outlet />
    </>
  );
}
type Props = Omit<Data, "view"> & { view: Unit; open: (what: Open) => void; bar: React.ReactNode; filtered: boolean; phone: boolean };

const lengthOf = (visit: Ask) => (Date.parse(visit.ends_at) - Date.parse(visit.starts_at)) / 6e4;
const cleanOf = (visit: Ask) => (Date.parse(visit.busy_until) - Date.parse(visit.ends_at)) / 6e4;
const onDay = <T extends Ask>(visits: T[], day: string) => visits.filter((visit) => dayKey(visit.starts_at) === day);

const HOUR = 88;
/** What stands above the calendar on computers, whichever way it is shown. */
function Head({ id, counts, notFound, bar, title, day, view }: Omit<Props, "day"> & { title: string; day: string }) {
  const manage = useCan()("manage");
  return (
    <>
      <div className="row between">
        <Stats week={counts.thisWeek} month={counts.thisMonth} />
        <Form className="row"><label htmlFor="find" className="small">Reference number</label><input id="find" name="find" placeholder="HP-1005" style={{ width: 140 }} required /><button className="alt">Find</button></Form>
      </div>
      {notFound && <p role="status"><strong>No booking at this branch has the number {notFound}.</strong> Please check the number.</p>}
      <div className="row between">
        <h1>{title}</h1>
        {manage && <div className="row"><Link className="btn alt" to={`/calendar/${id}/block`}>Block time</Link><Link className="btn" to={`/calendar/${id}/add?day=${day}&view=${view}`} preventScrollReset>Add booking</Link></div>}
      </div>
      {bar}
    </>
  );
}

/** A whole month. Pressing a day opens it. */
function MonthCalendar(props: Props) {
  const { weeks, day: asked, today, visits, asks, shop, bar, phone } = props;
  const month = (asked ?? today).slice(0, 7);
  const title = monthName(`${month}-01`);
  const fits = phone ? 0 : 3;
  const total = visits.filter((visit) => dayKey(visit.starts_at).startsWith(month)).length;
  return (
    <>
      {phone ? <><div className="dhead"><div><h1>{title}</h1><span>{plural(total, "booking")}</span></div></div>{bar}</> : <Head {...props} title={title} day={`${month}-01` > today ? `${month}-01` : today} />}
      <div className="bigm" onKeyDown={arrowDays}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name) => <b key={name} aria-hidden="true">{name}</b>)}
        {weeks.flatMap((week) => Array.from({ length: 7 }, (_, i) => addDays(week, i))).map((day) => {
          const list = [...onDay(visits, day).map((one) => ({ at: one.starts_at, name: one.pet_name, ask: false })), ...onDay(asks, day).map((one) => ({ at: one.starts_at, name: one.pet_name, ask: true }))].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
          const closed = !hoursOn(shop.hours, shop.special, day);
          return (
            <Link key={day} data-day={day} to={`?view=day&day=${day}`} className={`${day.startsWith(month) ? "" : "other"} ${closed ? "shutd" : ""}`} aria-current={day === today ? "date" : undefined} aria-label={`${longDay(day)}, ${closed && !list.length ? "closed" : plural(list.length, "booking")}`}>
              <strong>{dayNumber(day)}</strong>
              {closed && !list.length && <small>Closed</small>}
              {list.slice(0, fits).map((one, i) => <span key={i} className={one.ask ? "ask" : ""}>{timeText(one.at)} {one.name}</span>)}
              {list.length > fits && <small>{phone ? list.length : `+${list.length - fits} more`}</small>}
            </Link>
          );
        })}
      </div>
    </>
  );
}

/** Seven days beside each other, for computers and tablets. */
function WeekCalendar(props: Props) {
  const { week, today, visits, asks, shop, open } = props;
  const manage = useCan()("manage");
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const hours = days.flatMap((day) => hoursOn(shop.hours, shop.special, day) ?? []);
  const from = Math.floor(Math.min(540, ...hours) / 60);
  const to = Math.ceil(Math.max(1020, ...hours) / 60);
  const top = (minute: number) => ((minute - from * 60) * HOUR) / 60;
  return (
    <>
      <Head {...props} title={weekName(week, true)} day={week > today ? week : today} />
      <p className="muted">Press a booking to open it{manage && ", or an empty hour to add a booking or block it. Press a blocked time to remove it"}.</p>
      <Scroll label="Calendar">
        <div className="cal">
          <div className="h" style={{ borderLeft: 0 }} />
          {days.map((day) => <div key={day} className={`h ${day === today ? "now" : ""}`}>{weekday(day)} {dayNumber(day)}</div>)}
          <div>{Array.from({ length: to - from }, (_, i) => <div key={i} className="hr">{clock((from + i) * 60)}</div>)}</div>
          {days.map((day) => {
            const hours = hoursOn(shop.hours, shop.special, day);
            const blocks = hours ? blocksOn(shop.blocks, hours, day) : [];
            return (
              <div key={day} className={`col ${hours ? "" : "off"}`}>
                {!hours && <span className="shut">Closed</span>}
                {Array.from({ length: to - from }, (_, i) => (from + i) * 60).map((minute) => !hours || minute < hours[0] || minute >= hours[1] || blocks.some((one) => one.start <= minute && one.end >= minute + 60)
                  ? <span key={minute} className="cell off" />
                  : <button key={minute} type="button" className="cell" aria-label={`${dayText(atManila(day))}, ${clock(minute)}, add a booking or block this time`} onClick={() => open({ day, minute })} />)}
                {placed(onDay(visits, day), onDay(asks, day), blocks).map((one) => {
                  const side = { left: `calc(${(100 * one.lane) / one.lanes}% + 2px)`, width: `calc(${100 / one.lanes}% - 4px)` };
                  const box = { top: top(one.start) + 1, height: Math.max(20, (one.length * HOUR) / 60 - 3), ...side };
                  if (one.block) return <button key={one.block.id} type="button" className="ev block" style={box} onClick={() => open({ block: one.block! })}><strong>Blocked</strong>{one.block.reason}</button>;
                  if (one.ask) return <button key={`${one.ask.id}-ask`} type="button" className="ev wait" style={box} onClick={() => open({ visit: one.ask!.id })}><strong>{one.ask.pet_name}</strong>Asked for this time</button>;
                  const visit = one.visit!;
                  return [
                    <button key={visit.id} type="button" className={`ev ${["booked", "started", "declined"].includes(visit.status) ? "" : "past"} ${one.length < 30 ? "thin" : ""}`} style={box} onClick={() => open({ visit: visit.id })}>
                      <strong>{visit.pet_name}</strong>{serviceText(visit)}{visit.bookings.source !== "online" && ` (${visit.bookings.source === "phone" ? "Phone" : "Walk-in"})`}
                    </button>,
                    one.clean >= 10 && <span key={`${visit.id}-clean`} className="clean" style={{ top: top(one.start + one.length) - 2, height: (one.clean * HOUR) / 60, ...side }}>Clean-up</span>,
                  ];
                })}
              </div>
            );
          })}
        </div>
      </Scroll>
    </>
  );
}
type Placed = { start: number; length: number; clean: number; lane: number; lanes: number; visit?: Visit; ask?: Ask; block?: Block };
/** Puts bookings and blocked time that overlap beside each other. */
function placed(visits: Visit[], asks: Ask[], blocks: { block: Block; start: number; end: number }[]): Placed[] {
  const list: Placed[] = [
    ...visits.map((visit) => ({ visit, start: minuteOf(visit.starts_at), length: lengthOf(visit), clean: cleanOf(visit), lane: 0, lanes: 1 })),
    ...asks.map((ask) => ({ ask, start: minuteOf(ask.starts_at), length: lengthOf(ask), clean: cleanOf(ask), lane: 0, lanes: 1 })),
    ...blocks.map(({ block, start, end }) => ({ block, start, length: end - start, clean: 0, lane: 0, lanes: 1 })),
  ].sort((a, b) => a.start - b.start);
  const end = (one: Placed) => one.start + one.length + one.clean;
  const lanes: number[] = [];
  list.forEach((one) => {
    const free = lanes.findIndex((until) => until <= one.start);
    one.lane = free < 0 ? lanes.length : free;
    lanes[one.lane] = end(one);
  });
  list.forEach((one) => { one.lanes = Math.max(...list.filter((other) => other.start < end(one) && one.start < end(other)).map((other) => other.lane + 1)); });
  return list;
}

/** One day at a time: every booking, blocked time and free stretch in time order. */
function DayCalendar(props: Props) {
  const { id, week, day: asked, today, now, visits, asks, shop, open, bar, phone, filtered } = props;
  const can = useCan();
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((day) => shop.hours[new Date(day).getUTCDay()] || hoursOn(shop.hours, shop.special, day) || onDay(visits, day).length || day === today);
  const day = asked ?? today;
  if (!days.includes(day)) days.push(day);
  days.sort();
  const list = onDay(visits, day);
  const hours = hoursOn(shop.hours, shop.special, day);
  const next = day === today ? list.find((visit) => visit.status === "booked" && Date.parse(visit.ends_at) > now) : undefined;
  const rows: { at: number; order: number; row: React.ReactNode }[] = list.map((visit) => ({
    at: minuteOf(visit.starts_at), order: 1, row: visit === next ? (
      <div key={visit.id} className="nextup"><Link className="li" to={`/visit/${visit.id}`}><time>{timeText(visit.starts_at)}</time><span><small>Next</small><br /><strong>{visit.pet_name}</strong><br /><small>{serviceText(visit)}, until {timeText(visit.ends_at)}</small></span></Link>{can("checkin") && <Link className="btn" to={`/visit/${visit.id}/check-in`}>Check in</Link>}</div>
    ) : (
      <Link key={visit.id} className="li" to={`/visit/${visit.id}`}><time>{timeText(visit.starts_at)}</time><span><strong>{visit.pet_name}</strong><br /><small>{serviceText(visit)}</small></span><small>{STATUS[visit.status]}</small></Link>
    ),
  }));
  onDay(asks, day).forEach((ask) => rows.push({
    at: minuteOf(ask.starts_at), order: 1, row: <Link key={`${ask.id}-ask`} className="li askd" to={`/visit/${ask.id}`}><time>{timeText(ask.starts_at)}</time><span><strong>{ask.pet_name}</strong><br /><small>Asked for this time</small></span></Link>,
  }));
  if (hours) blocksOn(shop.blocks, hours, day).forEach(({ block, start, end }) => rows.push({
    at: start, order: 0, row: <button key={block.id} type="button" className="li brk tap" onClick={() => open({ block })}><time>{clockFull(start)}</time><span>Blocked until {clockFull(end)}{block.reason && `, ${block.reason}`}</span></button>,
  }));
  if (can("manage") && !filtered) freeOn(shop, [...list, ...onDay(asks, day)], day, now).forEach(({ start, end }) => rows.push({
    at: start, order: 2, row: <Link key={start} className="li plain" to={`/calendar/${id}/add?day=${day}&at=${start}&view=day`} preventScrollReset><time>{clockFull(start)}</time><span>+ Add booking</span><small>{lengthText(end - start)} free</small></Link>,
  }));
  rows.sort((a, b) => a.at - b.at || a.order - b.order);
  const title = day === today ? "Today" : new Date(day).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }), timeZone: "UTC" });
  return (
    <>
      {phone ? <><div className="dhead">
        <div><h1>{title}</h1><span>{day === today && `${dayText(atManila(day))}, `}{plural(list.length, "booking")}</span></div>
      </div>{bar}</> : <Head {...props} title={day === today ? `Today, ${dayText(atManila(day))}` : longDay(day)} day={day > today ? day : today} />}
      <div className="days" onKeyDown={arrowDays} style={{ "--d": days.length } as React.CSSProperties}>
        {days.map((one) => {
          const count = onDay(visits, one).length;
          const closed = !hoursOn(shop.hours, shop.special, one);
          return <DayButton key={one} day={one} on={one === day} closed={closed} count={count} />;
        })}
      </div>
      <div className="list">{rows.map((one) => one.row)}{!hours ? <p className="li plain">The shop is closed on this day.</p> : rows.length === 0 && <p className="li plain">No bookings on this day.</p>}</div>
      {phone && can("manage") && <div className="foot"><button type="button" onClick={() => open({ day, minute: null })}>+ Add</button></div>}
    </>
  );
}
function DayButton({ day, on, closed, count }: { day: string; on: boolean; closed: boolean; count: number }) {
  return (
    <Form replace preventScrollReset style={{ display: "contents" }}><input type="hidden" name="view" value="day" /><input type="hidden" name="day" value={day} />
      <button data-day={day} className={closed ? "shutd" : ""} aria-pressed={on}>
        {weekday(day)}<br /><span className="sr">{monthOf(day)} </span><strong>{dayNumber(day)}</strong><br /><small>{closed && !count ? "Closed" : <>{count}<span className="sr"> {count === 1 ? "booking" : "bookings"}</span></>}</small></button></Form>
  );
}

function VisitWindow({ id, close }: { id: string; close: () => void }) {
  const fetcher = useFetcher<typeof visitLoader>();
  const { load } = fetcher;
  useEffect(() => { load(`/visit/${id}`); }, [id, load]);
  const closeButton = <div><button type="button" className="link" onClick={close}>Close</button></div>;
  if (!fetcher.data) return <div className="stack"><p role="status">Opening the booking…</p>{closeButton}</div>;
  return <div className="stack"><h2>{fetcher.data.visit.pet_name}, {fetcher.data.visit.service_name}</h2><VisitInfo {...fetcher.data} /><VisitActions {...fetcher.data} />{closeButton}</div>;
}

const blockWhen = (block: Block) => {
  const part = blockOn(block, dayKey(block.starts_at))!;
  const times = isAllDay(block) ? "all day" : `${clockFull(part[0])} to ${clockFull(part[1])}`;
  if (block.repeats === "daily") return `Every day, ${times}`;
  if (block.repeats === "weekly") return `Every ${new Date(block.starts_at).toLocaleDateString("en-US", { weekday: "long", timeZone: "Asia/Manila" })}, ${times}`;
  return dayKey(block.starts_at) === dayKey(block.ends_at) ? `${dayText(block.starts_at)}, ${times}` : isAllDay(block) ? `${dayText(block.starts_at)} to ${dayText(block.ends_at)}, all day` : `${whenText(block.starts_at)} to ${whenText(block.ends_at)}`;
};
function BlockWindow({ block, close }: { block: Block; close: () => void }) {
  return (
    <Form method="post" className="stack" onSubmit={close} preventScrollReset>
      <h2>Blocked time</h2>
      <p>{blockWhen(block)}{block.reason && <><br />{block.reason}</>}</p>
      {block.repeats !== "none" && <p>Removing it opens this time on every day it repeats.</p>}
      <div className="row"><button name="remove" value={block.id}>Remove</button><button type="button" className="link" onClick={close}>Close</button></div>
    </Form>
  );
}
function AddWindow({ id, day, minute, view, close }: { id: string; view: string; day: string; minute: number | null; close: () => void }) {
  const at = minute === null ? "" : `&at=${minute}`;
  return (
    <div className="stack">
      <h2>{dayText(atManila(day))}{minute !== null && `, ${clockFull(minute)}`}</h2>
      <Link className="btn" to={`/calendar/${id}/add?day=${day}${at}&view=${view}`} onClick={close} preventScrollReset>Add a booking</Link>
      <Link className="btn alt" to={`/calendar/${id}/block?day=${day}${at}`} onClick={close}>Block time</Link>
      <div><button type="button" className="link" onClick={close}>Close</button></div>
    </div>
  );
}
