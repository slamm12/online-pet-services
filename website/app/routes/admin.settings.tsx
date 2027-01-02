import type { Route } from "./+types/admin.settings";
import { AdminPage } from "../lib/admin";
import { keepSettings } from "../lib/keep";
import { usePhone } from "../lib/screen";
import { isTab } from "../lib/settings";
import { SettingsView } from "../lib/settings-page";
import { oneShop } from "../server/admin";
import { serverDb } from "../server/db";
import { signedIn } from "../server/session";
import { mySettings, pictureUrl } from "../server/settings";

/** A shop's settings, to look at. This page has no action, so nothing can be saved here. */
export async function loader({ context, params }: Route.LoaderArgs) {
  if (params.tab && !isTab(params.tab)) throw new Response("Not found", { status: 404 });
  // Only an administrator gets past this line. The secret key is used after it.
  const shop = await oneShop(context.get(signedIn).db, params.shop);
  const found = await mySettings(serverDb(), params.branch, shop.id);
  return { ...found, viewing: { id: shop.id, name: shop.name, branches: shop.branches.map(({ id }) => ({ id })) }, pictures: pictureUrl("") };
}
export const shouldRevalidate = keepSettings;

export default function AdminSettings({ loaderData }: Route.ComponentProps) {
  const phone = usePhone();
  const { viewing } = loaderData;
  return (
    <SettingsView data={loaderData} base={`/admin/shops/${viewing.id}/settings`} admin frame={({ title, back, side }, children) => (
      <AdminPage on="Shops" title={title} back={back ?? "/admin"} head={phone} shop={viewing} tab="Settings">
        {!phone && <div className="row between"><h1 tabIndex={-1}>{title}</h1><div className="row">{side}</div></div>}
        <p className="muted">You can only look here. The shop’s owner changes these.</p>{children}
      </AdminPage>
    )} />
  );
}
