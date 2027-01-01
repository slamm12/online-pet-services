import { env } from "cloudflare:workers";
import { Link, redirect } from "react-router";
import type { Route } from "./+types/branches";
import { StaffPage, Stats } from "../lib/staff";
import { CopyButton } from "../lib/ui";
import { countVisits } from "../server/branch";
import { must } from "../server/db";
import { signedIn } from "../server/session";

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const [found, members] = await Promise.all([
    db.from("branches").select("id, name, slug, address, shops(name, paused)").order("name"),
    db.from("members").select("role").limit(1),
  ]);
  const branches = must(found);
  // Staff work at one branch, so they start at its calendar.
  if (must(members)[0]?.role === "staff" && branches[0]) throw redirect(`/calendar/${branches[0].id}`);
  return Promise.all(branches.map(async ({ id, name, slug, address, shops: shop }) => {
    return { id, name, address, paused: shop.paused, link: `${env.APP_URL}/book?shop=${slug}`, ...(await countVisits(db, id)) };
  }));
}

export default function Branches({ loaderData }: Route.ComponentProps) {
  return (
    <StaffPage on="Branches" title="Your branches">
      {loaderData.length === 0 && <p>Your login is not connected to a shop yet. Please contact the administrator.</p>}
      <div className="cols">
        {loaderData.map((branch) => (
          <section key={branch.id} className="box stack">
            <div><h2>{branch.name}</h2><p>{branch.address || "No address yet"}</p></div>
            <Stats week={branch.thisWeek} month={branch.thisMonth} />
            {branch.paused && <p className="err">New online bookings are stopped for now. Paid bookings stay.</p>}
            <p>Booking link<br /><strong><a href={branch.link} style={{ overflowWrap: "anywhere" }}>{branch.link.replace("https://", "")}</a></strong></p>
            <div className="row">
              <CopyButton text={branch.link}>Copy link</CopyButton>
              <CopyButton text={`Hi! You can see our prices and available times, and book online here: ${branch.link}\nYou pay with QR Ph. To pay in cash, call or visit us.`}>Copy Facebook reply</CopyButton>
            </div>
            <div className="row"><Link className="btn" to={`/calendar/${branch.id}`}>Open calendar</Link><Link className="btn alt" to={new URL(branch.link).pathname + new URL(branch.link).search}>See booking page</Link></div>
          </section>
        ))}
      </div>
    </StaffPage>
  );
}
