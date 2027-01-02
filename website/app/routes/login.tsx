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
  // Enter always logs in, also when the browser takes the key for itself.
  useEffect(() => {
    const opened = Date.now();
    let touched = 0, wait: ReturnType<typeof setTimeout>;
    const filled = () => [...form.current!.querySelectorAll("input")].every((box) => box.value);
    const press = (event: PointerEvent) => { if (form.current!.contains(event.target as Node)) touched = Date.now(); };
    const key = (event: KeyboardEvent) => {
      if (event.key) {
        if (form.current!.contains(event.target as Node)) touched ||= Date.now();
        // A saved password can fill both boxes while the keyboard is in neither.
        if (event.key === "Enter" && !event.repeat && document.activeElement?.matches("body, h1, main")) { event.preventDefault(); form.current!.requestSubmit(); }
        return;
      }
      // Chrome's list of saved logins opens under the box and keeps Enter to itself: the page only sees the boxes being
      // filled, as a key without a name. So choosing a saved login logs in. Not when the browser fills them by itself as the page opens.
      const now = Date.now();
      if (!touched || now - touched < 400 || now - opened < 1500 || !form.current!.contains(event.target as Node)) return;
      clearTimeout(wait);
      wait = setTimeout(() => { if (form.current && filled()) form.current.requestSubmit(); }, 100);
    };
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", key);
    return () => { clearTimeout(wait); document.removeEventListener("pointerdown", press); document.removeEventListener("keydown", key); };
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
