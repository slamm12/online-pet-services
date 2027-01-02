import { useEffect, useRef, useState } from "react";
import { Form, Link, Outlet, useLocation, useNavigate } from "react-router";
import type { Route } from "../routes/+types/shop";
import { AdminTop } from "./admin";
import { arrowDays, CalNav } from "./cal-nav";
import { atManila, clock, dayNumber, dayText, longDay, monthOf, peso, timeText, weekday, weekName, whenText } from "./format";
import type { Home } from "./home";
import { keep, useKept } from "./kept";
import { useGlide } from "./motion";
import { TimeGuide, Times } from "./pick-time";
import { RichText } from "./rich";
import { useWide } from "./screen";
import { Theme } from "./theme";
import { Facebook, PageTitle, TimeLeft, ViewingAsAdmin } from "./ui";

/** A shop's booking page, with the booking steps over it. Also in the preview in Settings: see trial.tsx. */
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
      <Link className="btn ready" to={kept.link} preventScrollReset={wide}>{kept.paying ? "Continue to payment" : "Continue booking"}</Link>
      <Form method="post" action={kept.link} onSubmit={() => keep(null)} style={{ display: "contents" }}><button className="link" name="do" value="release">Start over</button></Form>
    </>
  ) : (
    <>
      {!wide && wanted && <div className="keep sel">Your time: <strong>{whenText(wanted)}</strong></div>}
      <Link className="btn ready" to={ready} preventScrollReset={wide}>{home.labels.button}</Link>
    </>
  );
  const logo = home.logo ? <img className="logo" src={home.logo} alt={`${home.title} logo`} /> : <div className="logo" aria-hidden="true">{home.code.slice(0, 2)}</div>;
  const cover = useRef<HTMLElement>(null);
  const [past, setPast] = useState(false);
  useEffect(() => {
    const look = new IntersectionObserver(([one]) => setPast(!one.isIntersecting), { rootMargin: "-90px 0px 0px" });
    look.observe(cover.current!);
    return () => look.disconnect();
  }, []);
  const hours = (
    <p className="open"><b>Open</b> {home.hours.map((line, i) => <span key={line}>{i > 0 && <br />}{line}</span>)}
      {home.special.map((one) => <span key={one.dates}><br /><strong>{one.dates}:</strong> {one.hours}</span>)}</p>
  );
  return (
    <>
      <header className={`cover ${home.photos.length ? "" : "plainc"}`} ref={cover}>
        {home.photos.length > 0 && <Photos photos={home.photos} credit={home.credit} />}
        <div className="onc">{logo}<h1>{home.title}</h1>{wide && button && <div className="doit">{button}</div>}</div>
      </header>
      {/* After the big photo is scrolled away, the name and the button stay at the top. */}
      <div className={`shead ${past ? "in" : ""}`} inert={!past} aria-hidden={!past || undefined}>{logo}<strong>{home.title}</strong>{wide && button}</div>
      <Main id={behind ? undefined : "page"} className={`stack shop ${home.colors.accent_color ? "acc" : ""} ${home.open ? "" : "noweb"} ${behind ? "bgm" : ""}`}>
        {!home.open && <div className="box"><strong>{shut}</strong>{admin && <p>{home.paused ? "You paused this shop. To open it again, press Resume in your list of shops." : `The shop still needs: ${home.needs.join(", ")}. The owner adds this in Settings.`}</p>}</div>}
        <div className="intro">
          <section className="lead">
            <h2 className="h">{home.labels.about}</h2><Help text={home.labels.about_help} />
            <RichText text={home.description || `Welcome to ${home.title}.`} />
            {home.info && <p className="pre">{home.info}</p>}
            {wide && cash}
          </section>
          <Where home={home} hours={hours} />
        </div>
        {home.open && <section className="weekcal" id="calendar">
          <FreeWeek home={home} wanted={wanted} choose={setWanted} />
        </section>}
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

/** The big photos at the top change by themselves every 5 seconds. They wait while someone points at, touches or uses them. */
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
    <div className="slides" role="group" aria-label="Shop photos" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
      onTouchStart={(event) => { touch.current = event.touches[0].clientX; setHeld(true); }}
      onTouchEnd={(event) => { const moved = event.changedTouches[0].clientX - (touch.current ?? 0); setHeld(false); if (Math.abs(moved) > 40) show(on + (moved < 0 ? 1 : -1)); }}>
      <div className="track">{photos.map(({ src, alt }, i) => <Slide key={src} on={i === on} src={i <= far || i === on ? src : undefined} alt={alt} />)}</div>
      <div className="under">
        {photos.length > 1 && <div className="dots">{photos.map(({ src }, i) => <button key={src} type="button" aria-label={`Photo ${i + 1} of ${photos.length}`} aria-current={i === on || undefined} onClick={() => show(i)} />)}</div>}
        {credit && <p className="small">Example photos. <a href="/samples/credits.html">Who made them</a></p>}
      </div>
    </div>
  );
}

/** A wide strip cut from a tall or square photo is taken lower down, where the face usually is. */
function Slide({ on, src, alt }: { on: boolean; src: string | undefined; alt: string }) {
  const photo = useRef<HTMLImageElement>(null);
  const [tall, setTall] = useState(false);
  const measure = () => { const one = photo.current; if (one?.naturalWidth) setTall(one.naturalHeight > one.naturalWidth * 0.8); };
  useEffect(measure, [src]);
  return <img ref={photo} onLoad={measure} className={`${on ? "on" : ""} ${tall ? "tall" : ""}`} src={src} alt={alt} />;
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
