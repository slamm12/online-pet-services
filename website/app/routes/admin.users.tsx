import { useEffect, useRef, useState } from "react";
import { Form, Link, useNavigation } from "react-router";
import type { Route } from "./+types/admin.users";
import { AdminPage, Notice, type Result } from "../lib/admin";
import { peso } from "../lib/format";
import { bill, limits, overBy, type AdminShop } from "../lib/plan";
import { usePhone } from "../lib/screen";
import { Modal, Scroll } from "../lib/ui";
import { deleteLogin, explainAdmin, invite, newLogin, oneShop, tellOwners } from "../server/admin";
import { isEmail, text } from "../server/db";
import { signedIn } from "../server/session";

export const loader = ({ context, params }: Route.LoaderArgs) => oneShop(context.get(signedIn).db, params.shop);

export async function action({ context, params, request }: Route.ActionArgs): Promise<Result> {
  const { db } = context.get(signedIn);
  // Turns away anyone who is not an administrator, before the secret key is used below.
  const shop = await oneShop(db, params.shop);
  const form = await request.formData();
  const user = shop.users.find((one) => one.id === text(form, "user"));

  switch (text(form, "do")) {
    case "add": {
      const [name, email, role, branch] = [text(form, "name").slice(0, 80), text(form, "email").toLowerCase(), text(form, "role"), text(form, "branch")];
      if (!name || !isEmail(email)) return { error: "Please check the name and email address." };
      if (role !== "owner" && !shop.branches.some((one) => one.id === branch)) return { error: "Please choose a branch." };
      if (overBy(shop, shop.plan).logins) return { error: "This shop is over its login limit. Change the plan or remove a login first." };
      const login = await newLogin(email);
      if (login.error !== undefined) return { error: login.error };
      const { error } = await db.rpc("admin_add_user", { p_shop: shop.id, p_user: login.id, p_name: name, p_role: role, ...(role === "owner" ? {} : { p_branch: branch }) });
      if (error) {
        await deleteLogin(login.id);
        return { error: explainAdmin(error) };
      }
      const sent = await invite(login.id, email);
      const now = await oneShop(db, shop.id);
      const total = bill(now, now.plan).total;
      if (total === bill(shop, shop.plan).total) return sent;
      await tellOwners(shop, "Your monthly total changed", `We added 1 login for ${name}. The monthly total for ${shop.name} is now ${peso(total)}.`);
      return { ...sent, notice: `${sent.notice} The monthly total is now ${peso(total)}.` };
    }
    case "again":
      if (!user || user.last_login) return { error: "This person already has a password." };
      return invite(user.id, user.email);
    case "remove": {
      if (!user) return { error: "That login is already removed." };
      const { data: unused, error } = await db.rpc("admin_remove_user", { p_shop: shop.id, p_user: user.id });
      if (error) return { error: explainAdmin(error) };
      if (unused) await deleteLogin(user.id);
      return { notice: `${user.name || user.email} can no longer log in to ${shop.name}.` };
    }
  }
  return { error: "Something is missing. Please try again." };
}

export default function Users({ loaderData: shop, actionData }: Route.ComponentProps) {
  const phone = usePhone();
  const busy = useNavigation().state !== "idle";
  const hasOwner = shop.users.some((user) => user.role === "owner");
  const [role, setRole] = useState(hasOwner ? "staff" : "owner");
  const [removing, setRemoving] = useState<AdminShop["users"][number] | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (actionData?.notice) form.current?.reset(); }, [actionData]);
  const limit = limits(shop.plan).logins;
  const [over, full] = [overBy(shop, shop.plan).logins > 0, shop.users.length >= limit];
  // On a phone each row becomes a box, so every value carries its own label.
  const cell = (label: string, value: React.ReactNode, style?: React.CSSProperties) => <td data-l={label} style={style}>{value}</td>;
  return (
    <AdminPage on="Shops" title={`Users of ${shop.name}`} back={`/admin/shops/${shop.id}`}>
      <p>Owners see every branch. Staff see the calendar of their own branch. <strong>{shop.users.length} of {limit} logins used.</strong> <Link to={`/admin/shops/${shop.id}/plan`}>Change the plan</Link></p>
      {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
      <Notice result={actionData} />
      {shop.users.length === 0 ? <p><strong>No users yet.</strong> Add an owner first.</p> : (
        <Scroll label="Users"><table className={phone ? "cards" : undefined} style={{ minWidth: 640 }}>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Branch</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{shop.users.map((user) => (
            <tr key={user.id}>
              <th scope="row">{user.name || user.email}</th>{cell("Email", user.email, { overflowWrap: "anywhere" })}{cell("Role", user.role === "owner" ? "Owner" : "Staff")}{cell("Branch", user.branch ?? "All")}{cell("Status", user.last_login ? "Active" : "Invited")}
              <td><div className="row">
                {!user.last_login && <Form method="post"><input type="hidden" name="user" value={user.id} /><button className="alt" name="do" value="again" disabled={busy}>Send again</button></Form>}
                <button type="button" className="alt" aria-label={`Remove ${user.name || user.email}`} onClick={() => setRemoving(user)}>Remove</button>
              </div></td>
            </tr>
          ))}</tbody>
        </table></Scroll>
      )}
      <Form method="post" className="box stack" style={{ maxWidth: 640 }} ref={form} onReset={() => setRole("staff")}>
        <h2>Add a user</h2>
        <div className="two w">
          <label className="f">Name<input name="name" required maxLength={80} autoComplete="off" /></label>
          <label className="f">Email<input name="email" type="email" required maxLength={254} autoComplete="off" /></label>
          <label className="f">Role<select name="role" value={role} onChange={(event) => setRole(event.target.value)}><option value="staff">Staff</option><option value="owner">Owner</option></select></label>
          {role === "staff" && <label className="f">Branch<select name="branch">{shop.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>}
        </div>
        <p>{over ? "This shop is over its login limit. Change the plan or remove a login first." : full && `This shop has used all its logins, so one more adds ${peso(shop.plan.login_price)} a month to its plan.`} They get an email to choose their own password.</p>
        <div className="row"><button name="do" value="add" disabled={busy || over}>{full ? "Add a login and invite" : "Send invite"}</button></div>
      </Form>
      {removing && (
        <Modal open onClose={() => setRemoving(null)}>
          <Form method="post" className="stack" onSubmit={() => setRemoving(null)}>
            <h2>Remove {removing.name || removing.email}?</h2><p>They can no longer log in to {shop.name}. Bookings stay as they are.</p>
            <input type="hidden" name="user" value={removing.id} />
            <div className="row"><button name="do" value="remove">Remove</button><button type="button" className="alt" onClick={() => setRemoving(null)}>Keep</button></div>
          </Form>
        </Modal>
      )}
    </AdminPage>
  );
}
