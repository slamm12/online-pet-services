import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/root";
import { looksLikePhone } from "./lib/screen";
import { SiteTop } from "./lib/ui";
import { paymentsArePretend } from "./server/payments";
import styles from "./app.css?url";

export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: styles }];
export const meta: Route.MetaFunction = () => [{ title: "Online Pet Services" }];
export const loader = ({ request }: Route.LoaderArgs) => ({ test: paymentsArePretend(), phone: looksLikePhone(request) });

export function Layout({ children }: { children: React.ReactNode }) {
  const test = useRouteLoaderData<typeof loader>("root")?.test;
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
        {test && <meta name="robots" content="noindex" />}
        <link rel="icon" href="data:," />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  const refused = isRouteErrorResponse(error) && error.status === 403;
  return (
    <><SiteTop /><main className="stack phone">
      <h1>{refused ? "You cannot open this page" : missing ? "We can't find that page" : "Something went wrong"}</h1>
      <p>{refused ? "Ask the owner if you need it." : missing ? "The link may be wrong or old. Ask the shop to send it again." : "Please try again in a few minutes. If you were paying, do not pay twice. Check your email first."}</p>
      <div>{refused ? <a className="btn" href="/branches">Back to your calendar</a> : <a className="btn" href="/">Go to home page</a>}</div>
    </main></>
  );
}
