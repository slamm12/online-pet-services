import { waitUntil } from "cloudflare:workers";
import { useState } from "react";
import { Link, redirect, useNavigate, useNavigation, useSubmit } from "react-router";
import type { Route } from "./+types/booking.move";
import { dayKey, plural, serviceText, whenText } from "../lib/format";
import { withoutOwn } from "../lib/calendar";
import { DayTimes, MonthTimes } from "../lib/pick-time";
import { useWide } from "../lib/screen";
import { Pop, Split } from "../lib/ui";
import { explain, isId, must, serverDb, SLOW_DOWN, text, tooMany } from "../server/db";
import { sendWaiting } from "../server/emails";
import { findBranch, goneTimes } from "../server/shop";

async function findVisit(token: string, id: string) {
  const visit = isId(id) ? must(await serverDb().from("visits").select("*, bookings!inner(id, token, branches(slug))").eq("id", id).eq("bookings.token", token).limit(1))[0] : null;
  if (!visit) throw new Response("Not found", { status: 404 });
  return visit;
}

export async function loader({ params }: Route.LoaderArgs) {
  const { bookings: booking, ...visit } = await findVisit(params.token, params.visit);
  const link = `/booking/${params.token}`;
  if (!["booked", "cancelled", "late"].includes(visit.status) || visit.refund_asked_at || visit.refunded_at) throw redirect(link);
  const { branch, special, title } = await findBranch(booking.branches.slug);
  const found = visit.ask_starts_at ? null : await serverDb().rpc("customer_move_times", { p_token: params.token, p_visit: visit.id }).limit(5000);
  const tooLate = found?.error?.message === "too_late";
  const days = found && !tooLate ? (Object.entries(Object.groupBy(must(found), (time) => dayKey(time))) as [string, string[]][]) : [];
  const minutes = (Date.parse(visit.ends_at) - Date.parse(visit.starts_at)) / 6e4;
  const taken = found && !tooLate ? withoutOwn(await goneTimes({ ...branch, special }, days, minutes, { days: branch.ahead_days, wait: branch.lead_hours * 60 }), visit) : [];
  return { visit, link, title, tooLate, days, taken, branch };
}

export async function action({ params, request }: Route.ActionArgs) {
  if (await tooMany(request, "move")) return { error: SLOW_DOWN };
  const start = text(await request.formData(), "start");
  if (Number.isNaN(Date.parse(start))) return { error: "Please choose a time." };
  const visit = await findVisit(params.token, params.visit);
  const moved = await serverDb().rpc("customer_move", { p_token: params.token, p_visit: visit.id, p_start: start });
  if (moved.error) return { error: moved.error.message === "time_taken" ? visit.status === "booked" ? "That time was just taken. Your time now is still yours. Please choose another one." : "That time was just taken. Please choose another one." : explain(moved.error) };
  waitUntil(sendWaiting(visit.booking_id));
  return moved.data === "asked" ? null : redirect(`/booking/${params.token}?moved=1`);
}

export default function Move({ loaderData, actionData }: Route.ComponentProps) {
  const { visit, link, title, tooLate, days, taken, branch } = loaderData;
  const wide = useWide();
  const submit = useSubmit();
  const go = useNavigate();
  const busy = useNavigation().state !== "idle";
  const [picked, setPicked] = useState<string | null>(null);
  // A time that someone else took is no longer in the list.
  const start = days.some(([, times]) => times.includes(picked ?? "")) ? picked : null;
  const home = `/book?shop=${branch.slug}`;
  const booked = visit.status === "booked";
  const now = <div className="soft"><strong>{booked ? "Your booking now" : visit.status === "late" ? "The time you paid for" : "Cancelled booking"}</strong><br />{serviceText(visit)}, {visit.pet_name}<br />{whenText(visit.starts_at)}</div>;
  const back = <div className="go"><Link className="btn" to={link}>Back to booking</Link></div>;

  if (visit.ask_starts_at)
    return (
      <Pop title="We asked the shop" shop={title} close={home} message>
        <p>We will email you their answer.</p><p>Until then, your time now is still yours.</p>
        {now}<div className="box"><strong>Time you asked for</strong><br />{whenText(visit.ask_starts_at)}</div>{back}
      </Pop>
    );
  if (tooLate)
    return (
      <Pop title="It is too late to reschedule online" shop={title} close={home} message>
        {now}<p>You can reschedule up to {plural(branch.cutoff_hours, "hour")} before. Please call the shop:</p><p className="big">{branch.phone}</p>{back}
      </Pop>
    );
  const approve = booked && branch.moves === "approve";
  const pick = { branch, days, taken, start, choose: setPicked, wanted: visit.starts_at, minutes: (Date.parse(visit.ends_at) - Date.parse(visit.starts_at)) / 6e4 };
  const rule = booked && <p className="muted">You can reschedule up to {plural(branch.cutoff_hours, "hour")} before.{approve && " The shop answers by email. Your time now stays yours until then."}</p>;
  const error = actionData?.error && <p className="err" role="alert">{actionData.error}</p>;
  const send = <button type="button" disabled={!start || busy} onClick={() => submit({ start: start! }, { method: "post" })}>{approve ? "Ask for this time" : booked ? "Reschedule" : "Book this time"}</button>;
  return (
    <Pop title={booked ? "Reschedule" : "Pick a new time"} shop={title} close={home} back={() => go(link)}>
      {wide ? (
        <Split side={<>{now}<div><strong>New time</strong><br />{start ? whenText(start) : <span className="muted">Not chosen yet</span>}</div>{error}{send}<Link className="btn alt" to={link}>Back</Link></>}>
          <DayTimes {...pick} />{rule}
        </Split>
      ) : <>{now}<MonthTimes {...pick} />{rule}{error}<div className="go">{send}</div></>}
    </Pop>
  );
}
