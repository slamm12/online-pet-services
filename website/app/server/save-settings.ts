import { waitUntil } from "cloudflare:workers";
import { dayKey, isDay, longDay, plural } from "../lib/format";
import { clean, isTab, problem, stillNeeded, type Promo, type Saved, type Settings, type Tab } from "../lib/settings";
import { explain, SLOW_DOWN, text, tooMany } from "./db";
import type { SessionDb } from "./session";
import { addPicture, deletePictures, mySettings, setLunch } from "./settings";

/**
 * Saves one settings page. The database checks that the person may do it. "trusted" is the connection an administrator's
 * page uses for the parts that only the owner can reach, and is left out for owners.
 */
export async function saveSettings({ db, trusted, params, request }: { db: SessionDb; trusted?: SessionDb; params: { branch: string; tab?: string }; request: Request }): Promise<Saved> {
  const { shop, branch, settings, promos } = await mySettings(trusted ?? db, params.branch, !!trusted);
  const form = await request.formData();
  if (form.has("picture")) {
    if (await tooMany(request, "picture")) return { error: SLOW_DOWN };
    const added = await addPicture(shop, form.get("picture"));
    return added.error ? { error: added.error } : { picture: added.path };
  }
  if (!isTab(params.tab)) return { error: "We cannot find that." };
  if (params.tab === "promos") return trusted ? { error: "We cannot find that." } : savePromo(db, shop, promos, form);
  let sent: unknown;
  try { sent = JSON.parse(String(form.get("data"))); } catch { sent = null; }
  if (!sent || typeof sent !== "object") return { error: "Something is missing. Please try again." };
  return save(params.tab, sent as Record<string, unknown>);

  async function save<K extends Tab>(tab: K, sent: Record<string, unknown>): Promise<Saved> {
    const data = clean[tab](sent);
    const error = problem[tab](data, { kg_big: settings.services.kg_big, kg_max: settings.rules.kg_max });
    if (error) return { error };
    const result = await ({
      business: () => db.rpc("save_business", { p_shop: shop, p_data: data }), branch: () => db.rpc("save_branch", { p_branch: branch, p_data: data }),
      services: () => db.rpc("save_services", { p_branch: branch, p_data: data }), rules: () => db.rpc("save_rules", { p_branch: branch, p_data: data }),
      form: () => db.rpc("save_form", { p_shop: shop, p_data: data }),
    } as const)[tab]();
    if (result.error) return { error: explain(result.error) };
    const pictures = (one: Partial<Settings["business"] & Settings["branch"]>) => [one.logo ?? "", ...(one.photos ?? [])].filter(Boolean);
    const now = pictures(data as object);
    waitUntil(deletePictures(pictures(settings[tab] as object).filter((path) => !now.includes(path))));
    const atLunch = tab === "branch" && settings.branch.lunch !== (data as Settings["branch"]).lunch ? await setLunch(trusted ?? db, branch, !settings.branch.lunch) : 0;
    const outside = tab === "branch" ? Number(result.data) : 0;
    // The last missing part was just filled in.
    const needed = (one: Settings) => stillNeeded(one.branch, one.services.services).length > 0;
    const ready = needed(settings) && !needed((await mySettings(trusted ?? db, params.branch, !!trusted)).settings);
    return { ready, notice: `Saved. The booking page now shows this.${outside ? ` ${plural(outside, "booking")} ${outside === 1 ? "is" : "are"} now outside your hours. Reschedule or cancel ${outside === 1 ? "it" : "them"} yourself.` : ""}${atLunch ? ` ${plural(atLunch, "booking")} ${atLunch === 1 ? "is" : "are"} now during lunch. Reschedule or cancel ${atLunch === 1 ? "it" : "them"} yourself.` : ""}` };
  }
}

async function savePromo(db: SessionDb, shop: string, promos: Promo[], form: FormData): Promise<Saved> {
  const old = promos.find((one) => one.id === text(form, "id"));
  const made = text(form, "do") === "make";
  if (!made && !old) return { error: "We cannot find that." };
  let data: Omit<Promo, "id">;
  if (text(form, "do") === "turn") data = { ...old!, active: form.get("on") === "1" };
  else {
    const code = made ? text(form, "code").toUpperCase() : old!.code;
    const [off, amount] = [Number(text(form, "off")), form.get("kind") === "amount"];
    const [start, end] = [text(form, "start"), text(form, "end")];
    if (!/^[A-Z0-9]{3,20}$/.test(code)) return { error: "Use 3 to 20 letters and numbers for the code, with no spaces." };
    if (!Number.isInteger(off) || off < 1 || off > 1e6) return { error: "Type a whole number, 1 or more." };
    if (!amount && off > 99) return { error: "The percentage must be from 1 to 99." };
    if (!isDay(start) || !isDay(end)) return { error: "Please fill in the dates." };
    data = { code, percent: amount ? null : off, amount: amount ? off : null, start_date: start, end_date: end, active: old?.active ?? true };
  }
  const { error } = await db.rpc("save_promo", { p_shop: shop, p_data: data, ...(old && !made ? { p_id: old.id } : {}) });
  if (error) return { error: explain(error) };
  const later = data.start_date > dayKey();
  if (text(form, "do") === "edit") return { notice: "Saved." };
  return { notice: !data.active ? `${data.code} is off. Customers cannot use it.` : later ? `${data.code} starts on ${longDay(data.start_date)}.` : `${data.code} is ${made ? "ready to use" : "on"}.` };
}
