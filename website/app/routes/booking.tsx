import { waitUntil } from "cloudflare:workers";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Form, Link, redirect, useNavigate, useNavigation, useRevalidator, useSearchParams, useSubmit } from "react-router";
import type { Route } from "./+types/booking";
import { Expected } from "../lib/booking";
import { BREEDS, GENDERS, lengthText, peso, plural, serviceText, whenText, type Extra } from "../lib/format";
import { keep } from "../lib/kept";
import { Ask } from "../lib/settings-questions";
import { useWide } from "../lib/screen";
import { FirstBold, Line, Pop, Split, TextLink, TimeLeft } from "../lib/ui";
import { explain, isEmail, must, serverDb, text } from "../server/db";
import { sendWaiting } from "../server/emails";
import { confirmPayment, paymentsArePretend, startPayment } from "../server/payments";
import { findBranch } from "../server/shop";

async function findBooking(token: string) {
  const { data, error } = await serverDb()
    .from("bookings")
    .select("id, token, reference, source, amount, consent_at, agreed_at, paid_at, customer_name, customer_email, customer_mobile, branches(slug), visits(*), payments(provider, provider_ref, amount, status)")
    .eq("token", token)
    .order("created_at", { referencedTable: "visits" })
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Response("Not found", { status: 404 });
  return data;
}

type Step = "details" | "prices" | "pay" | "ended" | "booked" | "late";
function stepOf(booking: Awaited<ReturnType<typeof findBooking>>): Step {
  const { visits } = booking;
  if (visits.every((visit) => visit.status === "late")) return "late";
  if (!visits.some((visit) => visit.status === "held")) return "booked";
  if (visits.some((visit) => Date.parse(visit.hold_until!) <= Date.now())) return "ended";
  if (!booking.consent_at || visits.some((visit) => !visit.pet_name)) return "details";
  return booking.agreed_at ? "pay" : "prices";
}

export async function loader({ params, url }: Route.LoaderArgs) {
  const booking = await findBooking(params.token);
  const { branch, shop, title } = await findBranch(booking.branches.slug);
  let step = stepOf(booking);
  // "Change my details" goes back one step, while nothing is being paid.
  const { visits } = booking;
  const asked = visits.find((one) => one.id === url.searchParams.get("edit"));
  if (step === "prices" && asked) step = "details";
  // The pet whose details are being filled in.
  const visit = (step === "details" && (asked ?? visits.find((one) => !one.pet_name))) || visits[0];
  const cutoff = Date.now() + branch.cutoff_hours * 36e5;
  return {
    step, token: params.token, link: `/booking/${params.token}`, title, branch, shop, visits, visit, editing: !!asked, amount: booking.amount, reference: booking.reference, paid: !!booking.paid_at, source: booking.source,
    customer: { name: booking.customer_name, email: booking.customer_email, mobile: booking.customer_mobile },
    tooLate: visits.filter((one) => Date.parse(one.starts_at) < cutoff).map((one) => one.id),
    waitingForMoney: booking.payments.some((payment) => payment.status === "pending"),
    pretend: paymentsArePretend(),
  };
}

export async function action({ params, request }: Route.ActionArgs) {
  const form = await request.formData();
  const db = serverDb();
  const booking = await findBooking(params.token);
  const here = `/booking/${params.token}`;
  const { branch, shop, services, extras } = await findBranch(booking.branches.slug);

  const visit = booking.visits.find((one) => one.id === text(form, "visit")) ?? booking.visits[0];
  const first = visit === booking.visits[0];

  switch (form.get("do")) {
    case "details": {
      // Your own details are asked once, with the first pet.
      const you = first ? { name: text(form, "name"), email: text(form, "email"), mobile: text(form, "mobile") } : { name: booking.customer_name, email: booking.customer_email, mobile: booking.customer_mobile };
      const answers = shop.questions.map((question) => {
        const answer = text(form, `q-${question.id}`).slice(0, 500);
        return { id: question.id, question: question.question, answer: question.type === "text" || question.options?.includes(answer) ? answer : "" };
      });
      const kind = text(form, "kind");
      const missing = !you.name || !you.mobile || ["pet", "breed", "gender"].some((name) => !text(form, name)) || !["Dog", "Cat"].includes(kind)
        || shop.questions.some((question, i) => question.required && !answers[i].answer);
      if (missing) return { error: "Please fill in everything that is needed." };
      if (!isEmail(you.email)) return { error: "Please check your email address." };
      if (!/^[+\d][\d\s()-]{6,19}$/.test(you.mobile)) return { error: "Please check your mobile number." };
      if (first && !form.get("consent")) return { error: "Please read the privacy notice and tick the box." };
      if (!branch.allow_biters && answers.some((answer) => answer.id === "bite" && answer.answer === "Yes")) {
        if (booking.visits.length > 1) return { error: `The shop needs to talk to you first about ${text(form, "pet")}. Please call ${branch.phone}. You can press Remove this pet and book the others now.` };
        must(await db.rpc("release_hold", { p_token: params.token }));
        return redirect(`/book/call?shop=${branch.slug}`);
      }
      const saved = await db.rpc("save_details", {
        p_token: params.token, p_visit: visit.id, p_name: you.name.slice(0, 120), p_email: you.email, p_mobile: you.mobile,
        p_pet_name: text(form, "pet").slice(0, 60), p_pet_kind: kind, p_pet_breed: text(form, "breed").slice(0, 60),
        p_pet_gender: text(form, "gender").slice(0, 20), p_pet_age: text(form, "age").slice(0, 30), p_answers: answers,
      });
      if (saved.error && !["hold_ended", "already_paying"].includes(saved.error.message)) return { error: explain(saved.error) };
      return redirect(here);
    }
    case "agree": {
      if (!form.get("agree")) return { error: "Please tick the box to agree." };
      const agreed = await db.rpc("agree_to_pay", { p_token: params.token });
      if (agreed.error && !["hold_ended", "no_details"].includes(agreed.error.message)) return { error: explain(agreed.error) };
      // Read again: a pet may have been added in another window before this.
      if (!agreed.error) await startPayment(await findBooking(params.token));
      return redirect(here);
    }
    case "release":
      must(await db.rpc("release_hold", { p_token: params.token }));
      return redirect(`/book?shop=${branch.slug}`);
    case "back": {
      // Back to step 1, with the same choices. The time opens again until the customer presses Continue.
      const others = booking.visits.length > 1;
      if (others) {
        const dropped = await db.rpc("drop_pet", { p_token: params.token, p_visit: visit.id });
        if (dropped.error) return redirect(here);
      } else must(await db.rpc("release_hold", { p_token: params.token }));
      const again = new URLSearchParams({ shop: branch.slug, time: visit.starts_at, size: visit.size, step: "time" });
      if (others) again.set("more", params.token);
      const service = services.find((one) => one.name === visit.service_name);
      if (service) again.set("service", service.id);
      (visit.extras as Extra[]).forEach((extra) => extras.filter((one) => one.name === extra.name).forEach((one) => again.append("extra", one.id)));
      return redirect(`/book/new?${again}`);
    }
    case "remove": {
      const { error } = await db.rpc("drop_pet", { p_token: params.token, p_visit: visit.id });
      if (error && !["hold_ended", "already_paying", "bad_choice"].includes(error.message)) return { error: explain(error) };
      return redirect(here);
    }
    case "pretend-paid": {
      if (!paymentsArePretend()) throw new Response("Not found", { status: 404 });
      const payment = booking.payments.find((one) => one.provider === "placeholder");
      if (!payment) return redirect(here);
      await confirmPayment(payment.provider, payment.provider_ref, payment.amount);
      waitUntil(sendWaiting(booking.id));
      return redirect(here);
    }
  }
  throw new Response("Bad request", { status: 400 });
}

type Data = Route.ComponentProps["loaderData"];
type Props = Data & { error: ReactNode };

export default function Booking({ loaderData, actionData }: Route.ComponentProps) {
  const { step, branch, title, visit, link, reference } = loaderData;
  const home = `/book?shop=${branch.slug}`;
  const keeping = step === "details" || step === "prices" || step === "pay";
  // The shop's home page shows the way back to a time that is still kept.
  useEffect(() => {
    keep(keeping ? { slug: branch.slug, link, until: visit.hold_until!, when: whenText(visit.starts_at), paying: step === "pay" } : null);
  }, [keeping, branch.slug, link, visit.hold_until, visit.starts_at, step]);
  const props = { ...loaderData, error: actionData?.error && <p className="err" role="alert">{actionData.error}</p> };
  const call = <p className="big">{branch.phone}</p>;
  const leave = <div className="go row"><Link className="btn" to={home}>Back to home page</Link></div>;

  if (step === "details") return <Details {...props} home={home} />;
  if (step === "prices") return <Prices {...props} home={home} />;
  if (step === "pay") return <Pay {...props} home={home} />;
  if (step === "booked") return <Booked {...props} home={home} />;
  if (step === "ended") return <Ended {...props} home={home} />;
  if (step === "late")
    return (
      <Pop title="Your payment arrived late" shop={title} close={home} message>
        <p>Someone else took your time before your payment arrived. Your money is safe.</p>
        <p>Please call the shop to choose a new time or get a full refund. Your reference number is <strong>{reference}</strong>.</p>
        {call}{leave}
      </Pop>
    );
  return null;
}

const minutesOf = (visit: Data["visit"]) => (Date.parse(visit.ends_at) - Date.parse(visit.starts_at)) / 6e4;
const sumOf = (visit: Data["visit"]) => (visit.extras as Extra[]).reduce((sum, extra) => sum + extra.price, visit.base_price);
const pricesOf = (visit: Data["visit"]) => ({ name: visit.service_name, size: visit.size, price_small: visit.base_price, price_big: visit.price_big, price_xl: visit.price_xl, knots_some: visit.knots_some, knots_heavy: visit.knots_heavy });
/** "Your booking", with every pet in it. */
const Sum = ({ visits, amount, full, step }: Data & { full?: boolean }) => (
  <>
    <h2>Your booking</h2>
    {visits.map((visit, i) => (
      <div key={visit.id} className="stack tight" style={i ? { borderTop: "1px solid var(--hair)", paddingTop: 12 } : undefined}>
        <p>{visit.pet_name && <><strong>{visit.pet_name}</strong>, </>}<strong>{visit.service_name}</strong>{(visit.extras as Extra[]).map((extra) => <span key={extra.name}><br />{extra.name}</span>)}</p>
        <p>{whenText(visit.starts_at)}<br />{lengthText(minutesOf(visit))}</p>
        <div><Line name="Base price">{peso(visit.base_price)}</Line>{(visit.extras as Extra[]).map((extra) => <Line key={extra.name} name={extra.name}>{peso(extra.price)}</Line>)}</div>
        {step === "prices" && visits.length > 1 && <Remove visit={visit} />}
      </div>
    ))}
    <div><Line name="Pay now" className="total">{peso(amount)}</Line>{full && <Expected pets={visits.map(pricesOf)} paying={amount} />}</div>
  </>
);
/** Only while nothing is agreed or paid. */
const Remove = ({ visit }: { visit: Data["visit"] }) => (
  <Form method="post" action="?"><input type="hidden" name="visit" value={visit.id} /><button name="do" value="remove" className="link">Remove {visit.pet_name || "this pet"}</button></Form>
);
function useBack() {
  const submit = useSubmit();
  return (visit: string, last: boolean) => { if (last) keep(null); submit({ do: "back", visit }, { method: "post", action: "?" }); };
}

function Privacy({ shop, title, branch }: Data) {
  return (
    <TextLink words="privacy notice" title="Privacy notice">
      <p><strong>What we ask for:</strong> your name, email and mobile number, and your pet's details and answers.</p>
      <p><strong>Why:</strong> to take your booking, contact you, and care for your pet.</p>
      <p><strong>Who can see it:</strong> {shop.name} and the company that runs this booking site. Other shops cannot see it.</p>
      <p><strong>Your choices:</strong> you can ask us to show, fix or delete your details.</p>
      <p><strong>Questions?</strong> {title}, {branch.phone}</p>
      <p className="muted">Sample text. A lawyer should check the final notice, including how long details are kept.</p>
    </TextLink>
  );
}

function Details(props: Props & { home: string }) {
  const { visit, visits, editing, branch, shop, customer, title, home, pretend, error } = props;
  const wide = useWide();
  const go = useNavigate();
  const again = useBack();
  const first = visit.id === visits[0].id;
  const many = visits.length > 1;
  const back = () => (editing && many ? go("?") : again(visit.id, !many));
  const [query] = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  const kinds = (["Dog", "Cat"] as const).filter((kind) => branch.accepts === "both" || branch.accepts === `${kind.toLowerCase()}s`);
  const [kind, setKind] = useState<"Dog" | "Cat">(visit.pet_kind === "Cat" || kinds[0] === "Cat" ? "Cat" : "Dog");
  const [pet, setPet] = useState(visit.pet_name);
  const answers = new Map((visit.answers as { id: string; answer: string }[]).map((answer) => [answer.id, answer.answer]));
  const busy = useNavigation().state !== "idle";

  // On a phone the questions about the pet are a second page of the same form.
  const second = !wide && query.get("part") === "pet";
  const edit = editing ? `edit=${visit.id}` : "";
  const firstPage = `?${edit}`;
  const petPage = `?${edit && `${edit}&`}part=pet`;
  /** The first answer that is missing or wrong, on either page. */
  const wrong = () => form.current!.querySelector<HTMLInputElement>("input:invalid,select:invalid");
  const check = (event: FormEvent) => {
    const found = wrong();
    const onSecond = !!found?.closest("[data-page=pet]");
    if (!wide && !second && (!found || onSecond)) { event.preventDefault(); return void go(petPage); }
    if (!found) return;
    event.preventDefault();
    if (second && !onSecond) { go(firstPage); setTimeout(() => found.reportValidity(), 300); }
    else found.reportValidity();
  };

  const input = (name: string, label: string, rest: React.ComponentProps<"input">) => <label className="f">{label}<input name={name} {...rest} /></label>;
  const you = (
    <>
      {input("name", "Your name", { required: true, maxLength: 120, autoComplete: "name", defaultValue: customer.name })}
      {input("email", wide ? "Email for your booking" : "Email (we send your booking here)", { type: "email", required: true, maxLength: 254, autoComplete: "email", defaultValue: customer.email })}
      {input("mobile", "Mobile number", { type: "tel", required: true, maxLength: 20, autoComplete: "tel", defaultValue: customer.mobile })}
    </>
  );
  const petName = <label className="f">Pet name<input name="pet" required maxLength={60} value={pet} onChange={(event) => setPet(event.target.value)} /></label>;
  const petKind = <label className="f">Dog or cat<select name="kind" value={kind} onChange={(event) => setKind(event.target.value as "Dog" | "Cat")}>{kinds.map((one) => <option key={one}>{one}</option>)}</select></label>;
  const age = input("age", "Age", { maxLength: 30, defaultValue: visit.pet_age });
  const breed = <label className="f">Breed<select name="breed" key={kind} required defaultValue={kind === visit.pet_kind ? visit.pet_breed : ""}><option value="">Choose</option>{BREEDS[kind].map((one) => <option key={one}>{one}</option>)}</select></label>;
  const gender = <label className="f">Gender<select name="gender" required defaultValue={visit.pet_gender}><option value="">Choose</option>{GENDERS.map((one) => <option key={one}>{one}</option>)}</select></label>;
  const questions = shop.questions.length === 0 ? <p>This shop has no questions for you.</p> : shop.questions.map((question) => <Ask key={question.id} question={question} answer={answers.get(question.id)} />);
  const star = shop.questions.some((question) => question.required) && <p className="small muted">* Please answer these.</p>;
  const consent = <label className="check"><input type="checkbox" name="consent" required defaultChecked={editing} /><span>I read the <Privacy {...props} /> and agree to how you use my details.</span></label>;
  const test = pretend && <p className="soft">This is a test website, so please use made-up details.</p>;
  const left = <strong><TimeLeft until={visit.hold_until!} /></strong>;
  const count = many && <p className="muted">Pet {visits.indexOf(visit) + 1} of this booking</p>;
  const remove = many && <div><button type="submit" form="removepet" className="link">Remove this pet</button></div>;

  return (
    <Pop title={second ? `About ${pet || "your pet"}` : first ? "Your details" : "Your pet"} step={2} shop={title} close={home} back={second ? () => go(firstPage) : back}>
      <Form method="post" action={`?${edit}`} ref={form} noValidate onSubmit={check} className={wide ? undefined : "stack"}>
        <input type="hidden" name="do" value="details" /><input type="hidden" name="visit" value={visit.id} />
        {wide ? (
          <Split side={(
            <>
              <Sum {...props} />
              <p>We will keep this time for you for {left} minutes.</p>
              {error}
              <button disabled={busy}>Continue</button>
              <button type="button" className="alt" onClick={back}>Back</button>
            </>
          )}>
            {count}{test}
            {first && <section className="box stack"><h2>Your details</h2><div className="three">{you}</div></section>}
            <section className="box stack"><h2>Your pet</h2><div className="three">{petName}{petKind}{age}{breed}{gender}</div></section>
            <section className="box stack" data-page="pet"><h2>About your pet</h2><div className="pair">{questions}</div>{star}</section>
            {first && consent}{remove}
          </Split>
        ) : (
          <>
            <div className="stack" hidden={second}>
              <p>We will keep {whenText(visit.starts_at)} for you for {left} minutes.</p>
              {count}{test}{first && <>{you}<h2>Your pet</h2></>}
              <div className="two">{petName}{petKind}{breed}{gender}</div>{age}
              {first && consent}{remove}
            </div>
            <div className="stack" data-page="pet" hidden={!second}>{questions}{star}</div>
            {error}
            <div className="go"><button disabled={busy}>Continue</button></div>
          </>
        )}
      </Form>
      {many && <Form method="post" action="?" id="removepet" hidden><input type="hidden" name="visit" value={visit.id} /><input type="hidden" name="do" value="remove" /></Form>}
    </Pop>
  );
}

function PriceTable({ service, branch }: { service: ReturnType<typeof pricesOf>; branch: Data["branch"] }) {
  const knots = (price: number) => (price ? `add ${peso(price)}` : "No charge");
  const rows = [
    [`Small, up to ${branch.kg_small} kg (base price)`, peso(service.price_small)], [`Big, up to ${branch.kg_big} kg`, peso(service.price_big)], [`Very big, over ${branch.kg_big} kg`, peso(service.price_xl)],
    ["Some knots", knots(service.knots_some)], ["Heavy knots", knots(service.knots_heavy)],
  ];
  return <table><tbody>{rows.map(([name, price]) => <tr key={name}><th scope="row">{name}</th><td className="n">{price}</td></tr>)}</tbody></table>;
}
/** Visits closer than the shop's reschedule cutoff get a clear warning before the customer pays. */
const Rules = ({ branch, visits, tooLate }: Data) => tooLate.length ? (
  <div className="stack tight"><strong>{visits.length > 1 ? "A visit in this booking" : "This visit"} is less than {plural(branch.cutoff_hours, "hour")} away</strong><p>You cannot reschedule it.</p><p>No refund if you cancel or for a no-show.</p>
    <p>If the shop cancels, or in an emergency such as a typhoon, you get a free new time or a full refund.</p></div>
) : (
  <><strong>If plans change</strong><ul><li>{branch.moves === "approve" ? "Ask for a new time for free" : "Free reschedule"} up to {plural(branch.cutoff_hours, "hour")} before, on your booking page.</li><li>No refund if you cancel or for a no-show.</li><li>Typhoon, government suspension or other emergency: a free new time or a refund.</li></ul></>
);
/** The price list inside a box, on a phone. */
const PayLines = ({ visits, amount, onlyShop }: Data & { onlyShop?: boolean }) => (
  <div className="box">
    {visits.map((visit, i) => (
      <div key={visit.id} style={i ? { marginTop: 12 } : undefined}>
        <p><strong>{visit.pet_name}</strong>, {whenText(visit.starts_at)}</p>
        <Line name={`${visit.service_name}, base price`}>{peso(visit.base_price)}</Line>
        {(visit.extras as Extra[]).map((extra) => <Line key={extra.name} name={extra.name}>{peso(extra.price)}</Line>)}
        {!onlyShop && visits.length > 1 && <Remove visit={visit} />}
      </div>
    ))}
    <Line name="Pay now" className="total">{peso(amount)}</Line>
    <Expected pets={visits.map(pricesOf)} paying={amount} onlyShop={onlyShop} />
  </div>
);

function Prices(props: Props & { home: string }) {
  const { visits, branch, shop, customer, title, home, error } = props;
  const wide = useWide();
  const go = useNavigate();
  const busy = useNavigation().state !== "idle";
  const back = () => go(`?edit=${visits.at(-1)!.id}`);
  const services = [...new Map(visits.map((visit) => [visit.service_name, pricesOf(visit)])).values()];
  const more = visits.length < 5 && <Link className="btn alt" to={`/book/new?shop=${branch.slug}&more=${props.token}`}>Add another pet</Link>;
  const note = <FirstBold text={`${visits.some((visit) => (visit.extras as Extra[]).length) ? "You pay the base price and your extras now." : "You pay the base price now."} ${branch.disclaimer.replace(/^This is the base price\.\s*/, "")}`} />;
  const sendTo = <p style={{ overflowWrap: "anywhere" }}>We will send your booking to <strong>{customer.email}</strong>. <Link className="link" to={`?edit=${visits[0].id}`} aria-label="Change your email">Change</Link></p>;
  const agree = (
    <label className="check"><input type="checkbox" name="agree" form="agree" required /><span>I agree to these prices and rules{shop.terms && <>, and to the shop's <TextLink words="terms and conditions" title="Terms and conditions"><p className="pre">{shop.terms}</p></TextLink></>}.</span></label>
  );
  return (
    <Pop title="Prices and rules" step={3} shop={title} close={home} back={back}>
      <Form method="post" action="?" id="agree" hidden><input type="hidden" name="do" value="agree" /></Form>
      {wide ? (
        <Split side={(
          <><Sum {...props} full />{error}<button form="agree" disabled={busy}>Continue to payment</button>{more}<button type="button" className="alt" onClick={back}>Back</button></>
        )}>
          <div className="cols">{services.map((service) => <section key={service.name} className="box stack tight"><h2>{service.name} prices</h2><PriceTable service={service} branch={branch} /></section>)}<section className="box"><Rules {...props} /></section></div>
          {note}{sendTo}{agree}
        </Split>
      ) : (
        <>
          {services.map((service) => <section key={service.name}><h2>{service.name}</h2><PriceTable service={service} branch={branch} /></section>)}
          {note}<div className="soft"><Rules {...props} /></div>
          <PayLines {...props} />
          {sendTo}{agree}{error}
          <div className="row go"><button form="agree" disabled={busy}>Continue to payment</button>{more}</div>
        </>
      )}
    </Pop>
  );
}

/** Asks the server every 3 seconds if the payment arrived, so the page changes by itself. */
function useLiveUpdates() {
  const { revalidate } = useRevalidator();
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && revalidate(), 3000);
    return () => clearInterval(timer);
  }, [revalidate]);
}

function Pay(props: Props & { home: string }) {
  useLiveUpdates();
  const wide = useWide();
  const busy = useNavigation().state !== "idle";
  const { visit, amount, title, home, pretend } = props;
  // The real QR Ph code goes here once PayMongo is connected.
  const code = <div className="qr"><i /><i /><i /><span>{pretend ? <>Pretend QR Ph<br />Not a real code</> : "QR Ph"}</span></div>;
  const left = <p style={wide ? undefined : { textAlign: "center" }}>Time left to pay: <strong><TimeLeft until={visit.hold_until!} /></strong></p>;
  const waiting = <div className="box wait" role="status"><strong>Waiting for your payment</strong><br />This page changes by itself after you pay.</div>;
  const test = pretend && (
    <div className="soft stack tight"><strong>Test website: no real payment is made</strong>
      <Form method="post"><button className="alt" name="do" value="pretend-paid" disabled={busy}>Pretend the payment arrived</button></Form></div>
  );
  return (
    <Pop title="Pay" step={4} shop={title} close={home}>
      {wide ? (
        <Split side={<><Sum {...props} full />{waiting}</>}>
          <section className="box payrow">{code}
            <div className="stack" style={{ flex: "1 1 260px" }}><h2 className="h">Scan to pay {peso(amount)}</h2>
              <ol><li>Open your bank or e-wallet app on your phone.</li><li>Scan this QR code.</li><li>Pay, and keep this page open.</li></ol>{left}</div>
          </section>
          {test}
        </Split>
      ) : <><PayLines {...props} onlyShop />{code}{left}{waiting}{test}</>}
    </Pop>
  );
}

function Ended({ title, home, branch, waitingForMoney }: Props & { home: string }) {
  useLiveUpdates();
  return (
    <Pop title="Time ran out" shop={title} close={home} message>
      {waitingForMoney
        ? <><p>We did not get a payment, so you have no booking.</p><p><strong>Already paid?</strong> Do not pay again. This page changes by itself when your payment arrives, and we will email you.</p></>
        : <p>Nothing was booked, and you have not paid anything.</p>}
      <div><Link className="btn" to={`/book/new?shop=${branch.slug}`}>Pick a time again</Link></div>
      <p>Need help? Contact the shop: {branch.phone}</p>
    </Pop>
  );
}

/** What a customer needs to know about one pet's visit when it is not simply booked. */
function stateText(visit: Data["visit"], { paid, source }: Data) {
  const name = visit.pet_name;
  switch (visit.status) {
    case "started": case "declined": return `${name} is at the shop now.`;
    case "ready": return `${name} is ready to pick up.${visit.shop_due > 0 ? ` ${visit.shop_paid ? "Paid" : "To pay"} at the shop: ${peso(visit.shop_due)}.` : ""}`;
    case "done": return "This visit is over. Thank you!";
    case "no_show": return "This visit was missed.";
    case "ended": return `The shop could not groom ${name} at the base price. ${paid ? `You get the full ${peso(sumOf(visit))} back. Questions? Please call the shop.` : "You pay nothing."}`;
    case "cancelled": return `The shop cancelled this visit. ${source === "online" ? "You can choose a new time or get a full refund. " : ""}Please call the shop.`;
  }
  return "";
}

function Booked(props: Props & { home: string }) {
  const { visits, token, tooLate, reference, branch, customer, amount, paid, title, home } = props;
  const wide = useWide();
  const [query] = useSearchParams();
  const extras = visits.some((visit) => (visit.extras as Extra[]).length > 0);
  const booked = visits.filter((visit) => visit.status === "booked");
  const here = booked.length > 0;
  const code = <div className="box" style={{ textAlign: "center" }}>Reference number<br /><strong className="refno">{reference}</strong>{here && <><br />Tell us this number when you arrive.</>}</div>;
  const rest = (
    <>
      {query.has("moved") && here && <p className="soft" role="status"><strong>Rescheduled.</strong> This is your new time.</p>}
      {visits.map((visit) => (
        <div key={visit.id} className="box stack tight"><h2>{visit.pet_name}, {serviceText(visit)}</h2><p>{whenText(visit.starts_at)}</p>
          {visit.status !== "booked" ? <p><strong>{stateText(visit, props)}</strong></p>
            : visit.ask_starts_at ? <p>You asked for <strong>{whenText(visit.ask_starts_at)}</strong>. Your time now is still yours until the shop answers.</p>
            : !tooLate.includes(visit.id) && <div><Link className="btn alt" to={`/booking/${token}/move/${visit.id}`} aria-label={`Reschedule ${visit.pet_name}`}>Reschedule</Link></div>}</div>
      ))}
      {here && branch.email_message && <p><strong>From the shop:</strong> {branch.email_message}</p>}
      <p>{paid ? `Paid ${peso(amount)} (base price${extras ? " and extras" : ""}).` : here && "You will pay at the shop."}{here && " Additional charges could be added for your pet's size and coat. We will ask for your OK before we start."}</p>
      <p>{branch.address}<br />{branch.map_url && <><a href={branch.map_url} target="_blank" rel="noopener noreferrer">Open the map</a><br /></>}{branch.phone}</p>
      {here && customer.email && <p style={{ overflowWrap: "anywhere" }}>We sent this to <strong>{customer.email}</strong>. Wrong email? Call the shop: {branch.phone}.</p>}
      {booked.some((visit) => tooLate.includes(visit.id) && !visit.ask_starts_at) && <p>Need to reschedule? Please call the shop.</p>}
      <div className="go row"><Link className="btn" to={home}>Done</Link></div>
    </>
  );
  return <Pop title={here ? "You are booked" : "Your booking"} shop={title} close={home}>{wide ? <div className="okpage">{code}<div className="stack">{rest}</div></div> : <>{code}{rest}</>}</Pop>;
}
