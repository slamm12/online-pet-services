import { useState } from "react";
import { Link, useNavigation, useRouteLoaderData, useSearchParams } from "react-router";
import type { Route } from "./+types/dashboard";
import { Columns, Ranks } from "../lib/chart";
import { clockFull, dayKey, longDay, minuteOf, peso, plural, serviceText, STATUS } from "../lib/format";
import { chartsOf, moveBy, periodOf, VIEWS, type Total } from "../lib/period";
import { usePhone } from "../lib/screen";
import { StaffPage } from "../lib/staff";
import type { loader as rootLoader } from "../root";
import { myShop } from "../server/branch";
import { must } from "../server/db";
import { signedIn } from "../server/session";
import { BACK, NEXT, Scroll } from "../lib/ui";
import { keepList } from "../lib/keep";
import { useVisitWindow } from "../lib/visit";

export async function loader({ context, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const { role } = await myShop(db, "dash");
  const today = dayKey();
  const period = periodOf(url.searchParams, today);
  const branches = must(await db.from("branches").select("id, name").order("name"));
  const picked = branches.find((one) => one.id === url.searchParams.get("branch"))?.id;
  const [visits, totals] = await Promise.all([
    db.rpc("day_visits", { p_day: today }),
    db.rpc("visit_totals", { p_from: period.before, p_to: period.to, ...(picked && { p_branch: picked }) }),
  ]);
  return { today, owner: role === "owner", visits: must(visits), branches, period, charts: chartsOf(must(totals) as Total[], period) };
}

export const shouldRevalidate = keepList;
// The same two colors always mean the same thing. They were checked for people who see colors differently.
const [BLUE, ORANGE, VIOLET] = ["#257de0", "#f47230", "#6a4ce2"];

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { link, visitWindow } = useVisitWindow();
  const { today, owner, branches, period, charts } = loaderData;
  const test = useRouteLoaderData<typeof rootLoader>("root")?.test;
  const phone = usePhone();
  const [params, setParams] = useSearchParams();
  const loading = useNavigation().location?.pathname === "/dashboard";
  const [dates, setDates] = useState(period.view === "dates");
  const shown = dates ? "dates" : period.view;
  const picked = branches.find((one) => one.id === params.get("branch"))?.id ?? "";
  const list = loaderData.visits.filter((visit) => !picked || visit.branch_id === picked);
  const branch = (id: string) => branches.find((one) => one.id === id)?.name;
  const many = branches.length > 1;
  const show = (part: Record<string, string>) => setParams({ ...(picked && { branch: picked }), ...part }, { replace: true, preventScrollReset: true });
  const keep: Record<string, string> = period.view === "dates" ? { view: "dates", from: period.from, to: period.to } : { view: period.view, day: period.on };
  const nowIn = today >= period.from && today <= period.to;
  const { now, before } = charts;
  const tiles = [
    ["Bookings", String(now.visits), String(before.visits)], ["Income", peso(now.income), peso(before.income)], ["Cancelled", String(now.cancelled), String(before.cancelled)], ["Missed", String(now.missed), String(before.missed)],
  ];
  const nothing = now.visits + now.cancelled === 0;
  return (
    <StaffPage on="Dashboard" title="Dashboard">
      <div className="calbar dashbar">
        <div className="seg" role="group" aria-label="Show">{VIEWS.map(([key, name]) => <button key={key} type="button" aria-pressed={shown === key} onClick={() => { setDates(key === "dates"); if (key !== "dates") show({ view: key, day: period.view === "dates" ? today : period.on }); }}>{name}</button>)}</div>
        {shown === "dates" ? (
          <form key={`${period.from}${period.to}`} className="row span" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); show({ view: "dates", from: String(form.get("from")), to: String(form.get("to")) }); }}>
            <label className="row">From<input type="date" name="from" required defaultValue={period.from} /></label><label className="row">To<input type="date" name="to" required defaultValue={period.to} /></label><button>Show</button>
          </form>
        ) : (
          <div className="cnav" role="group" aria-label="Move through time">
            <button type="button" className="alt arr" aria-label={`Previous ${period.view}`} onClick={() => show({ view: period.view, day: moveBy(period.view, period.on, -1) })}>{BACK}</button>
            <button type="button" className="alt arr" aria-label={`Next ${period.view}`} onClick={() => show({ view: period.view, day: moveBy(period.view, period.on, 1) })}>{NEXT}</button>
            <button type="button" className="alt" disabled={nowIn} onClick={() => show({ view: period.view, day: today })}>This {period.view}</button>
          </div>
        )}
        {owner && many && <label className="row filt">Branch<select value={picked} onChange={(event) => setParams({ ...keep, ...(event.target.value && { branch: event.target.value }) }, { replace: true, preventScrollReset: true })}><option value="">All branches</option>{branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select></label>}
      </div>
      <div className={`stack dash ${loading ? "wait-a-bit" : ""}`} aria-busy={loading || undefined}>
        <h2 className="span-name"><span role="status">{period.name}</span></h2>
        <div className="stat tiles">{tiles.map(([name, value, old]) => <div key={name}>{name}<strong>{value}</strong><small>{period.past}: {old}</small></div>)}</div>
        {test && <p className="soft"><strong>Test payments.</strong> Online payments are not real yet, so the income here is not real money.</p>}
        {nothing ? (
          <div className="box stack tight"><strong>No bookings {period.view === "dates" ? "on these dates" : `in this ${period.view}`} yet.</strong><p>Your charts fill up by themselves when bookings come in. To get more, share your booking link with customers.</p>{owner && <div><Link className="btn alt" to="/branches">Get your booking link</Link></div>}</div>
        ) : (
          <div className="charts">
            <Columns title="Bookings" rows={charts.times} series={[{ name: "Bookings", color: BLUE, of: (one) => one.visits }]} empty="No bookings here." />
            <Columns title="Income" rows={charts.times} series={[{ name: "Income", color: BLUE, of: (one) => one.income }]} show={peso} sign="₱" empty="No payments here yet." />
            <Ranks title="Popular services" color={BLUE} more="Income" rows={charts.services.map((one) => ({ name: one.name, value: one.visits, more: peso(one.income) }))} empty="No services booked here." />
            <Columns title="Busiest days" rows={charts.week} series={[{ name: "Bookings", color: BLUE, of: (one) => one.visits }]} empty="No bookings here." />
            <Columns title="Cancelled and missed" rows={charts.times} series={[{ name: "Cancelled", color: ORANGE, of: (one) => one.cancelled }, { name: "Missed", color: VIOLET, of: (one) => one.missed }]} empty="Nobody cancelled or missed a visit. Well done!" />
          </div>
        )}
        <p className="muted">Each booking counts on the day of the visit. Income is the money customers paid online and at the shop for those visits. “Missed” means the customer did not come.</p>
      </div>
      <h2>Today, {longDay(today)}</h2>
      {list.length === 0 ? <p>No bookings today.</p> : phone ? (
        <div className="list">{list.map((visit) => (
          <Link key={visit.id} className="li" {...link(visit.id)}><time>{clockFull(minuteOf(visit.starts_at))}</time><span><strong>{visit.pet_name}</strong><br /><small>{many && !picked && `${branch(visit.branch_id)}, `}{serviceText(visit)}{visit.visits_before > 0 && `, came ${plural(visit.visits_before, "time")}`}</small></span><small>{STATUS[visit.status]}{visit.income > 0 && <><br />{peso(visit.income)}</>}</small></Link>
        ))}</div>
      ) : (
        <Scroll label="Today's bookings"><table style={{ minWidth: 760 }}>
          <thead><tr><th>Time</th><th>Pet</th>{many && <th>Branch</th>}<th>Service</th><th>Visits</th><th>Paid</th><th>Status</th></tr></thead>
          <tbody>{list.map((visit) => (
            <tr key={visit.id}><th scope="row">{clockFull(minuteOf(visit.starts_at))}</th><td><Link className="link" {...link(visit.id)}>{visit.pet_name}</Link></td>{many && <td>{branch(visit.branch_id)}</td>}<td>{serviceText(visit)}</td><td>{visit.visits_before ? `Came ${plural(visit.visits_before, "time")}` : "First visit"}</td><td>{visit.income ? peso(visit.income) : "Not yet"}</td><td>{STATUS[visit.status]}</td></tr>
          ))}</tbody></table></Scroll>
      )}
      {visitWindow}
    </StaffPage>
  );
}
