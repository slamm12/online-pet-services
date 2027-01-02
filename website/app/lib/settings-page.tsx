import { useEffect, useState, type ReactNode } from "react";
import { Link, useBlocker, useFetcher, useNavigate } from "react-router";
import type { mySettings } from "../server/settings";
import { usePhone } from "./screen";
import { clean, stillNeeded, TABS, WHOLE_SHOP, type Page, type Saved, type Settings, type Tab } from "./settings";
import { Branch, Business, Rules, Services, type Edit } from "./settings-forms";
import { Promos } from "./settings-promos";
import { BookingForm } from "./settings-questions";
import { Draft, TrialPanel, useDraft } from "./trial-panel";
import { Looking, Modal, NEXT } from "./ui";

type Data = Awaited<ReturnType<typeof mySettings>> & { tab: Page | null; pictures: string };
/** The settings pages. The owner changes them. An administrator sees the same pages, but can only look. "frame" puts the right bar around them. */
export function SettingsView({ data, base, admin, frame }: { data: Data; base: string; admin?: boolean; frame: (page: { title: string; back?: string; side?: ReactNode }, children: ReactNode) => ReactNode }) {
  const { branch, branches, settings, slug } = data;
  const phone = usePhone();
  const go = useNavigate();
  const tab = data.tab ?? (phone ? null : "business");
  const [draft, report] = useState<{ tab: Page; data: unknown } | null>(null);
  const asking = (id: string) => settings.form.questions.some((one) => one.id === id && !one.hidden);
  const needed = stillNeeded(settings.branch, settings.services.services);
  const at = (tab: Page) => `${base}/${branch}/${tab}`;
  const wholeShop = tab !== null && WHOLE_SHOP.includes(tab);
  const view = <Link className="btn alt" to={`/book?shop=${slug}`}>See booking page</Link>;
  const choose = branches.length > 1 && !wholeShop && <select id="sbranch" aria-label="Branch" value={branch} style={{ width: phone ? undefined : "auto" }} onChange={(event) => go(`${base}/${event.target.value}${data.tab ? `/${data.tab}` : ""}`)}>{branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select>;
  const name = settings.business.name + (wholeShop || branches.length < 2 ? "" : ` ${settings.branch.name}`);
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
  const key = `${branch}-${tab}`;
  // What is typed on this page, before it is saved.
  const typed = draft?.tab === tab ? { ...settings, [tab]: clean[tab as Tab](draft.data as never) } : settings;
  return frame({ title: phone ? TABS.find(([one]) => one === tab)![1] : `Settings for ${name}`, back: `${base}/${branch}`, side: <>{choose && <><label htmlFor="sbranch">Branch</label>{choose}</>}{view}</> }, (
    <>
      {phone ? choose && <label className="f">Branch{choose}</label> : (
        <>{missing}<nav className="tabs" aria-label="Settings pages">{TABS.map(([one, title]) => <Link key={one} to={at(one)} aria-current={one === tab ? "page" : undefined}>{title}</Link>)}</nav></>
      )}
      <div className="withview"><div className="stack"><Look on={!!admin}><Draft value={report}>{tab === "promos" ? <Promos action={at(tab)} promos={data.promos} lowest={Math.min(...[settings.services, ...branches].flatMap((one) => one.services).filter((one) => !one.hidden && one.price_small > 0).map((one) => one.price_small).concat(1e9)) % 1e9} />
        : tab === "form" ? <BookingForm key={key} action={at(tab)} start={settings.form} />
        : <Editor key={key} tab={tab} ready={`/ready/${branch}`} action={at(tab)} start={settings[tab]}>{(edit) => (
          tab === "business" ? <Business {...(edit as Edit<Settings["business"]>)} pictures={data.pictures} slug={slug} />
            : tab === "branch" ? <Branch {...(edit as Edit<Settings["branch"]>)} pictures={data.pictures} slug={slug} calendar={admin ? null : `/calendar/${branch}/block`} />
              : tab === "services" ? <Services {...(edit as Edit<Settings["services"]>)} sizes={asking("size")} others={branches.filter((one) => one.services.length > 0)} />
                : <Rules {...(edit as Edit<Settings["rules"]>)} asks={{ size: asking("size"), bite: asking("bite") }} />
        )}</Editor>}</Draft></Look></div>
        <TrialPanel data={{ settings: typed, slug, pictures: data.pictures, branches: branches.length, promos: data.promos, tab }} /></div>
    </>
  ));
}

/** Around pages that someone may only look at: nothing can be typed or ticked, and the buttons are left out. */
const Look = ({ on, children }: { on: boolean; children: ReactNode }) => <Looking value={on}>{on ? <fieldset className="look" disabled>{children}</fieldset> : children}</Looking>;

/** One settings page. It keeps what is typed until Save, and asks before leaving without saving. */
function Editor<T extends object>({ tab, action: to, ready, start, children }: { tab: Tab; ready: string; action: string; start: T; children: (edit: Edit<T>) => ReactNode }) {
  const [data, setData] = useState(start);
  const [savedAs, setSavedAs] = useState(() => JSON.stringify(start));
  const fetcher = useFetcher<Saved>();
  const now = JSON.stringify(data);
  useDraft(tab, data);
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
      <p className="muted owner">* Needed before you can take bookings. We filled in the usual answers, so change only what is different.</p>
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
