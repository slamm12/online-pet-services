import { data, type MiddlewareFunction } from "react-router";
import type { Said } from "../lib/chat";
import type { AdminShop } from "../lib/plan";
import { explain, isId, must, serverDb } from "./db";
import { sendEmail } from "./emails";
import { sendInvite } from "./invites";
import { signedIn, type SessionDb } from "./session";

/**
 * Only administrators get past here. Everyone else sees "We can't find that page".
 * The database checks again in every administrator function, so this is not the only lock.
 */
export const requireAdmin: MiddlewareFunction<Response> = async ({ request, context }, next) => {
  const check = Promise.resolve(context.get(signedIn).db.rpc("is_admin"));
  const pass = async () => {
    const { data: admin, error } = await check;
    if (error) throw new Error(error.message);
    if (admin !== true) throw data(null, { status: 404 });
  };
  // A page is read while the check runs, and sent only after it passes. A change waits for the check.
  if (request.method !== "GET") await pass();
  const response = await next();
  await pass();
  return response;
};

export const allShops = async (db: SessionDb) => must(await db.rpc("admin_shops")) as unknown as AdminShop[];
export async function oneShop(db: SessionDb, id: string) {
  const shop = isId(id) ? (must(await db.rpc("admin_shops", { p_shop: id })) as unknown as AdminShop[])[0] : undefined;
  if (!shop) throw data(null, { status: 404 });
  return shop;
}

/** Emails every owner of a shop. Returns words about it for the administrator. */
export async function tellOwners(shop: AdminShop, subject: string, text: string) {
  const owners = shop.users.filter((user) => user.role === "owner");
  const key = crypto.randomUUID();
  const results = await Promise.allSettled(owners.map((owner) => sendEmail({ to: owner.email, subject, text: `Hi ${owner.name || "there"},\n\n${text}` }, `${key}-${owner.id}`)));
  const failed = results.filter((result) => result.status === "rejected");
  failed.forEach((result) => console.error(`Email to an owner was not sent: ${result.reason}`));
  if (owners.length === 0) return "This shop has no owner login, so no email was sent.";
  return failed.length ? "The email to the owner could not be sent, so please tell them yourself." : "We emailed the owner.";
}

/**
 * Makes a login that has no password yet. Uses the secret key, so call it only after a check that the person is an administrator.
 */
export async function newLogin(email: string): Promise<{ id: string; error?: never } | { id?: never; error: string }> {
  const made = await serverDb().auth.admin.createUser({ email, email_confirm: true });
  if (made.error?.code === "email_exists") return { error: "Someone already uses that email." };
  if (made.error) return { error: "We could not make a login for that email. Please check it." };
  return { id: made.data.user.id };
}
export async function deleteLogin(id: string) {
  const { error } = await serverDb().auth.admin.deleteUser(id);
  if (error) console.error(`A login was not deleted: ${error.message}`);
}

/** Emails the invite. When the email cannot be sent, the link is returned so the administrator can pass it on. */
export async function invite(user: string, email: string): Promise<{ notice: string; link?: string }> {
  const { sent, link } = await sendInvite(user);
  return sent ? { notice: `We sent an invite to ${email}.` } : { notice: "The invite email could not be sent.", link };
}

const MESSAGES: Record<string, string> = {
  same_branch: "This shop already has a branch with that name.",
  over_limit: "This shop already uses more than its plan. Change the plan first.",
  last_owner: "A shop needs at least one owner. Add another owner first.",
  already_saved: "The payment for this month is already saved.",
};
export const explainAdmin = (error: { message: string }) => MESSAGES[error.message] ?? explain(error);

/** Messages from shops, and from groomers who asked for a demo. Newest first. */
export type Talk = { id: string; demo: boolean; name: string; city: string; words: string; at: string; unread: number };
export const readInbox = async (db: SessionDb) => must(await db.rpc("admin_inbox")) as unknown as Talk[];
export type Thread = { id: string; name: string; demo: { person: string; email: string; mobile: string; city: string } | null; messages: Said[] };
/** Opening a conversation also marks it as read. */
export const readThread = async (db: SessionDb, id: string) => (isId(id) ? ((must(await db.rpc("admin_thread", { p_id: id })) as unknown as Thread | null) ?? null) : null);
