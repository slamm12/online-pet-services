import { useState, type ReactNode } from "react";
import { Form, Link, redirect, useNavigate, useNavigation, useSearchParams, useSubmit } from "react-router";
import type { Route } from "./+types/book.new";
import { Summary } from "../lib/booking";
import { dayKey, dayText, lengthText, peso, serviceText, SIZES, sizeText, timeText, visitMinutes, whenText, type Size } from "../lib/format";
import { RichText } from "../lib/rich";
import { useWide } from "../lib/screen";
import type { Days } from "../lib/calendar";
import { PickTime } from "../lib/pick-time";
import { Pop, Split } from "../lib/ui";
import { explain, isId, must, serverDb, SLOW_DOWN, text, tooMany } from "../server/db";
import { looking } from "../server/session";
import { findBranch, freeTimes, goneTimes } from "../server/shop";

const isSize = (value: string | null): value is Size => SIZES.includes(value as Size);

export async function loader({ url, context }: Route.LoaderArgs) {
  const query = url.searchParams;
  const { branch, shop, services, extras: all, special, title, open } = await findBranch(query.get("shop"));
  if (!open) throw redirect(`/book?shop=${branch.slug}`);
  const { asks } = shop;
  const extras = asks.extras ? all : [];
  const service = services.find((one) => one.id === query.get("service")) ?? null;
  const chosen = extras.filter((extra) => query.getAll("extra").includes(extra.id));
  const size = !asks.size ? "small" : isSize(query.get("size")) ? (query.get("size") as Size) : null;
  // The time pressed on the shop's page, if any. "any" means a free stretch was pressed, so a later time that day is fine too.
  const wanted = query.get("time") && !Number.isNaN(Date.parse(query.get("time")!)) ? new Date(query.get("time")!).toISOString() : null;
  const any = query.has("any");

  let days: Days | null = null;
  let taken: Days = [];
  let start: string | null = null;
  if (service && size) {
    const minutes = visitMinutes(branch, service, chosen, size);
    days = await freeTimes(branch, minutes);
    taken = await goneTimes({ ...branch, special }, days, minutes, { days: branch.ahead_days, wait: branch.lead_hours * 60 });
    const times = wanted ? (days.find(([day]) => day === dayKey(wanted))?.[1] ?? []) : [];
    start = (any ? (times.find((time) => Date.parse(time) >= Date.parse(wanted!)) ?? times[0]) : times.find((time) => Date.parse(time) === Date.parse(wanted ?? ""))) ?? null;
  }
  // One more pet for a booking that is being made.
  const token = query.get("more");
  const more = token ? must(await serverDb().from("bookings").select("token, agreed_at, visits(pet_name)").eq("token", token).eq("branch_id", branch.id).limit(1))[0] : null;
  if (token && (!more || more.agreed_at)) throw redirect(more ? `/booking/${token}` : `/book?shop=${branch.slug}`);
  return { asks, admin: !!context.get(looking), more: more ? { token: more.token, pet: more.visits.length + 1 } : null, branch, title, services, extras, service, chosen, size, tooBig: !!asks.size && query.get("size") === "over" && !!branch.kg_max, wanted, any, days, taken, start };
}

export async function action({ request }: Route.ActionArgs) {
  if (await tooMany(request, "hold")) return { error: SLOW_DOWN, taken: null };
  const form = await request.formData();
  const { branch, shop, open } = await findBranch(text(form, "shop"));
  if (!open) return { error: "This shop is not taking new online bookings right now.", taken: null };
  const [service, size, start, extras] = [text(form, "service"), shop.asks.size ? text(form, "size") : "small", text(form, "start"), form.getAll("extra").map(String)];
  if (!isId(service) || !extras.every(isId) || !isSize(size) || Number.isNaN(Date.parse(start))) return { error: "Please check your choices.", taken: null };
  const more = text(form, "more");
  if (more) {
    const added = await serverDb().rpc("add_pet", { p_token: more, p_service: service, p_extras: extras, p_size: size, p_start: start });
    if (added.error?.message === "time_taken") return { error: null, taken: start };
    if (added.error && !["hold_ended", "not_found", "already_paying"].includes(added.error.message)) return { error: explain(added.error), taken: null };
    return redirect(`/booking/${more}`);
  }
  const held = await serverDb().rpc("hold_time", { p_branch: branch.id, p_service: service, p_extras: extras, p_size: size, p_start: start });
  if (held.error?.message === "time_taken") return { error: null, taken: start };
  if (held.error) return { error: explain(held.error), taken: null };
  return redirect(`/booking/${held.data}`);
}

type Data = Route.ComponentProps["loaderData"];
type Picker = { start: string | null; choose: (time: string | null) => void };

export default function NewBooking({ loaderData, actionData }: Route.ComponentProps) {
  const { branch, title, service, days } = loaderData;
  const wide = useWide();
  const [query] = useSearchParams();
  const go = useNavigate();
  const submit = useSubmit();
  // A new service or size starts again from the time pressed on the shop's page.
  const choices = [service?.id, loaderData.size, loaderData.wanted, ...loaderData.chosen.map((extra) => extra.id)].join();
  const [picked, setPicked] = useState<{ choices: string; start: string | null }>({ choices: "", start: null });
  const [seen, setSeen] = useState<unknown>(null);
  const asked = picked.choices === choices ? picked.start : loaderData.start;
  const start = days?.some(([, times]) => times.includes(asked ?? "")) ? asked : null;
  const choose = (time: string | null) => setPicked({ choices, start: time });
  const home = `/book?shop=${branch.slug}`;
  const to = (step: string) => { const next = new URLSearchParams(query); if (step) next.set("step", step); else next.delete("step"); return `?${next}`; };
  const step = wide || !service ? "" : loaderData.size ? query.get("step") ?? "" : query.get("step") ? "extras" : "";
  // Nothing to ask between the service and the time.
  const plain = !loaderData.asks.size && loaderData.extras.length === 0;
  const [refused, setRefused] = useState(false);
  const hold = (time: string) => {
    // The server refuses it too: see administratorsOnlyLook.
    if (loaderData.admin) return setRefused(true);
    const form = new FormData();
    Object.entries({ shop: branch.slug, service: service!.id, size: loaderData.size!, start: time, ...(loaderData.more && { more: loaderData.more.token }) }).forEach(([name, value]) => form.set(name, value));
    loaderData.chosen.forEach((extra) => form.append("extra", extra.id));
    submit(form, { method: "post" });
  };
  const error = refused ? <p className="err" role="alert">You are viewing this as system administrator, so you cannot book. To try a booking, open this page in a private window.</p> : actionData?.error && <p className="err" role="alert">{actionData.error}</p>;
  const pass = { ...loaderData, start, choose, hold, error, to };

  const taken = actionData?.taken && seen !== actionData ? actionData.taken : null;
  if (taken) {
    const others = (days ?? []).flatMap(([, times]) => times).filter((time) => Date.parse(time) > Date.parse(taken)).slice(0, 3);
    return (
      <Pop title="This time was just taken" shop={title} close={home} message>
        <p role="alert">Someone else chose {timeText(taken)} first. You have not paid anything.</p>
        {others.length > 0 && <h2>Other times you can pick</h2>}
        {others.map((time) => <button key={time} type="button" className="alt" onClick={() => hold(time)}>{whenText(time)}</button>)}
        <div className="go"><button type="button" onClick={() => { setSeen(actionData); choose(null); if (!wide) go(to("time"), { replace: true }); }}>See all times</button></div>
      </Pop>
    );
  }
  if (wide) return <Pop title="Service and time" step={1} shop={title} close={home}><Wide {...pass} /></Pop>;
  if (step === "extras") return <Pop title={[loaderData.extras.length > 0 && "Extras", loaderData.asks.size && "Pet size"].filter(Boolean).join(" and ").replace("Pet", loaderData.extras.length > 0 ? "pet" : "Pet") || "Your visit"} step={1} shop={title} close={home} back={() => go(to(""))}><Extras {...pass} /></Pop>;
  if (step === "short") return <Short {...pass} home={home} />;
  if (step === "time") return <Pop title="Pick a day and time" step={1} shop={title} close={home} back={() => go(to(plain ? "" : "extras"))}><Time {...pass} /></Pop>;
  return <Pop title="Choose a service" step={1} shop={title} close={home} back={() => go(loaderData.more ? `/booking/${loaderData.more.token}` : home)}><Service {...pass} /></Pop>;
}

type Props = Data & Picker & { hold: (time: string) => void; error: ReactNode; to: (step: string) => string };

/** What was chosen before this step, sent again with the form. */
const Hidden = ({ branch, wanted, any, more }: Data) => (
  <><input type="hidden" name="shop" value={branch.slug} />{more && <input type="hidden" name="more" value={more.token} />}{wanted && <input type="hidden" name="time" value={wanted} />}{any && <input type="hidden" name="any" value="1" />}</>
);
const Count = ({ more }: Data) => more && <p><strong>Pet {more.pet} of this booking</strong></p>;
const ServiceCards = ({ services, service }: Data) => services.map((one) => (
  <label key={one.id} className="svc">
    <input type="radio" name="service" value={one.id} defaultChecked={one.id === service?.id} required />
    <span><strong>{one.name}</strong><br />{one.description && <RichText text={one.description} />}<span className="muted">{lengthText(one.minutes)}</span></span>
    <span>from<br /><strong>{peso(one.price_small)}</strong></span>
  </label>
));
const weights = (branch: Data["branch"]): [string, string][] => [
  ...SIZES.filter((one) => one !== "unsure").map((one): [string, string] => [one, sizeText(one, branch)]),
  ...(branch.kg_max ? [["over", `Over ${branch.kg_max} kg`] as [string, string]] : []), ["unsure", "Not sure"],
];
const needs = ({ branch, service, chosen, size }: Data) => visitMinutes(branch, service!, chosen, size ?? "unsure");

/** Everything on one page, on a computer. */
function Wide(props: Props) {
  const { branch, extras, service, chosen, size, tooBig, wanted, any, days, start, hold, error } = props;
  const submit = useSubmit();
  const busy = useNavigation().state !== "idle";
  const ready = service && size;
  return (
    <Split side={(
      <>
        {service ? <Summary service={service.name} base={service.price_small} extras={chosen} time={start} minutes={needs(props)} amount={chosen.reduce((sum, extra) => sum + extra.price, service.price_small)} />
          : <><h2>Your booking</h2><p className="muted">Nothing chosen yet.</p></>}
        {error}
        <button type="button" disabled={!start || busy} onClick={() => hold(start!)}>Continue</button>
        {props.more && <Link className="btn alt" to={`/booking/${props.more.token}`}>Back</Link>}
      </>
    )}>
      <div className="stack steps" style={{ gap: 26 }}>
      <Count {...props} />
      {wanted && !ready && <p><strong>Your time:</strong> {dayText(wanted)}, {any && "from "}{timeText(wanted)}</p>}
      <Form method="get" className="stack" style={{ gap: 22 }} onChange={(event) => submit(event.currentTarget, { replace: true, preventScrollReset: true })}>
        <Hidden {...props} />
        <fieldset className="stack" style={{ gap: 10 }}><legend className="h" style={{ marginBottom: 10 }}>Choose a service</legend><ServiceCards {...props} /></fieldset>
        {props.asks.size && <fieldset className="stack" style={{ gap: 10 }}><legend className="h" style={{ marginBottom: 10 }}>{props.asks.size}</legend>
          <p>{props.asks.sizeHelp ?? "A guess is fine. We check at the shop."}</p>
          <div className="picks">{weights(branch).map(([value, words]) => <label key={value} className="svc"><input type="radio" name="size" value={value} defaultChecked={tooBig ? value === "over" : value === size} /><span>{words}</span></label>)}</div></fieldset>}
        {extras.length > 0 && <fieldset className="stack" style={{ gap: 10 }}><legend className="h" style={{ marginBottom: 10 }}>{props.asks.extras}</legend>{props.asks.extrasHelp && <p className="help">{props.asks.extrasHelp}</p>}
          <div className="picks">{extras.map((extra) => <label key={extra.id} className="svc"><input type="checkbox" name="extra" value={extra.id} defaultChecked={chosen.some((one) => one.id === extra.id)} /><span>{extra.name}</span><strong>{peso(extra.price)}</strong></label>)}</div></fieldset>}
      </Form>
      {tooBig ? (
        <div className="soft stack tight"><strong>Please call the shop first</strong><p>Pets over {branch.kg_max} kg cannot be booked online. The shop may still be able to help.</p><p className="big">{branch.phone}</p></div>
      ) : ready && days ? (
        <>
          {wanted && !props.start && <NoFit {...props} />}
          <PickTime key={`${service.id}${size}${chosen.length}`} {...props} days={days} minutes={needs(props)} />
        </>
      ) : <p className="soft">{service ? "Choose your pet’s weight" : !props.asks.size || size ? "Choose a service" : "Choose a service and your pet’s weight"} first. Then the days and times show here.</p>}
      </div>
    </Split>
  );
}
function NoFit(props: Props) {
  const { wanted, any, days } = props;
  // Only when the time pressed on the shop's page is too short. Not after choosing another day.
  const fits = days!.find(([day]) => day === dayKey(wanted!))?.[1] ?? [];
  if (any ? fits.length : fits.some((time) => Date.parse(time) === Date.parse(wanted!))) return null;
  return <p className="soft" role="status"><strong>{dayText(wanted!)}{!any && `, ${timeText(wanted!)}`} does not fit a visit of {lengthText(needs(props))}.</strong> Please choose another time.</p>;
}
/* On a phone: one question on each page. */

function Service(props: Props) {
  return (
    <>
      <Count {...props} />
      {props.wanted && <p className="yourtime"><span>Your time</span><strong>{whenText(props.wanted)}</strong></p>}
      <Form method="get" className="stack">
        <Hidden {...props} /><input type="hidden" name="step" value={!props.asks.size && !props.extras.length && !props.wanted ? "time" : "extras"} />
        {props.chosen.map((extra) => <input key={extra.id} type="hidden" name="extra" value={extra.id} />)}{props.size && <input type="hidden" name="size" value={props.size} />}
        <fieldset className="stack" style={{ gap: 10 }}><legend className="sr">Service</legend><ServiceCards {...props} /></fieldset>
        <p>These are base prices. Additional charges may apply for {props.asks.size && "size and "}coat. You will see all prices before you pay.</p>
        <div className="go"><button>Continue</button></div>
      </Form>
    </>
  );
}

function Extras(props: Props) {
  const { branch, extras, service, chosen, size, tooBig, wanted, start, days, hold, error, to } = props;
  const submit = useSubmit();
  const go = useNavigate();
  const busy = useNavigation().state !== "idle";
  const next = () => {
    if (tooBig) return go(`/book/call?shop=${branch.slug}`);
    if (!wanted) return go(to("time"));
    return start ? hold(start) : go(to(days?.length ? "short" : "time"));
  };
  return (
    <Form method="get" className="stack" onChange={(event) => submit(event.currentTarget, { replace: true, preventScrollReset: true })} onSubmit={(event) => { event.preventDefault(); next(); }}>
      <Hidden {...props} /><input type="hidden" name="step" value="extras" /><input type="hidden" name="service" value={service!.id} />
      {extras.length > 0 && (
        <fieldset className="stack" style={{ gap: 10 }}><legend style={{ fontSize: 20, marginBottom: 10 }}>{props.asks.extras}</legend>{props.asks.extrasHelp && <p className="help">{props.asks.extrasHelp}</p>}
          {extras.map((extra) => (
            <label key={extra.id} className="svc"><input type="checkbox" name="extra" value={extra.id} defaultChecked={chosen.some((one) => one.id === extra.id)} />
              <span><strong>{extra.name}</strong><br /><span className="muted">{lengthText(extra.minutes)}</span></span><span><strong>{peso(extra.price)}</strong></span></label>
          ))}
        </fieldset>
      )}
      {props.asks.size && <fieldset><legend>{props.asks.size}</legend><p className="muted">{props.asks.sizeHelp ?? "A guess is fine. We check at the shop."}</p>
        <div>{weights(branch).map(([value, words]) => <label key={value} className="check"><input type="radio" name="size" value={value} required defaultChecked={tooBig ? value === "over" : value === size} />{words}</label>)}</div>
      </fieldset>}
      <p className="soft"><strong>Your visit takes {lengthText(needs(props))}</strong></p>
      {error}
      <div className="go"><button disabled={busy}>{wanted ? "Continue" : "Choose a time"}</button></div>
    </Form>
  );
}

function Short(props: Props & { home: string }) {
  const { title, home, service, chosen, wanted, days, hold, error } = props;
  const all = (days ?? []).flatMap(([, times]) => times);
  const away = (time: string) => Math.abs(Date.parse(time) - Date.parse(wanted!));
  const same = all.filter((time) => dayKey(time) === dayKey(wanted!)).sort((a, b) => away(a) - away(b)).slice(0, 2).sort();
  const later = (days ?? []).filter(([day]) => day > dayKey(wanted!)).map(([, times]) => times[0]);
  const go = useNavigate();
  return (
    <Pop title="Your visit needs a longer time" shop={title} close={home} back={() => go(props.to("extras"))} message>
      <p>{serviceText({ service_name: service!.name, extras: chosen })} takes {lengthText(needs(props))}. It does not fit at {timeText(wanted!)}.</p>
      <h2>Times that fit</h2>
      {[...same, ...later].slice(0, 3).map((time) => <button key={time} type="button" className="alt" onClick={() => hold(time)}>{whenText(time)}</button>)}
      {error}
      <div className="go"><Link className="btn" to={props.to("time")}>See all times</Link></div>
    </Pop>
  );
}

function Time(props: Props) {
  const { service, chosen, days, start, hold, error } = props;
  const busy = useNavigation().state !== "idle";
  return (
    <>
      {!!days?.length && <p>{serviceText({ service_name: service!.name, extras: chosen })}, {lengthText(needs(props))}</p>}
      <PickTime {...props} days={days ?? []} minutes={needs(props)} />
      {error}
      {!!days?.length && <div className="go"><button type="button" disabled={!start || busy} onClick={() => hold(start!)}>Continue</button></div>}
    </>
  );
}
