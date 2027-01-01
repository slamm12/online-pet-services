import type { Route } from "./+types/settings";
import { isTab, type Page } from "../lib/settings";
import { SettingsView } from "../lib/settings-page";
import { StaffPage } from "../lib/staff";
import { saveSettings } from "../server/save-settings";
import { signedIn } from "../server/session";
import { mySettings, pictureUrl } from "../server/settings";

export async function loader({ context, params }: Route.LoaderArgs) {
  if (params.tab && !isTab(params.tab)) throw new Response("Not found", { status: 404 });
  const found = await mySettings(context.get(signedIn).db, params.branch);
  return { ...found, tab: (params.tab ?? null) as Page | null, pictures: pictureUrl("") };
}

export const action = ({ context, params, request }: Route.ActionArgs) => saveSettings({ db: context.get(signedIn).db, params, request });

export default function SettingsPage({ loaderData }: Route.ComponentProps) {
  return <SettingsView data={loaderData} base="/settings" frame={(page, children) => <StaffPage branch={loaderData.branch} on="Settings" {...page}>{children}</StaffPage>} />;
}
