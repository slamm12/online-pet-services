import { Form, Link, Outlet } from "react-router";
import type { Route } from "./+types/staff";
import { requireLogin, signedIn } from "../server/session";

export const middleware: Route.MiddlewareFunction[] = [requireLogin];
export const loader = ({ context }: Route.LoaderArgs) => ({ email: context.get(signedIn).email });

export default function Staff({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <nav>
        <Link to="/branches">Branches</Link>
        <Form method="post" action="/logout" style={{ display: "inline" }}>{loaderData.email} <button>Log out</button></Form>
      </nav>
      <main><Outlet /></main>
    </>
  );
}
