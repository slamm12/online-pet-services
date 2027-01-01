import { useState } from "react";
import { Link, useFetcher } from "react-router";
import type { action, loader } from "../routes/visit";
import { useCan } from "./staff";
import { dayText, LIVE, onlinePrice, peso, serviceText, sizeText, STATUS, timeText, whenText } from "./format";

type Data = Awaited<ReturnType<typeof loader>>;

/** Only this shop can open these. They come from routes/visit.photo.ts, not from a public address. */
export const PetPhoto = ({ visit, name }: { visit: string; name: string }) => <a href={`/visit/${visit}/photo`} target="_blank" rel="noopener"><img className="pic" src={`/visit/${visit}/photo`} alt={name} /></a>;
export const CardLink = ({ visit }: { visit: string }) => <a href={`/visit/${visit}/card`} target="_blank" rel="noopener">See the vaccine card</a>;

/** One booking, in boxes on its own page and as plain text in the window over the calendar. */
export function VisitInfo({ visit, boxes }: Data & { boxes?: boolean }) {
  const booking = visit.bookings;
  const can = useCan();
  const live = LIVE.includes(visit.status);
  const pet = [visit.pet_kind, visit.pet_breed, visit.pet_gender === "Not sure" ? "gender not sure" : visit.pet_gender, visit.pet_age].filter(Boolean).join(", ");
  const about = (
    <p>
      <strong>{dayText(visit.starts_at)}, {timeText(visit.starts_at)} to {timeText(visit.ends_at)}</strong><br />
      {serviceText(visit)}<br />
      {live && visit.busy_until !== visit.ends_at && <>Clean-up until {timeText(visit.busy_until)}<br /></>}
      Reference number {booking.reference}<br />
      {booking.paid_at ? `Paid online ${peso(onlinePrice(visit))}${booking.promo_code && `, promo ${booking.promo_code}`}` : visit.status === "no_show" || visit.status === "ended" ? "Not paid" : "Will pay at the shop"}<br />
      {visit.shop_paid && <>Paid at the shop: {peso(visit.shop_due)} {visit.shop_paid === "qr" ? "by QR Ph" : "in cash"}<br /></>}
      Booked {{ online: "online", phone: "by phone", "walk-in": "as a walk-in" }[booking.source]}
      {visit.ask_starts_at && <><br /><strong>Asked for {whenText(visit.ask_starts_at)}.</strong>{can("manage") && <> <Link to={`/requests/${visit.branch_id}`}>Answer</Link></>}</>}
      {visit.status !== "booked" && <><br /><strong>{STATUS[visit.status]}</strong></>}
    </p>
  );
  const who = (
    <p>
      {booking.customer_name && <><strong>{booking.customer_name}</strong><br /></>}
      {booking.customer_mobile && <><a href={`tel:${booking.customer_mobile.replace(/[^+\d]/g, "")}`}>{booking.customer_mobile}</a><br /></>}
      {booking.customer_email && <><span style={{ overflowWrap: "anywhere" }}>{booking.customer_email}</span><br /></>}
      {pet && <>{pet}<br /></>}Weight: {sizeText(visit.size, visit.branches)}
      {visit.card && (can("checkin") || can("contact")) && <><br /><CardLink visit={visit.id} /></>}
    </p>
  );
  const answers = (visit.answers as { question: string; answer: string }[]).filter((one) => one.answer);
  const said = answers.length > 0 && <div className="stack tight">{answers.map((one) => <p key={one.question}>{one.question} <strong>{one.answer}</strong></p>)}</div>;
  const pictured = visit.photo ? <div className="row" style={{ flexWrap: "nowrap" }}><PetPhoto visit={visit.id} name={visit.pet_name} />{who}</div> : who;
  if (!boxes) return <>{about}{pictured}{said}</>;
  return <><section className="box">{about}</section><section className="box">{pictured}</section>{said && <section className="box">{said}</section>}</>;
}

/** Check-in, no-show, rescheduling and cancelling. Cancelling asks first, because it cannot be undone. */
export function VisitActions({ visit, started }: Data) {
  const fetcher = useFetcher<typeof action>();
  const can = useCan();
  const [asking, setAsking] = useState<"cancel" | "no_show" | null>(null);
  const busy = fetcher.state !== "idle";
  const send = (status: string) => fetcher.submit({ status, sure: "1" }, { method: "post", action: `/visit/${visit.id}` });
  const button = (status: string, words: string, look = "alt") => <button type="button" className={look} disabled={busy} onClick={() => send(status)}>{words}</button>;
  return (
    <>
      {fetcher.data?.error && <p className="err" role="alert">{fetcher.data.error}</p>}
      {visit.status === "booked" && asking === "no_show" ? (
        <div className="soft stack tight">
          <strong>Mark {visit.pet_name} as a no-show?</strong>
          <p>This means {visit.pet_name} did not arrive.{visit.bookings.paid_at && " The customer does not get a refund."} You can undo this later.</p>
          <p>Was it an emergency, such as a typhoon? Cancel the booking instead, so the customer can choose a free new time{visit.bookings.paid_at && " or a refund"}.</p>
          <div className="row">{button("no_show", "Yes, mark as no-show", "")}<button type="button" className="alt" onClick={() => setAsking(null)}>Go back</button></div>
        </div>
      ) : visit.status === "booked" && asking ? (
        <div className="soft stack tight">
          <strong>Cancel this booking?</strong>
          <p>The time opens for other customers. {visit.bookings.source === "online" ? "The customer gets an email. They can choose a new time or a full refund, so please call them." : "The customer gets an email if they gave one."}</p>
          <div className="row">{button("cancel", "Yes, cancel it", "")}<button type="button" className="alt" onClick={() => setAsking(null)}>Keep the booking</button></div>
        </div>
      ) : (
        <div className="row">
          {can("checkin") && ["booked", "started", "ready", "declined"].includes(visit.status) && <Link className="btn" to={`/visit/${visit.id}/check-in`}>{visit.status === "booked" ? "Check in" : "Open check-in"}</Link>}
          {can("checkin") && visit.status === "booked" && started && <button type="button" className="alt" onClick={() => setAsking("no_show")}>Mark as no-show</button>}
          {can("manage") && ["booked", "cancelled", "late"].includes(visit.status) && <Link className="btn alt" to={`/visit/${visit.id}/move`}>{visit.status === "booked" ? "Reschedule" : "Pick a new time"}</Link>}
          {can("manage") && visit.status === "booked" && <button type="button" className="alt" onClick={() => setAsking("cancel")}>Cancel booking</button>}
          {can("checkin") && visit.status === "done" && button("ready", "Not picked up yet")}
          {can("checkin") && visit.status === "no_show" && button("booked", "Undo no-show")}
        </div>
      )}
    </>
  );
}
