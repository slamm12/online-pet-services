import { waitUntil } from "cloudflare:workers";
import { Form, Link, redirect } from "react-router";
import type { Route } from "./+types/visit";
import { dayKey, peso, serviceText, sizeText, STATUS, timeText, whenText } from "../lib/format";
import { explain, isId, text } from "../server/db";
import { sendWaiting } from "../server/emails";
import { signedIn, type SessionDb } from "../server/session";

async function findVisit(db: SessionDb, id: string) {
  const { data, error } = isId(id)
    ? await db.from("visits").select("*, branches(kg_small, kg_big, kg_max), bookings(id, reference, source, customer_name, customer_email, customer_mobile, amount, paid_at)").eq("id", id).maybeSingle()
    : { data: null, error: null };
  if (error) throw new Error(error.message);
  if (!data) throw new Response("Not found", { status: 404 });
  return data;
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const visit = await findVisit(context.get(signedIn).db, params.id);
  return { visit, started: Date.parse(visit.starts_at) <= Date.now() };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const form = await request.formData();
  const visit = await findVisit(db, params.id);
  if (form.get("status") === "cancel") {
    if (!form.get("sure")) return { error: "Tick the box first if you want to cancel this booking." };
    const { error } = await db.rpc("cancel_visit", { p_visit: visit.id });
    if (error) return { error: explain(error) };
    waitUntil(sendWaiting(visit.booking_id));
  } else {
    const { error } = await db.rpc("set_visit_status", { p_visit: visit.id, p_status: text(form, "status") });
    if (error) return { error: explain(error) };
  }
  return redirect(`/visit/${visit.id}`);
}

export default function VisitPage({ loaderData, actionData }: Route.ComponentProps) {
  const { visit, started } = loaderData;
  const booking = visit.bookings;
  const rows: [string, React.ReactNode][] = [
    ["Time", `${whenText(visit.starts_at)} to ${timeText(visit.ends_at)}`],
    ["Service", serviceText(visit)],
    ["Status", STATUS[visit.status]],
    ["Customer", booking.customer_name],
    ["Mobile number", booking.customer_mobile],
    ["Email", booking.customer_email],
    ["Booked by", { online: "Online", phone: "Phone", "walk-in": "Walk-in" }[booking.source]],
    ["Payment", booking.paid_at ? `Paid ${peso(booking.amount)} online` : "Pays at the shop"],
    ["Pet", [visit.pet_kind, visit.pet_breed, visit.pet_gender, visit.pet_age].filter(Boolean).join(", ")],
    ["Weight", sizeText(visit.size, visit.branches)],
    ...(visit.answers as { question: string; answer: string }[]).map((answer): [string, string] => [answer.question, answer.answer]),
  ];
  return (
    <>
      <p><Link to={`/calendar/${visit.branch_id}?day=${dayKey(visit.starts_at)}`}>Back to the calendar</Link></p>
      <h1>{visit.pet_name}, {booking.reference}</h1>
      <table><tbody>{rows.filter(([, value]) => value).map(([name, value]) => <tr key={name}><th scope="row">{name}</th><td>{value}</td></tr>)}</tbody></table>
      {actionData?.error && <p role="alert">{actionData.error}</p>}
      <Form method="post">
        {visit.status === "booked" && started && <p><button name="status" value="done">Mark as done</button> <button name="status" value="no_show">Mark as no-show</button></p>}
        {["done", "no_show"].includes(visit.status) && <p><button name="status" value="booked">Undo</button></p>}
        {visit.status === "booked" && (
          <fieldset>
            <legend>Cancel this booking</legend>
            <p>{booking.source === "online" ? "The customer gets an email. They can choose a new time or a full refund, so please call them." : "The customer gets an email if they gave one."}</p>
            <label><input type="checkbox" name="sure" /> Yes, cancel it</label>
            <button name="status" value="cancel">Cancel booking</button>
          </fieldset>
        )}
      </Form>
    </>
  );
}
