import { waitUntil } from "cloudflare:workers";
import type { Route } from "./+types/visit";
import { dayKey } from "../lib/format";
import { StaffPage, useStaff } from "../lib/staff";
import { VisitDetails } from "../lib/visit";
import { withContacts } from "../server/branch";
import { explain, isId, text } from "../server/db";
import { sendWaiting } from "../server/emails";
import { signedIn, type SessionDb } from "../server/session";

async function findVisit(db: SessionDb, id: string) {
  const { data, error } = isId(id)
    ? await db.from("visits").select("*, branches(name, kg_small, kg_big, kg_max), bookings(id, reference, source, amount, paid_at, created_at, promo_code)").eq("id", id).maybeSingle()
    : { data: null, error: null };
  if (error) throw new Error(error.message);
  if (!data) throw new Response("Not found", { status: 404 });
  return (await withContacts(db, [data]))[0];
}

export async function loader({ context, params }: Route.LoaderArgs) {
  const visit = await findVisit(context.get(signedIn).db, params.id);
  return { visit, started: Date.parse(visit.starts_at) <= Date.now() };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const form = await request.formData();
  const visit = await findVisit(db, params.id);
  if (form.get("status") === "cancel") {
    if (!form.get("sure")) return { error: "Tick the box first if you want to cancel this booking." };
    const { error } = await db.rpc("cancel_visit", { p_visit: visit.id, p_reason: text(form, "reason").slice(0, 200) });
    if (error) return { error: explain(error) };
    waitUntil(sendWaiting(visit.booking_id));
  } else if (form.get("status") === "refunded") {
    const { error } = await db.rpc("refund_sent", { p_visit: visit.id });
    if (error) return { error: explain(error) };
    waitUntil(sendWaiting(visit.booking_id));
  } else {
    const { error } = await db.rpc("set_visit_status", { p_visit: visit.id, p_status: text(form, "status") });
    if (error) return { error: explain(error) };
  }
  return { error: null };
}

export default function VisitPage({ loaderData }: Route.ComponentProps) {
  const { visit } = loaderData;
  const { owner } = useStaff();
  return (
    <StaffPage branch={visit.branch_id} on={owner ? "Bookings" : "Calendar"} title={visit.pet_name} back={owner ? "/bookings" : `/calendar/${visit.branch_id}?day=${dayKey(visit.starts_at)}`}>
      <VisitDetails {...loaderData} calendar />
    </StaffPage>
  );
}
