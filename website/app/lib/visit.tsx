import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useFetcher, useLocation, useNavigate, useSearchParams } from "react-router";
import type { action, loader } from "../routes/visit";
import { useCan, useStaff } from "./staff";
import { Pick } from "./settings-forms";
import { dayKey, dayText, LIVE, onlinePrice, peso, serviceText, sizeText, STATUS, timeText, whenText, type Extra } from "./format";
import { CloseIcon, Modal } from "./ui";

type Data = Awaited<ReturnType<typeof loader>>;

/** Only this shop can open these. They come from routes/visit.photo.ts, not from a public address. */
export const PetPhoto = ({ visit, name }: { visit: string; name: string }) => <a href={`/visit/${visit}/photo`} target="_blank" rel="noopener"><img className="pic" src={`/visit/${visit}/photo`} alt={name} /></a>;
export const CardLink = ({ visit }: { visit: string }) => <a href={`/visit/${visit}/card`} target="_blank" rel="noopener">See the vaccine card</a>;

/** Opens a booking's details over the page someone is on. The address remembers it, so Back closes the window and the list keeps its filters and place. */
export function useVisitWindow(calendar = true) {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const go = useNavigate();
  const asked = params.get("open");
  const id = asked && /^[\da-f-]{36}$/i.test(asked) ? asked : null;
  const closing = useRef(false);
  useEffect(() => { closing.current = false; }, [id]);
  const at = (open: string | null) => { const next = new URLSearchParams(params); if (open) next.set("open", open); else next.delete("open"); return `?${next}`; };
  const show = (visit: string) => void go(at(visit), { state: { shown: true }, preventScrollReset: true });
  const close = () => {
    if (!id || closing.current) return;
    closing.current = true;
    if (state?.shown) void go(-1); else void go(at(null), { replace: true, preventScrollReset: true });
  };
  return {
    show,
    /** For a link to a booking. In a new tab it opens as a page of its own. */
    link: (visit: string) => ({ to: `/visit/${visit}`, "aria-haspopup": "dialog" as const, onClick: (event: React.MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      show(visit);
    } }),
    visitWindow: <Modal open={!!id} onClose={close} className="visitw" label="Booking">{id && <VisitWindow key={id} id={id} calendar={calendar} close={close} />}</Modal>,
  };
}

function VisitWindow({ id, calendar, close }: { id: string; calendar: boolean; close: () => void }) {
  const fetcher = useFetcher<typeof loader>();
  const { load } = fetcher;
  useEffect(() => { load(`/visit/${id}`); }, [id, load]);
  return (
    <>
      <button type="button" className="alt pbtn shutw" aria-label="Close" onClick={close}>{CloseIcon}</button>
      {fetcher.data ? <VisitDetails {...fetcher.data} heading calendar={calendar} /> : <p role="status">Opening the booking…</p>}
    </>
  );
}

const Row = ({ name, children }: { name: string; children: ReactNode }) => (children ? <><dt>{name}</dt><dd>{children}</dd></> : null);
/** One level below the pet's name, which is the page's title or the window's. */
const Level = createContext<"h2" | "h3">("h2");
function Part({ title, className = "vpart", children }: { title: string; className?: string; children: ReactNode }) {
  const Title = useContext(Level);
  return <section className={className}><Title className="vh">{title}</Title>{children}</section>;
}

/** One booking: what it is and what to do next, then the customer, the pet, the payment and the rest. */
export function VisitDetails({ visit, started, heading, calendar }: Data & { heading?: boolean; calendar?: boolean }) {
  const booking = visit.bookings;
  const can = useCan();
  const { sizes } = useStaff();
  const live = LIVE.includes(visit.status);
  const began = ["started", "ready", "done"].includes(visit.status);
  const answers = (visit.answers as { question: string; answer: string }[]).filter((one) => one.answer);
  const extras = visit.extras as Extra[];
  const online = peso(onlinePrice(visit));
  const contact = booking.customer_name || booking.customer_mobile || booking.customer_email;
  const actions = useActions({ visit, started });
  return (
    <Level value={heading ? "h3" : "h2"}><div className="stack visit">
      <div className="vtop">
        {visit.photo && <PetPhoto visit={visit.id} name={visit.pet_name} />}
        <div>{heading && <h2>{visit.pet_name || "Pet with no name yet"}</h2>}<strong>{serviceText(visit)}</strong><br />{dayText(visit.starts_at)}, {timeText(visit.starts_at)} to {timeText(visit.ends_at)}</div>
        <strong className={`vstat ${live && visit.status !== "no_show" ? "" : "vout"}`}><span className="sr">Status: </span>{STATUS[visit.status]}</strong>
      </div>
      {visit.ask_starts_at && <p className="soft"><strong>The customer asked for {whenText(visit.ask_starts_at)}.</strong>{can("manage") && <> <Link to={`/requests/${visit.branch_id}`}>Answer</Link></>}</p>}
      {visit.refund_asked_at && !visit.refunded_at && <p className="soft"><strong>The customer asked for a refund</strong> on {dayText(visit.refund_asked_at)}.</p>}
      {actions.main}
      <div className="vparts">
        {contact && <Part title="Customer"><dl className="kv">
          <Row name="Name">{booking.customer_name}</Row>
          <Row name="Mobile">{booking.customer_mobile && <a href={`tel:${booking.customer_mobile.replace(/[^+\d]/g, "")}`}>{booking.customer_mobile}</a>}</Row>
          <Row name="Email">{booking.customer_email && <a href={`mailto:${booking.customer_email}`}>{booking.customer_email}</a>}</Row>
        </dl></Part>}
        <Part title="Pet"><dl className="kv">
          <Row name="Type">{[visit.pet_kind, visit.pet_breed].filter(Boolean).join(", ")}</Row>
          <Row name="Gender">{visit.pet_gender}</Row>
          <Row name="Age">{visit.pet_age}</Row>
          <Row name="Weight">{(sizes || visit.size !== "small") && sizeText(visit.size, visit.branches)}</Row>
          <Row name="Vaccines">{visit.card && (can("checkin") || can("contact")) && <CardLink visit={visit.id} />}</Row>
          <Row name="Past visits">{visit.pet_id ? <Link to={`/pets/${visit.pet_id}?visit=${visit.id}`}>See pet history</Link> : live && can("checkin") && <Link to={`/visit/${visit.id}/same-pet`}>This may be a pet that came before</Link>}</Row>
        </dl></Part>
        {answers.length > 0 && <Part title="Notes from the customer" className="soft vnotes"><dl>{answers.map((one) => <div key={one.question}><dt>{one.question}</dt><dd>{one.answer}</dd></div>)}</dl></Part>}
        {visit.note && <Part title="Notes for staff" className="soft vnotes"><p>{visit.note}</p></Part>}
        <Part title="Payment"><dl className="kv money">
          <Row name={visit.service_name}>{peso(visit.base_price)}</Row>
          {extras.map((extra) => <Row key={extra.name} name={extra.name}>{peso(extra.price)}</Row>)}
          <Row name={booking.promo_code ? `Promo ${booking.promo_code}` : "Promo"}>{visit.discount > 0 && `-${peso(visit.discount)}`}</Row>
          {began && <><Row name="Size charge">{visit.size_charge > 0 && peso(visit.size_charge)}</Row><Row name="Knots charge">{visit.knots_charge > 0 && peso(visit.knots_charge)}</Row></>}
          <div className="sum">
            {booking.paid_at && <Row name="Paid online">{online}</Row>}
            {visit.shop_paid ? <Row name={visit.shop_paid === "qr" ? "Paid by QR Ph" : "Paid in cash"}>{peso(visit.shop_due)}</Row>
              : began ? visit.shop_due > 0 && <Row name="To pay at the shop">{peso(visit.shop_due)}</Row>
              : !booking.paid_at && <Row name={["booked", "declined"].includes(visit.status) ? "To pay at the shop" : "Not paid"}>{online}</Row>}
          </div>
        </dl></Part>
        <Part title="Booking"><dl className="kv">
          <Row name="Reference">{booking.reference}</Row>
          <Row name="Booked">{whenText(booking.created_at)}, {{ online: "online", phone: "by phone", "walk-in": "as a walk-in" }[booking.source]}</Row>
          <Row name="Clean-up">{live && visit.busy_until !== visit.ends_at && `Until ${timeText(visit.busy_until)}`}</Row>
          <Row name="Reason">{visit.cancel_reason}</Row>
          <Row name="Refund">{visit.refunded_at && `Sent on ${dayText(visit.refunded_at)}`}</Row>
          <Row name="Calendar">{calendar && live && <Link to={`/calendar/${visit.branch_id}?view=day&day=${dayKey(visit.starts_at)}`}>See on calendar</Link>}</Row>
        </dl></Part>
      </div>
      {actions.more}
    </div></Level>
  );
}

const WHY: [string, string][] = [["The shop cannot take it", "We cannot take it"], ["Emergency, such as a typhoon", "Emergency, such as a typhoon"]];

/** A question inside the window. The keyboard and the screen go to it. */
function Ask({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); box.current?.scrollIntoView({ block: "nearest" }); }, []);
  return <div ref={box} tabIndex={-1} className="soft stack tight">{children}</div>;
}

/** The next step stands on top. Rescheduling, no-show and cancelling are apart, at the end. Cancelling asks first, because it cannot be undone. */
function useActions({ visit, started }: Data) {
  const fetcher = useFetcher<typeof action>();
  const can = useCan();
  const [asking, setAsking] = useState<"cancel" | "no_show" | "refund" | null>(null);
  const [why, setWhy] = useState(WHY[0][0]);
  const [words, setWords] = useState("");
  const online = !!visit.bookings.paid_at;
  const busy = fetcher.state !== "idle";
  const send = (status: string) => fetcher.submit({ status, sure: "1", ...(status === "cancel" && { reason: words.trim() || why }) }, { method: "post", action: `/visit/${visit.id}` });
  const button = (status: string, words: string, look = "alt") => <button type="button" className={look} disabled={busy} onClick={() => send(status)}>{words}</button>;
  const arrives = can("checkin") && ["booked", "started", "ready", "declined"].includes(visit.status);
  const main = arrives && <div className="row vmain"><Link className="btn" to={`/visit/${visit.id}/check-in`}>{visit.status === "booked" ? "Check in" : "Open check-in"}</Link></div>;
  const more = (
    <>
      {fetcher.data?.error && <p className="err" role="alert">{fetcher.data.error}</p>}
      {visit.status === "booked" && asking === "no_show" ? (
        <Ask key={asking}>
          <strong>Mark {visit.pet_name} as a no-show?</strong>
          <p>This means {visit.pet_name} did not arrive.{visit.bookings.paid_at && " The customer does not get a refund."} You can undo this later.</p>
          <p>Was it an emergency, such as a typhoon? <button type="button" className="link" onClick={() => { setWhy(WHY[1][0]); setAsking("cancel"); }}>Cancel the booking</button> instead, so the customer can choose a free new time{visit.bookings.paid_at && " or a refund"}.</p>
          <div className="row">{button("no_show", "Yes, mark as no-show", "")}<button type="button" className="alt" onClick={() => setAsking(null)}>Go back</button></div>
        </Ask>
      ) : asking === "refund" && !visit.refunded_at ? (
        <Ask key={asking}>
          <strong>Did you send {peso(onlinePrice(visit))} back?</strong>
          <p>Send the money yourself first. This only saves that you sent it, and tells the customer by email.</p>
          <div className="row">{button("refunded", "Yes, refund sent", "")}<button type="button" className="alt" onClick={() => setAsking(null)}>Not yet</button></div>
        </Ask>
      ) : visit.status === "booked" && asking === "cancel" ? (
        <Ask key={asking}>
          <strong>Cancel this booking?</strong>
          <Pick label="Why are you cancelling?" name="why" options={WHY} value={why} change={setWhy} />
          <label className="f">Tell the customer why (optional)<input value={words} maxLength={200} onChange={(event) => setWords(event.target.value)} /></label>
          <p>{visit.bookings.has_email ? `We will email the customer. ${online ? "They choose a free new time or a full refund." : "They can pick a new time."}` : "No email on this booking, so please call the customer."}</p>
          <div className="row">{button("cancel", "Cancel booking", "")}<button type="button" className="alt" onClick={() => setAsking(null)}>Keep booking</button></div>
        </Ask>
      ) : (
        <div className="row vmore">
          {can("checkin") && visit.status === "booked" && started && <button type="button" className="alt" onClick={() => setAsking("no_show")}>Mark as no-show</button>}
          {can("manage") && ["booked", "cancelled", "late"].includes(visit.status) && !visit.refunded_at && <Link className="btn alt" to={`/visit/${visit.id}/move`}>{visit.status === "booked" ? "Reschedule" : "Pick a new time"}</Link>}
          {can("manage") && visit.status === "booked" && <button type="button" className="alt" onClick={() => setAsking("cancel")}>Cancel booking</button>}
          {can("manage") && online && ["cancelled", "late", "ended"].includes(visit.status) && !visit.refunded_at && <button type="button" className={visit.refund_asked_at ? "" : "alt"} onClick={() => setAsking("refund")}>Refund sent</button>}
          {can("checkin") && visit.status === "done" && button("ready", "Not picked up yet")}
          {can("checkin") && visit.status === "no_show" && button("booked", "Undo no-show")}
        </div>
      )}
    </>
  );
  return { main, more };
}
