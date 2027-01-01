import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/team.person";
import { StaffPage } from "../lib/staff";
import { myShop } from "../server/branch";
import { explain, isId, must, text } from "../server/db";
import { signedIn } from "../server/session";

const CANS = [["checkin", "Check in pets and save payments"], ["manage", "Add, change and cancel bookings"], ["contact", "See customer names, mobile numbers and emails"], ["dash", "See the dashboard and income"], ["list", "See and download the customer list"]];

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const { shop_id } = await myShop(db, "owner");
  const [people, branches] = await Promise.all([db.rpc("staff_list", { p_shop: shop_id }), db.from("branches").select("id, name").order("name")]);
  const person = must(people).find((one) => one.user_id === params.user);
  if (!person) throw new Response("Not found", { status: 404 });
  return { person, branches: must(branches) };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const { shop_id } = await myShop(db, "owner");
  const form = await request.formData();
  const [name, branch] = [text(form, "name"), text(form, "branch")];
  if (!isId(params.user) || !isId(branch) || !name) return { error: "Please fill in the name and the branch." };
  const { error } = await db.rpc("save_staff", { p_shop: shop_id, p_user: params.user, p_name: name, p_branch: branch, p_can: form.getAll("can").map(String) });
  return error ? { error: explain(error) } : redirect("/staff");
}

export default function Person({ loaderData, actionData }: Route.ComponentProps) {
  const { person, branches } = loaderData;
  const busy = useNavigation().state !== "idle";
  const name = person.name || "this person";
  return (
    <StaffPage on="Staff" title={`Permissions for ${name}`} back="/staff" phone>
      <p>All staff can see their branch calendar and the pets' details. Tick what else {name} can do.</p>
      <Form method="post" className="stack">
        <div>{CANS.map(([key, words]) => <label key={key} className="check"><input type="checkbox" name="can" value={key} defaultChecked={person.can.includes(key)} />{words}</label>)}</div>
        <p>{name} cannot see or do anything without a tick.</p>
        <label className="f">Name<input name="name" defaultValue={person.name} required maxLength={80} /></label>
        <label className="f">Branch<select name="branch" defaultValue={person.branch_id}>{branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select></label>
        {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
        <div className="row go"><Link className="btn alt" to="/staff">Go back</Link><button disabled={busy}>Save</button></div>
      </Form>
    </StaffPage>
  );
}
