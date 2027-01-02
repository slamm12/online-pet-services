import { RichText } from "../lib/rich";
import { useEffect, useRef, useState } from "react";
import { Form, Link, Outlet, useLocation, useNavigate, type ShouldRevalidateFunctionArgs } from "react-router";
import type { Route } from "./+types/shop";
import { atManila, clock, dayNumber, dayText, isDay, longDay, peso, timeText, weekday, weekName, whenText, monthOf } from "../lib/format";
import { keep, useKept } from "../lib/kept";
import { looksLikePhone, useWide } from "../lib/screen";
import { TimeGuide, Times } from "../lib/pick-time";
import { useGlide } from "../lib/motion";
import { arrowDays, CalNav } from "../lib/cal-nav";
import { AdminTop } from "../lib/admin";
import { Theme } from "../lib/theme";
import { Facebook, TimeLeft, PageTitle, ViewingAsAdmin } from "../lib/ui";
import { must, serverDb } from "../server/db";
import { readInbox } from "../server/admin";
import { administratorsOnlyLook, looking } from "../server/session";
import { findBranch, shopHome, type Home } from "../server/shop";

export const middleware: Route.MiddlewareFunction[] = [administratorsOnlyLook];

export async function loader({ url, params, request, context }: Route.LoaderArgs) {
  const looker = context.get(looking);
  const admin = !!looker;
  const inbox = looker && readInbox(looker);
  // On a phone the booking steps fill the screen, so the page behind them is not needed.
  let slug = url.searchParams.get("shop");
  if (params.token) slug = must(await serverDb().from("bookings").select("branches(slug)").eq("token", params.token).limit(1))[0]?.branches.slug ?? null;
  const week = url.searchParams.get("week");
  if (url.pathname !== "/book" && looksLikePhone(request)) {
    const { shop, title } = await findBranch(slug);
    return { home: null, title, admin, unread: await countNew(inbox), colors: shop.colors, icon: shop.icon };
  }
  const home = await shopHome(slug, isDay(week) ? week : null);
  if (!admin) home.needs = [];
  return { home, title: home.title, admin, unread: await countNew(inbox), colors: home.colors, icon: home.icon };
}
const countNew = async (inbox: ReturnType<typeof readInbox> | null) => ((await inbox) ?? []).filter((one) => one.unread > 0).length;
/** The page behind the booking steps stays as it is until the customer comes back to it. */
export const shouldRevalidate = ({ nextUrl }: ShouldRevalidateFunctionArgs) => nextUrl.pathname === "/book";

export default function Shop({ loaderData: { home, title, admin, unread, colors } }: Route.ComponentProps) {
  const behind = useLocation().pathname !== "/book";
  const wide = useWide();
  return (
    <>
      <Theme colors={colors} shopPage />
      {admin && <section className="adm" aria-label="System administrator"><AdminTop unread={unread} /><ViewingAsAdmin title={title} /></section>}
      {!behind && home && <PageTitle title={home.title} />}
      <Outlet />
      {home && (!behind || wide) && <div inert={behind} aria-hidden={behind || undefined}><ShopHome home={home} behind={behind} admin={admin} /></div>}
    </>
  );
}

function ShopHome({ home, behind, admin }: { home: Home; behind: boolean; admin: boolean }) {
  const wide = useWide();
  const mine = useKept(home.slug);
  // A time kept before logging in as administrator cannot be booked now.
  const kept = admin ? null : mine;
  const [wanted, setWanted] = useState<string | null>(null);
  const Main = behind ? "div" : "main";
  const shut = home.paused ? "This shop is not taking new online bookings right now. Paid bookings stay." : "This shop is not open for online booking yet.";
  const ready = `/book/new?shop=${home.slug}${!wide && wanted ? `&time=${encodeURIComponent(wanted)}` : ""}`;
  const cash = <p><strong>Paying in cash?</strong> Call or visit us to book. Same price.</p>;
  const button = !home.open ? null : kept ? (
    <>
      <div className="keep"><strong>Your time is kept for <TimeLeft until={kept.until} /></strong><br />{kept.when}</div>
      <Link className="btn ready" to={kept.link}>{kept.paying ? "Continue to payment" : "Continue booking"}</Link>
      <Form method="post" action={kept.link} onSubmit={() => keep(null)} style={{ display: "contents" }}><button className="link" name="do" value="release">Start over</button></Form>
    </>
  ) : (
    <>
      {!wide && wanted && <div className="keep sel">Your time: <strong>{whenText(wanted)}</strong></div>}
      <Link className="btn ready" to={ready}>{home.labels.button}</Link>
    </>
  );
  const hours = (
    <p className="open"><b>Open</b> {home.hours.map((line, i) => <span key={line}>{i > 0 && <br />}{line}</span>)}
      {home.special.map((one) => <span key={one.dates}><br /><strong>{one.dates}:</strong> {one.hours}</span>)}</p>
  );
  return (
    <>
      <header className="shead">
        {home.logo ? <img className="logo" src={home.logo} alt={`${home.title} logo`} /> : <div className="logo" aria-hidden="true">{home.code.slice(0, 2)}</div>}
        <div><h1>{home.title}</h1></div>
        {wide && button}
      </header>
      <Main id={behind ? undefined : "page"} className={`stack shop ${home.colors.accent_color ? "acc" : ""} ${home.open ? "" : "noweb"} ${behind ? "bgm" : ""}`}>
        {!home.open && <div className="box"><strong>{shut}</strong>{admin && <p>{home.paused ? "You paused this shop. To open it again, press Resume in your list of shops." : `The shop still needs: ${home.needs.join(", ")}. The owner adds this in Settings.`}</p>}</div>}
        <div className="intro">
          <section className="lead">
            <h2 className="h">{home.labels.about}</h2><Help text={home.labels.about_help} />
            <RichText text={home.description || `Welcome to ${home.title}.`} />
            {home.info && <p className="pre">{home.info}</p>}
            {wide && cash}
          </section>
          {home.photos.length > 0 ? <Photos photos={home.photos} credit={home.credit} /> : wide && (
            <div className="pics few"><div className="soft nopic">{home.logo ? <img className="logo" src={home.logo} alt="" /> : <div className="logo" aria-hidden="true">{home.code.slice(0, 2)}</div>}No shop photos yet</div></div>
          )}
          <Where home={home} hours={hours} />
        </div>
        {(home.prices.length > 0 || !wide) && <section className="offer">
          {home.prices.length > 0 && (
            <>
              <h2 className="h">{home.labels.services}</h2><Help text={home.labels.services_help} />
              <ul className="strip" style={{ "--c": home.prices.length < 7 ? home.prices.length : Math.min(6, Math.ceil(home.prices.length / 2)) } as React.CSSProperties}>
                {home.prices.map((one) => <li key={one.name}><span>{one.name}</span><strong>{one.from && <small>from </small>}{peso(one.price)}</strong></li>)}
              </ul>
              <p>Additional charges may apply for {home.sizes && "size and "}coat.</p>
            </>
          )}
          {!wide && cash}
        </section>}
        {home.open && <section className="weekcal" id="calendar">
          <FreeWeek home={home} wanted={wanted} choose={setWanted} />
        </section>}
        {button && !wide && <div className="last">{button}</div>}
      </Main>
    </>
  );
}

/** What the shop wrote to explain a part of its page. */
const Help = ({ text }: { text: string }) => text && <p className="help">{text}</p>;

/** The map, the address and the open hours. Google finds the place by the exact point in the shop's own map link, or else by the address. */
function Where({ home, hours }: { home: Home; hours: React.ReactNode }) {
  const point = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(home.map) ?? /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(home.map);
  const place = encodeURIComponent(point ? `${point[1]},${point[2]}` : home.address);
  return (
    <section className="where">
      <h2 className="h">{home.address ? home.labels.where : "Open hours"}</h2>{home.address && <Help text={home.labels.where_help} />}
      {home.address && <iframe title={`Map of ${home.title}`} src={`https://www.google.com/maps?q=${place}&z=16&output=embed`} loading="lazy" referrerPolicy="no-referrer" allowFullScreen />}
      <div className="facts">
        {home.address && <div><p><strong>{home.address}</strong></p>
          <a className="btn alt" href={home.map || `https://www.google.com/maps/search/?api=1&query=${place}`} target="_blank" rel="noopener noreferrer">Open in Google Maps</a></div>}
        <div>{hours}<p>{home.phone && <a href={`tel:${home.phone.replace(/[^+\d]/g, "")}`}>{home.phone}</a>}{home.facebook && <><br /><Facebook page={home.facebook} /></>}</p></div>
      </div>
    </section>
  );
}

/** Shop photos change by themselves every 5 seconds. They wait while someone points at or touches them. */
function Photos({ photos, credit }: { photos: Home["photos"]; credit: boolean }) {
  const [on, setOn] = useState(0);
  const [held, setHeld] = useState(false);
  const touch = useRef<number | null>(null);
  // Only the photo on screen and the next one are loaded, so the page opens fast.
  const [far, setFar] = useState(0);
  useEffect(() => setFar((old) => Math.max(old, on + 1)), [on]);
  const show = (next: number) => setOn((next + photos.length) % photos.length);
  useEffect(() => {
    if (held || photos.length < 2 || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const timer = setTimeout(() => setOn((on + 1) % photos.length), 5000);
    return () => clearTimeout(timer);
  }, [on, held, photos.length]);
  return (
    <div className={`pics ${photos.length < 2 ? "few" : ""}`} role="group" aria-label="Shop photos">
      <div className="track" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onTouchStart={(event) => { touch.current = event.touches[0].clientX; setHeld(true); }}
        onTouchEnd={(event) => { const moved = event.changedTouches[0].clientX - (touch.current ?? 0); setHeld(false); if (Math.abs(moved) > 40) show(on + (moved < 0 ? 1 : -1)); }}>
        {photos.map(({ src, alt }, i) => <img key={src} className={i === on ? "on" : ""} src={i <= far || i === on ? src : undefined} alt={alt} />)}
      </div>
      <div className="dots">{photos.map(({ src }, i) => <button key={src} type="button" aria-label={`Photo ${i + 1} of ${photos.length}`} aria-current={i === on || undefined} onClick={() => show(i)} />)}</div>
      {credit && <p className="small muted">Example photos. <a href="/samples/credits.html">Who made them</a></p>}
    </div>
  );
}

function FreeWeek({ home, wanted, choose }: { home: Home; wanted: string | null; choose: (time: string | null) => void }) {
  const wide = useWide();
  const glide = useGlide<HTMLDivElement>(home.week);
  const [asked, setAsked] = useState<string | null>(null);
  const navigate = useNavigate();
  const go = (day: string) => { setAsked(day); void navigate(`/book?shop=${home.slug}&week=${day}`, { preventScrollReset: true }); };
  const open = home.days.filter((one) => one.times.length > 0);
  const day = open.find((one) => one.day === asked) ?? open[0];
  // A new week clears the time chosen on a phone.
  useEffect(() => choose(null), [home.week, choose]);
  const [from, to] = home.axis;
  const lines = (to - from) / 60;
  const place = (minute: number) => (100 * (minute - from)) / (to - from);
  return (
    <>
      <div className="calhead">
        <div><h2 className="h">{home.labels.times}</h2><p className="dates">{weekName(home.week)}</p><Help text={home.labels.times_help} /></div>
        {wide && <TimeGuide />}
        <CalNav unit="week" on={home.on} go={go} min={home.today} max={home.last} limit={`This shop takes online bookings until ${longDay(home.last)}. Later months are not open yet.`} />
      </div>
      {!day && <div className="row none"><strong>No available times this week.</strong>{home.nextFree && <button type="button" className="alt" onClick={() => go(home.nextFree!)}>Go to the next free day, {dayText(atManila(home.nextFree))}</button>}</div>}
      {wide ? (
        <div ref={glide} className="wk" style={{ "--hours": lines } as React.CSSProperties}>
          <div className="ax" aria-hidden="true">{Array.from({ length: lines + 1 }, (_, i) => <span key={i} style={{ top: `${(100 * i) / lines}%` }}>{clock(from + i * 60)}</span>)}</div>
          {home.days.map(({ day, parts, taken, why }) => (
            <div key={day} className={`wd ${day === home.today ? "now" : ""} ${why ? "shutc" : ""}`}>
              <div className="wh">{weekday(day)} <strong>{dayNumber(day)}</strong></div>
              <div className="wb">
                {why && <span className="why">{why}</span>}
                {taken.map((part) => (
                  <div key={part.start} className="tkn gone" style={{ top: `${place(part.start)}%`, height: `${place(part.end) - place(part.start)}%` }}>
                    <span>{clock(part.start)}{part.end - part.start >= 75 ? <><br />to {clock(part.end)}</> : <span className="sr"> to {clock(part.end)}</span>}<span className="sr">, taken</span></span>
                  </div>
                ))}
                {parts.map((part) => (
                  <Link key={part.time} className={`btn free can ${part.end - part.start <= 30 ? "tiny" : ""}`} to={`/book/new?shop=${home.slug}&time=${encodeURIComponent(part.time)}&any=1`}
                    aria-label={`${dayText(atManila(day))}, ${clock(part.start)} to ${clock(part.end)}, available`} style={{ top: `${place(part.start)}%`, height: `${place(Math.max(part.end, part.start + 30)) - place(part.start)}%` }}>
                    <span>{clock(part.start)}{part.end - part.start >= 75 && <><br />to {clock(part.end)}</>}</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div ref={glide} className="seven week" onKeyDown={arrowDays}>
            {home.days.map((one) => (
              <button key={one.day} type="button" data-day={one.day} className={`dayb ${one.times.length ? "can" : one.full.length ? "gone" : ""}`} aria-pressed={one.day === day?.day} disabled={one.times.length === 0}
                onClick={() => { setAsked(one.day); choose(null); }}>{weekday(one.day)}<br /><span className="sr">{monthOf(one.day)} </span><strong>{dayNumber(one.day)}</strong>{one.times.length === 0 && <span className="sr">, {one.why ?? "fully booked"}</span>}</button>
            ))}
          </div>
          {day && (
            <>
              <h3 className="hd">{dayText(atManila(day.day))}</h3>
              <TimeGuide /><Times free={day.times} taken={day.full} start={wanted} choose={(time) => choose(time === wanted ? null : time)} />
            </>
          )}
        </>
      )}
    </>
  );
}
