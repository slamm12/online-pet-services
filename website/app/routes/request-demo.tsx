import { Form, Link, useNavigation } from "react-router";
import type { Route } from "./+types/request-demo";
import { SiteTop } from "../lib/ui";
import { isEmail, must, serverDb, SLOW_DOWN, text, tooMany } from "../server/db";

export async function action({ request }: Route.ActionArgs) {
  if (await tooMany(request, "demo")) return { error: SLOW_DOWN };
  const form = await request.formData();
  const ask = { person: text(form, "person").slice(0, 80), shop: text(form, "shop").slice(0, 80), email: text(form, "email"), mobile: text(form, "mobile").slice(0, 40), city: text(form, "city").slice(0, 80), words: text(form, "words").slice(0, 2000) };
  if (!ask.person || !ask.shop) return { error: "Please fill in your name and your shop's name." };
  if (!isEmail(ask.email)) return { error: "Please check the email address." };
  must(await serverDb().rpc("request_demo", { p_data: ask }));
  return { error: null };
}

export default function RequestDemo({ actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  if (actionData && !actionData.error)
    return <><SiteTop title="Thank you" /><main id="page" className="stack phone"><h1>Thank you</h1><p>We got your request. We will email you to set a time.</p><div><Link className="btn" to="/">Back to home page</Link></div></main></>;
  return (
    <>
      <SiteTop title="Ask for a demo" />
      <main id="page" className="stack" style={{ maxWidth: 760 }}>
        <h1>Request a demo</h1>
        <p>Tell us how to reach you, and we will show you how it works.</p>
        <Form method="post" className="stack">
          <div className="two w">
            <label className="f">Your name<input name="person" required maxLength={80} autoComplete="name" /></label>
            <label className="f">Shop name<input name="shop" required maxLength={80} /></label>
            <label className="f">Email<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
            <label className="f">Mobile number (optional)<input name="mobile" type="tel" maxLength={40} autoComplete="tel" /></label>
          </div>
          <label className="f">City (optional)<input name="city" maxLength={80} /></label>
          <label className="f">Anything you want to ask? (optional)<textarea name="words" rows={4} maxLength={2000} /></label>
          <p className="muted">We use these details only to contact you about the demo.</p>
          {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
          <div><button disabled={busy}>Send request</button></div>
        </Form>
      </main>
    </>
  );
}
