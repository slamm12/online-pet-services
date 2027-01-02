import { Outlet } from "react-router";
import type { Route } from "./+types/staff";
import { Theme, type Colors } from "../lib/theme";
import { serviceAsks } from "../lib/settings";
import { planNotes } from "../lib/plan";
import { myBell, readMyPlan } from "../server/branch";
import { keepBar } from "../lib/keep";
import { must } from "../server/db";
import { requireLogin, shopsOnly, signedIn } from "../server/session";

/** See lib/keep.ts. */
export const shouldRevalidate = keepBar();
export const middleware: Route.MiddlewareFunction[] = [requireLogin, shopsOnly];

/** Who is logged in and what they may see. The bar and menu in lib/staff.tsx use it. */
export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const [members, branches, asks, plan, messages, bell] = await Promise.all([
    db.from("members").select("role, name, can, shops(name, questions, button_color, button_text, page_color, text_color)").limit(1),
    db.from("branches").select("id, name, shops(name)").order("name"),
    db.from("visits").select("branch_id").not("ask_starts_at", "is", null).gt("ask_starts_at", new Date().toISOString()),
    readMyPlan(db), db.rpc("messages_waiting"), myBell(db, 21),
  ]);
  const member = must(members)[0];
  const { name: shop = "", questions = [], ...colors } = member?.shops ?? {};
  const waiting: Record<string, number> = {};
  must(asks).forEach((ask) => { waiting[ask.branch_id] = (waiting[ask.branch_id] ?? 0) + 1; });
  return {
    /** How many customers wait for an answer about a new time, by branch. */
    asks: waiting, bell,
    notes: plan ? planNotes(plan) : [], messages: must(messages),
    /** Whether this shop asks for the weight. Without it, a service has one price and length. */
    sizes: serviceAsks(questions).size !== null,
    shop, colors: member ? (colors as Colors) : null, owner: member?.role === "owner", name: member?.name ?? "", can: member?.can ?? [],
    branches: must(branches).map((branch) => ({ id: branch.id, name: branch.name, title: `${branch.shops.name} ${branch.name}` })),
  };
}

export default function Staff({ loaderData }: Route.ComponentProps) {
  return <><Theme colors={loaderData.colors} /><Outlet /></>;
}
