import { Form, Link, redirect } from "react-router";
import type { Route } from "./+types/new-password";
import { SLOW_DOWN, tooMany } from "../server/db";
import { openSession } from "../server/session";

const SHORTEST = 8;
export const loader = ({ url }: Route.LoaderArgs) => ({ key: url.searchParams.get("key") ?? "" });

// The link is used up only when the form is sent, so email programs that open links first do not waste it.
export async function action({ request }: Route.ActionArgs) {
  if (await tooMany(request, "password")) return { error: SLOW_DOWN, expired: false };
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  if (password.length < SHORTEST) return { error: `Use at least ${SHORTEST} characters.`, expired: false };
  if (password !== form.get("again")) return { error: "The two passwords are not the same.", expired: false };
  const { db } = openSession(request);
  const link = await db.auth.verifyOtp({ type: "recovery", token_hash: String(form.get("key") ?? "") });
  if (link.error) return { error: null, expired: true };
  const saved = await db.auth.updateUser({ password });
  if (saved.error && saved.error.code !== "same_password") {
    console.error(`Password was not changed: ${saved.error.message}`);
    return { error: "We could not save that password. Ask for a new link and try a different one.", expired: false };
  }
  // Anyone still logged in with the old password is logged out.
  await db.auth.signOut({ scope: "global" });
  return redirect("/login?changed=1");
}

export default function NewPassword({ loaderData, actionData }: Route.ComponentProps) {
  if (!loaderData.key || actionData?.expired)
    return (
      <main>
        <h1>This link has expired</h1>
        <p>The link works once, for 1 hour. <Link to="/forgot-password">Ask for a new one</Link>.</p>
      </main>
    );
  return (
    <main>
      <h1>Choose a new password</h1>
      <Form method="post">
        <input type="hidden" name="key" value={loaderData.key} />
        <label>New password, at least {SHORTEST} characters<input name="password" type="password" required minLength={SHORTEST} autoComplete="new-password" /></label>
        <label>Type it again<input name="again" type="password" required minLength={SHORTEST} autoComplete="new-password" /></label>
        {actionData?.error && <p role="alert">{actionData.error}</p>}
        <button>Save password</button>
      </Form>
    </main>
  );
}
