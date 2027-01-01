import type { Route } from "./+types/bookings";
import { BookingsList, type Found } from "../lib/bookings";
import { StaffPage } from "../lib/staff";
import { readFilter } from "../server/bookings";
import { myShop } from "../server/branch";
import { must } from "../server/db";
import { signedIn } from "../server/session";

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const { shop_id } = await myShop(db, "owner");
  const filter = readFilter(url);
  const found = must(await db.rpc("find_visits", { p_shop: shop_id, p_filter: filter })) as Omit<Found, "page">;
  return { ...found, page: filter.page, branches: must(await db.from("branches").select("id, name").order("name")) };
}

export default function Bookings({ loaderData }: Route.ComponentProps) {
  return <BookingsList data={loaderData} places={loaderData.branches} place="Branch" open frame={(children) => <StaffPage on="Bookings" title="Bookings">{children}</StaffPage>} />;
}
