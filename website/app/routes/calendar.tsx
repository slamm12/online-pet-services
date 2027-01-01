import { Form, Link } from "react-router";
import type { Route } from "./+types/calendar";
import { addDays, atManila, dayKey, dayText, isDay, mondayOf, serviceText, STATUS, timeText, whenText } from "../lib/format";
import { myBranch, visitsBetween, weekRange } from "../server/branch";
import { isId, must, text } from "../server/db";
import { signedIn } from "../server/session";

export async function loader({ context, params, url }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const branch = await myBranch(db, params.branch);
  const asked = url.searchParams.get("day");
  const week = mondayOf(isDay(asked) ? asked : dayKey());
  const [from, to] = weekRange(week);
  const [visits, blocks] = await Promise.all([
    visitsBetween(db, branch.id, from, to),
    db.from("blocks").select("*").eq("branch_id", branch.id).lt("starts_at", to).or(`repeats.neq.none,ends_at.gt.${from}`).order("starts_at"),
  ]);
  return { id: branch.id, title: branch.title, week, today: dayKey(), visits: must(visits), blocks: must(blocks) };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const id = text(await request.formData(), "remove");
  if (isId(id)) {
    const { error } = await db.from("blocks").delete().eq("id", id).eq("branch_id", params.branch);
    if (error) throw new Error(error.message);
  }
  return null;
}

export default function Calendar({ loaderData }: Route.ComponentProps) {
  const { id, title, week, today, visits, blocks } = loaderData;
  return (
    <>
      <h1>{title} calendar</h1>
      <p><Link to={`/calendar/${id}/add`}>Add a phone or walk-in booking</Link><br /><Link to={`/calendar/${id}/block`}>Block time</Link></p>
      <p>Week of {dayText(atManila(week))}</p>
      <nav>
        <Link to={`?day=${addDays(week, -7)}`}>Last week</Link>
        <Link to="?">This week</Link>
        <Link to={`?day=${addDays(week, 7)}`}>Next week</Link>
      </nav>
      {Array.from({ length: 7 }, (_, i) => addDays(week, i)).map((day) => {
        const list = visits.filter((visit) => dayKey(visit.starts_at) === day);
        return (
          <section key={day}>
            <h2>{dayText(atManila(day))}{day === today && " (today)"}</h2>
            {list.length === 0 ? <p>No bookings</p> : (
              <table>
                <tbody>
                  {list.map((visit) => (
                    <tr key={visit.id}>
                      <td>{timeText(visit.starts_at)} to {timeText(visit.ends_at)}</td>
                      <td><Link to={`/visit/${visit.id}`}>{visit.pet_name}, {serviceText(visit)}</Link><br />{visit.bookings.customer_name}, {visit.bookings.reference}{visit.status !== "booked" && `, ${STATUS[visit.status]}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
      <h2>Blocked time</h2>
      {blocks.length === 0 && <p>None this week</p>}
      {blocks.map((block) => (
        <Form method="post" key={block.id}>
          <p>
            {block.repeats === "daily" ? `Every day, ${timeText(block.starts_at)} to ${timeText(block.ends_at)}`
              : block.repeats === "weekly" ? `Every ${dayText(block.starts_at).split(",")[0]}, ${timeText(block.starts_at)} to ${timeText(block.ends_at)}`
              : `${whenText(block.starts_at)} to ${whenText(block.ends_at)}`}
            {block.reason && `. ${block.reason}`} <button name="remove" value={block.id}>Remove</button>
          </p>
        </Form>
      ))}
    </>
  );
}
