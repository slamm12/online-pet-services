import { Link } from "react-router";
import type { Route } from "./+types/your-plan";
import { longDay, peso, plural } from "../lib/format";
import { bill, limits, subscription } from "../lib/plan";
import { usePhone } from "../lib/screen";
import { StaffPage } from "../lib/staff";
import { Line, Scroll } from "../lib/ui";
import { myShop, readMyPlan } from "../server/branch";
import { signedIn } from "../server/session";

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "owner");
  return (await readMyPlan(db))!;
}

export default function YourPlan({ loaderData: mine }: Route.ComponentProps) {
  const { plan, paused, bookings } = mine;
  const { lines, total } = bill(mine, plan);
  const above = plan.bookings === null ? 0 : Math.max(0, bookings - plan.bookings);
  const phone = usePhone();
  const change = <Link className="btn" to="/messages?about=plan">Message us to change this</Link>;
  const row = (title: string, used: number, limit: number, included: number, extra: number, price: number) => (
    <tr><th scope="row">{title}</th><td><strong>{used} of {limit}</strong></td><td>{included}</td><td>{extra ? `${extra}, ${peso(extra * price)} a month` : "None"}</td><td>{peso(price)} a month</td></tr>
  );
  return (
    <StaffPage on="Your plan" title="Your plan" side={change}>
      <p>{paused ? "New online bookings are stopped for now." : `${subscription(mine)}.`} {plan.in_trial ? "First" : "Next"} payment due {longDay(plan.due_on)}.</p>
      {phone && <div>{change}</div>}
      <Scroll label="What you use"><table style={{ minWidth: 820 }}>
        <thead><tr><th>What</th><th>You use</th><th>Included</th><th>Extra you added</th><th>Price for one more</th></tr></thead>
        <tbody>
          {row("Logins", mine.users.length, limits(plan).logins, plan.logins, plan.extra_logins, plan.login_price)}
          {row("Branches", mine.branches.length, limits(plan).branches, plan.branches, plan.extra_branches, plan.branch_price)}
          <tr><th scope="row">Online bookings this month</th><td><strong>{bookings}{plan.bookings !== null && ` of ${plan.bookings}`}</strong></td><td>{plan.bookings ?? "No limit"}</td><td>{above ? `${above}, ${peso(above * plan.booking_price)}` : "None"}</td>
            <td>{plan.bookings !== null && `${peso(plan.booking_price)} each. `}Cancelled ones do not count.</td></tr>
        </tbody>
      </table></Scroll>
      <div className="cols">
        <section className="box stack"><h2>Your monthly total</h2>
          <div>{lines.map(([name, amount]) => <Line key={name} name={name}>{amount < 0 ? `less ${peso(-amount)}` : peso(amount)}</Line>)}<Line name="Total each month" className="total">{peso(total)}</Line><p className="small muted">Sample prices, not final.</p></div>
          <p className="muted">Customers pay no fee.</p></section>
      </div>
      <p>If you pay more than {plural(plan.grace_days, "day")} late, we may stop new bookings. Paid bookings stay.</p>
    </StaffPage>
  );
}
