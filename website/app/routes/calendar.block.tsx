import { useEffect, useRef, useState } from "react";
import { Form, Link, redirect, useFetcher, useNavigation } from "react-router";
import type { Route } from "./+types/calendar.block";
import { blockOn } from "../lib/calendar";
import { addDays, atManila, clockFull, dayKey, isDay, minuteOf, plural, serviceText, whenText, type Hours } from "../lib/format";
import { StaffPage } from "../lib/staff";
import { myBranch, myShop, visitsBetween } from "../server/branch";
import { must, text } from "../server/db";
import { signedIn } from "../server/session";

const HALF = 30;
export async function loader({ context, params, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "manage");
  const branch = await myBranch(db, params.branch);
  const open = [...(branch.hours as Hours), ...branch.special_days.map((day): [number, number] | null => (day.opens === null ? null : [day.opens, day.closes!]))].filter((one) => one !== null);
  const from = Math.min(540, ...open.map((one) => one[0]));
  const to = Math.max(1020, ...open.map((one) => one[1]));
  const times = Array.from({ length: Math.floor((to - from) / HALF) + 1 }, (_, i) => from + i * HALF);
  const today = dayKey();
  const asked = url.searchParams.get("day");
  let day = isDay(asked) && asked >= today ? asked : today;
  let start = Number(url.searchParams.get("at") ?? NaN);
  if (!times.includes(start)) start = (day === today ? times.find((time) => time > minuteOf(Date.now()) && time % 60 === 0) : times[0]) ?? NaN;
  if (Number.isNaN(start) || start >= to) { day = addDays(day, 1); start = times[0]; }
  return { id: branch.id, today, times, day, start, end: Math.min(start + 60, to) };
}

const time = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const form = await request.formData();
  const [startDay, endDay, repeats] = ["startDay", "endDay", "repeats"].map((name) => text(form, name));
  const allDay = form.has("allDay");
  const [from, to] = allDay ? [0, 1439] : [Number(form.get("start")), Number(form.get("end"))];
  const stop = (error: string) => ({ error, visits: null });
  const isMinute = (value: number) => Number.isInteger(value) && value >= 0 && value < 1440;
  if (!isDay(startDay) || !isDay(endDay) || !isMinute(from) || !isMinute(to) || !["none", "daily", "weekly"].includes(repeats)) return stop("Please fill in the dates and times.");
  const block = { starts_at: atManila(startDay, time(from)), ends_at: atManila(endDay, time(to)), repeats };
  if (Date.parse(block.ends_at) <= Date.parse(block.starts_at)) return stop("The end must be after the start.");
  if (repeats !== "none" && startDay !== endDay) return stop("To repeat, the start and end date must be the same.");
  const branch = await myBranch(db, params.branch);
  if (!form.has("save")) {
    // Bookings already in this time. They are only listed, never cancelled.
    const now = new Date().toISOString();
    const visits = must(await visitsBetween(db, branch.id, block.starts_at > now ? block.starts_at : now, repeats === "none" ? block.ends_at : atManila(addDays(startDay, 366))).eq("status", "booked"));
    const inside = visits.filter((visit) => {
      const part = blockOn(block, dayKey(visit.starts_at));
      const start = minuteOf(visit.starts_at);
      return part && start < part[1] && start + (Date.parse(visit.ends_at) - Date.parse(visit.starts_at)) / 6e4 > part[0];
    });
    return { error: null, visits: inside };
  }
  const saved = await db.from("blocks").insert({ branch_id: branch.id, ...block, reason: text(form, "reason").slice(0, 80) });
  if (saved.error) throw new Error(saved.error.message);
  return redirect(`/calendar/${branch.id}?day=${startDay}`);
}

export default function BlockTime({ loaderData, actionData }: Route.ComponentProps) {
  const { id, today, times, day, start, end } = loaderData;
  const form = useRef<HTMLFormElement>(null);
  const check = useFetcher<typeof action>();
  const { submit } = check;
  const [allDay, setAllDay] = useState(false);
  const busy = useNavigation().state !== "idle";
  useEffect(() => { submit(form.current); }, [submit]);
  const found = check.data?.visits;
  const error = actionData?.error ?? check.data?.error;
  const options = times.map((minute) => <option key={minute} value={minute}>{clockFull(minute)}</option>);
  const back = `/calendar/${id}?day=${day}`;
  const change = (event: React.ChangeEvent<HTMLFormElement>) => {
    const fields = event.currentTarget.elements as unknown as Record<"startDay" | "endDay" | "start" | "end", HTMLInputElement>;
    const changed = (event.target as unknown as HTMLInputElement).name;
    // A new start moves the end, so that the end stays after it.
    if (changed === "startDay" && fields.endDay.value < fields.startDay.value) fields.endDay.value = fields.startDay.value;
    if (["start", "startDay"].includes(changed) && fields.startDay.value === fields.endDay.value && Number(fields.end.value) <= Number(fields.start.value))
      fields.end.value = String(Math.min(Number(fields.start.value) + 60, times.at(-1)!));
    if (changed !== "reason") submit(event.currentTarget);
  };
  return (
    <StaffPage branch={id} on="Calendar" title="Block time" back={back}>
      <p>Customers cannot book during this time.</p>
      <div className="cols">
        <Form method="post" className="stack" ref={form} onChange={change}>
          <label className="check"><input type="checkbox" name="allDay" checked={allDay} onChange={(event) => setAllDay(event.target.checked)} />All day</label>
          <div className="two blk">
            <label className="f">Start date<input type="date" name="startDay" required min={today} defaultValue={day} /></label>
            <div className="bt" hidden={allDay}><label className="f">Start time<select name="start" defaultValue={start}>{options}</select></label></div>
            <label className="f">End date<input type="date" name="endDay" required min={today} defaultValue={day} /></label>
            <div className="bt" hidden={allDay}><label className="f">End time<select name="end" defaultValue={end}>{options}</select></label></div>
          </div>
          <label className="f">Repeat<select name="repeats"><option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option></select></label>
          <label className="f">Reason (optional, only your shop sees it)<input name="reason" maxLength={80} autoComplete="off" /></label>
          {error && <p className="err" role="alert">{error}</p>}
          <div className="row"><button name="save" value="1" disabled={busy}>Block time</button><Link className="btn alt" to={back}>Cancel</Link></div>
        </Form>
        <section className="stack" aria-live="polite">
          {found && (
            <>
              <h2>{found.length === 0 ? "No bookings are in this time" : `${plural(found.length, "booking")} ${found.length === 1 ? "is" : "are"} in this time`}</h2>
              {found.length > 0 && <p>{found.length === 1 ? "It stays booked. Cancel it if you cannot take it." : "They stay booked. Cancel them if you cannot take them."}</p>}
              {found.slice(0, 8).map((visit) => <div key={visit.id} className="box stack tight"><div><strong>{visit.pet_name}, {serviceText(visit)}</strong><br />{whenText(visit.starts_at)}</div><div><Link className="btn alt" to={`/visit/${visit.id}`}>Open the booking</Link></div></div>)}
              {found.length > 8 && <p>And {found.length - 8} more. You can find them on the calendar.</p>}
            </>
          )}
          <p className="muted">To remove blocked time later, press it on the calendar.</p>
        </section>
      </div>
    </StaffPage>
  );
}
