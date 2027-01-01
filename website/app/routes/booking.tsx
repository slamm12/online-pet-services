import { waitUntil } from "cloudflare:workers";
import { useEffect, useState } from "react";
import { Form, Link, redirect, useNavigation, useRevalidator } from "react-router";
import type { Route } from "./+types/booking";
import { BREEDS, GENDERS, peso, serviceText, timeText, whenText, type Extra } from "../lib/format";
import { explain, isEmail, must, serverDb, text } from "../server/db";
import { sendWaiting } from "../server/emails";
import { confirmPayment, paymentsArePretend, startPayment } from "../server/payments";
import { findBranch } from "../server/shop";

async function findBooking(token: string) {
  const { data, error } = await serverDb()
    .from("bookings")
    .select("id, token, reference, source, amount, consent_at, agreed_at, paid_at, customer_name, customer_email, customer_mobile, branches(slug), visits(*), payments(provider, provider_ref, amount, status)")
    .eq("token", token)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Response("Not found", { status: 404 });
  return data;
}

type Step = "details" | "prices" | "pay" | "ended" | "booked" | "late" | "over";
function stepOf(booking: Awaited<ReturnType<typeof findBooking>>): Step {
  const visit = booking.visits[0];
  if (visit.status === "late") return "late";
  if (visit.status === "booked") return "booked";
  if (visit.status !== "held") return "over";
  if (Date.parse(visit.hold_until!) <= Date.now()) return "ended";
  if (!booking.consent_at) return "details";
  return booking.agreed_at ? "pay" : "prices";
}

export async function loader({ params, url }: Route.LoaderArgs) {
  const booking = await findBooking(params.token);
  const { branch, shop, title, services } = await findBranch(booking.branches.slug);
  let step = stepOf(booking);
  // "Change my details" goes back one step, while nothing is being paid.
  if (step === "prices" && url.searchParams.has("edit")) step = "details";
  const visit = booking.visits[0];
  return {
    step, title, branch, shop, visit, amount: booking.amount, reference: booking.reference, paid: !!booking.paid_at, source: booking.source,
    customer: { name: booking.customer_name, email: booking.customer_email, mobile: booking.customer_mobile },
    service: services.find((one) => one.name === visit.service_name) ?? null,
    tooLateToMove: Date.parse(visit.starts_at) < Date.now() + branch.cutoff_hours * 36e5,
    waitingForMoney: booking.payments.some((payment) => payment.status === "pending"),
    pretend: paymentsArePretend(),
  };
}

export async function action({ params, request }: Route.ActionArgs) {
  const form = await request.formData();
  const db = serverDb();
  const booking = await findBooking(params.token);
  const here = `/booking/${params.token}`;
  const { branch, shop } = await findBranch(booking.branches.slug);

  switch (form.get("do")) {
    case "details": {
      const answers = shop.questions.map((question) => ({ id: question.id, question: question.question, answer: text(form, `q-${question.id}`).slice(0, 500) }));
      const kind = text(form, "kind");
      const missing = ["name", "mobile", "pet", "breed", "gender"].some((name) => !text(form, name)) || !["Dog", "Cat"].includes(kind)
        || shop.questions.some((question, i) => question.required && !answers[i].answer);
      if (missing) return { error: "Please fill in everything marked with a star." };
      if (!isEmail(text(form, "email"))) return { error: "Please check your email address." };
      if (!/^[+\d][\d\s()-]{6,19}$/.test(text(form, "mobile"))) return { error: "Please check your mobile number." };
      if (!form.get("consent")) return { error: "Please read the privacy notice and tick the box." };
      if (!branch.allow_biters && answers.some((answer) => answer.id === "bite" && answer.answer === "Yes")) {
        must(await db.rpc("release_hold", { p_token: params.token }));
        return redirect(`/book/call?shop=${branch.slug}`);
      }
      const saved = await db.rpc("save_details", {
        p_token: params.token, p_name: text(form, "name").slice(0, 120), p_email: text(form, "email"), p_mobile: text(form, "mobile"),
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
      if (!agreed.error) await startPayment(booking);
      return redirect(here);
    }
    case "release":
      must(await db.rpc("release_hold", { p_token: params.token }));
      return redirect(`/book?shop=${branch.slug}`);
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

export default function Booking({ loaderData, actionData }: Route.ComponentProps) {
  const { step } = loaderData;
  const error = actionData?.error && <p role="alert">{actionData.error}</p>;
  return (
    <main>
      <p>{loaderData.title}</p>
      {step === "details" && <Details {...loaderData} error={error} />}
      {step === "prices" && <Prices {...loaderData} error={error} />}
      {step === "pay" && <Pay {...loaderData} />}
      {step === "ended" && <Ended {...loaderData} />}
      {step === "booked" && <Booked {...loaderData} />}
      {step === "late" && (
        <>
          <h1>Your payment arrived late</h1>
          <p>Someone else took your time before your payment arrived. Your money is safe.</p>
          <p>Please call the shop to choose a new time or get a full refund. Your reference number is <strong>{loaderData.reference}</strong>.</p>
          <p><strong>{loaderData.branch.phone}</strong></p>
        </>
      )}
      {step === "over" && (
        <>
          <h1>Your booking {loaderData.reference}</h1>
          <Visit {...loaderData} />
          <p>{loaderData.visit.status === "cancelled"
            ? `The shop cancelled this visit. ${loaderData.source === "online" ? "You can choose a new time or get a full refund." : ""} Please call the shop.`
            : "This visit is over."}</p>
          <p><strong>{loaderData.branch.phone}</strong></p>
        </>
      )}
    </main>
  );
}

const Visit = ({ visit }: Data) => <p><strong>{visit.pet_name && `${visit.pet_name}, `}{serviceText(visit)}</strong><br />{whenText(visit.starts_at)}</p>;
const KeepUntil = ({ visit }: Data) => <p>We will keep this time for you until <strong>{timeText(visit.hold_until!)}</strong>.</p>;
const Release = () => <Form method="post"><button name="do" value="release">Choose another time</button></Form>;

function Details(props: Data & { error: React.ReactNode }) {
  const { visit, branch, shop, customer, title, error } = props;
  const kinds = (["Dog", "Cat"] as const).filter((kind) => branch.accepts === "both" || branch.accepts === `${kind.toLowerCase()}s`);
  const [kind, setKind] = useState<"Dog" | "Cat">(visit.pet_kind === "Cat" || kinds[0] === "Cat" ? "Cat" : "Dog");
  const answers = new Map((visit.answers as { id: string; answer: string }[]).map((answer) => [answer.id, answer.answer]));
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <h1>Your details</h1>
      <p>Step 2 of 4</p>
      <Visit {...props} />
      <KeepUntil {...props} />
      <Form method="post">
        <label>Your name *<input name="name" required maxLength={120} autoComplete="name" defaultValue={customer.name} /></label>
        <label>Email (we send your booking here) *<input name="email" type="email" required maxLength={254} autoComplete="email" defaultValue={customer.email} /></label>
        <label>Mobile number *<input name="mobile" type="tel" required maxLength={20} autoComplete="tel" defaultValue={customer.mobile} /></label>
        <h2>Your pet</h2>
        <label>Pet name *<input name="pet" required maxLength={60} defaultValue={visit.pet_name} /></label>
        <label>Dog or cat *<select name="kind" value={kind} onChange={(event) => setKind(event.target.value as "Dog" | "Cat")}>{kinds.map((one) => <option key={one}>{one}</option>)}</select></label>
        <label>Breed *<select name="breed" key={kind} required defaultValue={visit.pet_breed}><option value="">Choose</option>{BREEDS[kind].map((breed) => <option key={breed}>{breed}</option>)}</select></label>
        <label>Gender *<select name="gender" required defaultValue={visit.pet_gender}><option value="">Choose</option>{GENDERS.map((gender) => <option key={gender}>{gender}</option>)}</select></label>
        <label>Age<input name="age" maxLength={30} defaultValue={visit.pet_age} /></label>
        <h2>About your pet</h2>
        {shop.questions.map(({ id, question, type, options, required }) => type === "choice" ? (
          <fieldset key={id}>
            <legend>{question}{required && " *"}</legend>
            {options?.map((option) => <label key={option}><input type="radio" name={`q-${id}`} value={option} required={required} defaultChecked={answers.get(id) === option} /> {option}</label>)}
          </fieldset>
        ) : <label key={id}>{question}{required && " *"}<input name={`q-${id}`} required={required} maxLength={300} defaultValue={answers.get(id)} /></label>)}
        <details>
          <summary>Privacy notice</summary>
          <p><strong>What we ask for:</strong> your name, email and mobile number, and your pet's details and answers.</p>
          <p><strong>Why:</strong> to take your booking, contact you, and care for your pet.</p>
          <p><strong>Who can see it:</strong> {shop.name} and the company that runs this booking site. Other shops cannot see it.</p>
          <p><strong>Your choices:</strong> you can ask us to show, fix or delete your details.</p>
          <p><strong>Questions?</strong> {title}, {branch.phone}</p>
          <p>Sample text. A lawyer should check the final notice, including how long details are kept.</p>
        </details>
        <label><input type="checkbox" name="consent" required /> I read the privacy notice and agree to how you use my details.</label>
        {error}
        <button name="do" value="details" disabled={busy}>Continue</button>
      </Form>
      <Release />
    </>
  );
}

function Prices(props: Data & { error: React.ReactNode }) {
  const { visit, branch, shop, service, amount, customer, tooLateToMove, error } = props;
  const busy = useNavigation().state !== "idle";
  const knots = (price: number) => (price ? `add ${peso(price)}` : "No charge");
  return (
    <>
      <h1>Prices and rules</h1>
      <p>Step 3 of 4</p>
      <Visit {...props} />
      <KeepUntil {...props} />
      <table>
        <tbody>
          <tr><th scope="row">{visit.service_name}, base price</th><td>{peso(visit.base_price)}</td></tr>
          {(visit.extras as Extra[]).map((extra) => <tr key={extra.name}><th scope="row">{extra.name}</th><td>{peso(extra.price)}</td></tr>)}
          <tr><th scope="row">You pay now</th><td><strong>{peso(amount)}</strong></td></tr>
        </tbody>
      </table>
      {service && (
        <>
          <h2>{service.name} prices</h2>
          <table>
            <tbody>
              <tr><th scope="row">Small, up to {branch.kg_small} kg (base price)</th><td>{peso(service.price_small)}</td></tr>
              <tr><th scope="row">Big, up to {branch.kg_big} kg</th><td>{peso(service.price_big)}</td></tr>
              <tr><th scope="row">Very big, over {branch.kg_big} kg</th><td>{peso(service.price_xl)}</td></tr>
              <tr><th scope="row">Some knots</th><td>{knots(service.knots_some)}</td></tr>
              <tr><th scope="row">Heavy knots</th><td>{knots(service.knots_heavy)}</td></tr>
            </tbody>
          </table>
        </>
      )}
      <p className="pre">{branch.disclaimer}</p>
      <h2>Rules</h2>
      <ul>
        <li>{tooLateToMove ? `This visit is less than ${branch.cutoff_hours} hours away, so you cannot reschedule it.` : `Free reschedule up to ${branch.cutoff_hours} hours before. Call the shop.`}</li>
        <li>No refund if you cancel or for a no-show.</li>
        <li>If the shop cancels, or in an emergency such as a typhoon, you get a free new time or a full refund.</li>
      </ul>
      {shop.terms && <details><summary>Terms and conditions</summary><p className="pre">{shop.terms}</p></details>}
      <p>We will send your booking to <strong>{customer.email}</strong>. <Link to="?edit=1">Change my details</Link></p>
      <Form method="post" action="?">
        <label><input type="checkbox" name="agree" required /> I agree to these prices and rules{shop.terms && ", and to the shop's terms and conditions"}.</label>
        {error}
        <button name="do" value="agree" disabled={busy}>Continue to payment</button>
      </Form>
      <Release />
    </>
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

function Pay(props: Data) {
  useLiveUpdates();
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <h1>Pay with QR Ph</h1>
      <p>Step 4 of 4</p>
      <Visit {...props} />
      <p>Amount: <strong>{peso(props.amount)}</strong></p>
      <p>Pay before <strong>{timeText(props.visit.hold_until!)}</strong>.</p>
      {props.pretend && (
        <div className="test">
          <p>The QR Ph code will be here once PayMongo is connected. No money moves on this test website.</p>
          <Form method="post"><button name="do" value="pretend-paid" disabled={busy}>Pretend I paid</button></Form>
        </div>
      )}
      <p aria-live="polite">Waiting for your payment. This page changes by itself.</p>
    </>
  );
}

function Ended(props: Data) {
  useLiveUpdates();
  return (
    <>
      <h1>Time ran out</h1>
      {props.waitingForMoney
        ? <p>We have not received a payment, so nothing is booked. If you already paid, do not pay again. This page changes by itself when your payment arrives.</p>
        : <p>Nothing was booked, and you have not paid anything.</p>}
      <p><Link to={`/book?shop=${props.branch.slug}`}>Choose a time again</Link></p>
    </>
  );
}

function Booked(props: Data) {
  const { reference, branch, customer, amount, paid } = props;
  return (
    <>
      <h1>You are booked</h1>
      <p>Reference number<br /><strong style={{ fontSize: "2rem" }}>{reference}</strong><br />Tell us this number when you arrive.</p>
      <Visit {...props} />
      {branch.email_message && <p><strong>From the shop:</strong> {branch.email_message}</p>}
      <p>{paid ? `Paid ${peso(amount)}.` : "You will pay at the shop."} Additional charges could be added for your pet's size and coat. We will ask for your OK before we start.</p>
      <p>{branch.address}<br />{branch.phone}{branch.map_url && <><br /><a href={branch.map_url}>Open the map</a></>}</p>
      {customer.email && <p>We sent this to <strong>{customer.email}</strong>. Wrong email? Call the shop.</p>}
      <p>Need to reschedule? Please call the shop.</p>
    </>
  );
}
