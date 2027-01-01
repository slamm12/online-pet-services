import { sendWaiting } from "./emails";
import { must, serverDb } from "./db";
import { deletePictures, PRIVATE } from "./settings";

/** Runs every 5 minutes. See "triggers" in wrangler.jsonc. */
export async function runJobs() {
  const db = serverDb();
  must(await db.rpc("queue_reminders"));
  await sendWaiting();
  must(await db.rpc("delete_old_holds"));
  // Photos of bookings that were never finished, or that were replaced by another photo.
  await deletePictures(must(await db.rpc("unused_pictures")), PRIVATE);
}
