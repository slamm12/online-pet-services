import { useState } from "react";
import { Form, Link, useFetcher, useNavigation } from "react-router";
import type { Route } from "./+types/team";
import { plural } from "../lib/format";
import { limits } from "../lib/plan";
import { usePhone } from "../lib/screen";
import { StaffPage } from "../lib/staff";
import { Modal, Scroll } from "../lib/ui";
import { myShop, readMyPlan } from "../server/branch";
import { explain, isEmail, isId, must, serverDb, text } from "../server/db";
import { sendInvite } from "../server/invites";
import { signedIn, type SessionDb } from "../server/session";

/** How many logins the plan has when they are all in use, or null when one more fits. More logins cost more, so the administrator adds them. */
async function fullPlan(db: SessionDb) {
  const mine = await readMyPlan(db);
  return mine && mine.users.length >= limits(mine.plan).logins ? limits(mine.plan).logins : null;
}

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const { shop_id } = await myShop(db, "owner");
  const [people, branches, limit] = await Promise.all([db.rpc("staff_list", { p_shop: shop_id }), db.from("branches").select("id, name").order("name"), fullPlan(db)]);
  return { people: must(people), branches: must(branches), limit };
}

const NOT_SENT = "We could not send the email. Press Send again in the list above.";
const invited = async (user: string, email: string) => ((await sendInvite(user)).sent ? { error: null, sent: email } : { error: NOT_SENT, sent: null });

export async function action({ context, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const { shop_id } = await myShop(db, "owner");
  const form = await request.formData();
  const stop = (error: string) => ({ error, sent: null });
  const user = text(form, "user");
  if (user) {
    // Only someone on this shop's own staff list.
    const person = must(await db.rpc("staff_list", { p_shop: shop_id })).find((one) => one.user_id === user);
    if (!person) return stop("We cannot find that.");
    if (form.get("do") === "again") return person.invited ? invited(user, person.email) : stop(`${person.name} already has a password.`);
    const { error } = await db.rpc("remove_staff", { p_shop: shop_id, p_user: user });
    if (error) return stop(explain(error));
    const gone = await serverDb().auth.admin.deleteUser(user);
    if (gone.error) console.error(`Login was not deleted: ${gone.error.message}`);
    return { error: null, sent: null };
  }
  if (await fullPlan(db)) return stop("Your plan has no free login left.");
  const [name, email, branch] = [text(form, "name").slice(0, 80), text(form, "email").toLowerCase(), text(form, "branch")];
  if (!name || !isEmail(email)) return stop("Please fill in the name, and check the email address.");
  if (!isId(branch) || !must(await db.from("branches").select("id").eq("shop_id", shop_id).eq("id", branch)).length) return stop("Please choose a branch.");
  const server = serverDb();
  const found = must(await server.rpc("login_of", { p_email: email }))[0];
  const used = found && (found.taken || (await server.auth.admin.getUserById(found.user_id)).data.user?.last_sign_in_at);
  if (used) return stop("Someone already uses that email.");
  let id = found?.user_id;
  if (!id) {
    const made = await server.auth.admin.createUser({ email, email_confirm: true });
    if (made.error) { console.error(`Login was not made: ${made.error.message}`); return stop("We could not add this email. Please check it and try again."); }
    id = made.data.user.id;
  }
  const added = await server.from("members").insert({ user_id: id, shop_id, role: "staff", branch_id: branch, name, email });
  if (added.error) throw new Error(added.error.message);
  return invited(id, email);
}

export default function Team({ loaderData, actionData }: Route.ComponentProps) {
  const { people, branches, limit } = loaderData;
  const phone = usePhone();
  const busy = useNavigation().state !== "idle";
  const [leaving, setLeaving] = useState<(typeof people)[number] | null>(null);
  const line = (name: string) => (phone ? { "data-l": name } : {});
  return (
    <StaffPage on="Staff" title="Staff">
      <p>Each person logs in with their own email. You choose what they can see.</p>
      {people.length === 0 ? <p>No staff yet.</p> : (
        <Scroll label="Staff"><table className={phone ? "cards" : undefined} style={{ minWidth: 640 }}>
          <thead><tr><th>Name</th><th>Email</th><th>Branch</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{people.map((one) => (
            <tr key={one.user_id}><th scope="row">{one.name || "No name"}</th><td {...line("Email")} style={{ overflowWrap: "anywhere" }}>{one.email}</td><td {...line("Branch")}>{branches.find((branch) => branch.id === one.branch_id)?.name}</td><td {...line("Status")}>{one.invited ? "Invited" : "Active"}</td>
              <td><div className="row"><Link className="btn alt" to={`/staff/${one.user_id}`}>Permissions</Link>{one.invited && <Again user={one.user_id} />}<button type="button" className="alt" aria-label={`Remove ${one.name}`} onClick={() => setLeaving(one)}>Remove</button></div></td></tr>
          ))}</tbody></table></Scroll>
      )}
      {limit !== null ? (
        <section className="box stack" style={{ maxWidth: 640 }}><h2>Add a staff member</h2><p>Your plan has {plural(limit, "login")}, and {limit === 1 ? "it is" : "all are"} in use. Remove someone first, or ask us to add a login.</p><div><Link className="btn" to="/messages?about=plan">Message us</Link></div></section>
      ) : <Form method="post" className="box stack" style={{ maxWidth: 640 }} key={people.length}>
        <h2>Add a staff member</h2>
        <div className="two w"><label className="f">Name<input name="name" required maxLength={80} /></label><label className="f">Email<input name="email" type="email" required maxLength={254} /></label></div>
        <label className="f">Branch<select name="branch">{branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select></label>
        <p>They get an email to choose their own password.</p>
        {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
        <div><button disabled={busy}>Send invite</button></div>
      </Form>}
      {actionData?.sent && <p className="soft" role="status">We sent an invite to <strong>{actionData.sent}</strong>.</p>}
      <Modal open={leaving !== null} onClose={() => setLeaving(null)}>
        {leaving && (
          <Form method="post" className="stack" onSubmit={() => setLeaving(null)} preventScrollReset>
            <h2>Remove {leaving.name}?</h2><p>They can no longer log in. Bookings they added stay.</p>
            <div className="row"><button name="user" value={leaving.user_id}>Yes, remove</button><button type="button" className="alt" onClick={() => setLeaving(null)}>Go back</button></div>
          </Form>
        )}
      </Modal>
    </StaffPage>
  );
}

function Again({ user }: { user: string }) {
  const fetcher = useFetcher<typeof action>();
  const sent = fetcher.data?.sent;
  return <><button type="button" className="alt" disabled={fetcher.state !== "idle"} onClick={() => fetcher.submit({ user, do: "again" }, { method: "post" })}>{sent ? "Sent" : "Send again"}</button>{fetcher.data?.error && <span className="err" role="alert">The email was not sent.</span>}</>;
}
