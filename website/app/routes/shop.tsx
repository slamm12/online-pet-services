import type { ShouldRevalidateFunctionArgs } from "react-router";
import type { Route } from "./+types/shop";
import { isDay } from "../lib/format";
import Shop from "../lib/page-shop";
import { looksLikePhone } from "../lib/screen";
import { readInbox } from "../server/admin";
import { must, serverDb } from "../server/db";
import { administratorsOnlyLook, looking } from "../server/session";
import { findBranch, shopHome } from "../server/shop";

export const middleware: Route.MiddlewareFunction[] = [administratorsOnlyLook];

export async function loader({ url, params, request, context }: Route.LoaderArgs) {
  const looker = context.get(looking);
  const admin = !!looker;
  const inbox = looker && readInbox(looker);
  // On a phone the booking steps fill the screen, so the page behind them is not needed.
  let slug = url.searchParams.get("shop");
  if (params.token) slug = must(await serverDb().from("bookings").select("branches(slug)").eq("token", params.token).limit(1))[0]?.branches.slug ?? null;
  const week = url.searchParams.get("week");
  if (url.pathname !== "/book" && looksLikePhone(request)) {
    const { shop, title } = await findBranch(slug);
    return { home: null, title, admin, unread: await countNew(inbox), colors: shop.colors, icon: shop.icon };
  }
  const home = await shopHome(slug, isDay(week) ? week : null);
  if (!admin) home.needs = [];
  return { home, title: home.title, admin, unread: await countNew(inbox), colors: home.colors, icon: home.icon };
}
const countNew = async (inbox: ReturnType<typeof readInbox> | null) => ((await inbox) ?? []).filter((one) => one.unread > 0).length;
/** The page behind the booking steps stays as it is until the customer comes back to it. */
export const shouldRevalidate = ({ nextUrl }: ShouldRevalidateFunctionArgs) => nextUrl.pathname === "/book";

export default function ShopPage(props: Route.ComponentProps) {
  return <Shop {...props} />;
}
