import { sendWaiting } from "./emails";
import { must, serverDb } from "./db";

/** Runs every 5 minutes. See "triggers" in wrangler.jsonc. */
export async function runJobs() {
  const db = serverDb();
  must(await db.rpc("queue_reminders"));
  await sendWaiting();
  must(await db.rpc("delete_old_holds"));
}
