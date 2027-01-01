import { Form, Link, redirect } from "react-router";
import type { Route } from "./+types/calendar.block";
import { atManila, dayKey, isDay, serviceText, whenText } from "../lib/format";
import { myBranch, visitsBetween } from "../server/branch";
import { must, text } from "../server/db";
import { signedIn } from "../server/session";

export async function loader({ context, params }: Route.LoaderArgs) {
  const branch = await myBranch(context.get(signedIn).db, params.branch);
  return { id: branch.id, title: branch.title, today: dayKey() };
}

const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const form = await request.formData();
  const [startDay, startTime, endDay, endTime, repeats] = ["startDay", "startTime", "endDay", "endTime", "repeats"].map((name) => text(form, name));
  const stop = (error: string) => ({ error, visits: [] });
  if (!isDay(startDay) || !isDay(endDay) || !isTime(startTime) || !isTime(endTime) || !["none", "daily", "weekly"].includes(repeats)) return stop("Please fill in the dates and times.");
  const [start, end] = [atManila(startDay, startTime), atManila(endDay, endTime)];
  if (Date.parse(end) <= Date.parse(start)) return stop("The end must be after the start.");
  if (repeats !== "none" && startDay !== endDay) return stop("To repeat, the start and end date must be the same.");
  const branch = await myBranch(db, params.branch);
  if (!form.get("sure")) {
    const visits = must(await visitsBetween(db, branch.id, start, end).eq("status", "booked")).filter((visit) => Date.parse(visit.ends_at) > Date.parse(start));
    if (visits.length) return { error: "There are bookings in this time. They stay booked. Tick the box below to block it anyway.", visits };
  }
  const saved = await db.from("blocks").insert({ branch_id: branch.id, starts_at: start, ends_at: end, repeats, reason: text(form, "reason").slice(0, 200) });
  if (saved.error) throw new Error(saved.error.message);
  return redirect(`/calendar/${branch.id}?day=${startDay}`);
}

export default function BlockTime({ loaderData, actionData }: Route.ComponentProps) {
  const { id, title, today } = loaderData;
  return (
    <>
      <p><Link to={`/calendar/${id}`}>Back to the calendar</Link></p>
      <h1>Block time</h1>
      <p>Customers cannot book {title} in this time.</p>
      <Form method="post">
        <label>Start date<input type="date" name="startDay" required defaultValue={today} /></label>
        <label>Start time<input type="time" name="startTime" required defaultValue="09:00" /></label>
        <label>End date<input type="date" name="endDay" required defaultValue={today} /></label>
        <label>End time<input type="time" name="endTime" required defaultValue="17:00" /></label>
        <label>Repeat<select name="repeats"><option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option></select></label>
        <label>Reason, only your shop sees this<input name="reason" maxLength={200} /></label>
        {actionData?.error && <p role="alert">{actionData.error}</p>}
        {!!actionData?.visits.length && (
          <>
            <ul>{actionData.visits.map((visit) => <li key={visit.id}>{whenText(visit.starts_at)}: {visit.pet_name}, {serviceText(visit)}</li>)}</ul>
            <label><input type="checkbox" name="sure" /> Block this time anyway</label>
          </>
        )}
        <button>Save</button>
      </Form>
    </>
  );
}
