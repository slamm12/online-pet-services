import { useEffect, useState } from "react";
import { Form, Link, useActionData, useNavigation } from "react-router";
import type { Route } from "./+types/pet";
import { BREEDS, GENDERS, LIVE, peso, serviceText, shortDay, dayKey, STATUS, whenText, type Extra } from "../lib/format";
import { StaffPage, useCan } from "../lib/staff";
import { Modal, Scroll } from "../lib/ui";
import { explain, isEmail, isId, text } from "../server/db";
import { signedIn, type SessionDb } from "../server/session";

type Visit = { id: string; branch_id: string; branch: string; reference: string; starts_at: string; service_name: string; extras: Extra[]; status: string; size: string | null; knots: string | null; note: string; mine: boolean; price: number | null };
type Pet = { id: string; name: string; kind: "Dog" | "Cat"; breed: string; gender: string; age: string; customer_name: string; email: string; mobile: string; visits: Visit[]; changes: { id: string; who: string; words: string; at: string }[] };
const SIZE: Record<string, string> = { small: "Small", big: "Big", xl: "Very big" };
const KNOTS: Record<string, string> = { none: "None", some: "Some", heavy: "Heavy" };

async function readPet(db: SessionDb, id: string) {
  const { data, error } = isId(id) ? await db.rpc("pet_history", { p_pet: id }) : { data: null, error: null };
  if (error && error.message !== "not_found") throw new Error(error.message);
  if (!data) throw new Response("Not found", { status: 404 });
  return data as unknown as Pet;
}

export async function loader({ context, params, url }: Route.LoaderArgs) {
  const pet = await readPet(context.get(signedIn).db, params.pet);
  // The booking this page was opened from, to go back to its check-in.
  const from = pet.visits.find((visit) => visit.mine && visit.id === url.searchParams.get("visit"));
  return { pet, from: from?.id ?? null, branch: (from ?? pet.visits.find((visit) => visit.mine))?.branch_id };
}

export async function action({ context, params, request }: Route.ActionArgs): Promise<{ error?: string; saved?: string }> {
  const { db } = context.get(signedIn);
  const form = await request.formData();
  if (form.get("do") === "split") {
    const visit = text(form, "visit");
    const pet = await readPet(db, params.pet);
    if (!pet.visits.some((one) => one.id === visit)) return { error: "We cannot find that." };
    const { error } = await db.rpc("split_pet", { p_visit: visit });
    return error ? { error: explain(error) } : { saved: "Moved to its own pet history." };
  }
  const data = { name: text(form, "name").slice(0, 60), age: text(form, "age").slice(0, 30), breed: text(form, "breed").slice(0, 60), gender: text(form, "gender").slice(0, 20), customer_name: text(form, "customer").slice(0, 120), email: text(form, "email"), mobile: text(form, "mobile").slice(0, 30) };
  if (!data.name || !data.customer_name) return { error: "Please fill in the pet's name and the customer's name." };
  if (data.email && !isEmail(data.email)) return { error: "Please check the email address." };
  const { error } = await db.rpc("fix_pet", { p_pet: params.pet, p_data: data });
  return error ? { error: explain(error) } : { saved: "Saved." };
}

export default function PetHistory({ loaderData, actionData }: Route.ComponentProps) {
  const { pet, from, branch } = loaderData;
  const can = useCan();
  const [moving, setMoving] = useState<Visit | null>(null);
  const [fixing, setFixing] = useState(false);
  useEffect(() => { if (actionData?.saved) { setMoving(null); setFixing(false); } }, [actionData]);
  const notes = pet.visits.filter((visit) => visit.note);
  const about = [pet.kind, pet.breed, pet.gender === "Not sure" ? "gender not sure" : pet.gender, pet.age].filter(Boolean).join(", ");
  const who = [pet.customer_name, pet.email, pet.mobile].filter(Boolean).join(", ");
  const checkin = can("checkin");
  return (
    <StaffPage branch={branch} title={pet.name} back={from ? `/visit/${from}` : can("list") ? "/customers" : branch && `/calendar/${branch}`}
      side={from && checkin && <Link className="btn alt" to={`/visit/${from}/check-in`}>Back to check-in</Link>}>
      <p>{about}{who && <><br /><span style={{ overflowWrap: "anywhere" }}>{who}</span></>}</p>
      {actionData?.saved && <p className="soft" role="status">{actionData.saved}</p>}
      {notes.length > 0 && <div className="soft"><strong>Notes for staff</strong>{notes.map((visit) => <span key={visit.id}><br />{shortDay(dayKey(visit.starts_at))}: {visit.note}</span>)}</div>}
      {pet.visits.length === 0 ? <p>No visits yet.</p> : (
        <Scroll label="Visits"><table style={{ minWidth: 900 }}>
          <thead><tr><th>Visit</th><th>Branch</th><th>Service</th><th>Size</th><th>Knots</th>{checkin && <th>Final price</th>}<th>Note</th><th><span className="sr">Wrong pet</span></th></tr></thead>
          <tbody>{pet.visits.map((visit) => {
            const day = shortDay(dayKey(visit.starts_at));
            return (
              <tr key={visit.id}><th scope="row">{visit.mine ? <Link to={`/visit/${visit.id}`}>{day}</Link> : day}<br /><span className="small muted">{visit.reference}</span></th><td>{visit.branch}</td><td>{serviceText(visit)}</td>
                {["started", "ready", "done"].includes(visit.status) ? <><td>{SIZE[visit.size ?? ""] ?? "Not recorded"}</td><td>{KNOTS[visit.knots ?? ""] ?? "Not recorded"}</td>{checkin && <td>{peso(visit.price ?? 0)}</td>}<td>{visit.note}</td></>
                  : <td colSpan={checkin ? 4 : 3} className="muted">{STATUS[visit.status]}</td>}
                <td>{pet.visits.length > 1 && checkin && visit.mine && LIVE.includes(visit.status) && <button type="button" className="link" aria-label={`Not this pet: ${day}`} onClick={() => setMoving(visit)}>Not this pet</button>}</td></tr>
            );
          })}</tbody>
        </table></Scroll>
      )}
      {checkin && can("contact") && <div><button type="button" className="alt" onClick={() => setFixing(true)}>Fix details</button></div>}
      {pet.changes.length > 0 && <section><h2>Changes</h2>{pet.changes.map((one) => <p key={one.id} style={{ borderBottom: "var(--bw) solid var(--hair)", padding: "8px 0", overflowWrap: "anywhere" }}>{one.words}<br /><span className="small muted">{one.who}, {whenText(one.at)}</span></p>)}</section>}
      <p>Only your shop can see this.</p>
      <Modal open={!!moving} onClose={() => setMoving(null)}>
        {moving && <Form method="post" className="stack" preventScrollReset><h2>Not this pet?</h2><p>The {whenText(moving.starts_at)} booking, {moving.reference}, gets its own pet history.</p><input type="hidden" name="visit" value={moving.id} /><Wrong />
          <div className="row"><Send name="do" value="split" words="Move it out" /><button type="button" className="alt" onClick={() => setMoving(null)}>Keep it here</button></div></Form>}
      </Modal>
      <Modal open={fixing} onClose={() => setFixing(false)}>
        <Form method="post" className="stack" preventScrollReset><h2>Fix details</h2><p>The visits stay with this pet.</p>
          <div className="two">
            <label className="f">Pet name<input name="name" required maxLength={60} defaultValue={pet.name} /></label><label className="f">Age<input name="age" maxLength={30} defaultValue={pet.age} /></label>
            <Choose label="Breed" name="breed" list={BREEDS[pet.kind] ?? []} value={pet.breed} /><Choose label="Gender" name="gender" list={GENDERS} value={pet.gender} />
          </div>
          <label className="f">Customer name<input name="customer" required maxLength={120} defaultValue={pet.customer_name} /></label><label className="f">Email<input name="email" type="email" maxLength={254} defaultValue={pet.email} /></label><label className="f">Mobile number<input name="mobile" type="tel" maxLength={30} defaultValue={pet.mobile} /></label><Wrong />
          <div className="row"><Send words="Save" /><button type="button" className="link" onClick={() => setFixing(false)}>Close</button></div></Form>
      </Modal>
    </StaffPage>
  );
}
const Choose = ({ label, name, list, value }: { label: string; name: string; list: string[]; value: string }) => <label className="f">{label}<select name={name} defaultValue={value || "Not sure"}>{[...new Set([...list, value || "Not sure"])].map((one) => <option key={one}>{one}</option>)}</select></label>;
function Wrong() { const result = useActionData<typeof action>(); return result?.error && <p className="err" role="alert">{result.error}</p>; }
function Send({ words, ...rest }: { words: string; name?: string; value?: string }) { const busy = useNavigation().state !== "idle"; return <button {...rest} disabled={busy}>{words}</button>; }
