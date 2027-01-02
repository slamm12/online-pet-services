import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useBlocker, useFetcher, useNavigate, useParams } from "react-router";
import type { mySettings } from "../server/settings";
import { settingsArrived } from "./keep";
import { usePhone } from "./screen";
import { clean, isTab, stillNeeded, TABS, WHOLE_SHOP, type Page, type Saved, type Settings, type Tab } from "./settings";
import { Branch, Business, Rules, Services, type Edit } from "./settings-forms";
import { Promos } from "./settings-promos";
import { BookingForm } from "./settings-questions";
import { Draft, TrialPanel, useDraft } from "./trial-panel";
import { Looking, Modal, NEXT } from "./ui";

type Data = Awaited<ReturnType<typeof mySettings>> & { pictures: string };
/** The settings pages. The owner changes them. An administrator sees the same pages, but can only look. "frame" puts the right bar around them. */
export function SettingsView({ data, base, admin, frame }: { data: Data; base: string; admin?: boolean; frame: (page: { title: string; back?: string; side?: ReactNode }, children: ReactNode) => ReactNode }) {
  const { branch, branches, settings, slug } = data;
  const phone = usePhone();
  useEffect(settingsArrived, [settings]);
  const go = useNavigate();
  // From the address, not from the server, so that the next page shows at once.
  const { tab: asked } = useParams();
  const open = isTab(asked) ? asked : null;
  const tab = open ?? (phone ? null : "business");
  // What is typed on each page of this branch, before it is saved.
  const [drafts, setDrafts] = useState<Drafts>({ of: branch });
  const report = useCallback((draft: { tab: Page; data: unknown; changed: boolean }) => setDrafts((before) => ({ ...(before.of === branch ? before : { of: branch }), [draft.tab]: draft })), [branch]);
  const mine: Drafts = drafts.of === branch ? drafts : { of: branch };
  // A page that was opened stays as it was left, behind the one that shows.
  const [visited, setVisited] = useState<{ of: string; tabs: Page[] }>({ of: branch, tabs: [] });
  const seen = visited.of === branch ? visited.tabs : [];
  if (tab && !seen.includes(tab)) setVisited({ of: branch, tabs: [...seen, tab] });
  const asking = (id: string) => settings.form.questions.some((one) => one.id === id && !one.hidden);
  const needed = stillNeeded(settings.branch, settings.services.services);
  const at = (tab: Page) => `${base}/${branch}/${tab}`;
  const wholeShop = tab !== null && WHOLE_SHOP.includes(tab);
  const view = <Link className="btn alt" to={`/book?shop=${slug}`}>See booking page</Link>;
  const choose = branches.length > 1 && !wholeShop && <select id="sbranch" aria-label="Branch" value={branch} style={{ width: phone ? undefined : "auto" }} onChange={(event) => go(`${base}/${event.target.value}${open ? `/${open}` : ""}`)}>{branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select>;
  const missing = needed.length > 0 && <p className="box"><strong>Still needed before customers can book:</strong> {needed.map(([what, where], i) => <span key={what}>{i > 0 && ", "}<Link to={at(where)}>{what}</Link></span>)}.</p>;

  if (!tab)
    return frame({ title: `Settings for ${settings.business.name}` }, (
      <>
        {choose && <label className="f">Branch{choose}</label>}
        {missing}
        <nav className="list" aria-label="Settings">{TABS.map(([one, title, what]) => <Link key={one} className="li" to={at(one)}><span><strong>{title}</strong>{needed.some(([, where]) => where === one) && <> <small className="err">Not finished</small></>}<br /><small>{what}</small></span>{NEXT}</Link>)}</nav>
        <div className="foot">{view}</div>
      </>
    ));
  const typed = { ...settings };
  for (const one of Object.keys(clean) as Tab[]) if (mine[one]) Object.assign(typed, { [one]: clean[one](mine[one].data as never) });
  const unsaved = TABS.filter(([one]) => mine[one]?.changed);
  const others = unsaved.filter(([one]) => one !== tab);
  const page = (one: Page) => one === "promos" ? <Promos action={at(one)} promos={data.promos} lowest={Math.min(...[settings.services, ...branches].flatMap((one) => one.services).filter((one) => !one.hidden && one.price_small > 0).map((one) => one.price_small).concat(1e9)) % 1e9} />
    : one === "form" ? <BookingForm action={at(one)} start={settings.form} />
    : <Editor tab={one} ready={`/ready/${branch}`} action={at(one)} start={settings[one]}>{(edit) => (
      one === "business" ? <Business {...(edit as Edit<Settings["business"]>)} pictures={data.pictures} slug={slug} />
        : one === "branch" ? <Branch {...(edit as Edit<Settings["branch"]>)} pictures={data.pictures} slug={slug} calendar={admin ? null : `/calendar/${branch}/block`} />
          : one === "services" ? <Services {...(edit as Edit<Settings["services"]>)} sizes={asking("size")} others={branches.filter((one) => one.services.length > 0)} />
            : <Rules {...(edit as Edit<Settings["rules"]>)} asks={{ size: asking("size"), bite: asking("bite") }} />
    )}</Editor>;
  return frame({ title: phone ? TABS.find(([one]) => one === tab)![1] : `Settings for ${settings.business.name}`, back: `${base}/${branch}`, side: <>{choose && <><label htmlFor="sbranch">Branch</label>{choose}</>}{view}</> }, (
    <>
      {phone ? choose && <label className="f">Branch{choose}</label> : (
        <>{missing}<nav className="tabs" aria-label="Settings pages">{TABS.map(([one, title]) => <Link key={one} to={at(one)} preventScrollReset aria-current={one === tab ? "page" : undefined}>{title}{mine[one]?.changed && <i title="Not saved yet"><span className="sr"> (not saved yet)</span></i>}</Link>)}</nav></>
      )}
      <div className="withview"><div className="stack"><Look on={!!admin}><Draft value={report}>{TABS.map(([one]) => (one === tab || seen.includes(one)) && <div key={`${branch}-${one}`} className="stack tabpage" hidden={one !== tab}>{page(one)}</div>)}</Draft></Look>
        {others.length > 0 && <p role="status"><strong>Also not saved yet:</strong> {others.map(([one, title], i) => <span key={one}>{i > 0 && ", "}<Link to={at(one)} preventScrollReset>{title}</Link></span>)}. Open it and press Save.</p>}</div>
        <TrialPanel data={{ settings: typed, slug, pictures: data.pictures, branches: branches.length, promos: data.promos, tab }} /></div>
      <Leaving pages={unsaved.map(([, title]) => title)} stays={(path) => !phone && (path === `${base}/${branch}` || TABS.some(([one]) => path === at(one)))} />
    </>
  ));
}
type Drafts = { of: string } & Partial<Record<Page, { data: unknown; changed: boolean }>>;

/** Around pages that someone may only look at: nothing can be typed or ticked, and the buttons are left out. */
const Look = ({ on, children }: { on: boolean; children: ReactNode }) => <Looking value={on}>{on ? <fieldset className="look" disabled>{children}</fieldset> : children}</Looking>;

/** One settings page. It keeps what is typed until Save. */
function Editor<T extends object>({ tab, action: to, ready, start, children }: { tab: Tab; ready: string; action: string; start: T; children: (edit: Edit<T>) => ReactNode }) {
  const [data, setData] = useState(start);
  const [savedAs, setSavedAs] = useState(() => JSON.stringify(start));
  const fetcher = useFetcher<Saved>();
  const now = JSON.stringify(data);
  const changed = now !== savedAs;
  useDraft(tab, data, changed && fetcher.state === "idle");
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
  // Nothing is typed here, and the server has something newer.
  useEffect(() => {
    if (fetcher.state !== "idle" || sent || changed || fresh === savedAs) return;
    setSavedAs(fresh);
    setData(start);
  }, [fetcher.state, sent, changed, fresh, savedAs, start]);
  const go = useNavigate();
  const finished = result?.ready && fetcher.state === "idle" && !changed;
  useEffect(() => { if (finished) go(ready); }, [finished, go, ready]);
  return (
    <fetcher.Form method="post" action={to} className="stack" onSubmit={() => setSent(now)}>
      <input type="hidden" name="data" value={now} />
      {children({ data, set: (part) => setData((before) => ({ ...before, ...part })), action: to })}
      <p className="muted owner">* Needed before you can take bookings. We filled in the usual answers, so change only what is different.</p>
      {result?.error && <p className="err" role="alert">{result.error}</p>}
      <div><button disabled={fetcher.state !== "idle"}>Save</button></div>
      <Toast result={result} />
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

/** Asks before someone leaves Settings with changes that are not saved. "stays" are the pages that keep them. */
function Leaving({ pages, stays }: { pages: string[]; stays: (path: string) => boolean }) {
  const changed = pages.length > 0;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => changed && currentLocation.pathname !== nextLocation.pathname && !stays(nextLocation.pathname));
  useEffect(() => {
    if (!changed) return;
    const stop = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", stop);
    return () => removeEventListener("beforeunload", stop);
  }, [changed]);
  const stay = () => blocker.reset?.();
  return (
    <Modal open={blocker.state === "blocked"} onClose={stay}>
      <div className="stack"><h2>Leave without saving?</h2><p>These pages have changes that are not saved yet: {pages.join(", ")}.</p>
        <div className="row"><button type="button" onClick={stay}>Stay on this page</button><button type="button" className="alt" onClick={() => blocker.proceed?.()}>Leave without saving</button></div></div>
    </Modal>
  );
}
