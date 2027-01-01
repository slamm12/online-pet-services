import { waitUntil } from "cloudflare:workers";
import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/calendar.add";
import { atManila, dayKey, dayText, isDay, lengthText, peso, SIZES, sizeText, timeText } from "../lib/format";
import { myBranch } from "../server/branch";
import { explain, isEmail, isId, must, serverDb, text } from "../server/db";
import { sendWaiting } from "../server/emails";
import { signedIn } from "../server/session";

export async function loader({ context, params, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const branch = await myBranch(db, params.branch);
  const query = url.searchParams;
  const service = branch.services.find((one) => one.id === query.get("service"));
  const size = SIZES.find((one) => one === query.get("size"));
  const extras = branch.extras.filter((extra) => query.getAll("extra").includes(extra.id)).map((extra) => extra.id);
  const day = isDay(query.get("day")) ? query.get("day")! : dayKey();
  const times = service && size ? must(await db.rpc("staff_times", { p_service: service.id, p_extras: extras, p_size: size, p_day: day })) : null;
  return { branch, service: service?.id, size, extras, day, times };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const form = await request.formData();
  const [service, start, email, extras] = [text(form, "service"), text(form, "start"), text(form, "email"), form.getAll("extra").map(String)];
  if (!isId(service) || !extras.every(isId) || Number.isNaN(Date.parse(start)) || !text(form, "name") || !text(form, "pet")) return { error: "Please fill in everything marked with a star." };
  if (email && !isEmail(email)) return { error: "Please check the email address." };
  const added = await db.rpc("add_booking", {
    p_service: service, p_extras: extras, p_size: text(form, "size"), p_start: start, p_source: text(form, "source"),
    p_name: text(form, "name").slice(0, 120), p_email: email, p_mobile: text(form, "mobile").slice(0, 30), p_pet_name: text(form, "pet").slice(0, 60), p_pet_kind: text(form, "kind"),
  });
  if (added.error) return { error: added.error.message === "time_taken" ? "That time was just taken. Please choose another one." : explain(added.error) };
  waitUntil((async () => {
    const booking = must(await serverDb().from("bookings").select("id").eq("reference", added.data).single());
    await sendWaiting(booking.id);
  })());
  return redirect(`/calendar/${params.branch}?day=${dayKey(start)}`);
}

export default function AddBooking({ loaderData, actionData }: Route.ComponentProps) {
  const { branch, service, size, extras, day, times } = loaderData;
  const minutes = branch.services.find((one) => one.id === service)?.minutes;
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <p><Link to={`/calendar/${branch.id}`}>Back to the calendar</Link></p>
      <h1>Phone or walk-in booking</h1>
      {actionData?.error && <p role="alert">{actionData.error}</p>}
      <Form method="get">
        <label>Service<select name="service" required defaultValue={service ?? ""}><option value="" disabled>Choose</option>{branch.services.map((one) => <option key={one.id} value={one.id}>{one.name}, {peso(one.price_small)}</option>)}</select></label>
        {branch.extras.length > 0 && <fieldset><legend>Extras</legend>{branch.extras.map((extra) => <label key={extra.id}><input type="checkbox" name="extra" value={extra.id} defaultChecked={extras.includes(extra.id)} /> {extra.name}, {peso(extra.price)}</label>)}</fieldset>}
        <label>Pet size<select name="size" required defaultValue={size ?? ""}><option value="" disabled>Choose</option>{SIZES.map((one) => <option key={one} value={one}>{sizeText(one, branch)}</option>)}</select></label>
        <label>Day<input type="date" name="day" required defaultValue={day} /></label>
        <button>Show times</button>
      </Form>
      {times?.length === 0 && <p>No time fits on {dayText(atManila(day))}. Try another day.</p>}
      {times && times.length > 0 && (
        <Form method="post">
          <input type="hidden" name="service" value={service} /><input type="hidden" name="size" value={size} />
          {extras.map((id) => <input key={id} type="hidden" name="extra" value={id} />)}
          <label>Time on {dayText(atManila(day))} *<select name="start" key={day + service + size + extras.join()} required>{times.map((time) => <option key={time} value={time}>{timeText(time)}</option>)}</select></label>
          {minutes && <p>{lengthText(minutes)}, plus time for extras and size.</p>}
          <label>How did they book? *<select name="source"><option value="phone">Phone</option><option value="walk-in">Walk-in</option></select></label>
          <label>Customer name *<input name="name" required maxLength={120} /></label>
          <label>Mobile number<input name="mobile" type="tel" maxLength={30} /></label>
          <label>Email, to send the booking and a reminder<input name="email" type="email" maxLength={254} /></label>
          <label>Pet name *<input name="pet" required maxLength={60} /></label>
          <label>Dog or cat<select name="kind">{branch.accepts !== "cats" && <option>Dog</option>}{branch.accepts !== "dogs" && <option>Cat</option>}</select></label>
          <p>Will pay at the shop. Before you save, tell the customer all the prices and how we use their details.</p>
          <button disabled={busy}>Save booking</button>
        </Form>
      )}
    </>
  );
}
