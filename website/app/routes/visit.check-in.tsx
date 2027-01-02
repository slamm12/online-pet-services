import { waitUntil } from "cloudflare:workers";
import { useState } from "react";
import { Form, Link, useNavigation } from "react-router";
import type { Route } from "./+types/visit.check-in";
import { clock, dayKey, dayText, hoursOn, lengthText, LIVE, minuteOf, onlinePrice, peso, plural, serviceText, sizeText, STATUS, timeText, whenText, type Extra, type Hours } from "../lib/format";
import { Pick } from "../lib/settings-forms";
import { StaffPage, useCan, useStaff } from "../lib/staff";
import { Line } from "../lib/ui";
import { CardLink, PetPhoto } from "../lib/visit";
import { matchesFor, myShop, withContacts } from "../server/branch";
import { explain, isId, must, text } from "../server/db";
import { sendWaiting } from "../server/emails";
import { signedIn, type SessionDb } from "../server/session";

const SIZE: [string, string][] = [["small", "Small"], ["big", "Big"], ["xl", "Very big"]];
const KNOTS: [string, string][] = [["none", "None"], ["some", "Some"], ["heavy", "Heavy"]];
const nameOf = (list: [string, string][], key: string | null) => list.find(([one]) => one === key)?.[1] ?? "";

async function findVisit(db: SessionDb, id: string) {
  const visit = isId(id) ? must(await db.from("visits").select("*, bookings(id, reference, paid_at), branches(*, special_days(*))").eq("id", id).limit(1))[0] : null;
  if (!visit) throw new Response("Not found", { status: 404 });
  return (await withContacts(db, [visit]))[0];
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "checkin");
  const visit = await findVisit(db, params.id);
  const [near, before, same] = await Promise.all([
    // The next bookings that day, to warn when this visit gets longer.
    db.from("visits").select("id, pet_name, starts_at, busy_until").eq("branch_id", visit.branch_id).in("status", LIVE).neq("id", visit.id).gt("busy_until", visit.starts_at)
      .lt("starts_at", new Date(Date.parse(visit.starts_at) + 864e5).toISOString()).order("starts_at"),
    db.rpc("earlier_visits", { p_visits: [visit.id] }),
    visit.pet_id ? [] : matchesFor(db, visit.id),
  ]);
  return { visit, near: must(near), before: must(before), maybe: same[0]?.name ?? null, today: dayKey() };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const form = await request.formData();
  const { id, booking_id } = await findVisit(db, params.id);
  const [what, value] = [text(form, "do"), text(form, "value")];
  const { error } = what === "answer" ? await db.rpc("check_in", { p_visit: id, p_size: text(form, "size"), p_knots: text(form, "knots"), p_yes: value === "yes" })
    : what === "no" ? await db.rpc("after_no", { p_visit: id, p_do: value })
    : what === "paid" ? await db.rpc("shop_paid", { p_visit: id, p_how: (value || null) as string })
    : what === "finish" ? await db.rpc("finish_visit", { p_visit: id, p_note: text(form, "note").slice(0, 1000), p_email: value === "email" })
    : await db.rpc("set_visit_status", { p_visit: id, p_status: "done" });
  if (error) return { error: error.message === "bad_choice" ? "Something changed on another screen. Please check this page and try again." : explain(error) };
  waitUntil(sendWaiting(booking_id));
  return { error: null };
}

type Data = Route.ComponentProps["loaderData"];

export default function CheckIn({ loaderData, actionData }: Route.ComponentProps) {
  const { visit, before, maybe, today } = loaderData;
  // A shop that does not ask for the weight has one price for every size.
  const sizes = useStaff().sizes || visit.size !== "small";
  const contact = useCan()("contact");
  const busy = useNavigation().state !== "idle";
  const [size, setSize] = useState(visit.seen_size ?? (visit.size === "unsure" ? "" : visit.size));
  const [knots, setKnots] = useState(visit.seen_knots ?? "none");
  const { bookings: booking, branches: branch, status, pet_name: pet } = visit;
  const open = status === "booked";
  const paid = !!booking.paid_at;
  const base = onlinePrice(visit);
  const charge = {
    size: open ? Math.max(0, (size === "big" ? visit.price_big : size === "xl" ? visit.price_xl : visit.base_price) - visit.base_price) : visit.size_charge,
    knots: open ? (knots === "some" ? visit.knots_some : knots === "heavy" ? visit.knots_heavy : 0) : visit.knots_charge,
  };
  const started = ["started", "ready", "done"].includes(status);
  const due = started ? visit.shop_due : status === "ended" ? 0 : charge.size + charge.knots + (paid ? 0 : base);
  const left = visit.shop_paid ? 0 : due;
  const answers = (visit.answers as { question: string; answer: string }[]);
  const details = [visit.pet_kind, visit.pet_breed, visit.pet_gender === "Not sure" ? "gender not sure" : visit.pet_gender, visit.pet_age].filter(Boolean).join(", ");
  const notes = before.filter((one) => one.note);
  const send = (what: string, value: string, words: string, look = "") => <Form method="post" preventScrollReset><input type="hidden" name="do" value={what} /><button name="value" value={value} className={look} disabled={busy}>{words}</button></Form>;
  const pay = <>{send("paid", "qr", "Paid by QR Ph")}{send("paid", "cash", "Paid in cash", "alt")}</>;
  const paidLine = visit.shop_paid && <div className="row"><p>Paid {peso(visit.shop_due)} at the shop {visit.shop_paid === "qr" ? "by QR Ph" : "in cash"}.</p>{status !== "done" && send("paid", "", "Undo", "link")}</div>;
  const call = booking.customer_mobile ? <a href={`tel:${booking.customer_mobile.replace(/[^+\d]/g, "")}`}>{booking.customer_mobile}</a> : contact ? "no number given" : "ask someone who can see customers' numbers";

  return (
    <StaffPage branch={visit.branch_id} on="Check in" title={`Check in ${pet}, ${booking.reference}`} back={`/check-in/${visit.branch_id}`}>
      {open && dayKey(visit.starts_at) !== today && <p className="soft"><strong>This booking is not for today.</strong> It is for {whenText(visit.starts_at)}. <Link to={`/visit/${visit.id}/move`}>Reschedule it</Link> first if the pet is here now.</p>}
      <div className="cols">
        <section className="box stack"><h2>What the customer told us</h2>
          {visit.photo && <div><PetPhoto visit={visit.id} name={pet} /></div>}
          <p><strong>{serviceText(visit)}</strong><br />{details && <>{details}<br /></>}{booking.customer_name}{booking.customer_mobile && <><br />{call}</>}</p>
          <div>{answers.map((one) => <Line key={one.question} name={one.question}><strong>{one.answer || "None"}</strong></Line>)}
            {visit.card && <Line name="Vaccine card"><CardLink visit={visit.id} /></Line>}
            {sizes && <Line name="Weight"><strong>{sizeText(visit.size, branch)}</strong></Line>}<Line name="Been here before"><strong>{maybe ? "Maybe" : before.length ? plural(before.length, "visit") : "First visit"}</strong></Line></div>
          {notes.length > 0 && <div className="soft"><strong>Notes from earlier visits</strong>{notes.map((one) => <span key={one.earlier}><br />{dayText(one.starts_at)}: {one.note}</span>)}</div>}
          {maybe ? <div className="box stack tight"><strong>This may be a pet that came before.</strong><p>Ask the customer. You can also check in now and choose later.</p><div><Link className="btn" to={`/visit/${visit.id}/same-pet`}>Is this the same {maybe}?</Link></div></div>
            : visit.pet_id && <div><Link className="btn alt" to={`/pets/${visit.pet_id}?visit=${visit.id}`}>See pet history</Link></div>}
        </section>
        <section className="box stack"><h2>Check the pet</h2>
          <Form method="post" id="check" className="stack" preventScrollReset><input type="hidden" name="do" value="answer" />
            <fieldset className="stack" disabled={!open}>{sizes ? <Pick label="Size" name="size" options={SIZE} value={size} change={setSize} /> : <input type="hidden" name="size" value="small" />}<Pick label="Knots" name="knots" options={KNOTS} value={knots} change={setKnots} /></fieldset></Form>
          <div>
            <Line name={paid ? "Already paid online" : `Base price${(visit.extras as Extra[]).length ? " and extras" : ""}${started || status === "ended" ? "" : ", not paid yet"}`}>{peso(base)}</Line>
            {visit.base_only && <Line name="Additional charges">None</Line>}
            {charge.size > 0 && <Line name={`Additional charge, ${nameOf(SIZE, size).toLowerCase()} size`}>{peso(charge.size)}</Line>}
            {charge.knots > 0 && <Line name={`Additional charge, ${nameOf(KNOTS, knots).toLowerCase()} knots`}>{peso(charge.knots)}</Line>}
            <Line name="To pay at the shop" className="total">{peso(left)}</Line>
          </div>
          {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
          {open ? (
            <>{size ? <TimeCheck {...loaderData} size={size} knots={knots} /> : <p className="soft">Choose the size to see the price and the time.</p>}
              <p>Tell the customer the full price before you start. We save their answer and the time.</p>
              <div className="row"><button form="check" name="value" value="yes" disabled={!size || busy}>Customer says yes, start</button><button form="check" name="value" value="no" className="alt" disabled={!size || busy}>Customer says no</button></div></>
          ) : status === "started" ? (
            <><p>{visit.base_only ? <><strong>Grooming at the base price.</strong> The customer said no to the additional charge</> : <strong>Customer said yes</strong>} at {timeText(visit.answered_at!)}.</p>
              {paidLine}{left > 0 && <><p>The customer can pay now or when they pick up {pet}.</p><div className="row">{pay}</div></>}</>
          ) : status === "ready" ? (
            <><p><strong>{pet} is ready to pick up.</strong> {visit.told_at ? `We emailed the customer at ${timeText(visit.told_at)}.` : <>No email was sent. Call the customer: {call}.</>}</p>
              {paidLine}<div className="row">{left > 0 ? pay : send("picked-up", "1", "Picked up")}</div></>
          ) : status === "declined" ? (
            <><p><strong>Customer said no</strong> at {timeText(visit.answered_at!)}. Grooming has not started.</p>
              <p>Groom at the base price if you can. If not, {paid ? "the customer gets their money back" : "the customer pays nothing"}.</p>
              <div className="row">{send("no", "base", "Groom at the base price")}{send("no", "end", paid ? `Cannot do it, return ${peso(base)}` : "Cannot do it, end booking", "alt")}{send("no", "again", "Check again", "link")}</div></>
          ) : <><p><strong>{STATUS[status]}.</strong>{status === "ended" && paid && <> {visit.refunded_at ? `You sent ${peso(base)} back.` : <>Please return {peso(base)} to the customer, then press Refund sent on <Link to={`/visit/${visit.id}`}>the booking</Link>.</>}</>}</p>{paidLine}</>}
        </section>
        {status === "started" && (
          <section className="box stack"><h2>Finish {pet}</h2>
            <Form method="post" className="stack" preventScrollReset><input type="hidden" name="do" value="finish" />
              <label className="f">Note for next time<textarea name="note" maxLength={1000} placeholder="Nervous with dryers" /></label>
              <p>{booking.has_email ? `We will email the customer to pick up ${pet}.` : <>No email? Call the customer: {call}.</>}</p>
              <div className="row">{booking.has_email ? <><button name="value" value="email" disabled={busy}>Finish and email the customer</button><button name="value" value="quiet" className="alt" disabled={busy}>Finish, no email</button></> : <button name="value" value="quiet" disabled={busy}>Pet is ready, save</button>}</div></Form>
          </section>
        )}
      </div>
      <div className="row"><Link className="btn alt" to={`/calendar/${visit.branch_id}?day=${dayKey(visit.starts_at)}`}>Back to calendar</Link><Link className="btn alt" to={`/check-in/${visit.branch_id}`}>Check in another pet</Link></div>
    </StaffPage>
  );
}

/** Size and knots can make the visit longer. Says so before grooming starts. */
function TimeCheck({ visit, near, size, knots }: Data & { size: string; knots: string }) {
  const branch = visit.branches;
  const forSize = (one: string) => (one === "small" ? 0 : one === "xl" ? branch.xl_minutes : branch.big_minutes);
  const forKnots = knots === "some" ? branch.some_minutes : knots === "heavy" ? branch.heavy_minutes : 0;
  const more = forSize(size) - forSize(visit.size) + forKnots;
  const end = new Date(Date.parse(visit.ends_at) + more * 6e4).toISOString();
  const at = <strong>{timeText(end)}</strong>;
  if (more <= 0) return <p className="soft">{visit.pet_name} will be done at about {at}{more < 0 && `, ${lengthText(-more)} earlier than planned`}.</p>;
  const until = Date.parse(end) + branch.clean_minutes * 6e4;
  const others = near.filter((one) => Date.parse(one.starts_at) < until);
  // More pets at one moment than the shop can take, with this one.
  const clash = others.find((one) => others.filter((two) => two.starts_at <= one.starts_at && two.busy_until > one.starts_at).length >= branch.capacity && Date.parse(one.starts_at) >= Date.parse(visit.busy_until));
  const hours = hoursOn(branch.hours as Hours, branch.special_days, dayKey(visit.starts_at));
  const shut = hours && minuteOf(visit.starts_at) + (Date.parse(end) - Date.parse(visit.starts_at)) / 6e4 > hours[1];
  const why = `${lengthText(more)} later because of the ${more === forKnots ? "knots" : forKnots ? "size and knots" : "size"}`;
  if (!clash && !shut) return <p className="soft">{visit.pet_name} will be done at {at}, {why}.</p>;
  return (
    <p className="box">{visit.pet_name} will be done at {at}, {why}{branch.clean_minutes > 0 && `, then ${lengthText(branch.clean_minutes)} of clean-up`}. <strong className="err">{clash && `This runs into ${clash.pet_name} at ${timeText(clash.starts_at)}. `}{shut && `This is after closing time, ${clock(hours[1])}.`}</strong> You can still start, or reschedule the other booking first.</p>
  );
}
