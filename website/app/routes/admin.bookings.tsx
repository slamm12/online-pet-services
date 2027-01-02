import type { Route } from "./+types/admin.bookings";
import { AdminPage } from "../lib/admin";
import { BookingsList, type Found } from "../lib/bookings";
import { oneShop } from "../server/admin";
import { readFilter } from "../server/bookings";
import { must } from "../server/db";
import { signedIn } from "../server/session";

/** A shop's bookings, to look at. A customer's mobile number, email, answers and photos stay with the shop: the database does not send them here. */
export async function loader({ context, params, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const shop = await oneShop(db, params.shop);
  const filter = readFilter(url);
  return { ...(must(await db.rpc("admin_visits", { p_shop: shop.id, p_filter: filter })) as Omit<Found, "page">), page: filter.page, shop };
}

export default function AdminBookings({ loaderData }: Route.ComponentProps) {
  const { shop } = loaderData;
  return <BookingsList data={loaderData} branches={shop.branches} open={false} frame={(children) => <AdminPage on="Shops" title={`Bookings of ${shop.name}`} back="/admin" viewing={shop} tab="Bookings">{children}</AdminPage>} />;
}
