import { Form, Link, redirect, useNavigation, useSubmit } from "react-router";
import type { Route } from "./+types/book.new";
import { atManila, dayKey, dayText, isDay, lengthText, peso, SIZES, sizeText, timeText, whenText, type Size } from "../lib/format";
import { explain, isId, serverDb, SLOW_DOWN, text, tooMany } from "../server/db";
import { findBranch, freeTimes, visitMinutes } from "../server/shop";

const isSize = (value: string | null): value is Size => SIZES.includes(value as Size);

export async function loader({ url }: Route.LoaderArgs) {
  const query = url.searchParams;
  const { branch, shop, services, extras, title } = await findBranch(query.get("shop"));
  if (shop.paused) throw redirect(`/book?shop=${branch.slug}`);
  if (query.get("size") === "over" && branch.kg_max) throw redirect(`/book/call?shop=${branch.slug}`);

  const service = services.find((one) => one.id === query.get("service"));
  const chosen = extras.filter((extra) => query.getAll("extra").includes(extra.id));
  const size = isSize(query.get("size")) ? (query.get("size") as Size) : null;
  // The time pressed on the shop's page, if any.
  const wanted = query.get("time") && !Number.isNaN(Date.parse(query.get("time")!)) ? new Date(query.get("time")!).toISOString() : null;

  let fit = null;
  if (service && size) {
    const minutes = visitMinutes(branch, service, chosen, size);
    const days = await freeTimes(branch, minutes);
    const asked = isDay(query.get("day")) ? query.get("day") : wanted && dayKey(wanted);
    const day = days.find(([key]) => key === asked) ?? days[0];
    const fits = wanted !== null && days.some(([, times]) => times.some((time) => Date.parse(time) === Date.parse(wanted)));
    fit = { minutes, days: days.map(([key]) => key), day: day?.[0] ?? null, times: day?.[1] ?? [], fits };
  }
  return { branch, title, services, extras, fit, wanted, service: service?.id, size, chosen: chosen.map((extra) => extra.id) };
}

export async function action({ request }: Route.ActionArgs) {
  if (await tooMany(request, "hold")) return { error: SLOW_DOWN };
  const form = await request.formData();
  const { branch } = await findBranch(text(form, "shop"));
  const [service, size, start, extras] = [text(form, "service"), text(form, "size"), text(form, "start"), form.getAll("extra").map(String)];
  if (!start) return { error: "Please choose a time." };
  if (!isId(service) || !extras.every(isId) || !isSize(size) || Number.isNaN(Date.parse(start))) return { error: "Please check your choices." };
  const held = await serverDb().rpc("hold_time", { p_branch: branch.id, p_service: service, p_extras: extras, p_size: size, p_start: start });
  if (held.error) return { error: explain(held.error) };
  return redirect(`/booking/${held.data}`);
}

export default function NewBooking({ loaderData, actionData }: Route.ComponentProps) {
  const { branch, title, services, extras, fit, wanted, service, size, chosen } = loaderData;
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  return (
    <main>
      <p><Link to={`/book?shop=${branch.slug}`}>Back to {title}</Link></p>
      <h1>Service and time</h1>
      <p>Step 1 of 4</p>
      {actionData?.error && <p role="alert">{actionData.error}</p>}
      {wanted && !fit && <p>Your time: <strong>{whenText(wanted)}</strong></p>}

      <Form method="get" onChange={(event) => {
        // Show new times as soon as the service and the weight are both chosen.
        const data = new FormData(event.currentTarget);
        if (data.get("service") && data.get("size")) submit(event.currentTarget, { replace: true, preventScrollReset: true });
      }}>
        <input type="hidden" name="shop" value={branch.slug} />
        {wanted && <input type="hidden" name="time" value={wanted} />}
        <fieldset>
          <legend>Choose a service</legend>
          {services.map((one) => (
            <label key={one.id}>
              <input type="radio" name="service" value={one.id} defaultChecked={one.id === service} required /> <strong>{one.name}</strong>, from {peso(one.price_small)}, {lengthText(one.minutes)}<br />{one.description}
            </label>
          ))}
        </fieldset>
        {extras.length > 0 && (
          <fieldset>
            <legend>Extras</legend>
            {extras.map((extra) => <label key={extra.id}><input type="checkbox" name="extra" value={extra.id} defaultChecked={chosen.includes(extra.id)} /> {extra.name}, {peso(extra.price)}</label>)}
          </fieldset>
        )}
        <label>
          About how heavy is your pet? A guess is fine. We check at the shop.
          <select name="size" defaultValue={size ?? ""} required>
            <option value="" disabled>Choose</option>
            {SIZES.filter((one) => one !== "unsure").map((one) => <option key={one} value={one}>{sizeText(one, branch)}</option>)}
            {branch.kg_max && <option value="over">Over {branch.kg_max} kg</option>}
            <option value="unsure">Not sure</option>
          </select>
        </label>
        {fit?.day && (
          <label>
            Choose a day
            <select name="day" key={fit.day} defaultValue={fit.day}>{fit.days.map((day) => <option key={day} value={day}>{dayText(atManila(day))}</option>)}</select>
          </label>
        )}
        <button>{fit ? "Update times" : "Show times"}</button>
      </Form>

      {fit && (
        <Form method="post">
          <input type="hidden" name="shop" value={branch.slug} />
          <input type="hidden" name="service" value={service} />
          <input type="hidden" name="size" value={size ?? ""} />
          {chosen.map((id) => <input key={id} type="hidden" name="extra" value={id} />)}
          {wanted && !fit.fits && <p role="alert">{whenText(wanted)} does not fit a visit of {lengthText(fit.minutes)}. Please choose another time.</p>}
          {fit.day ? (
            <fieldset key={fit.day + fit.minutes}>
              <legend>Choose a time for {dayText(atManila(fit.day))}</legend>
              <p>These times fit your visit of {lengthText(fit.minutes)}.</p>
              <div className="times">
                {fit.times.map((time) => (
                  <label key={time}><input type="radio" name="start" value={time} required defaultChecked={!!wanted && Date.parse(time) === Date.parse(wanted)} /> {timeText(time)}</label>
                ))}
              </div>
            </fieldset>
          ) : <p>No available times in the next {branch.ahead_days} days. Please call the shop: {branch.phone}</p>}
          {fit.day && <button disabled={busy}>Continue</button>}
        </Form>
      )}
    </main>
  );
}
