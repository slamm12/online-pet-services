import { Link } from "react-router";
import type { Route } from "./+types/ready";
import { replyOf } from "../lib/format";
import { stillNeeded } from "../lib/settings";
import { StaffPage } from "../lib/staff";
import { CopyButton } from "../lib/ui";
import { bookingLink, myBranch, myShop } from "../server/branch";
import { signedIn } from "../server/session";

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "owner");
  const branch = await myBranch(db, params.branch);
  return { id: branch.id, name: branch.title, paused: branch.shops.paused, needed: stillNeeded(branch, branch.services), link: bookingLink(branch.slug), slug: branch.slug };
}

/** The end of setup: the shop can take bookings, so this gives it what it needs to share. */
export default function Ready({ loaderData }: Route.ComponentProps) {
  const { id, name, paused, needed, link, slug } = loaderData;
  const back = <Link className="btn alt" to="/branches">Back to branches</Link>;
  if (needed.length)
    return (
      <StaffPage branch={id} on="Settings" title={`${name} is not ready yet`} phone>
        <p>Your changes are saved. Customers cannot book until these are filled in:</p>
        <ul>{needed.map(([what, where]) => <li key={what}><Link to={`/settings/${id}/${where}`}>{what[0].toUpperCase() + what.slice(1)}</Link></li>)}</ul><div className="row">{back}</div>
      </StaffPage>
    );
  return (
    <StaffPage branch={id} on="Settings" title={`${name} is ready`} phone>
      <p>{paused ? "New online bookings are stopped for now, so customers cannot book yet." : "Customers can book online now."} Share the link on the shop's Facebook page.</p>
      <section className="box stack"><h2>Booking link</h2><p><strong><a href={link} style={{ overflowWrap: "anywhere" }}>{link.replace("https://", "")}</a></strong></p><div><CopyButton text={link}>Copy link</CopyButton></div></section>
      <section className="box stack"><h2>Facebook reply</h2><p>Use this as the automatic reply on the shop's Facebook page.</p><div className="soft pre" style={{ overflowWrap: "anywhere" }}>{replyOf(link)}</div><div><CopyButton text={replyOf(link)}>Copy Facebook reply</CopyButton></div></section>
      <div className="row"><Link className="btn" to={`/book?shop=${slug}`}>See booking page</Link>{back}</div>
    </StaffPage>
  );
}
