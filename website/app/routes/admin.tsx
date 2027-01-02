import { Outlet } from "react-router";
import type { Route } from "./+types/admin";
import { readInbox, requireAdmin } from "../server/admin";
import { keepBar } from "../lib/keep";
import { must } from "../server/db";
import { requireLogin, signedIn } from "../server/session";

/** See lib/keep.ts. */
export const shouldRevalidate = keepBar();
export const middleware: Route.MiddlewareFunction[] = [requireLogin, requireAdmin];

/** An administrator can also own a shop, with the same login. */
export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const [members, inbox] = await Promise.all([db.from("members").select("role").limit(1), readInbox(db)]);
  return { myShop: must(members).length > 0, unread: inbox.filter((one) => one.unread > 0).length };
}

export default function Admin() {
  return <Outlet />;
}
