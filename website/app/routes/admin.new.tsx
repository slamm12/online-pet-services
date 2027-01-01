import { Form, Link, useNavigation } from "react-router";
import type { Route } from "./+types/admin.new";
import { AdminPage, Notice, type Result } from "../lib/admin";
import { peso, plural } from "../lib/format";
import { branchCount, type PlanNumbers } from "../lib/plan";
import { deleteLogin, explainAdmin, invite, newLogin } from "../server/admin";
import { isEmail, must, text } from "../server/db";
import { signedIn, type SessionDb } from "../server/session";

const standard = async (db: SessionDb) => must(await db.rpc("admin_default_plan")) as unknown as PlanNumbers;
export const loader = ({ context }: Route.LoaderArgs) => standard(context.get(signedIn).db);

export async function action({ context, request }: Route.ActionArgs): Promise<Result & { shop?: string; name?: string }> {
  const { db } = context.get(signedIn);
  // Turns away anyone who is not an administrator, before the secret key is used below.
  await standard(db);
  const form = await request.formData();
  const [name, branch, owner, email] = [text(form, "name").slice(0, 80), text(form, "branch").slice(0, 60), text(form, "owner").slice(0, 80), text(form, "email").toLowerCase()];
  if (!name || !branch || !owner) return { error: "Please fill in every field." };
  if (!isEmail(email)) return { error: "Please check the email address." };
  const login = await newLogin(email);
  if (login.error !== undefined) return { error: login.error };
  const { data: shop, error } = await db.rpc("admin_add_shop", { p_name: name, p_branch: branch, p_owner: owner, p_email: email, p_user: login.id });
  if (error) {
    await deleteLogin(login.id);
    return { error: explainAdmin(error) };
  }
  return { ...(await invite(login.id, email)), shop, name };
}

export default function NewShop({ loaderData: plan, actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  if (actionData?.shop)
    return (
      <AdminPage title={`${actionData.name} is added`} back="/admin" phone>
        {!actionData.link && <p>{actionData.notice}</p>}
        <Notice result={actionData} />
        <p>Customers cannot book yet, because this shop has no services and prices. The owner logs in and adds them under Settings.</p>
        <div className="row"><Link className="btn" to={`/admin/shops/${actionData.shop}`}>Open client details</Link><Link className="btn alt" to="/admin">Back to shops</Link></div>
      </AdminPage>
    );
  return (
    <AdminPage title="Add a shop" back="/admin" phone>
      <p className="soft">{plan.trial_days ? `Free for ${plural(plan.trial_days, "day")}, then` : "It costs"} {peso(plan.price)} a month. You get {plural(plan.logins, "login")}, {branchCount(plan.branches)} and {plan.bookings === null ? "unlimited online bookings" : `${plural(plan.bookings, "online booking")} a month`}. (Sample price.)</p>
      <Form method="post" className="stack">
        <label className="f">Shop name<input name="name" required maxLength={80} /></label>
        <label className="f">First branch<input name="branch" required maxLength={60} placeholder="Pasig" /></label>
        <label className="f">Owner name<input name="owner" required maxLength={80} /></label>
        <label className="f">Owner email<input name="email" type="email" required maxLength={254} /></label>
        <p>The owner gets an email to choose their own password.</p>
        {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
        <div className="go"><button disabled={busy}>Create shop</button></div>
      </Form>
    </AdminPage>
  );
}
