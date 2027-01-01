import { Link } from "react-router";
import type { Route } from "./+types/book";
import { addDays, atManila, dayKey, dayText, hoursText, isDay, mondayOf, peso, timeText } from "../lib/format";
import { findBranch, freeTimes } from "../server/shop";

export async function loader({ url }: Route.LoaderArgs) {
  const found = await findBranch(url.searchParams.get("shop"));
  const { shop, branch, services } = found;
  const open = !shop.paused && services.length > 0;
  // The home page shows times that fit the shortest visit. The next step checks the full visit.
  const days = open ? await freeTimes(branch, Math.min(...services.map((service) => service.minutes))) : [];
  const asked = url.searchParams.get("week");
  const week = mondayOf(isDay(asked) ? asked : (days[0]?.[0] ?? dayKey()));
  const inWeek = days.filter(([day]) => mondayOf(day) === week);
  return {
    ...found, open, week, hours: hoursText(branch.hours), days: inWeek,
    before: days.some(([day]) => day < week), after: days.some(([day]) => day >= addDays(week, 7)),
  };
}

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: loaderData?.title ?? "Online Pet Services" }];

export default function ShopPage({ loaderData }: Route.ComponentProps) {
  const { title, shop, branch, services, extras, open, days, week, before, after, hours } = loaderData;
  return (
    <main>
      <h1>{title}</h1>
      {open ? <p><Link to={`/book/new?shop=${branch.slug}`}>Ready for booking</Link></p> : <p role="alert">This shop is not taking new online bookings right now. Paid bookings stay.</p>}
      <h2>About us</h2>
      <p className="pre">{shop.description}</p>
      {branch.info && <p className="pre">{branch.info}</p>}
      <p>{branch.address}<br />{branch.phone}{branch.map_url && <><br /><a href={branch.map_url}>Open the map</a></>}</p>
      <p>Paying in cash? Call or visit us to book. Same price.</p>

      <h2>Services and prices</h2>
      <table>
        <tbody>
          {services.map((service) => <tr key={service.id}><th scope="row">{service.name}</th><td>from {peso(service.price_small)}</td></tr>)}
          {extras.map((extra) => <tr key={extra.id}><th scope="row">{extra.name}</th><td>{peso(extra.price)}</td></tr>)}
        </tbody>
      </table>
      <p>Additional charges may apply for size and coat.</p>

      <h2>{open ? "Available times" : "Open hours"}</h2>
      <p>{hours.map((line) => <span key={line}>{line}<br /></span>)}</p>
      {open && (
        <>
          <p>Week of {dayText(atManila(week))}</p>
          {days.length === 0 && <p>No available times this week.</p>}
          {days.map(([day, times]) => (
            <section key={day}>
              <h3>{dayText(atManila(day))}</h3>
              <ul className="times">
                {times.map((time) => <li key={time}><Link to={`/book/new?shop=${branch.slug}&time=${encodeURIComponent(time)}`}>{timeText(time)}</Link></li>)}
              </ul>
            </section>
          ))}
          <nav>
            {before && <Link to={`?shop=${branch.slug}&week=${addDays(week, -7)}`} preventScrollReset>Last week</Link>}
            {after && <Link to={`?shop=${branch.slug}&week=${addDays(week, 7)}`} preventScrollReset>Next week</Link>}
          </nav>
        </>
      )}
    </main>
  );
}
