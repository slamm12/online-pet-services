import { waitUntil } from "cloudflare:workers";
import { Form, Link, useNavigation } from "react-router";
import type { Route } from "./+types/requests";
import { serviceText, whenText } from "../lib/format";
import { StaffPage } from "../lib/staff";
import { Line } from "../lib/ui";
import { keepList } from "../lib/keep";
import { useVisitWindow } from "../lib/visit";
import { myBranch, myShop, withContacts } from "../server/branch";
import { explain, isId, must, text } from "../server/db";
import { sendWaiting } from "../server/emails";
import { signedIn } from "../server/session";

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const [branch] = await Promise.all([myBranch(db, params.branch), myShop(db, "manage")]);
  const requests = must(await db.from("visits").select("id, pet_name, service_name, extras, starts_at, ask_starts_at, bookings(id)")
    .eq("branch_id", branch.id).not("ask_starts_at", "is", null).gt("ask_starts_at", new Date().toISOString()).order("starts_at"));
  return { id: branch.id, auto: branch.moves === "auto", requests: await withContacts(db, requests) };
}

export async function action({ context, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const form = await request.formData();
  const id = text(form, "visit");
  if (!isId(id)) return { error: "We cannot find that." };
  const { error } = await db.rpc("answer_move", { p_visit: id, p_yes: form.get("answer") === "yes" });
  if (error) return { error: error.message === "bad_choice" ? "This request was already answered, or the time has passed." : explain(error) };
  const visit = must(await db.from("visits").select("booking_id").eq("id", id).single());
  waitUntil(sendWaiting(visit.booking_id));
  return { error: null };
}

export const shouldRevalidate = keepList;

export default function Requests({ loaderData, actionData }: Route.ComponentProps) {
  const { id, auto, requests } = loaderData;
  const { link, visitWindow } = useVisitWindow();
  const busy = useNavigation().state !== "idle";
  return (
    <StaffPage branch={id} on="Requests" title="Reschedule requests">
      <p>We email the customer your answer. If you decline, they keep the old time.</p>
      {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
      {requests.length === 0 && <p><strong>No requests right now.</strong>{auto && " At this branch, customers can reschedule without asking."}</p>}
      <div className="cols">
        {requests.map((one) => (
          <section key={one.id} className="box stack" aria-label={one.pet_name}>
            <div><h2>{one.pet_name}, {serviceText(one)}</h2><p>{[one.bookings.customer_name, one.bookings.customer_mobile].filter(Boolean).join(", ")}</p></div>
            <div><Line name="Time now"><strong>{whenText(one.starts_at)}</strong></Line><Line name="New time"><strong>{whenText(one.ask_starts_at!)}</strong></Line></div>
            <Form method="post" className="row"><input type="hidden" name="visit" value={one.id} />
              <button name="answer" value="yes" disabled={busy}>Accept</button><button name="answer" value="no" className="alt" disabled={busy}>Decline</button><Link className="link" {...link(one.id)}>Open booking</Link></Form>
          </section>
        ))}
      </div>
      {visitWindow}
    </StaffPage>
  );
}
