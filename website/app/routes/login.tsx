import { useEffect, useRef } from "react";
import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/login";
import { SiteTop } from "../lib/ui";
import { isEmail, SLOW_DOWN, text, tooMany } from "../server/db";
import { hasSession, openSession, safeNext, type SessionDb } from "../server/session";

const startPage = async (db: SessionDb, url: URL) => safeNext(url.searchParams.get("next")) ?? ((await db.rpc("is_admin")).data ? "/admin" : "/branches");

/** Someone who is already logged in goes straight to their pages. */
export async function loader({ request, url }: Route.LoaderArgs) {
  if (hasSession(request)) {
    const { db, addCookies } = openSession(request);
    if ((await db.auth.getUser()).data.user) {
      const headers = new Headers();
      const next = await startPage(db, url);
      addCookies(headers);
      throw redirect(next, { headers });
    }
  }
  return { changed: url.searchParams.has("changed") };
}

export async function action({ request, url }: Route.ActionArgs) {
  if (await tooMany(request, "login")) return { error: SLOW_DOWN };
  const form = await request.formData();
  const { db, addCookies } = openSession(request);
  const email = text(form, "email");
  const { error } = isEmail(email) ? await db.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") }) : { error: true };
  if (error) return { error: "That email or password is not right." };
  const next = await startPage(db, url);
  const headers = new Headers();
  addCookies(headers);
  return redirect(next, { headers });
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const form = useRef<HTMLFormElement>(null);
  // A saved password can fill both boxes while the keyboard is in neither. Enter still logs in then.
  useEffect(() => {
    const enter = (event: KeyboardEvent) => { if (event.key === "Enter" && !event.repeat && document.activeElement?.matches("body, h1, main")) { event.preventDefault(); form.current?.requestSubmit(); } };
    document.addEventListener("keydown", enter);
    return () => document.removeEventListener("keydown", enter);
  }, []);
  const busy = useNavigation().state !== "idle";
  return (
    <>
      {/* No Log in button on top here: it would only open this page again, and look as if logging in does nothing. */}
      <SiteTop title="Log in" login={false} />
      <main id="page" className="stack phone">
        <h1>Log in</h1>
        {loaderData.changed && <p className="soft" role="status"><strong>Password changed.</strong> You can now log in with your new password.</p>}
        <Form ref={form} method="post" className="stack">
          <label className="f">Email<input name="email" type="email" required autoFocus autoComplete="username" /></label>
          <label className="f">Password<input name="password" type="password" required autoComplete="current-password" /></label>
          {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
          <div className="row"><button disabled={busy}>{busy ? "Logging in…" : "Log in"}</button><Link to="/forgot-password" style={{ padding: "10px 4px" }}>Forgot password?</Link></div>
        </Form>
        <p className="muted">For shops only. Customers can book without logging in.</p>
      </main>
    </>
  );
}
