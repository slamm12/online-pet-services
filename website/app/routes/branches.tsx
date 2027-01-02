import { Link, redirect } from "react-router";
import type { Route } from "./+types/branches";
import { plural, replyOf } from "../lib/format";
import { stillNeeded } from "../lib/settings";
import { usePhone } from "../lib/screen";
import { StaffPage } from "../lib/staff";
import { CopyButton } from "../lib/ui";
import { bookingLink, countVisits } from "../server/branch";
import { must } from "../server/db";
import { signedIn } from "../server/session";

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const [found, members] = await Promise.all([
    db.from("branches").select("id, name, slug, address, phone, notice_email, hours, services(hidden), shops(name, paused)").order("name"),
    db.from("members").select("role").limit(1),
  ]);
  const branches = must(found);
  // Staff work at one branch, so they start at its calendar.
  if (must(members)[0]?.role === "staff" && branches[0]) throw redirect(`/calendar/${branches[0].id}`);
  return Promise.all(branches.map(async ({ id, name, slug, shops: shop, services, ...branch }) => {
    return { id, name, address: branch.address, ready: stillNeeded(branch, services).length === 0, paused: shop.paused, link: bookingLink(slug), ...(await countVisits(db, id)) };
  }));
}

type Branch = Route.ComponentProps["loaderData"][number];
const status = ({ ready, paused, id, name }: Branch) => (!ready ? <Link className="err" to={`/settings/${id}`} aria-label={`Finish the settings of ${name}`}>Finish the settings</Link> : paused ? <span className="err">Stopped for now</span> : "Open");
const Copies = ({ branch: { name, link } }: { branch: Branch }) => (
  <><CopyButton text={link}>Copy link<span className="sr"> of {name}</span></CopyButton><CopyButton text={replyOf(link)}>Copy reply<span className="sr"> for {name}</span></CopyButton></>
);
const bookingPage = ({ link }: { link: string }) => new URL(link).pathname + new URL(link).search;
const Pages = ({ branch: { id, name, link } }: { branch: Branch }) => (
  <><Link className="btn alt" to={bookingPage({ link })} aria-label={`Booking page of ${name}`}>Booking page</Link><Link className="btn alt" to={`/settings/${id}`} aria-label={`Settings of ${name}`}>Settings</Link></>
);

/** A table like the administrator's list of shops, with what the owner can do on the right. */
export default function Branches({ loaderData: branches }: Route.ComponentProps) {
  const phone = usePhone();
  const calendar = ({ id, name }: Branch) => <Link className="btn alt" to={`/calendar/${id}`} aria-label={`Calendar of ${name}`}>Calendar</Link>;
  return (
    <StaffPage on="Branches" title="Your branches">
      {branches.length === 0 ? <p>Your login is not connected to a shop yet. Please contact the administrator.</p> : phone ? branches.map((branch) => (
        <section key={branch.id} className="box sbox">
          <div className="line"><h2><Link to={bookingPage(branch)} title="Open the booking page">{branch.name}</Link></h2><strong>{status(branch)}</strong></div>
          <p>{branch.address || "No address yet"}<br />{plural(branch.thisWeek, "booking")} this week, {branch.thisMonth} this month</p>
          {calendar(branch)}
          <div className="acts two"><Pages branch={branch} /><Copies branch={branch} /></div>
        </section>
      )) : (
        <table className="ctab branches">
          <thead><tr>{["Branch", "Address", "This week", "This month", "Online booking", "Actions"].map((one) => <th key={one} scope="col">{one}</th>)}</tr></thead>
          <tbody>{branches.map((branch) => (
            <tr key={branch.id}>
              <th scope="row"><Link to={bookingPage(branch)} title="Open the booking page">{branch.name}</Link></th>
              <td>{branch.address || <span className="muted">No address yet</span>}</td>
              <td className="nw">{plural(branch.thisWeek, "booking")}<span className="ex"> this week</span></td>
              <td className="nw">{plural(branch.thisMonth, "booking")}<span className="ex"> this month</span></td>
              <td>{status(branch)}</td>
              <td><div className="acts">{calendar(branch)}<Pages branch={branch} /><Copies branch={branch} /></div></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {branches.length > 0 && <p>“Copy link” is the booking link for your customers. “Copy reply” is a ready answer with that link, for Facebook.</p>}
      {branches.some((one) => one.paused) && <p className="err">New online bookings are stopped for now. Paid bookings stay.</p>}
    </StaffPage>
  );
}
