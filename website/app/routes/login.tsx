import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/login";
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
  const headers = new Headers();
  addCookies(headers);
  return redirect(safeNext(url.searchParams.get("next")), { headers });
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  return (
    <main>
      <h1>Log in</h1>
      {loaderData.changed && <p>Your password was changed. Log in with your new password.</p>}
      <Form method="post">
        <label>Email<input name="email" type="email" required autoComplete="username" /></label>
        <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
        {actionData?.error && <p role="alert">{actionData.error}</p>}
        <button disabled={busy}>Log in</button>
      </Form>
      <p><Link to="/forgot-password">Forgot password?</Link></p>
      <p>For shops only. Customers can book without logging in.</p>
    </main>
  );
}
