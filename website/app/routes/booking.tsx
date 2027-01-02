import { waitUntil } from "cloudflare:workers";
import { redirect } from "react-router";
import type { Route } from "./+types/booking";
import { PROMO_WRONG, readDetails } from "../lib/details";
import { isDay, longDay, type Extra } from "../lib/format";
import Booking from "../lib/page-booking";
import { explain, must, serverDb, SLOW_DOWN, text, tooMany } from "../server/db";
import { sendWaiting } from "../server/emails";
import { confirmPayment, paymentsArePretend, startPayment } from "../server/payments";
import { addPicture, deletePictures, PRIVATE } from "../server/settings";
import { findBranch } from "../server/shop";

async function findBooking(token: string) {
  const { data, error } = await serverDb()
    .from("bookings")
    .select("id, token, reference, source, amount, promo_code, promo_percent, promo_amount, consent_at, agreed_at, paid_at, customer_name, customer_email, customer_mobile, branches(slug, shop_id), visits(*), payments(provider, provider_ref, amount, status)")
    .eq("token", token)
    .order("created_at", { referencedTable: "visits" })
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Response("Not found", { status: 404 });
  return data;
}

/** A visit without what only the shop may see. Of the photos, the customer's page needs to know only that they are there. */
const shown = ({ note: _, pet_id: __, photo, card, ...visit }: Awaited<ReturnType<typeof findBooking>>["visits"][number]) => ({ ...visit, photo: !!photo, card: !!card });

type Step = "details" | "prices" | "pay" | "ended" | "booked" | "late";
function stepOf(booking: Awaited<ReturnType<typeof findBooking>>): Step {
  const { visits } = booking;
  if (visits.every((visit) => visit.status === "late")) return "late";
  if (!visits.some((visit) => visit.status === "held")) return "booked";
  if (visits.some((visit) => Date.parse(visit.hold_until!) <= Date.now())) return "ended";
  if (!booking.consent_at || visits.some((visit) => !visit.pet_name)) return "details";
  return booking.agreed_at ? "pay" : "prices";
}

export async function loader({ params, url }: Route.LoaderArgs) {
  const booking = await findBooking(params.token);
  const { branch, shop, title } = await findBranch(booking.branches.slug);
  let step = stepOf(booking);
  // "Change my details" goes back one step, while nothing is being paid.
  const { visits } = booking;
  const asked = visits.find((one) => one.id === url.searchParams.get("edit"));
  if (step === "prices" && asked) step = "details";
  // The pet whose details are being filled in.
  const visit = (step === "details" && (asked ?? visits.find((one) => !one.pet_name))) || visits[0];
  const cutoff = Date.now() + branch.cutoff_hours * 36e5;
  return {
    step, token: params.token, link: `/booking/${params.token}`, title, branch, shop, visits: visits.map(shown), visit: shown(visit),
    promo: booking.promo_code ? { code: booking.promo_code, percent: booking.promo_percent, amount: booking.promo_amount } : null, editing: !!asked, amount: booking.amount, reference: booking.reference, paid: !!booking.paid_at, source: booking.source,
    customer: { name: booking.customer_name, email: booking.customer_email, mobile: booking.customer_mobile },
    tooLate: visits.filter((one) => Date.parse(one.starts_at) < cutoff).map((one) => one.id),
    waitingForMoney: booking.payments.some((payment) => payment.status === "pending"),
    pretend: paymentsArePretend(),
  };
}

export async function action({ params, request }: Route.ActionArgs) {
  const form = await request.formData();
  const db = serverDb();
  const booking = await findBooking(params.token);
  const here = `/booking/${params.token}`;
  const { branch, shop, services, extras } = await findBranch(booking.branches.slug);

  const visit = booking.visits.find((one) => one.id === text(form, "visit")) ?? booking.visits[0];
  const first = visit === booking.visits[0];

  switch (form.get("do")) {
    case "details": {
      const read = readDetails(form, shop.questions, branch.allow_biters, first ? null : { name: booking.customer_name, email: booking.customer_email, mobile: booking.customer_mobile });
      if ("error" in read) return { error: read.error };
      const { you, pet, answers } = read;
      if (read.call) {
        if (booking.visits.length > 1) return { error: `The shop needs to talk to you first about ${pet.name}. Please call ${branch.phone}. You can press Remove this pet and book the others now.` };
        must(await db.rpc("release_hold", { p_token: params.token }));
        return redirect(`/book/call?shop=${branch.slug}`);
      }
      const saved = await db.rpc("save_details", {
        p_token: params.token, p_visit: visit.id, p_name: you.name, p_email: you.email, p_mobile: you.mobile,
        p_pet_name: pet.name, p_pet_kind: pet.kind, p_pet_breed: pet.breed, p_pet_gender: pet.gender, p_pet_age: pet.age, p_answers: answers,
      });
      if (saved.error && !["hold_ended", "already_paying"].includes(saved.error.message)) return { error: explain(saved.error) };
      return redirect(here);
    }
    case "picture": {
      const what = "photo";
      if (await tooMany(request, "picture")) return { error: SLOW_DOWN };
      // Nothing is stored for a booking that is over, paid or already being paid.
      if (!["details", "prices"].includes(stepOf(booking))) return { error: "You can no longer add a photo to this booking." };
      const added = form.has("picture") ? await addPicture(booking.branches.shop_id, form.get("picture"), PRIVATE) : { path: "" };
      if (added.error !== undefined) return { error: added.error };
      const { error } = await db.rpc("save_pet_picture", { p_token: params.token, p_visit: visit.id, p_what: what, p_path: added.path });
      if (error) {
        if (added.path) waitUntil(deletePictures([added.path], PRIVATE));
        return { error: error.message === "hold_ended" ? "Your time ran out. Please start again." : explain(error) };
      }
      return { error: null };
    }
    case "promo": {
      if (await tooMany(request, "promo")) return { error: null, promo: SLOW_DOWN };
      const { data, error } = await db.rpc("use_promo", { p_token: params.token, p_code: text(form, "code").slice(0, 20) });
      if (error) return ["hold_ended", "already_paying"].includes(error.message) ? redirect(here) : { error: explain(error) };
      const wrong = PROMO_WRONG[data];
      return { error: null, promo: wrong ?? (isDay(data) ? `This code starts on ${longDay(data)}.` : "") };
    }
    case "agree": {
      if (!form.get("agree")) return { error: "Please tick the box to agree." };
      const agreed = await db.rpc("agree_to_pay", { p_token: params.token });
      if (agreed.error && !["hold_ended", "no_details"].includes(agreed.error.message)) return { error: explain(agreed.error) };
      // Read again: a pet may have been added in another window before this.
      if (!agreed.error) await startPayment(await findBooking(params.token));
      return redirect(here);
    }
    case "release":
      must(await db.rpc("release_hold", { p_token: params.token }));
      return redirect(`/book?shop=${branch.slug}`);
    case "back": {
      // Back to step 1, with the same choices. The time opens again until the customer presses Continue.
      const others = booking.visits.length > 1;
      if (others) {
        const dropped = await db.rpc("drop_pet", { p_token: params.token, p_visit: visit.id });
        if (dropped.error) return redirect(here);
      } else must(await db.rpc("release_hold", { p_token: params.token }));
      const again = new URLSearchParams({ shop: branch.slug, time: visit.starts_at, size: visit.size, step: "time" });
      if (others) again.set("more", params.token);
      const service = services.find((one) => one.name === visit.service_name);
      if (service) again.set("service", service.id);
      (visit.extras as Extra[]).forEach((extra) => extras.filter((one) => one.name === extra.name).forEach((one) => again.append("extra", one.id)));
      return redirect(`/book/new?${again}`);
    }
    case "remove": {
      const { error } = await db.rpc("drop_pet", { p_token: params.token, p_visit: visit.id });
      if (error && !["hold_ended", "already_paying", "bad_choice"].includes(error.message)) return { error: explain(error) };
      return redirect(here);
    }
    case "refund": {
      const { error } = await db.rpc("ask_refund", { p_token: params.token, p_visit: visit.id });
      // Pressed twice, or a new time was chosen in another window: the page shows what is true now.
      if (error && !["not_found", "bad_choice", "already_asked", "too_late"].includes(error.message)) return { error: explain(error) };
      waitUntil(sendWaiting(booking.id));
      return redirect(here);
    }
    case "pretend-paid": {
      if (!paymentsArePretend()) throw new Response("Not found", { status: 404 });
      const payment = booking.payments.find((one) => one.provider === "placeholder");
      if (!payment) return redirect(here);
      await confirmPayment(payment.provider, payment.provider_ref, payment.amount);
      waitUntil(sendWaiting(booking.id));
      return redirect(here);
    }
  }
  throw new Response("Bad request", { status: 400 });
}

export default function BookingPage(props: Route.ComponentProps) {
  return <Booking {...props} />;
}
