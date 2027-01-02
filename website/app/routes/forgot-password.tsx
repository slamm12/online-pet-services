import { env, waitUntil } from "cloudflare:workers";
import { Form, Link } from "react-router";
import type { Route } from "./+types/forgot-password";
import { SiteTop } from "../lib/ui";
import { isEmail, serverDb, SLOW_DOWN, text, tooMany } from "../server/db";
import { sendEmail } from "../server/emails";

async function sendLink(email: string) {
  const { data, error } = await serverDb().auth.admin.generateLink({ type: "recovery", email });
  if (error) {
    if (error.code !== "user_not_found") console.error(`Password link was not made: ${error.message}`);
    return;
  }
  const key = data.properties.hashed_token;
  await sendEmail({
    to: email,
    subject: "Choose a new password",
    text: "Someone asked to reset the password for this email. Open the link to choose a new one.\n\nThe link works once, for 1 hour.\n\nNot you? Do nothing. Your password stays the same.",
    link: { label: "Choose a new password", url: `${env.APP_URL}/new-password?key=${encodeURIComponent(key)}` },
  }, `password-${key}`).catch((reason) => console.error(`Password email was not sent: ${reason}`));
}

export async function action({ request }: Route.ActionArgs) {
  if (await tooMany(request, "password")) return { error: SLOW_DOWN, sent: false };
  const email = text(await request.formData(), "email").toLowerCase();
  if (!isEmail(email)) return { error: "Please check your email address.", sent: false };
  // The answer is the same, and just as fast, whether or not this email has a login.
  waitUntil(sendLink(email));
  return { error: null, sent: true };
}

export default function ForgotPassword({ actionData }: Route.ComponentProps) {
  const back = <Link className="btn alt" to="/login">Back to log in</Link>;
  return (
    <>
      <SiteTop title="Forgot password" />
      <main id="page" className="stack phone">
        {actionData?.sent ? (
          <>
            <h1>Check your email</h1>
            <p>If that email has a login here, we sent it a link to choose a new password.</p>
            <p>The link works once, for 1 hour.</p>
            <div className="row">{back}</div>
          </>
        ) : (
          <>
            <h1>Forgot password</h1>
            <p>Type your email. We will send you a link to choose a new password.</p>
            <Form method="post" className="stack">
              <label className="f">Email<input name="email" type="email" required autoComplete="username" /></label>
              {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
              <div className="row"><button>Send me the link</button>{back}</div>
            </Form>
          </>
        )}
      </main>
    </>
  );
}
