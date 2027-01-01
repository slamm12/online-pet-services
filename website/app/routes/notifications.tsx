import type { Route } from "./+types/notifications";
import { NoteRows, ReadAll } from "../lib/bell";
import { StaffPage, useStaff } from "../lib/staff";
import { myBell } from "../server/branch";
import { isId, must, text } from "../server/db";
import { signedIn } from "../server/session";

export const loader = ({ context }: Route.LoaderArgs) => myBell(context.get(signedIn).db, 40);

/** Marks one as read, or all of them. */
export async function action({ context, request }: Route.ActionArgs) {
  const note = text(await request.formData(), "note");
  must(await context.get(signedIn).db.rpc("read_notes", isId(note) ? { p_note: note } : {}));
  return null;
}

export default function Notifications({ loaderData }: Route.ComponentProps) {
  return (
    <StaffPage title="Notifications" phone>
      {loaderData.unread > 0 && <div><ReadAll /></div>}
      <div className="notes full"><NoteRows notes={loaderData} branches={useStaff().branches} /></div>
    </StaffPage>
  );
}
