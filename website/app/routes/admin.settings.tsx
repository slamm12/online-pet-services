import { Link } from "react-router";
import type { Route } from "./+types/admin.settings";
import { AdminPage } from "../lib/admin";
import { usePhone } from "../lib/screen";
import { isTab, type Page } from "../lib/settings";
import { SettingsView } from "../lib/settings-page";
import { serverDb } from "../server/db";
import { saveSettings } from "../server/save-settings";
import { signedIn } from "../server/session";
import { mySettings, pictureUrl } from "../server/settings";

// The parent route lets only administrators in, so reading with full access is safe here. Saving is checked by the database again.
export async function loader({ params }: Route.LoaderArgs) {
  if (params.tab === "promos" || (params.tab && !isTab(params.tab))) throw new Response("Not found", { status: 404 });
  const found = await mySettings(serverDb(), params.branch, true);
  return { ...found, tab: (params.tab ?? null) as Page | null, pictures: pictureUrl("") };
}

export const action = ({ context, params, request }: Route.ActionArgs) => saveSettings({ db: context.get(signedIn).db, trusted: serverDb(), params, request });

export default function AdminSettings({ loaderData }: Route.ComponentProps) {
  const phone = usePhone();
  return (
    <SettingsView data={loaderData} base="/admin/settings" admin frame={({ title, back, side }, children) => (
      <AdminPage on="Shops" title={title} back={loaderData.tab && back ? back : `/admin/shops/${loaderData.shop}`} head={phone}>
        {!phone && <div className="row between"><h1 tabIndex={-1}>{title}</h1><div className="row">{side}<Link className="btn alt" to={`/admin/shops/${loaderData.shop}`}>Back to the shop</Link></div></div>}{children}
      </AdminPage>
    )} />
  );
}
