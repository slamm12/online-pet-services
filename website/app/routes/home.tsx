import { Link, useRouteLoaderData } from "react-router";
import { SiteTop } from "../lib/ui";
import type { loader as rootLoader } from "../root";
import { toOwnPages } from "../server/session";
import type { Route } from "./+types/home";

/** This page is for shops that do not use the site yet. Someone who is logged in goes to their own pages. */
export async function loader({ request, url }: Route.LoaderArgs) {
  await toOwnPages(request, url);
  return null;
}

const STEPS = [["Set up your shop", "Add services, prices and open hours."], ["Share your link", "Send it to customers on Facebook."], ["Get paid bookings", "Each one shows on your calendar."]];

export default function Home() {
  const test = useRouteLoaderData<typeof rootLoader>("root")?.test;
  return (
    <>
      <SiteTop title="Online booking for pet groomers" />
      <main id="page" className="stack">
        <section className="hero">
          <div className="stack">
            <h1>Online booking for pet groomers</h1>
            <p style={{ fontSize: 19 }}>Customers pick a time and pay with QR Ph. You see it on your calendar.</p>
            <div className="row"><Link className="btn" to="/request-demo">Request a demo</Link>{test && <Link to="/book?shop=happy-paws-makati" style={{ padding: "10px 4px" }}>See a sample shop</Link>}</div>
          </div>
          <div className="mini" aria-hidden="true">
            <div className="box"><strong>Your customer picks a time</strong><div className="g"><span>9 AM</span><span className="on">10 AM</span><span>11 AM</span></div></div>
            <div className="box"><strong>You see it on your calendar</strong><div className="g"><span /><span className="on">Choco</span><span /><span>Luna</span><span /><span>Max</span></div></div>
          </div>
        </section>
        <section className="cols" id="how">{STEPS.map(([title, text]) => <div key={title}><h2>{title}</h2><p>{text}</p></div>)}</section>
      </main>
    </>
  );
}
