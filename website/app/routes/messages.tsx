import type { Route } from "./+types/messages";
import { Chat, type Said } from "../lib/chat";
import { StaffPage } from "../lib/staff";
import { myShop } from "../server/branch";
import { explain, must, text } from "../server/db";
import { signedIn } from "../server/session";

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "owner");
  return { messages: must(await db.rpc("my_messages")) as unknown as Said[], start: url.searchParams.get("about") === "plan" ? "I would like to change my plan. " : "" };
}

export async function action({ context, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "owner");
  const words = text(await request.formData(), "words").slice(0, 2000);
  if (!words) return { error: "Please write a message." };
  const { error } = await db.rpc("send_message", { p_words: words });
  return { error: error && explain(error) };
}

export default function Messages({ loaderData: { messages, start }, actionData }: Route.ComponentProps) {
  return (
    <StaffPage on="Messages" title="Messages">
      <p>Ask us anything about your shop or your plan.</p>
      <div className="stack" style={{ maxWidth: 760 }}><Chat messages={messages} us={false} them="" error={actionData?.error} start={start} /></div>
    </StaffPage>
  );
}
