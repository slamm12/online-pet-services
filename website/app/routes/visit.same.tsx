import { Form, Link, redirect, useNavigation } from "react-router";
import type { Route } from "./+types/visit.same";
import { dayKey, shortDay } from "../lib/format";
import { usePhone } from "../lib/screen";
import { StaffPage, useCan } from "../lib/staff";
import { matchesFor, myShop, withContacts } from "../server/branch";
import { explain, isId, must, text } from "../server/db";
import { signedIn } from "../server/session";
import { Scroll } from "../lib/ui";

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  await myShop(db, "checkin");
  const visit = isId(params.id) ? must(await db.from("visits").select("id, branch_id, pet_name, pet_breed, pet_gender, bookings(id, reference)").eq("id", params.id).limit(1))[0] : null;
  if (!visit) throw new Response("Not found", { status: 404 });
  const matches = await matchesFor(db, visit.id);
  // Already answered, or there is nothing left to ask.
  if (!matches.length) throw redirect(`/visit/${visit.id}/check-in`);
  return { visit: (await withContacts(db, [visit]))[0], matches };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const pet = text(await request.formData(), "pet");
  if (!isId(params.id) || (pet !== "new" && !isId(pet))) return { error: "We cannot find that." };
  const { error } = await context.get(signedIn).db.rpc("choose_pet", { p_visit: params.id, ...(pet === "new" ? {} : { p_pet: pet }) });
  if (error && error.message !== "bad_choice") return { error: explain(error) };
  return error ? { error: "Something changed on another screen. Please check this page and try again." } : redirect(`/visit/${params.id}/check-in`);
}

/** The details of this booking next to a pet that came before. Staff ask the customer, then choose. */
export default function SamePet({ loaderData, actionData }: Route.ComponentProps) {
  const { visit, matches } = loaderData;
  const contact = useCan()("contact");
  const phone = usePhone();
  const busy = useNavigation().state !== "idle";
  const { customer_email: email, customer_mobile: mobile } = visit.bookings;
  const unsure = (...values: string[]) => values.some((value) => !value || value === "Not sure");
  const sure = (value: string) => value || "Not sure";
  const hidden = (value: string | null, none: string) => (contact ? value || none : "Hidden");
  return (
    <StaffPage branch={visit.branch_id} on="Check in" title={`Is this the same ${matches[0].name}?`} back={`/visit/${visit.id}/check-in`}>
      <p>A pet like this came before. Ask the customer, then choose.</p>
      {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
      {matches.map((pet) => {
        const rows: [string, string, string, boolean, boolean?][] = [
          ["Email", hidden(email, "None given"), hidden(pet.email, "None"), pet.same_email], ["Mobile number", hidden(mobile, "None given"), hidden(pet.mobile, "None"), pet.same_mobile], ["Pet name", visit.pet_name, pet.name, pet.same_name],
          ["Breed", sure(visit.pet_breed), sure(pet.breed), pet.same_breed, unsure(visit.pet_breed, pet.breed)], ["Gender", sure(visit.pet_gender), sure(pet.gender), pet.same_gender, unsure(visit.pet_gender, pet.gender)],
        ];
        return (
          <section key={pet.id} className="box stack"><Scroll label="Compare the two pets"><table style={{ minWidth: phone ? 0 : 560 }}>
            <thead><tr><th><span className="sr">Detail</span></th><th>This booking</th><th>{pet.last ? `${pet.came ? "Visit" : "Booking"} on ${shortDay(dayKey(pet.last))}` : "Before"}</th><th>Same?</th></tr></thead>
            <tbody>{rows.map(([name, now, before, same, maybe]) => <tr key={name}><th scope="row">{name}</th><td style={{ overflowWrap: "anywhere" }}>{now}</td><td style={{ overflowWrap: "anywhere" }}>{before}</td><td>{same ? "Yes" : <strong>{maybe ? "Not sure" : "No"}</strong>}</td></tr>)}</tbody></table></Scroll>
            <Form method="post"><button name="pet" value={pet.id} disabled={busy}>Yes, same pet</button></Form></section>
        );
      })}
      <div className="row"><Form method="post"><button className="alt" name="pet" value="new" disabled={busy}>No, different pet</button></Form><Link className="btn alt" to={`/visit/${visit.id}/check-in`}>Choose later</Link></div>
      <p>Not sure? Check in the pet now and choose later.</p>
    </StaffPage>
  );
}
