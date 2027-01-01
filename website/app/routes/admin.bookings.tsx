import type { Route } from "./+types/admin.bookings";
import { AdminPage } from "../lib/admin";
import { BookingsList, type Found } from "../lib/bookings";
import { allShops } from "../server/admin";
import { readFilter } from "../server/bookings";
import { must } from "../server/db";
import { signedIn } from "../server/session";

/** The bookings of every shop. Only the list: a customer's phone number, email and photos stay with the shop. */
export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const filter = readFilter(url);
  const [found, shops] = await Promise.all([db.rpc("admin_visits", { p_filter: filter }), allShops(db)]);
  return { ...(must(found) as Omit<Found, "page">), page: filter.page, shops: shops.map(({ id, name }) => ({ id, name })) };
}

export default function AdminBookings({ loaderData }: Route.ComponentProps) {
  return <BookingsList data={loaderData} places={loaderData.shops} place="Shop" open={false} frame={(children) => <AdminPage on="Bookings" title="Bookings">{children}</AdminPage>} />;
}
