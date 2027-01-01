import { useState } from "react";
import { Link, useFetcher } from "react-router";
import type { action, loader } from "../routes/visit";
import { dayText, peso, serviceText, sizeText, STATUS, timeText, whenText } from "./format";

type Data = Awaited<ReturnType<typeof loader>>;

/** One booking, in boxes on its own page and as plain text in the window over the calendar. */
export function VisitInfo({ visit, boxes }: Data & { boxes?: boolean }) {
  const booking = visit.bookings;
  const live = ["booked", "done", "no_show"].includes(visit.status);
  const pet = [visit.pet_kind, visit.pet_breed, visit.pet_gender === "Not sure" ? "gender not sure" : visit.pet_gender, visit.pet_age].filter(Boolean).join(", ");
  const about = (
    <p>
      <strong>{dayText(visit.starts_at)}, {timeText(visit.starts_at)} to {timeText(visit.ends_at)}</strong><br />
      {serviceText(visit)}<br />
      {live && visit.busy_until !== visit.ends_at && <>Clean-up until {timeText(visit.busy_until)}<br /></>}
      Reference number {booking.reference}<br />
      {booking.paid_at ? `Paid online ${peso(booking.amount)}` : "Will pay at the shop"}<br />
      Booked {{ online: "online", phone: "by phone", "walk-in": "as a walk-in" }[booking.source]}
      {visit.ask_starts_at && <><br /><strong>Asked for {whenText(visit.ask_starts_at)}.</strong> <Link to={`/requests/${visit.branch_id}`}>Answer</Link></>}
      {visit.status !== "booked" && <><br /><strong>{STATUS[visit.status]}</strong></>}
    </p>
  );
  const who = (
    <p>
      <strong>{booking.customer_name}</strong>
      {booking.customer_mobile && <><br /><a href={`tel:${booking.customer_mobile.replace(/[^+\d]/g, "")}`}>{booking.customer_mobile}</a></>}
      {booking.customer_email && <><br /><span style={{ overflowWrap: "anywhere" }}>{booking.customer_email}</span></>}
      {pet && <><br />{pet}</>}<br />Weight: {sizeText(visit.size, visit.branches)}
    </p>
  );
  const answers = (visit.answers as { question: string; answer: string }[]).filter((one) => one.answer);
  const said = answers.length > 0 && <div className="stack tight">{answers.map((one) => <p key={one.question}>{one.question} <strong>{one.answer}</strong></p>)}</div>;
  if (!boxes) return <>{about}{who}{said}</>;
  return <><section className="box">{about}</section><section className="box">{who}</section>{said && <section className="box">{said}</section>}</>;
}

/** Done, no-show and cancel. Cancelling asks first, because it cannot be undone. */
export function VisitActions({ visit, started }: Data) {
  const fetcher = useFetcher<typeof action>();
  const [asking, setAsking] = useState(false);
  const busy = fetcher.state !== "idle";
  const send = (status: string) => fetcher.submit({ status, sure: "1" }, { method: "post", action: `/visit/${visit.id}` });
  const button = (status: string, words: string, look = "alt") => <button type="button" className={look} disabled={busy} onClick={() => send(status)}>{words}</button>;
  return (
    <>
      {fetcher.data?.error && <p className="err" role="alert">{fetcher.data.error}</p>}
      {visit.status === "booked" && asking ? (
        <div className="soft stack tight">
          <strong>Cancel this booking?</strong>
          <p>The time opens for other customers. {visit.bookings.source === "online" ? "The customer gets an email. They can choose a new time or a full refund, so please call them." : "The customer gets an email if they gave one."}</p>
          <div className="row">{button("cancel", "Yes, cancel it", "")}<button type="button" className="alt" onClick={() => setAsking(false)}>Keep the booking</button></div>
        </div>
      ) : (
        <div className="row">
          {visit.status === "booked" && started && <>{button("done", "Mark as done", "")}{button("no_show", "Mark as no-show")}</>}
          {["booked", "cancelled", "late"].includes(visit.status) && <Link className="btn alt" to={`/visit/${visit.id}/move`}>{visit.status === "booked" ? "Reschedule" : "Pick a new time"}</Link>}
          {visit.status === "booked" && <button type="button" className="alt" onClick={() => setAsking(true)}>Cancel booking</button>}
          {visit.status === "done" && button("booked", "Not done yet")}
          {visit.status === "no_show" && button("booked", "Undo no-show")}
        </div>
      )}
    </>
  );
}
