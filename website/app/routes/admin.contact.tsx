import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/admin.contact";
import { AdminPage } from "../lib/admin";
import { dayKey, isDay } from "../lib/format";
import { explainAdmin, oneShop } from "../server/admin";
import { isEmail, text } from "../server/db";
import { signedIn } from "../server/session";

export const loader = ({ context, params }: Route.LoaderArgs) => oneShop(context.get(signedIn).db, params.shop);

const WAYS = ["Mobile", "Email"];
const FIELDS = { owner_name: 80, mobile: 40, best_time: 80, second_name: 80, second_mobile: 40, facebook: 200 };

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const shop = await oneShop(db, params.shop);
  const form = await request.formData();
  const [email, since, way] = [text(form, "email"), text(form, "client_since"), text(form, "best_way")];
  if (!text(form, "owner_name") || !text(form, "mobile")) return { error: "Please fill in the owner's name and mobile number." };
  if (!isEmail(email)) return { error: "Please check the email address." };
  if (!isDay(since) || since > dayKey()) return { error: "Please check the date in Client since." };
  const { error } = await db.rpc("admin_save_client", { p_shop: shop.id, p_client: {
    ...Object.fromEntries(Object.entries(FIELDS).map(([name, length]) => [name, text(form, name).slice(0, length)])),
    email, client_since: since, best_way: WAYS.includes(way) ? way : WAYS[0], about: text(form, "about").slice(0, 2000),
  } });
  return error ? { error: explainAdmin(error) } : redirect("/admin");
}

export default function Contact({ loaderData: { name, client }, actionData }: Route.ComponentProps) {
  const back = "/admin";
  const field = (key: keyof typeof FIELDS, label: string, more: React.ComponentProps<"input"> = {}) => <label className="f">{label}<input name={key} maxLength={FIELDS[key]} defaultValue={client[key]} {...more} /></label>;
  return (
    <AdminPage on="Shops" title={`Contact details for ${name}`} back={back}>
      <Form method="post" className="stack">
        <div className="duo">
          <div className="stack">
            {field("owner_name", "Owner name", { required: true })}{field("mobile", "Mobile number", { type: "tel", required: true })}
            <label className="f">Email for contact<input name="email" type="email" required maxLength={254} defaultValue={client.email} /></label>
            <label className="f">Best way to reach<select name="best_way" defaultValue={client.best_way}>{WAYS.map((one) => <option key={one}>{one}</option>)}</select></label>
            {field("best_time", "Best time to reach (optional)", { placeholder: "After 2 PM" })}
          </div>
          <div className="stack">
            {field("second_name", "Second contact (optional)")}{field("second_mobile", "Second contact’s mobile number (optional)", { type: "tel" })}{field("facebook", "Facebook page (optional)")}
            <label className="f">Client since<input name="client_since" type="date" required max={dayKey()} defaultValue={client.client_since} /></label>
            <label className="f">Description (only you can see this)<textarea name="about" rows={4} maxLength={2000} defaultValue={client.about} /></label>
            <p>Changing the email here does not change how the owner logs in.</p>
          </div>
        </div>
        {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
        <div className="row"><button disabled={useNavigation().state !== "idle"}>Save</button><Link className="btn alt" to={back}>Cancel</Link></div>
      </Form>
    </AdminPage>
  );
}
