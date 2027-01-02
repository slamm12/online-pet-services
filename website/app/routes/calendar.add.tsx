import { waitUntil } from "cloudflare:workers";
import { Form, redirect, useNavigate, useNavigation, useSubmit } from "react-router";
import type { Route } from "./+types/calendar.add";
import { dayKey, isDay, lengthText, minuteOf, peso, SIZES, sizeText, timeText, visitMinutes } from "../lib/format";
import { serviceAsks } from "../lib/settings";
import { Line, Modal } from "../lib/ui";
import { myBranch, myShop } from "../server/branch";
import { explain, isEmail, isId, must, serverDb, text } from "../server/db";
import { sendWaiting } from "../server/emails";
import { signedIn } from "../server/session";

export async function loader({ context, params, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "manage");
  const branch = await myBranch(db, params.branch);
  const query = url.searchParams;
  // The window starts with the first service and "Not sure", so it can show times at once.
  const service = branch.services.find((one) => one.id === query.get("service")) ?? branch.services[0];
  const sizes = serviceAsks(must(await db.from("shops").select("questions").eq("id", branch.shop_id).single()).questions).size !== null;
  const size = sizes ? SIZES.find((one) => one === query.get("size")) ?? "unsure" : "small";
  const extras = branch.extras.filter((extra) => query.getAll("extra").includes(extra.id)).map((extra) => extra.id);
  const day = isDay(query.get("day")) ? query.get("day")! : dayKey();
  const times = service ? must(await db.rpc("staff_times", { p_service: service.id, p_extras: extras, p_size: size, p_day: day })) : [];
  return { branch, service, sizes, size, extras, day, times, at: query.get("at"), view: query.get("view") ?? "", today: dayKey() };
}

export async function action({ context, params, request, url }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const form = await request.formData();
  const [service, start, email, extras] = [text(form, "service"), text(form, "start"), text(form, "email"), form.getAll("extra").map(String)];
  if (!isId(service) || !extras.every(isId) || Number.isNaN(Date.parse(start)) || !text(form, "name") || !text(form, "pet")) return { error: "Please choose a time, and fill in the customer and pet names." };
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
  return redirect(`/calendar/${params.branch}?${new URLSearchParams({ view: url.searchParams.get("view") ?? "", day: dayKey(start) })}`);
}

export default function AddBooking({ loaderData, actionData }: Route.ComponentProps) {
  const { branch, service, sizes, size, extras, day, times, at, view, today } = loaderData;
  const go = useNavigate();
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  const close = () => go(`/calendar/${branch.id}?${new URLSearchParams({ view, day })}`, { preventScrollReset: true });
  const chosen = branch.extras.filter((extra) => extras.includes(extra.id));
  // The time pressed on the calendar, or the first one after it.
  const first = (at && times.find((time) => minuteOf(time) >= Number(at))) || times[0];
  /** The service, size, extras or date changed, so ask for the times that fit. What is typed stays. */
  const refresh = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const query = new URLSearchParams({ service: String(data.get("service")), size: String(data.get("size")), day: String(data.get("day")), view, ...(at && { at }) });
    data.getAll("extra").forEach((id) => query.append("extra", String(id)));
    submit(query, { replace: true, preventScrollReset: true });
  };
  return (
    <Modal open onClose={close}>
      <Form method="post" className="stack" onChange={(event) => ["service", "size", "day", "extra"].includes((event.target as unknown as HTMLInputElement).name) && refresh(event.currentTarget)}>
        <h2>Add a phone or walk-in booking</h2>
        <fieldset><legend>How they booked</legend><div className="opts">
          <label><input type="radio" name="source" value="phone" defaultChecked />Phone</label><label><input type="radio" name="source" value="walk-in" />Walk-in</label></div></fieldset>
        <label className="f">Service<select name="service" defaultValue={service?.id}>{branch.services.map((one) => <option key={one.id} value={one.id}>{one.name}, {lengthText(one.minutes)}</option>)}</select></label>
        {branch.extras.length > 0 && <fieldset><legend>Extras</legend><div className="opts">{branch.extras.map((extra) => <label key={extra.id}><input type="checkbox" name="extra" value={extra.id} defaultChecked={extras.includes(extra.id)} />{extra.name}</label>)}</div></fieldset>}
        {!sizes && <input type="hidden" name="size" value="small" />}
        {sizes && <label className="f">Pet size<select name="size" defaultValue={size}>{SIZES.map((one) => <option key={one} value={one}>{sizeText(one, branch)}</option>)}</select></label>}
        {service && <p><strong>Needs {lengthText(visitMinutes(branch, service, chosen, size))}{branch.clean_minutes > 0 && `, plus ${lengthText(branch.clean_minutes)} for clean-up`}</strong></p>}
        <div className="two">
          <label className="f">Date<input type="date" name="day" required min={today} defaultValue={day} /></label>
          <label className="f">Time<select name="start" key={times.join()} required defaultValue={first}>{times.length ? times.map((time) => <option key={time} value={time}>{timeText(time)}</option>) : <option value="">No open time</option>}</select></label>
        </div>
        <div className="two">
          <label className="f">Customer name<input name="name" required maxLength={120} /></label>
          <label className="f">Mobile number<input name="mobile" type="tel" maxLength={30} /></label>
          <label className="f">Pet name<input name="pet" required maxLength={60} /></label>
          <label className="f">Dog or cat<select name="kind">{branch.accepts !== "cats" && <option>Dog</option>}{branch.accepts !== "dogs" && <option>Cat</option>}</select></label>
        </div>
        <label className="f">Email, if they have one<input name="email" type="email" maxLength={254} /></label>
        {service && <><h3>Price</h3><div><Line name="Base price"><strong>{peso(chosen.reduce((sum, extra) => sum + extra.price, service.price_small))}</strong></Line></div></>}
        <p className="muted small">They pay at the shop. Same price as online. Additional charges for {sizes && "size and "}coat also apply.</p>
        <p className="muted small">Before you save, tell the customer all the prices, that there is no refund if they do not come, and how you use their details.</p>
        {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
        <div className="row"><button disabled={busy || !times.length}>Save booking</button><button type="button" className="link" onClick={close}>Close</button></div>
      </Form>
    </Modal>
  );
}
