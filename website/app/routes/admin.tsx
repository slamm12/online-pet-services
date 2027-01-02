import { Outlet } from "react-router";
import type { Route } from "./+types/admin";
import { readInbox, requireAdmin } from "../server/admin";
import { keepBar } from "../lib/keep";
import { requireLogin, signedIn } from "../server/session";

/** See lib/keep.ts. */
export const shouldRevalidate = keepBar();
export const middleware: Route.MiddlewareFunction[] = [requireLogin, requireAdmin];

export async function loader({ context }: Route.LoaderArgs) {
  const inbox = await readInbox(context.get(signedIn).db);
  return { unread: inbox.filter((one) => one.unread > 0).length };
}

export default function Admin() {
  return <Outlet />;
}
