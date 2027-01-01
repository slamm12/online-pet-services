import { redirect } from "react-router";
import type { Route } from "./+types/logout";
import { openSession } from "../server/session";

export const loader = () => redirect("/");

export async function action({ request }: Route.ActionArgs) {
  const { db, addCookies } = openSession(request);
  await db.auth.signOut({ scope: "local" });
  const headers = new Headers();
  addCookies(headers);
  return redirect("/login", { headers });
}
