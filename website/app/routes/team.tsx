import { useEffect, useState } from "react";
import { Form, Link, useFetcher, useNavigation } from "react-router";
import type { Route } from "./+types/team";
import { plural } from "../lib/format";
import { CANS } from "../lib/cans";
import { limits } from "../lib/plan";
import { usePhone } from "../lib/screen";
import { StaffPage } from "../lib/staff";
import { Modal } from "../lib/ui";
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

const NOT_SENT = "We could not send the email. The person is in the list. Press Send again there.";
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

type Person = Route.ComponentProps["loaderData"]["people"][number];
/** A table like the one of branches, with what the owner can do on the right. Adding someone opens a window and puts them in the table. */
export default function Team({ loaderData, actionData }: Route.ComponentProps) {
  const { people, branches, limit } = loaderData;
  const phone = usePhone();
  const busy = useNavigation().state !== "idle";
  const [leaving, setLeaving] = useState<Person | null>(null);
  const [adding, setAdding] = useState(false);
  // The window closes once the person is in the list.
  useEffect(() => { if (actionData && (actionData.sent || actionData.error === NOT_SENT)) setAdding(false); }, [actionData]);
  const where = (one: Person) => branches.find((branch) => branch.id === one.branch_id)?.name;
  const status = (one: Person) => (one.invited ? "Invited" : "Active");
  const sees = (one: Person) => (one.can.length ? `${one.can.length} of ${CANS.length}` : "Calendar only");
  const actions = (one: Person) => (
    <>
      <Link className="btn alt" to={`/staff/${one.user_id}`} aria-label={`Permissions for ${one.name}`}>Permissions</Link>{one.invited && <Again user={one.user_id} />}
      <button type="button" className="alt" aria-label={`Remove ${one.name}`} onClick={() => setLeaving(one)}>Remove</button>
    </>
  );
  const add = <button type="button" onClick={() => setAdding(true)}>Add a staff member</button>;
  return (
    <StaffPage on="Staff" title="Your staff" side={people.length > 0 && add}>
      {phone && people.length > 0 && <div>{add}</div>}
      {actionData?.sent && <p className="soft" role="status">We sent an invite to <strong>{actionData.sent}</strong>.</p>}
      {actionData?.error && !adding && <p className="err" role="alert">{actionData.error}</p>}
      {people.length === 0 ? (
        <section className="box stack" style={{ maxWidth: 560 }}><h2>No staff yet</h2><p>Add the people who work with you. Each person logs in with their own email, and you choose what they can see.</p><div>{add}</div></section>
      ) : phone ? people.map((one) => (
        <section key={one.user_id} className="box sbox">
          <div className="line"><h2>{one.name || "No name"}</h2><strong>{status(one)}</strong></div>
          <p style={{ overflowWrap: "anywhere" }}>{one.email}<br />{where(one)}, {one.can.length ? `${sees(one)} permissions` : "calendar only"}</p>
          <div className="acts two">{actions(one)}</div>
        </section>
      )) : (
        <table className="ctab">
          <thead><tr>{["Name", "Email", "Branch", "Permissions", "Status", "Actions"].map((one) => <th key={one} scope="col">{one}</th>)}</tr></thead>
          <tbody>{people.map((one) => (
            <tr key={one.user_id}><th scope="row">{one.name || "No name"}</th><td style={{ overflowWrap: "anywhere" }}>{one.email}</td><td>{where(one)}</td><td className="nw">{sees(one)}</td><td>{status(one)}</td>
              <td><div className="row" style={{ flexWrap: "nowrap", justifyContent: "flex-end" }}>{actions(one)}</div></td></tr>
          ))}</tbody></table>
      )}
      {people.length > 0 && <p>Each person logs in with their own email. “Invited” means they have not chosen a password yet.</p>}
      <Modal open={adding} onClose={() => setAdding(false)} label="Add a staff member">
        {limit !== null ? (
          <div className="stack"><h2>Your plan is full</h2><p>Your plan has {plural(limit, "login")}, and {limit === 1 ? "it is" : "all are"} in use. Remove someone first, or ask us to add a login.</p><div className="row"><Link className="btn" to="/messages?about=plan">Message us</Link><button type="button" className="link" onClick={() => setAdding(false)}>Close</button></div></div>
        ) : (
          <Form method="post" className="stack" preventScrollReset>
            <h2>Add a staff member</h2>
            <label className="f">Name<input name="name" required maxLength={80} /></label><label className="f">Email<input name="email" type="email" required maxLength={254} /></label>
            <label className="f">Branch<select name="branch">{branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select></label>
            <p>They get an email to choose their own password. After that, press Permissions to choose what they can do.</p>
            {actionData?.error && actionData.error !== NOT_SENT && <p className="err" role="alert">{actionData.error}</p>}
            <div className="row"><button disabled={busy}>Send invite</button><button type="button" className="link" onClick={() => setAdding(false)}>Close</button></div>
          </Form>
        )}
      </Modal>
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
