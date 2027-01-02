import { waitUntil } from "cloudflare:workers";
import { useState } from "react";
import { redirect, useNavigation, useSubmit } from "react-router";
import type { Route } from "./+types/visit.move";
import { withoutOwn, type Days } from "../lib/calendar";
import { addDays, dayKey, serviceText, whenText, type Hours } from "../lib/format";
import { MonthTimes } from "../lib/pick-time";
import { StaffPage } from "../lib/staff";
import { myShop, withContacts } from "../server/branch";
import { explain, isId, must, text } from "../server/db";
import { sendWaiting } from "../server/emails";
import { goneTimes } from "../server/shop";
import { signedIn, type SessionDb } from "../server/session";

/** How far ahead the shop can choose. Customers follow the shop's own limit. */
const AHEAD = 90;

async function findVisit(db: SessionDb, id: string) {
  const visit = isId(id) ? must(await db.from("visits").select("*, bookings(id)").eq("id", id).limit(1))[0] : null;
  if (!visit) throw new Response("Not found", { status: 404 });
  return (await withContacts(db, [visit]))[0];
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "manage");
  const visit = await findVisit(db, params.id);
  if (!["booked", "cancelled", "late"].includes(visit.status)) throw redirect(`/visit/${visit.id}`);
  const today = dayKey();
  const times = must(await db.rpc("staff_move_times", { p_visit: visit.id, p_from: today, p_to: addDays(today, AHEAD) }).limit(5000));
  const days = Object.entries(Object.groupBy(times, (time) => dayKey(time))) as Days;
  const { special_days: special, ...branch } = must(await db.from("branches").select("id, hours, special_days(*)").eq("id", visit.branch_id).single());
  const minutes = (Date.parse(visit.ends_at) - Date.parse(visit.starts_at)) / 6e4;
  return { visit, days, taken: withoutOwn(await goneTimes({ id: branch.id, hours: branch.hours as Hours, special }, days, minutes, { days: AHEAD, wait: -30 }), visit) };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const start = text(await request.formData(), "start");
  if (Number.isNaN(Date.parse(start))) return { error: "Please choose a time." };
  const visit = await findVisit(db, params.id);
  const { error } = await db.rpc("staff_move", { p_visit: visit.id, p_start: start });
  if (error) return { error: error.message === "time_taken" ? "That time was just taken. Please choose another one." : explain(error) };
  waitUntil(sendWaiting(visit.booking_id));
  return redirect(`/calendar/${visit.branch_id}?day=${dayKey(start)}`);
}

export default function MoveVisit({ loaderData, actionData }: Route.ComponentProps) {
  const { visit, days, taken } = loaderData;
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  const [picked, setPicked] = useState<string | null>(null);
  const start = days.some(([, times]) => times.includes(picked ?? "")) ? picked : null;
  const booked = visit.status === "booked";
  return (
    <StaffPage branch={visit.branch_id} on="Calendar" title={booked ? "Reschedule this booking" : "Pick a new time"} back={`/visit/${visit.id}`} phone>
      <div className="soft"><strong>{booked ? "Booked now" : visit.status === "late" ? "Paid too late for this time" : "Cancelled booking"}</strong><br />{serviceText(visit)}, {visit.pet_name}<br />{whenText(visit.starts_at)}</div>
      {visit.ask_starts_at && <p>The customer asked for <strong>{whenText(visit.ask_starts_at)}</strong>. Choosing a time here answers the request.</p>}
      <MonthTimes branch={{ ahead_days: AHEAD }} days={days} taken={taken} start={start} choose={setPicked} wanted={visit.ask_starts_at ?? visit.starts_at} minutes={(Date.parse(visit.ends_at) - Date.parse(visit.starts_at)) / 6e4} visit="this visit" />
      <p className="muted">Agree on the new time with the customer first. {visit.bookings.has_email ? "We will email them." : "They gave no email, so we cannot send them the new time."}</p>
      {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
      <div className="go"><button type="button" disabled={!start || busy} onClick={() => submit({ start: start! }, { method: "post" })}>{booked ? "Reschedule" : "Book this time"}</button></div>
    </StaffPage>
  );
}
