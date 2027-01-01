import type { Route } from "./+types/visit.photo";
import { isId, must, serverDb } from "../server/db";
import { myShop } from "../server/branch";
import { signedIn } from "../server/session";
import { PRIVATE } from "../server/settings";

/** A pet's photo or vaccine card, for the shop's owner and the staff of that branch only. */
export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const missing = new Response("Not found", { status: 404 });
  if ((params.which !== "photo" && params.which !== "card") || !isId(params.id)) throw missing;
  // The signed-in connection finds only visits this person may see.
  const visit = must(await db.from("visits").select("photo, card").eq("id", params.id).limit(1))[0];
  const path = visit?.[params.which];
  if (!path) throw missing;
  if (params.which === "card") {
    const { role, can } = await myShop(db, "any");
    if (role !== "owner" && !can.includes("checkin") && !can.includes("contact")) throw new Response("Not allowed", { status: 403 });
  }
  const { data, error } = await serverDb().storage.from(PRIVATE).download(path);
  if (error) throw missing;
  return new Response(data, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
