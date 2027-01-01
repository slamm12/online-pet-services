import { env } from "cloudflare:workers";
import { must, serverDb } from "./db";
import { sendEmail } from "./emails";

const DAYS = 7;
const fingerprint = async (key: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * Emails a link that lets someone choose their first password. A new link replaces the old one. Check the owner or administrator first.
 * Only an administrator may be shown the link itself.
 */
export async function sendInvite(user: string): Promise<{ sent: boolean; link: string }> {
  const db = serverDb();
  const member = must(await db.from("members").select("name, email, role, shops(name), branches(name)").eq("user_id", user).single());
  const key = [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const key_hash = await fingerprint(key);
  must(await db.from("invites").upsert({ user_id: user, key_hash, sent_at: new Date().toISOString() }).select("user_id"));
  const shop = member.shops.name;
  const link = `${env.APP_URL}/welcome/${key}`;
  const added = member.role === "owner" ? `${shop} now has its own booking website.` : `${shop} added you as staff at the ${member.branches?.name} branch.`;
  const sent = await sendEmail({
    to: member.email,
    subject: `Set your password for ${shop}`,
    text: `Hi ${member.name},\n\n${added} Open the link to choose your password.\n\nThe link works once, for ${DAYS} days.\n\nDo not know this shop? Do nothing.`,
    link: { label: "Set my password", url: link },
  }, `invite-${key_hash}`).then(() => true, (reason) => { console.error(`Invite was not sent: ${reason}`); return false; });
  return { sent, link };
}

/** Who a link is for, or null when it is used or too old. */
export async function findInvite(key: string) {
  const db = serverDb();
  const invite = must(await db.from("invites").select("user_id").eq("key_hash", await fingerprint(key)).gt("sent_at", new Date(Date.now() - DAYS * 864e5).toISOString()).limit(1))[0];
  if (!invite) return null;
  return must(await db.from("members").select("user_id, email, shops(name), branches(name)").eq("user_id", invite.user_id).limit(1))[0] ?? null;
}
