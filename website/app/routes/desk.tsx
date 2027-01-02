import { Form, Link, useFetcher } from "react-router";
import type { Route } from "./+types/desk";
import { addDays, atManila, dayKey, dayText, LIVE, plural, serviceText, STATUS, timeText } from "../lib/format";
import { StaffPage, useCan } from "../lib/staff";
import { myBranch, myShop, withContacts } from "../server/branch";
import { must } from "../server/db";
import { signedIn, type SessionDb } from "../server/session";
import type { action as visitAction } from "./visit";

const visitsOf = (db: SessionDb, branch: string) => db.from("visits").select("id, starts_at, status, service_name, extras, pet_name, bookings!inner(id, reference)").eq("branch_id", branch).order("starts_at");

export async function loader({ context, params, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const [branch] = await Promise.all([myBranch(db, params.branch), myShop(db, "checkin")]);
  const today = dayKey();
  const find = url.searchParams.get("find")?.trim().toUpperCase().slice(0, 20) || null;
  const [list, hits] = await Promise.all([
    visitsOf(db, branch.id).in("status", LIVE).gte("starts_at", atManila(today)).lt("starts_at", atManila(addDays(today, 1))),
    find ? visitsOf(db, branch.id).eq("bookings.reference", find) : null,
  ]);
  return { id: branch.id, name: branch.name, code: branch.shops.code, today, now: Date.now(), find, list: await withContacts(db, must(list)), hits: hits && await withContacts(db, must(hits)) };
}

type Data = Route.ComponentProps["loaderData"];

export default function Desk({ loaderData }: Route.ComponentProps) {
  const { id, name, code, today, now, find, list, hits } = loaderData;
  const next = list.find((visit) => visit.status === "booked");
  const row = (visit: Data["list"][number], main: boolean) => <Row key={visit.id} visit={visit} main={main} today={today} now={now} />;
  return (
    <StaffPage branch={id} on="Check in" title="Check in" side={useCan()("manage") && <Link className="btn alt" to={`/calendar/${id}/add`}>Add a walk-in</Link>}>
      <p>Type the reference number, or pick the pet from today's list.</p>
      <div className="cols">
        <section className="box stack"><h2>Find the booking</h2>
          <Form className="row" style={{ alignItems: "end" }}>
            <label className="f" style={{ flex: "1 1 180px" }}>Reference number<input name="find" key={find} defaultValue={find ?? ""} required autoComplete="off" autoCapitalize="characters" placeholder={`${code}-1005`} /></label><button>Find</button></Form>
          <p>The customer has this number in their email. It starts with {code}.</p>
          {hits && (hits.length ? <div><strong>{plural(hits.length, "booking")} found</strong>{hits.map((visit) => row(visit, true))}</div>
            : <p role="status"><strong>No booking at this branch has that number.</strong> Check the number, or pick the pet from the list of today.</p>)}
        </section>
        <section className="box stack"><h2>Today at {name}</h2><div>{list.length ? list.map((visit) => row(visit, visit === next)) : <p>No bookings today.</p>}</div></section>
      </div>
    </StaffPage>
  );
}

function Row({ visit, main, today, now }: { visit: Data["list"][number]; main: boolean; today: string; now: number }) {
  const fetcher = useFetcher<typeof visitAction>();
  const send = (status: string, words: string) => <button type="button" className="link" disabled={fetcher.state !== "idle"} aria-label={`${words}: ${visit.pet_name}`} onClick={() => fetcher.submit({ status }, { method: "post", action: `/visit/${visit.id}` })}>{words}</button>;
  const go = (words: string, look: string) => <Link className={`btn ${look}`} to={`/visit/${visit.id}/check-in`} aria-label={`${words}: ${visit.pet_name}`}>{words}</Link>;
  return (
    <div className="line" style={{ alignItems: "center" }}>
      <span><strong>{dayKey(visit.starts_at) !== today && `${dayText(visit.starts_at)}, `}{timeText(visit.starts_at)}</strong><br />{visit.pet_name}, {serviceText(visit)}<br /><span className="small muted">{visit.bookings.reference}, {visit.bookings.customer_name}</span></span>
      <span className="row" style={{ justifyContent: "flex-end" }}>
        {visit.status === "booked" ? <>{go("Check in", main ? "" : "alt")}{Date.parse(visit.starts_at) <= now && send("no_show", "Mark as no-show")}</>
          : ["started", "ready", "declined"].includes(visit.status) ? go(STATUS[visit.status], "alt")
          : <>{STATUS[visit.status]}{visit.status === "no_show" && send("booked", "Undo no-show")}</>}
      </span>
    </div>
  );
}
