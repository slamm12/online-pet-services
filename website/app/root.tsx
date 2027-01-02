import { useEffect, useRef } from "react";
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useFetchers, useLocation, useNavigation, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/root";
import { keepList } from "./lib/keep";
import { looksLikePhone } from "./lib/screen";
import { SiteTop } from "./lib/ui";
import { paymentsArePretend } from "./server/payments";
import { hasSession } from "./server/session";
import type { loader as shop } from "./routes/shop";
import styles from "./app.css?url";

export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: styles }];
export const loader = ({ request }: Route.LoaderArgs) => ({ test: paymentsArePretend(), phone: looksLikePhone(request), inside: hasSession(request) });
/** Opening a booking over a list waits for nothing but the booking. */
export const shouldRevalidate = keepList;

export function Layout({ children }: { children: React.ReactNode }) {
  const test = useRouteLoaderData<typeof loader>("root")?.test;
  // On a shop's own pages, the tab shows the shop's logo.
  const icon = useRouteLoaderData<typeof shop>("routes/shop")?.icon;
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
        {test && <meta name="robots" content="noindex" />}
        <link rel="icon" href={icon || "data:,"} />
        <Meta />
        <Links />
      </head>
      <body>
        <a className="skip" href="#page" onClick={(event) => { event.preventDefault(); toPage(); }}>Skip to the page</a>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/** Puts the keyboard, and the screen reader with it, at the title of the page. */
function toPage() {
  const title = document.querySelector<HTMLElement>("main h1") ?? document.querySelector<HTMLElement>("main");
  if (!title) return;
  if (!title.hasAttribute("tabindex")) title.tabIndex = -1;
  title.focus({ preventScroll: true });
}

/** A thin line at the top while a page opens or something is saved. It shows only when that takes a moment. */
function Busy() {
  const moving = useNavigation().state !== "idle";
  const saving = useFetchers().some((one) => one.state !== "idle" && one.formMethod && one.formMethod !== "GET");
  return moving || saving ? <div className="busy" aria-hidden="true" /> : null;
}

export default function App() {
  // The browser does this by itself for a whole new page, but not when only the inside of the page changes.
  const { pathname } = useLocation();
  const last = useRef(pathname);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    if (document.querySelector("dialog[open]") || document.activeElement?.matches("input, select, textarea, .tabs a")) return;
    toPage();
  }, [pathname]);
  return <><Busy /><Outlet /></>;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  const refused = isRouteErrorResponse(error) && error.status === 403;
  // An administrator pressed something only customers can do, or opened a customer's booking.
  const admin = refused && error.data?.admin === true;
  const title = admin ? "Administrators cannot do this" : refused ? "You cannot open this page" : missing ? "We can't find that page" : "Something went wrong";
  return (
    <><SiteTop title={title} login={!refused} /><main id="page" className="stack phone">
      <h1>{title}</h1>
      <p>{admin ? "You are logged in as system administrator. Bookings belong to the shop and its customers. To try a booking yourself, open the page in a private window." : refused ? "Ask the owner if you need it." : missing ? "The link may be wrong or old. Ask the shop to send it again." : "Please try again in a few minutes. If you were paying, do not pay twice. Check your email first."}</p>
      <div>{admin ? <a className="btn" href="/admin">Back to shops</a> : refused ? <a className="btn" href="/branches">Back to your calendar</a> : <a className="btn" href="/">Go to home page</a>}</div>
    </main></>
  );
}
