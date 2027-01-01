import { useState, type ReactNode } from "react";
import { Form, Link, redirect, useNavigate, useNavigation, useSearchParams, useSubmit } from "react-router";
import type { Route } from "./+types/book.new";
import { Summary } from "../lib/booking";
import { addDays, atManila, dayKey, dayNumber, dayText, lengthText, mondayOf, peso, serviceText, SIZES, sizeText, timeText, visitMinutes, weekday, weekName, whenText, type Size } from "../lib/format";
import { useWide } from "../lib/screen";
import { Pop, Split } from "../lib/ui";
import { explain, isId, serverDb, SLOW_DOWN, text, tooMany } from "../server/db";
import { findBranch, freeTimes } from "../server/shop";

const isSize = (value: string | null): value is Size => SIZES.includes(value as Size);

export async function loader({ url }: Route.LoaderArgs) {
  const query = url.searchParams;
  const { branch, services, extras, title, open } = await findBranch(query.get("shop"));
  if (!open) throw redirect(`/book?shop=${branch.slug}`);
  const service = services.find((one) => one.id === query.get("service")) ?? null;
  const chosen = extras.filter((extra) => query.getAll("extra").includes(extra.id));
  const size = isSize(query.get("size")) ? (query.get("size") as Size) : null;
  // The time pressed on the shop's page, if any. "any" means a free stretch was pressed, so a later time that day is fine too.
  const wanted = query.get("time") && !Number.isNaN(Date.parse(query.get("time")!)) ? new Date(query.get("time")!).toISOString() : null;
  const any = query.has("any");

  let days: [string, string[]][] | null = null;
  let start: string | null = null;
  if (service && size) {
    days = await freeTimes(branch, visitMinutes(branch, service, chosen, size));
    const times = wanted ? (days.find(([day]) => day === dayKey(wanted))?.[1] ?? []) : [];
    start = (any ? (times.find((time) => Date.parse(time) >= Date.parse(wanted!)) ?? times[0]) : times.find((time) => Date.parse(time) === Date.parse(wanted ?? ""))) ?? null;
  }
  return { branch, title, services, extras, service, chosen, size, tooBig: query.get("size") === "over" && !!branch.kg_max, wanted, any, days, start };
}

export async function action({ request }: Route.ActionArgs) {
  if (await tooMany(request, "hold")) return { error: SLOW_DOWN, taken: null };
  const form = await request.formData();
  const { branch, open } = await findBranch(text(form, "shop"));
  if (!open) return { error: "This shop is not taking new online bookings right now.", taken: null };
  const [service, size, start, extras] = [text(form, "service"), text(form, "size"), text(form, "start"), form.getAll("extra").map(String)];
  if (!isId(service) || !extras.every(isId) || !isSize(size) || Number.isNaN(Date.parse(start))) return { error: "Please check your choices.", taken: null };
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
  const hold = (time: string) => {
    const form = new FormData();
    Object.entries({ shop: branch.slug, service: service!.id, size: loaderData.size!, start: time }).forEach(([name, value]) => form.set(name, value));
    loaderData.chosen.forEach((extra) => form.append("extra", extra.id));
    submit(form, { method: "post" });
  };
  const error = actionData?.error && <p className="err" role="alert">{actionData.error}</p>;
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
  if (step === "extras") return <Pop title="Extras and pet size" step={1} shop={title} close={home} back={() => go(to(""))}><Extras {...pass} /></Pop>;
  if (step === "short") return <Short {...pass} home={home} />;
  if (step === "time") return <Pop title="Pick a day and time" step={1} shop={title} close={home} back={() => go(to("extras"))}><Time {...pass} /></Pop>;
  return <Pop title="Choose a service" step={1} shop={title} close={home} back={() => go(home)}><Service {...pass} /></Pop>;
}

type Props = Data & Picker & { hold: (time: string) => void; error: ReactNode; to: (step: string) => string };

/** What was chosen before this step, sent again with the form. */
const Hidden = ({ branch, wanted, any }: Data) => (
  <><input type="hidden" name="shop" value={branch.slug} />{wanted && <input type="hidden" name="time" value={wanted} />}{any && <input type="hidden" name="any" value="1" />}</>
);
const ServiceCards = ({ services, service }: Data) => services.map((one) => (
  <label key={one.id} className="svc">
    <input type="radio" name="service" value={one.id} defaultChecked={one.id === service?.id} required />
    <span><strong>{one.name}</strong><br />{one.description && <>{one.description}<br /></>}<span className="muted">{lengthText(one.minutes)}</span></span>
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
      </>
    )}>
      {wanted && !ready && <p><strong>Your time:</strong> {dayText(wanted)}, {any && "from "}{timeText(wanted)}</p>}
      <Form method="get" className="stack" style={{ gap: 22 }} onChange={(event) => submit(event.currentTarget, { replace: true, preventScrollReset: true })}>
        <Hidden {...props} />
        <fieldset className="stack" style={{ gap: 10 }}><legend className="h" style={{ marginBottom: 10 }}>Choose a service</legend><ServiceCards {...props} /></fieldset>
        <div className="row" style={{ gap: "16px 32px", alignItems: "flex-start" }}>
          <div style={{ flex: "0 1 270px" }}>
            <label className="f">About how heavy is your pet?
              <select name="size" defaultValue={tooBig ? "over" : (size ?? "")}><option value="">Choose</option>{weights(branch).map(([value, words]) => <option key={value} value={value}>{words}</option>)}</select>
            </label>
          </div>
          {extras.length > 0 && (
            <fieldset><legend>Extras</legend><div className="opts">
              {extras.map((extra) => <label key={extra.id}><input type="checkbox" name="extra" value={extra.id} defaultChecked={chosen.some((one) => one.id === extra.id)} />{extra.name}, {peso(extra.price)}</label>)}
            </div></fieldset>
          )}
        </div>
      </Form>
      {tooBig ? (
        <div className="soft stack tight"><strong>Please call the shop first</strong><p>Pets over {branch.kg_max} kg cannot be booked online. The shop may still be able to help.</p><p className="big">{branch.phone}</p></div>
      ) : ready && days ? (
        <>
          {wanted && !props.start && <NoFit {...props} />}
          <DayTimes key={`${service.id}${size}${chosen.length}`} {...props} />
        </>
      ) : <p className="soft">{service ? "Choose your pet’s weight" : size ? "Choose a service" : "Choose a service and your pet’s weight"} to see the available times.</p>}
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
const NoTimes = ({ branch }: Data) => <p><strong>No available times in the next {branch.ahead_days} days.</strong> Please contact the shop: {branch.phone}</p>;

/** Choosing a day and a time on a computer, one week at a time. */
function DayTimes(props: Props) {
  const { branch, days, wanted, start, choose } = props;
  const open = new Map(days!);
  const first = days![0]?.[0];
  const [day, setDay] = useState<string | undefined>(wanted && open.has(dayKey(wanted)) ? dayKey(wanted) : first);
  const [week, setWeek] = useState<string>(mondayOf(day ?? dayKey()));
  if (!first) return <NoTimes {...props} />;
  const thisWeek = mondayOf(dayKey());
  const show = (monday: string) => { setWeek(monday); setDay(days!.find(([key]) => mondayOf(key) === monday)?.[0]); choose(null); };
  return (
    <>
      <section className="stack" style={{ gap: 12 }}>
        <div className="row between">
          <div><h2 className="h">Choose a day</h2><p>{weekName(week)}</p></div>
          <div className="row">
            {week > thisWeek && <button type="button" className="alt" onClick={() => show(thisWeek)}>This week</button>}
            <button type="button" className="alt" disabled={addDays(week, 7) > addDays(dayKey(), branch.ahead_days)} onClick={() => show(addDays(week, 7))}>Next week</button>
          </div>
        </div>
        <div className="seven">
          {Array.from({ length: 7 }, (_, i) => addDays(week, i)).map((one) => (
            <button key={one} type="button" className="dayb" aria-label={dayText(atManila(one))} aria-pressed={one === day} disabled={!open.has(one)} onClick={() => { setDay(one); choose(null); }}>{weekday(one)}<br /><strong>{dayNumber(one)}</strong></button>
          ))}
        </div>
      </section>
      <section className="stack" style={{ gap: 12 }}>
        {day ? (
          <>
            <h2 className="h">Choose a time for {dayText(atManila(day))}</h2>
            <div className="seven times">{open.get(day)?.map((time) => <button key={time} type="button" aria-pressed={time === start} onClick={() => choose(time)}>{timeText(time)}</button>)}</div>
            <p>These times fit your visit of {lengthText(needs(props))}.</p>
          </>
        ) : <p><strong>No available times this week.</strong></p>}
      </section>
    </>
  );
}

/* On a phone: one question on each page. */

function Service(props: Props) {
  return (
    <>
      {props.wanted && <p className="yourtime"><span>Your time</span><strong>{whenText(props.wanted)}</strong></p>}
      <Form method="get" className="stack">
        <Hidden {...props} /><input type="hidden" name="step" value="extras" />
        {props.chosen.map((extra) => <input key={extra.id} type="hidden" name="extra" value={extra.id} />)}{props.size && <input type="hidden" name="size" value={props.size} />}
        <fieldset className="stack" style={{ gap: 10 }}><legend className="sr">Service</legend><ServiceCards {...props} /></fieldset>
        <p>These are base prices. Additional charges may apply for size and coat. You will see all prices before you pay.</p>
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
        <fieldset className="stack" style={{ gap: 10 }}><legend style={{ fontSize: 20, marginBottom: 10 }}>Add to your {service!.name.toLowerCase()}</legend>
          {extras.map((extra) => (
            <label key={extra.id} className="svc"><input type="checkbox" name="extra" value={extra.id} defaultChecked={chosen.some((one) => one.id === extra.id)} />
              <span><strong>{extra.name}</strong><br /><span className="muted">{lengthText(extra.minutes)}</span></span><span><strong>{peso(extra.price)}</strong></span></label>
          ))}
        </fieldset>
      )}
      <fieldset><legend>About how heavy is your pet?</legend><p className="muted">A guess is fine. We check at the shop.</p>
        <div>{weights(branch).map(([value, words]) => <label key={value} className="check"><input type="radio" name="size" value={value} required defaultChecked={tooBig ? value === "over" : value === size} />{words}</label>)}</div>
      </fieldset>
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
  const { service, chosen, days, wanted, branch, start, choose, hold, error } = props;
  const busy = useNavigation().state !== "idle";
  const open = new Map(days ?? []);
  const first = days?.[0]?.[0];
  const [day, setDay] = useState<string | undefined>(wanted && open.has(dayKey(wanted)) ? dayKey(wanted) : first);
  const [month, setMonth] = useState<string>((day ?? dayKey()).slice(0, 7));
  if (!first || !day) return <NoTimes {...props} />;
  const start1 = new Date(`${month}-01`);
  const count = new Date(Date.UTC(start1.getUTCFullYear(), start1.getUTCMonth() + 1, 0)).getUTCDate();
  const move = (by: number) => setMonth(new Date(Date.UTC(start1.getUTCFullYear(), start1.getUTCMonth() + by, 1)).toISOString().slice(0, 7));
  return (
    <>
      <p>{serviceText({ service_name: service!.name, extras: chosen })}, {lengthText(needs(props))}</p>
      <div className="stack fit">
        <div className="row between"><h2>{start1.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
          <div className="row"><button type="button" className="alt" disabled={month <= dayKey().slice(0, 7)} onClick={() => move(-1)}>Previous</button>
            <button type="button" className="alt" disabled={addDays(`${month}-01`, count) > addDays(dayKey(), branch.ahead_days)} onClick={() => move(1)}>Next</button></div>
        </div>
        <div className="month">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((name) => <b key={name}>{name}</b>)}
          {Array.from({ length: start1.getUTCDay() }, (_, i) => <span key={i} />)}
          {Array.from({ length: count }, (_, i) => addDays(`${month}-01`, i)).map((one) => <button key={one} type="button" aria-label={dayText(atManila(one))} aria-pressed={one === day} disabled={!open.has(one)} onClick={() => { setDay(one); choose(null); }}>{dayNumber(one)}</button>)}
        </div>
        <h2>{dayText(atManila(day))}</h2>
        <div className="times">{open.get(day)?.map((time) => <button key={time} type="button" aria-pressed={time === start} onClick={() => choose(time)}>{timeText(time)}</button>)}</div>
        <p>These times fit your visit of {lengthText(needs(props))}.</p>
      </div>
      {error}
      <div className="go"><button type="button" disabled={!start || busy} onClick={() => hold(start!)}>Continue</button></div>
    </>
  );
}
