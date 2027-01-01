import { env } from "cloudflare:workers";
import { must, serverDb } from "./db";

/**
 * Everything the website needs from a payment company. PayMongo will be a second one of these,
 * and no other page has to change:
 *   1. createQr asks PayMongo for a QR Ph code for one booking, in the shop's own account.
 *   2. app/routes/webhooks.paymongo.ts receives PayMongo's message, checks its signature,
 *      and calls confirmPayment.
 */
export interface PaymentCompany {
  name: string;
  createQr(booking: { id: string; amount: number }): Promise<{ ref: string }>;
}

/** PLACEHOLDER: makes no real QR code and moves no money. */
const placeholder: PaymentCompany = {
  name: "placeholder",
  async createQr(booking) {
    return { ref: `pretend-${booking.id}` };
  },
};

export const paymentsArePretend = () => env.PAYMENTS === "placeholder";

function company(): PaymentCompany {
  if (paymentsArePretend()) return placeholder;
  throw new Error(`No payment company is set up for PAYMENTS="${env.PAYMENTS}"`);
}

/** Creates the payment request once. Opening the page again reuses it. */
export async function startPayment(booking: { id: string; amount: number }) {
  const db = serverDb();
  const pay = company();
  const old = await db.from("payments").select("id").eq("booking_id", booking.id).eq("provider", pay.name).maybeSingle();
  if (old.error) throw new Error(old.error.message);
  if (old.data) return;
  const { ref } = await pay.createQr(booking);
  const saved = await db.from("payments").insert({ booking_id: booking.id, provider: pay.name, provider_ref: ref, amount: booking.amount });
  // 23505: a second click saved the same payment first.
  if (saved.error && saved.error.code !== "23505") throw new Error(saved.error.message);
}

/** Call this only after checking that the message really comes from the payment company. */
export async function confirmPayment(provider: string, ref: string, amount: number) {
  return must(await serverDb().rpc("confirm_payment", { p_provider: provider, p_provider_ref: ref, p_amount: amount }));
}
