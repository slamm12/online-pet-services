import { limits, type AdminShop, type Plan, type PlanNumbers } from "./plan";
import { Scroll } from "./ui";

const Num = ({ name, label, value, min = 0, none }: { name: string; label: string; value: number | null; min?: number; none?: boolean }) =>
  <input className="n" type="number" name={name} aria-label={label} defaultValue={value ?? ""} min={min} max={1000000} required={!none} placeholder={none ? "No limit" : undefined} />;

/** The numbers of a plan: for one shop with "shop", or the default plan for new shops without it. */
export function PlanTable({ plan, shop, now }: { plan: PlanNumbers; shop?: AdminShop; now?: Plan }) {
  const row = (title: string, one: string, included: "logins" | "branches", price: "login_price" | "branch_price", extra: "extra_logins" | "extra_branches", used: number) => (
    <tr>
      <th scope="row">{title}</th>
      <td><Num name={included} label={`${title} included`} value={plan[included]} min={1} /></td>
      <td><Num name={price} label={`Price for each extra ${one}`} value={plan[price]} /></td>
      {now ? <><td><Num name={extra} label={`Extra ${title.toLowerCase()}`} value={(plan as Plan)[extra]} /></td><td>{used} of {limits(now)[included]}</td></> : <td>a month</td>}
    </tr>
  );
  return (
    <Scroll label="What the plan includes"><table style={{ minWidth: shop ? 860 : 680 }}>
      <thead><tr><th>What</th><th>Included</th><th>Price for one more (₱)</th>{shop ? <><th>Extra added</th><th>In use now</th></> : <th><span className="sr">What it means</span></th>}</tr></thead>
      <tbody>
        {row("Logins", "login", "logins", "login_price", "extra_logins", shop?.users.length ?? 0)}
        {row("Branches", "branch", "branches", "branch_price", "extra_branches", shop?.branches.length ?? 0)}
        <tr>
          <th scope="row">Online bookings a month</th>
          <td><Num name="bookings" label="Online bookings included" value={plan.bookings} none /></td>
          <td><Num name="booking_price" label="Fee for each extra booking" value={plan.booking_price} /></td>
          {shop ? <><td>Counted for you</td><td>{shop.bookings}</td></> : <td>for each booking</td>}
        </tr>
      </tbody>
    </table></Scroll>
  );
}

export function PlanPrices({ plan, trialOver }: { plan: PlanNumbers; trialOver?: boolean }) {
  const field = (name: "price" | "trial_days" | "grace_days" | "discount", label: string, max = 1000000, disabled = false) =>
    <label className="f">{label}<input type="number" name={name} min={0} max={max} required disabled={disabled} defaultValue={plan[name]} /></label>;
  return (
    <section className="box stack"><h2>Price and dates</h2><div className="two w">
      {field("price", "Monthly price (₱)")}
      {field("trial_days", trialOver ? "Free trial (days), already over" : "Free trial (days)", 365, trialOver)}
      {field("grace_days", "Days they can pay late", 365)}
      {field("discount", "Discount each month (₱)")}
      <label className="f">Discount ends, empty for no end<input type="date" name="discount_ends" defaultValue={plan.discount_ends ?? ""} /></label>
    </div></section>
  );
}
