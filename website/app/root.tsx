import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteLoaderData } from "react-router";
import type { Route } from "./+types/root";
import { paymentsArePretend } from "./server/payments";
import styles from "./app.css?url";

export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: styles }];
export const meta: Route.MetaFunction = () => [{ title: "Online Pet Services" }];
export const loader = () => ({ test: paymentsArePretend() });

export function Layout({ children }: { children: React.ReactNode }) {
  const test = useRouteLoaderData<typeof loader>("root")?.test;
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {test && <meta name="robots" content="noindex" />}
        <link rel="icon" href="data:," />
        <Meta />
        <Links />
      </head>
      <body>
        {test && <p className="test">Test website. Shops and payments are pretend, so please do not pay or use real details.</p>}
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
  return (
    <main>
      <h1>{missing ? "We can't find that page" : "Something went wrong"}</h1>
      <p>{missing ? "The link may be wrong or old. Ask the shop to send it again." : "Please try again in a few minutes. If you were paying, do not pay twice. Check your email first."}</p>
      <p><a href="/">Go to home page</a></p>
    </main>
  );
}
