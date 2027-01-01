import { Outlet } from "react-router";
import type { Route } from "./+types/staff";
import { Theme, type Colors } from "../lib/theme";
import { must } from "../server/db";
import { requireLogin, signedIn } from "../server/session";

export const middleware: Route.MiddlewareFunction[] = [requireLogin];

/** Who is logged in and what they may see. The bar and menu in lib/staff.tsx use it. */
export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const [members, branches] = await Promise.all([
    db.from("members").select("role, name, shops(name, button_color, button_text, page_color, text_color)").limit(1),
    db.from("branches").select("id, name, shops(name)").order("name"),
  ]);
  const member = must(members)[0];
  const { name: shop = "", ...colors } = member?.shops ?? {};
  return {
    shop, colors: member ? (colors as Colors) : null, owner: member?.role === "owner", name: member?.name ?? "",
    branches: must(branches).map((branch) => ({ id: branch.id, name: branch.name, title: `${branch.shops.name} ${branch.name}` })),
  };
}

export default function Staff({ loaderData }: Route.ComponentProps) {
  return <><Theme colors={loaderData.colors} /><Outlet /></>;
}
