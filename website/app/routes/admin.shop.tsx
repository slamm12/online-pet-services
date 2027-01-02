import type { ReactNode } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/admin.shop";
import { AdminPage, OverNote, tel, type Result } from "../lib/admin";
import { dayKey, longDay, peso, shortWhen } from "../lib/format";
import { bill, limits, PAUSE_REASONS, subscription } from "../lib/plan";
import { usePhone } from "../lib/screen";
import { explainAdmin, oneShop, readThread, tellOwners } from "../server/admin";
import { isId, text } from "../server/db";
import { signedIn } from "../server/session";
import { Scroll } from "../lib/ui";

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const [shop, thread] = await Promise.all([oneShop(db, params.shop), readThread(db, params.shop)]);
  // The newest ones first.
  return { shop, said: thread?.messages.slice(-8).reverse() ?? [] };
}

/** The buttons on the list of shops save here. The page below only shows the shop and saves nothing. */
export async function action({ context, params, request }: Route.ActionArgs): Promise<Result> {
  const { db } = context.get(signedIn);
  const shop = await oneShop(db, params.shop);
  const form = await request.formData();
  const before = bill(shop, shop.plan).total;
  const failed = (error: { message: string }) => ({ error: explainAdmin(error) });

  switch (text(form, "do")) {
    case "resume": {
      const { error } = await db.rpc("admin_set_paused", { p_shop: shop.id, p_paused: false });
      return error ? failed(error) : { notice: `${shop.name} is taking bookings again.` };
    }
    case "pause": {
      const reason = text(form, "reason");
      const message = text(form, "message").slice(0, 500);
      if (!PAUSE_REASONS.includes(reason)) return { error: "Please choose a reason." };
      const { error } = await db.rpc("admin_set_paused", { p_shop: shop.id, p_paused: true, p_reason: reason });
      if (error) return failed(error);
      const late = reason === PAUSE_REASONS[0];
      const told = await tellOwners(shop, `Online booking is paused for ${shop.name}`,
        `Customers cannot book ${shop.name} online for now.\n\nReason: ${reason}.${late ? ` ${peso(before)} ${shop.plan.due_on <= dayKey() ? "was" : "is"} due on ${longDay(shop.plan.due_on)}.` : ""}${message && `\n${message}`}\n\nHow to resume: ${
          late ? `Pay ${peso(before)}, then tell us. We turn online booking back on after we get your payment.` : "Tell us when you are ready. We will turn online booking back on."
        }\n\nBookings already made stay in place, and you can still log in.`);
      return { notice: `${shop.name} is paused. ${told}` };
    }
    case "branch": {
      const name = text(form, "name").slice(0, 60);
      const { data: id, error } = await db.rpc("admin_add_branch", { p_shop: shop.id, p_name: name, p_address: text(form, "address").slice(0, 200), p_phone: text(form, "phone").slice(0, 40) });
      if (error || !isId(id)) return failed(error ?? { message: "not_found" });
      const now = await oneShop(db, shop.id);
      const total = bill(now, now.plan).total;
      if (total === before) return { notice: `The ${name} branch is added.` };
      return { notice: `The ${name} branch is added. ${await tellOwners(shop, "Your monthly total changed", `We added the ${name} branch. The monthly total for ${shop.name} is now ${peso(total)}.`)}` };
    }
    case "payment": {
      const amount = Number(text(form, "amount") || NaN);
      if (!Number.isInteger(amount) || amount < 0 || amount > 1e7) return { error: "Please check the amount." };
      const { error } = await db.rpc("admin_record_payment", { p_shop: shop.id, p_due: text(form, "due"), p_amount: amount, p_how: text(form, "how") });
      if (error) return failed(error);
      return { notice: `Monthly fee of ${shop.name} saved. Next due ${longDay((await oneShop(db, shop.id)).plan.due_on)}.` };
    }
  }
  return { error: "Something is missing. Please try again." };
}

const none = (words = "Not added yet") => <span className="muted">{words}</span>;
const List = ({ rows }: { rows: [string, ReactNode][] }) => <dl className="kv">{rows.map(([name, value]) => [<dt key={name}>{name}</dt>, <dd key={`${name}-value`}>{value || none()}</dd>])}</dl>;

export default function ClientPage({ loaderData: { shop, said } }: Route.ComponentProps) {
  const { client, plan, users, payments } = shop;
  const phone = usePhone();
  const call = (number: string) => <a href={tel(number)}>{number}</a>;
  const reach = <div className="trio">{client.mobile ? <a className="btn alt" href={tel(client.mobile)}>Call</a> : <button type="button" className="alt" disabled>Call</button>}
    {client.email ? <a className="btn alt" href={`mailto:${client.email}`}>Email</a> : <button type="button" className="alt" disabled>Email</button>}<Link className="btn" to={`/admin/messages/${shop.id}`}>Message</Link></div>;
  const seen = users.filter((user) => user.role === "owner" && user.last_login).map((user) => user.last_login!).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1);
  const facebook = client.facebook && /^(https?:\/\/)?([a-z]+\.)?facebook\.com\//i.test(client.facebook) ? `https://${client.facebook.replace(/^https?:\/\//i, "")}` : null;
  return (
    <AdminPage on="Shops" title={shop.name} back="/admin" head={false} viewing={shop} tab="Details">
      {!phone && <><div><Link to="/admin">Back to shops</Link></div><h1 tabIndex={-1}>{shop.name}</h1></>}
      <OverNote shop={shop} />
      {phone && reach}
      <div className="duo">
        <section className="box"><div className="boxh"><h2>Contact details</h2></div>
          <List rows={[
            ["Owner", client.owner_name], ["Mobile number", client.mobile && call(client.mobile)], ["Email", client.email && <a href={`mailto:${client.email}`}>{client.email}</a>],
            ["Best way to reach", client.best_way + (client.best_time && `, ${client.best_time[0].toLowerCase()}${client.best_time.slice(1)}`)],
            ["Second contact", (client.second_name || client.second_mobile) && <>{client.second_name}{client.second_name && client.second_mobile && ", "}{client.second_mobile && call(client.second_mobile)}</>],
            ["Facebook page", facebook ? <a href={facebook} target="_blank" rel="noopener noreferrer">{client.facebook}</a> : client.facebook],
          ]} />{!phone && reach}</section>
        <section className="box"><div className="boxh"><h2>Subscription</h2></div>
          <List rows={[
            ["Client since", longDay(client.client_since)], ["Subscription", `${subscription(shop)}, ${peso(bill(shop, plan).total)} a month`],
            ...(shop.paused && plan.paused_reason ? [["Why it is paused", plan.paused_reason] as [string, ReactNode]] : []),
            ["Next payment due", longDay(plan.due_on)], ["Last payment", payments[0] ? `${longDay(payments[0].paid_on)}, ${peso(payments[0].amount)}` : none("None recorded yet")],
            ["Logins", `${users.length} of ${limits(plan).logins}`], ["Owner last logged in", seen ? longDay(dayKey(seen)) : none("Not yet")],
          ]} /></section>
      </div>
      <section className="stack tight"><h2>Branches</h2><Scroll label="Branches"><table className="btab" style={{ minWidth: 0 }}>
        <thead><tr><th scope="col">Branch</th><th scope="col">Phone number</th><th scope="col" style={{ textAlign: "left" }}>Website</th></tr></thead>
        <tbody>{shop.branches.map((branch) => <tr key={branch.id}><th scope="row">{branch.name}</th><td>{branch.phone || none()}</td><td style={{ textAlign: "left" }}><Link to={`/book?shop=${branch.slug}`} style={{ overflowWrap: "anywhere" }}>/book?shop={branch.slug}</Link></td></tr>)}</tbody>
      </table></Scroll></section>
      <div className="duo"><section className="box"><div className="boxh"><h2>Description</h2></div>
        <p className="pre">{client.about || none()}</p><p className="small muted">Only you can see this.</p></section>
        <section className="box"><div className="boxh"><h2>Messages</h2><Link className="btn alt" to={`/admin/messages/${shop.id}`}>{said.length ? "Open messages" : "Write a message"}</Link></div>
          {said.length ? <div className="msgs">{said.map((one) => <div key={one.id}><span>{shortWhen(one.at)}</span><strong>{one.from_us ? "You" : client.owner_name || "Owner"}</strong><span className="pre">{one.words}</span></div>)}</div> : <p>No messages yet.</p>}</section></div>
    </AdminPage>
  );
}
