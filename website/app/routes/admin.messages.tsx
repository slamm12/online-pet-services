import { data, Link } from "react-router";
import type { Route } from "./+types/admin.messages";
import { AdminPage } from "../lib/admin";
import { Chat } from "../lib/chat";
import { shortWhen } from "../lib/format";
import { usePhone } from "../lib/screen";
import { explainAdmin, readInbox, readThread } from "../server/admin";
import { text } from "../server/db";
import { sendEmail } from "../server/emails";
import { signedIn } from "../server/session";

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const open = params.id ? await readThread(db, params.id) : null;
  if (params.id && !open) throw data(null, { status: 404 });
  return { open, list: await readInbox(db) };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const open = await readThread(db, params.id ?? "");
  const words = text(await request.formData(), "words").slice(0, 2000);
  if (!open || !words) return { error: "Please write a message." };
  if (open.demo) {
    try {
      await sendEmail({ to: open.demo.email, subject: "Your request for a demo", text: `Hi ${open.demo.person},\n\n${words}` }, crypto.randomUUID());
    } catch (reason) {
      console.error(`An answer was not sent: ${reason}`);
      return { error: `The email could not be sent. Please write to ${open.demo.email} yourself.` };
    }
  }
  const { error } = await db.rpc("admin_answer", { p_id: open.id, p_words: words });
  return { error: error && explainAdmin(error) };
}

export default function Inbox({ loaderData: { open, list }, actionData }: Route.ComponentProps) {
  const phone = usePhone();
  return (
    <AdminPage on="Messages" title={phone && open ? open.name : "Messages"} back={open ? "/admin/messages" : undefined}>
      {!(phone && open) && <p>From shops, and from groomers who request a demo.</p>}
      {list.length === 0 && !open ? <p><strong>No messages yet.</strong></p> : (
        <div className="inbox">
          {!(phone && open) && (
            <nav aria-label="Messages" className="stack" style={{ gap: 8 }}>
              {list.map((one) => (
                <Link key={one.id} to={`/admin/messages/${one.id}`} aria-current={one.id === open?.id ? "page" : undefined}>
                  <strong>{one.name}</strong>{one.unread > 0 && <> <b className="new">New</b></>}<br /><span className="cut">{one.demo ? "Request a demo" : one.words}</span><br /><span className="small">{one.demo ? one.city || "Demo" : "Shop"}, {shortWhen(one.at)}</span>
                </Link>
              ))}
            </nav>
          )}
          {open ? (
            <section className="stack" key={open.id}>
              <div className="row between">{!phone && <h2>{open.name}</h2>}{open.demo ? <Link className="btn alt" to="/admin/shops/new">Add a shop</Link> : <Link className="btn alt" to={`/admin/shops/${open.id}`}>Client details</Link>}</div>
              {open.demo && <p className="soft">Request a demo<br /><strong>{open.demo.person}</strong><br /><a href={`mailto:${open.demo.email}`}>{open.demo.email}</a>{[open.demo.mobile, open.demo.city].filter(Boolean).map((one) => <span key={one}><br />{one}</span>)}</p>}
              <Chat messages={open.messages} us them={open.name} error={actionData?.error} />
              {open.demo && <p className="muted">This groomer has no login yet, so your answer goes to their email.</p>}
            </section>
          ) : !phone && <p>Choose a message to read it.</p>}
        </div>
      )}
    </AdminPage>
  );
}
