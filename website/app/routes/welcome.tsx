import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/welcome";
import { PasswordFields, SHORTEST, SiteTop } from "../lib/ui";
import { serverDb, SLOW_DOWN, tooMany } from "../server/db";
import { findInvite } from "../server/invites";

export async function loader({ params, request }: Route.LoaderArgs) {
  const member = (await tooMany(request, "password")) ? null : await findInvite(params.key);
  return { email: member?.email, place: member && `${member.shops.name} ${member.branches?.name ?? ""}` };
}

// The link is used up only when the form is sent, so email programs that open links first do not waste it.
export async function action({ params, request }: Route.ActionArgs) {
  if (await tooMany(request, "password")) return { error: SLOW_DOWN };
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  if (password.length < SHORTEST) return { error: `Use at least ${SHORTEST} characters.` };
  if (password !== form.get("again")) return { error: "The two passwords are not the same." };
  const member = await findInvite(params.key);
  if (!member) return { error: "This invite no longer works. Ask the owner to send it again." };
  const db = serverDb();
  const { error } = await db.auth.admin.updateUserById(member.user_id, { password });
  if (error) {
    console.error(`Password was not saved: ${error.message}`);
    return { error: "We could not save that password. Please try a different one." };
  }
  const used = await db.from("invites").delete().eq("user_id", member.user_id);
  if (used.error) throw new Error(used.error.message);
  return redirect("/login?changed=1");
}

export default function Welcome({ loaderData, actionData }: Route.ComponentProps) {
  const { email, place } = loaderData;
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <SiteTop title={email ? "Set your password" : "This invite no longer works"} />
      <main id="page" className="stack phone">
        {!email ? (
          <><h1>This invite no longer works</h1><p>An invite works once, for 7 days. Ask the owner to send it again.</p><div><Link className="btn" to="/login">I already have a password</Link></div></>
        ) : (
          <><h1>Set your password</h1><div className="box"><strong>{place}</strong><br />Your email: {email}</div>
            <Form method="post" className="stack"><PasswordFields />
              {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
              <div><button disabled={busy}>Save password</button></div></Form></>
        )}
      </main>
    </>
  );
}
