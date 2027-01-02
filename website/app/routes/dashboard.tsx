import { Link, useSearchParams } from "react-router";
import type { Route } from "./+types/dashboard";
import { clockFull, dayKey, longDay, minuteOf, peso, plural, serviceText, STATUS } from "../lib/format";
import { usePhone } from "../lib/screen";
import { StaffPage } from "../lib/staff";
import { myShop } from "../server/branch";
import { must } from "../server/db";
import { signedIn } from "../server/session";
import { Scroll } from "../lib/ui";
import { keepList } from "../lib/keep";
import { useVisitWindow } from "../lib/visit";

export async function loader({ context }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const { role } = await myShop(db, "dash");
  const today = dayKey();
  const [visits, branches] = await Promise.all([db.rpc("day_visits", { p_day: today }), db.from("branches").select("id, name").order("name")]);
  return { today, owner: role === "owner", visits: must(visits), branches: must(branches) };
}

export const shouldRevalidate = keepList;

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  const { link, visitWindow } = useVisitWindow();
  const { today, owner, branches } = loaderData;
  const phone = usePhone();
  const [params, setParams] = useSearchParams();
  const picked = branches.find((one) => one.id === params.get("branch"))?.id ?? "";
  const list = loaderData.visits.filter((visit) => !picked || visit.branch_id === picked);
  const branch = (id: string) => branches.find((one) => one.id === id)?.name;
  const many = branches.length > 1;
  const money = list.reduce((sum, visit) => sum + visit.income, 0);
  return (
    <StaffPage on="Dashboard" title="Dashboard">
      <div className="row between"><p>{longDay(today)}</p>
        {owner && many ? <label className="row">Branch<select value={picked} style={{ width: "auto" }} onChange={(event) => setParams(event.target.value ? { branch: event.target.value } : {}, { replace: true, preventScrollReset: true })}><option value="">All branches</option>{branches.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select></label> : <p>{branches[0]?.name}</p>}</div>
      <div className="stat"><div>Bookings today<strong>{list.length}</strong></div><div>Income today<strong>{peso(money)}</strong></div><div>No-shows today<strong>{list.filter((visit) => visit.status === "no_show").length}</strong></div><div>Returning pets<strong>{list.filter((visit) => visit.visits_before > 0).length} of {list.length}</strong></div></div>
      <h2>Today's bookings</h2>
      {list.length === 0 ? <p>No bookings today.</p> : phone ? (
        <div className="list">{list.map((visit) => (
          <Link key={visit.id} className="li" {...link(visit.id)}><time>{clockFull(minuteOf(visit.starts_at))}</time><span><strong>{visit.pet_name}</strong><br /><small>{many && !picked && `${branch(visit.branch_id)}, `}{serviceText(visit)}{visit.visits_before > 0 && `, came ${plural(visit.visits_before, "time")}`}</small></span><small>{STATUS[visit.status]}{visit.income > 0 && <><br />{peso(visit.income)}</>}</small></Link>
        ))}</div>
      ) : (
        <Scroll label="Branches"><table style={{ minWidth: 760 }}>
          <thead><tr><th>Time</th><th>Pet</th>{many && <th>Branch</th>}<th>Service</th><th>Visits</th><th>Paid</th><th>Status</th></tr></thead>
          <tbody>{list.map((visit) => (
            <tr key={visit.id}><th scope="row">{clockFull(minuteOf(visit.starts_at))}</th><td><Link className="link" {...link(visit.id)}>{visit.pet_name}</Link></td>{many && <td>{branch(visit.branch_id)}</td>}<td>{serviceText(visit)}</td><td>{visit.visits_before ? `Came ${plural(visit.visits_before, "time")}` : "First visit"}</td><td>{visit.income ? peso(visit.income) : "Not yet"}</td><td>{STATUS[visit.status]}</td></tr>
          ))}</tbody></table></Scroll>
      )}
      <p className="muted">Income is the money customers paid online and at the shop for today's visits.</p>
      {visitWindow}
    </StaffPage>
  );
}
