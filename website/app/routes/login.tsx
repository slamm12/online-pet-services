import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/login";
import { SiteTop } from "../lib/ui";
import { isEmail, SLOW_DOWN, text, tooMany } from "../server/db";
import { openSession, safeNext } from "../server/session";

export const loader = ({ url }: Route.LoaderArgs) => ({ changed: url.searchParams.has("changed") });

export async function action({ request, url }: Route.ActionArgs) {
  if (await tooMany(request, "login")) return { error: SLOW_DOWN };
  const form = await request.formData();
  const { db, addCookies } = openSession(request);
  const email = text(form, "email");
  const { error } = isEmail(email) ? await db.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") }) : { error: true };
  if (error) return { error: "That email or password is not right." };
  const next = safeNext(url.searchParams.get("next")) ?? ((await db.rpc("is_admin")).data ? "/admin" : "/branches");
  const headers = new Headers();
  addCookies(headers);
  return redirect(next, { headers });
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <SiteTop />
      <main className="stack phone">
        <h1>Log in</h1>
        {loaderData.changed && <p className="soft"><strong>Password changed.</strong> You can now log in with your new password.</p>}
        <Form method="post" className="stack">
          <label className="f">Email<input name="email" type="email" required autoComplete="username" /></label>
          <label className="f">Password<input name="password" type="password" required autoComplete="current-password" /></label>
          {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
          <div className="row"><button disabled={busy}>Log in</button><Link to="/forgot-password" style={{ padding: "10px 4px" }}>Forgot password?</Link></div>
        </Form>
        <p className="muted">For shops only. Customers can book without logging in.</p>
      </main>
    </>
  );
}
