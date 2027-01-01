import { waitUntil } from "cloudflare:workers";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useBlocker, useFetcher, useNavigate } from "react-router";
import type { Route } from "./+types/settings";
import { dayKey, isDay, longDay, plural } from "../lib/format";
import { Branch, Business, Rules, Services, type Edit } from "../lib/settings-forms";
import { Promos } from "../lib/settings-promos";
import { BookingForm } from "../lib/settings-questions";
import { clean, isTab, problem, stillNeeded, TABS, WHOLE_SHOP, type Page, type Promo, type Settings, type Tab } from "../lib/settings";
import { usePhone } from "../lib/screen";
import { StaffPage } from "../lib/staff";
import { Modal, NEXT } from "../lib/ui";
import { explain, SLOW_DOWN, text, tooMany } from "../server/db";
import { signedIn, type SessionDb } from "../server/session";
import { addPicture, deletePictures, mySettings, pictureUrl, setLunch } from "../server/settings";

export async function loader({ context, params }: Route.LoaderArgs) {
  if (params.tab && !isTab(params.tab)) throw new Response("Not found", { status: 404 });
  const found = await mySettings(context.get(signedIn).db, params.branch);
  return { ...found, tab: (params.tab ?? null) as Page | null, pictures: pictureUrl("") };
}

export type Saved = { error?: string; notice?: string; picture?: string; ready?: boolean } | undefined;
export async function action({ context, params, request }: Route.ActionArgs): Promise<Saved> {
  const { db } = context.get(signedIn);
  const { shop, branch, settings, promos } = await mySettings(db, params.branch);
  const form = await request.formData();
  if (form.has("picture")) {
    if (await tooMany(request, "picture")) return { error: SLOW_DOWN };
    const added = await addPicture(shop, form.get("picture"));
    return added.error ? { error: added.error } : { picture: added.path };
  }
  if (!isTab(params.tab)) return { error: "We cannot find that." };
  if (params.tab === "promos") return savePromo(db, shop, promos, form);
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
    const atLunch = tab === "branch" && settings.branch.lunch !== (data as Settings["branch"]).lunch ? await setLunch(db, branch, !settings.branch.lunch) : 0;
    const outside = tab === "branch" ? Number(result.data) : 0;
    // The last missing part was just filled in.
    const needed = (one: Settings) => stillNeeded(one.branch, one.services.services).length > 0;
    const ready = needed(settings) && !needed((await mySettings(db, params.branch!)).settings);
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

export default function SettingsPage({ loaderData }: Route.ComponentProps) {
  const { branch, branches, settings, slug } = loaderData;
  const phone = usePhone();
  const go = useNavigate();
  const tab = loaderData.tab ?? (phone ? null : "business");
  const needed = stillNeeded(settings.branch, settings.services.services);
  const at = (tab: Page) => `/settings/${branch}/${tab}`;
  const wholeShop = tab !== null && WHOLE_SHOP.includes(tab);
  const view = <Link className="btn alt" to={`/book?shop=${slug}`}>See booking page</Link>;
  const choose = branches.length > 1 && !wholeShop && <select id="sbranch" aria-label="Branch" value={branch} style={{ width: phone ? undefined : "auto" }} onChange={(event) => go(`/settings/${event.target.value}${loaderData.tab ? `/${loaderData.tab}` : ""}`)}>{branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select>;
  const name = settings.business.name + (wholeShop || branches.length < 2 ? "" : ` ${settings.branch.name}`);
  const missing = needed.length > 0 && <p className="box"><strong>Still needed before customers can book:</strong> {needed.map(([what, where], i) => <span key={what}>{i > 0 && ", "}<Link to={at(where)}>{what}</Link></span>)}.</p>;

  if (!tab)
    return (
      <StaffPage branch={branch} on="Settings" title={`Settings for ${settings.business.name}`}>
        {choose && <label className="f">Branch{choose}</label>}
        {missing}
        <nav className="list" aria-label="Settings">{TABS.map(([one, title, what]) => <Link key={one} className="li" to={at(one)}><span><strong>{title}</strong>{needed.some(([, where]) => where === one) && <> <small className="err">Not finished</small></>}<br /><small>{what}</small></span>{NEXT}</Link>)}</nav>
        <div className="foot">{view}</div>
      </StaffPage>
    );
  const key = `${branch}-${tab}`;
  return (
    <StaffPage branch={branch} on="Settings" title={phone ? TABS.find(([one]) => one === tab)![1] : `Settings for ${name}`} back={`/settings/${branch}`}
      side={<>{choose && <><label htmlFor="sbranch">Branch</label>{choose}</>}{view}</>}>
      {phone ? choose && <label className="f">Branch{choose}</label> : (
        <>{missing}<nav className="tabs" aria-label="Settings pages">{TABS.map(([one, title]) => <Link key={one} to={at(one)} aria-current={one === tab ? "page" : undefined}>{title}</Link>)}</nav></>
      )}
      {tab === "promos" ? <Promos action={at(tab)} promos={loaderData.promos} lowest={Math.min(...[settings.services, ...branches].flatMap((one) => one.services).filter((one) => !one.hidden && one.price_small > 0).map((one) => one.price_small).concat(1e9)) % 1e9} />
        : tab === "form" ? <BookingForm key={key} action={at(tab)} start={settings.form} biteNeeded={!settings.rules.allow_biters} />
        : <Editor key={key} tab={tab} ready={`/ready/${branch}`} action={at(tab)} start={settings[tab]}>{(edit) => (
          tab === "business" ? <Business {...(edit as Edit<Settings["business"]>)} pictures={loaderData.pictures} />
            : tab === "branch" ? <Branch {...(edit as Edit<Settings["branch"]>)} pictures={loaderData.pictures} slug={slug} calendar={`/calendar/${branch}/block`} />
              : tab === "services" ? <Services {...(edit as Edit<Settings["services"]>)} others={branches.filter((one) => one.services.length > 0)} />
                : <Rules {...(edit as Edit<Settings["rules"]>)} />
        )}</Editor>}
    </StaffPage>
  );
}

/** One settings page. It keeps what is typed until Save, and asks before leaving without saving. */
function Editor<T extends object>({ action: to, ready, start, children }: { tab: Tab; ready: string; action: string; start: T; children: (edit: Edit<T>) => ReactNode }) {
  const [data, setData] = useState(start);
  const [savedAs, setSavedAs] = useState(() => JSON.stringify(start));
  const fetcher = useFetcher<typeof action>();
  const now = JSON.stringify(data);
  const changed = now !== savedAs;
  const result = fetcher.data;
  const [sent, setSent] = useState("");
  // New rows get their ids when they are saved, so start again from what the server has.
  const fresh = JSON.stringify(start);
  useEffect(() => {
    if (fetcher.state !== "idle" || !result?.notice || !sent) return;
    setSent("");
    setSavedAs(fresh);
    if (now === sent) setData(start);
  }, [fetcher.state, result, sent, now, fresh, start]);
  const go = useNavigate();
  const finished = result?.ready && fetcher.state === "idle" && !changed;
  useEffect(() => { if (finished) go(ready); }, [finished, go, ready]);
  return (
    <fetcher.Form method="post" action={to} className="stack" onSubmit={() => setSent(now)}>
      <input type="hidden" name="data" value={now} />
      {children({ data, set: (part) => setData((before) => ({ ...before, ...part })), action: to })}
      <p className="muted">* Needed before you can take bookings. We filled in the usual answers, so change only what is different.</p>
      {result?.error && <p className="err" role="alert">{result.error}</p>}
      <div><button disabled={fetcher.state !== "idle"}>Save</button></div>
      <Toast result={result} />
      <Leaving changed={changed && fetcher.state === "idle"} />
    </fetcher.Form>
  );
}

export function Toast({ result }: { result: Saved }) {
  const [shown, setShown] = useState("");
  useEffect(() => {
    if (!result?.notice) return;
    setShown(result.notice);
    const timer = setTimeout(() => setShown(""), Math.max(4500, result.notice.length * 70));
    return () => clearTimeout(timer);
  }, [result]);
  return <div className="toast" role="status">{shown}</div>;
}

export function Leaving({ changed }: { changed: boolean }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => changed && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!changed) return;
    const stop = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", stop);
    return () => removeEventListener("beforeunload", stop);
  }, [changed]);
  const stay = () => blocker.reset?.();
  return (
    <Modal open={blocker.state === "blocked"} onClose={stay}>
      <div className="stack"><h2>Leave without saving?</h2><p>Your changes on this page are not saved yet.</p>
        <div className="row"><button type="button" onClick={stay}>Stay on this page</button><button type="button" className="alt" onClick={() => blocker.proceed?.()}>Leave without saving</button></div></div>
    </Modal>
  );
}
