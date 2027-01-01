import { env } from "cloudflare:workers";
import { serviceText, shopTitle, timeText, whenText, peso, dayKey, plural, hoursOn, clock, onlinePrice, type Hours } from "../lib/format";
import { must, serverDb } from "./db";

export type Message = { to: string; subject: string; text: string; link?: { label: string; url: string } };

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function html({ text, link }: Message) {
  const body = text.split("\n\n").map((part) => `<p>${escape(part).replaceAll("\n", "<br>")}</p>`).join("");
  return body + (link ? `<p><a href="${escape(link.url)}">${escape(link.label)}</a></p>` : "");
}

/** Sends one email through Resend. The key stops Resend from sending the same email twice. */
export async function sendEmail(message: Message, key: string) {
  if (!env.RESEND_API_KEY) {
    if (!env.APP_URL.startsWith("http://localhost")) throw new Error("RESEND_API_KEY is not set");
    // On a developer's own computer, show the email instead of sending it.
    console.log(`EMAIL (not sent) to ${message.to}: ${message.subject}\n${message.text}\n${message.link?.url ?? ""}`);
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [message.to],
      subject: message.subject.replace(/\s+/g, " "),
      text: message.text + (message.link ? `\n\n${message.link.label}: ${message.link.url}` : ""),
      html: html(message),
    }),
  });
  if (!response.ok) throw new Error(`Resend answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
}

async function bookingForEmail(id: string) {
  return must(
    await serverDb()
      .from("bookings")
      .select("token, reference, source, customer_name, customer_mobile, amount, promo_code, visits(id, starts_at, ask_starts_at, base_price, discount, cancel_reason, service_name, extras, pet_name, shop_due, shop_paid), branches(id, name, address, phone, email_message, cutoff_hours, hours, special_days(start_date, end_date, opens, closes), shops(name, branches(count)))")
      .eq("id", id)
      .single(),
  );
}
type Booking = Awaited<ReturnType<typeof bookingForEmail>>;

export function writeEmail(kind: string, to: string, booking: Booking, visitId: string | null): Message {
  const branch = booking.branches;
  const title = shopTitle({ name: branch.shops.name, branches: branch.shops.branches[0].count }, branch);
  const visits = booking.visits.filter((visit) => !visitId || visit.id === visitId);
  const first = visits[0];
  const what = visits.map((visit) => `${visit.pet_name}, ${serviceText(visit)}\n${whenText(visit.starts_at)}`).join("\n\n");
  const where = [title, branch.address, branch.phone].filter(Boolean).join("\n");
  const paid = booking.source === "online";
  const note = branch.email_message ? `\n\nFrom the shop: ${branch.email_message}` : "";
  const link = { label: "See your booking", url: `${env.APP_URL}/booking/${booking.token}` };

  switch (kind) {
    case "booked":
      return {
        to, link, subject: `You are booked, ${booking.reference}`,
        text: `Hi ${booking.customer_name},\n\nYou are booked. Your reference number is ${booking.reference}. Tell us this number when you arrive.\n\n${what}\n\n${where}\n\n${
          booking.source === "online" ? `Paid ${peso(booking.amount)}${booking.promo_code && `, with promo ${booking.promo_code}`}.` : "You will pay at the shop."
        } Additional charges could be added for your pet's size and coat. We will ask for your OK before we start.${note}\n\nNeed to reschedule? Use your booking page, up to ${plural(branch.cutoff_hours, "hour")} before.`,
      };
    case "shop_new":
      return {
        to, subject: `New paid booking, ${booking.reference}`, link: { label: "Open the calendar", url: `${env.APP_URL}/calendar/${branch.id}?day=${dayKey(first.starts_at)}` },
        text: `${title}\n\n${what}\n\nCustomer: ${booking.customer_name}, ${booking.customer_mobile}\nPaid online: ${peso(booking.amount)}`,
      };
    case "late":
      return {
        to, link: { ...link, label: "Pick a new time or a refund" }, subject: `Your payment arrived late, ${booking.reference}`,
        text: `Hi ${booking.customer_name},\n\nYour payment of ${peso(booking.amount)} arrived after your time was given to someone else. Your money is safe.\n\nPick a new time, or get a full refund, on your booking page. Your reference number is ${booking.reference}.\n\n${where}`,
      };
    case "cancelled":
      return {
        to, link: { ...link, label: paid ? "Pick a new time or a refund" : "Pick a new time" }, subject: `The shop cancelled your visit, ${booking.reference}`,
        text: `Hi ${booking.customer_name},\n\nWe are sorry. The shop had to cancel this visit:\n\n${what}\n\n${first.cancel_reason && `Reason: ${first.cancel_reason}\n\n`}${
          paid ? "Pick a free new time, or get a full refund, on your booking page." : "You can pick a new time on your booking page."
        }\n\n${where}`,
      };
    case "moved":
      return {
        to, link, subject: `Your new time, ${booking.reference}`,
        text: `Hi ${booking.customer_name},\n\nYour visit has a new time:\n\n${what}\n\n${where}\n\nReference number ${booking.reference}. Tell us this number when you arrive.${note}`,
      };
    case "move_declined":
      return {
        to, link, subject: `Your time stays the same, ${booking.reference}`,
        text: `Hi ${booking.customer_name},\n\nSorry, the shop cannot take you at the new time you asked for. Your visit stays at the time you have now:\n\n${what}\n\n${where}\n\nYou can choose another time on your booking page, or call the shop.`,
      };
    case "refunded":
      return {
        to, link, subject: `Your refund was sent, ${booking.reference}`,
        text: `Hi ${booking.customer_name},\n\nThe shop sent your full refund of ${peso(onlinePrice(first))} for this visit:\n\n${what}\n\nQuestions? Contact the shop:\n${where}`,
      };
    case "shop_refund":
      return {
        to, subject: `Refund request, ${booking.reference}`, link: { label: "Open the booking", url: `${env.APP_URL}/visit/${first.id}` },
        text: `${title}\n\nA customer wants a full refund of ${peso(onlinePrice(first))} for this visit:\n\n${what}\n\nCustomer: ${booking.customer_name}, ${booking.customer_mobile}\n\nSend the money back, then open the booking and press Refund sent.`,
      };
    case "shop_moved":
      return {
        to, subject: `Booking rescheduled, ${booking.reference}`, link: { label: "Open the calendar", url: `${env.APP_URL}/calendar/${branch.id}?day=${dayKey(first.starts_at)}` },
        text: `${title}\n\nThe customer chose a new time:\n\n${what}\n\nCustomer: ${booking.customer_name}, ${booking.customer_mobile}`,
      };
    case "shop_ask":
      return {
        to, subject: `Reschedule request for ${first.pet_name}, ${booking.reference}`, link: { label: "Answer this request", url: `${env.APP_URL}/requests/${branch.id}` },
        text: `${title}\n\nA customer asked for a new time.\n\n${first.pet_name}, ${serviceText(first)}\nTime now: ${whenText(first.starts_at)}\n${first.ask_starts_at ? `New time: ${whenText(first.ask_starts_at)}\n\nBoth times are kept until you answer.` : "This request was already answered."}`,
      };
    case "ready": {
      const open = hoursOn(branch.hours as Hours, branch.special_days, dayKey());
      return {
        to, link, subject: `${first.pet_name} is ready to pick up`,
        text: `Hi ${booking.customer_name},\n\n${first.pet_name} is ready! You can pick up ${first.pet_name} at ${title}, ${branch.address}.${open ? ` We are open until ${clock(open[1])} today.` : ""}\n\n${
          first.shop_due > 0 && !first.shop_paid ? `To pay at the shop: ${peso(first.shop_due)}.` : "Nothing left to pay."}\n\nRunning late? Call the shop: ${branch.phone}`,
      };
    }
    case "ended":
      return {
        to, link, subject: `We could not groom ${first.pet_name}, ${booking.reference}`,
        text: `Hi ${booking.customer_name},\n\nYou said no to the additional charge, and the shop could not groom ${first.pet_name} at the base price.\n\n${
          booking.source === "online" ? `You get the full ${peso(onlinePrice(first))} back. The shop will contact you about it.` : "You pay nothing."}\n\n${where}`,
      };
    case "reminder":
      return {
        to, link, subject: `See you at ${timeText(first.starts_at)} today`,
        text: `Hi ${booking.customer_name},\n\n${first.pet_name}'s visit is in about 1 hour.\n\n${what}\n\n${where}\n\nReference number ${booking.reference}. Tell us this number when you arrive.${note}\n\nRunning late or cannot make it? Please call the shop.`,
      };
  }
  throw new Error(`Unknown email: ${kind}`);
}

/** Sends the waiting emails: one booking's right after it is made, or all of them from the 5-minute job. */
export async function sendWaiting(bookingId?: string) {
  const db = serverDb();
  const waiting = must(await db.rpc("claim_emails", bookingId ? { p_booking: bookingId } : {}));
  for (const email of waiting) {
    let error: string | null = null;
    try {
      await sendEmail(writeEmail(email.kind, email.recipient, await bookingForEmail(email.booking_id), email.visit_id), email.id);
    } catch (reason) {
      error = reason instanceof Error ? reason.message : String(reason);
      console.error(`Email ${email.id} (${email.kind}) was not sent: ${error}`);
    }
    must(await db.rpc("email_result", { p_id: email.id, p_error: error as string }));
  }
}
