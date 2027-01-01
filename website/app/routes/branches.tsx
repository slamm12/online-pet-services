import { env } from "cloudflare:workers";
import { Link } from "react-router";
import type { Route } from "./+types/branches";
import { addDays, atManila, dayKey, mondayOf } from "../lib/format";
import { must } from "../server/db";
import { signedIn } from "../server/session";

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const today = dayKey();
  const week = mondayOf(today);
  const month = today.slice(0, 8) + "01";
  const nextMonth = addDays(month, 32).slice(0, 8) + "01";
  const branches = must(await db.from("branches").select("id, name, slug, shops(name, paused)").order("name"));
  const count = async (branch: string, from: string, to: string) => {
    const { count, error } = await db.from("visits").select("id", { count: "exact", head: true }).eq("branch_id", branch)
      .in("status", ["booked", "done", "no_show"]).gte("starts_at", atManila(from)).lt("starts_at", atManila(to));
    if (error) throw new Error(error.message);
    return count ?? 0;
  };
  return Promise.all(branches.map(async ({ id, name, slug, shops: shop }) => {
    const [thisWeek, thisMonth] = await Promise.all([count(id, week, addDays(week, 7)), count(id, month, nextMonth)]);
    return { id, name: `${shop.name} ${name}`, paused: shop.paused, link: `${env.APP_URL}/book?shop=${slug}`, thisWeek, thisMonth };
  }));
}

export default function Branches({ loaderData }: Route.ComponentProps) {
  return (
    <>
      <h1>Branches</h1>
      {loaderData.length === 0 && <p>Your login is not connected to a shop yet. Please contact the administrator.</p>}
      {loaderData.map((branch) => (
        <section key={branch.id}>
          <h2><Link to={`/calendar/${branch.id}`}>{branch.name}</Link></h2>
          {branch.paused && <p>New online bookings are paused.</p>}
          <p>Bookings this week: {branch.thisWeek}<br />Bookings this month: {branch.thisMonth}<br />Booking link: <a href={branch.link}>{branch.link}</a></p>
        </section>
      ))}
    </>
  );
}
