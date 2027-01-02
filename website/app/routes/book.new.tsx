import { redirect } from "react-router";
import type { Route } from "./+types/book.new";
import type { Days } from "../lib/calendar";
import { dayKey, SIZES, visitMinutes, type Size } from "../lib/format";
import NewBooking from "../lib/page-new";
import { explain, isId, must, serverDb, SLOW_DOWN, text, tooMany } from "../server/db";
import { looking } from "../server/session";
import { findBranch, freeTimes, goneTimes } from "../server/shop";

const isSize = (value: string | null): value is Size => SIZES.includes(value as Size);

export async function loader({ url, context }: Route.LoaderArgs) {
  const query = url.searchParams;
  const { branch, shop, services, extras: all, special, title, open } = await findBranch(query.get("shop"));
  if (!open) throw redirect(`/book?shop=${branch.slug}`);
  const { asks } = shop;
  const extras = asks.extras ? all : [];
  const service = services.find((one) => one.id === query.get("service")) ?? null;
  const chosen = extras.filter((extra) => query.getAll("extra").includes(extra.id));
  const size = !asks.size ? "small" : isSize(query.get("size")) ? (query.get("size") as Size) : null;
  // The time pressed on the shop's page, if any. "any" means a free stretch was pressed, so a later time that day is fine too.
  const wanted = query.get("time") && !Number.isNaN(Date.parse(query.get("time")!)) ? new Date(query.get("time")!).toISOString() : null;
  const any = query.has("any");

  let days: Days | null = null;
  let taken: Days = [];
  let start: string | null = null;
  if (service && size) {
    const minutes = visitMinutes(branch, service, chosen, size);
    days = await freeTimes(branch, minutes);
    taken = await goneTimes({ ...branch, special }, days, minutes, { days: branch.ahead_days, wait: branch.lead_hours * 60 });
    const times = wanted ? (days.find(([day]) => day === dayKey(wanted))?.[1] ?? []) : [];
    start = (any ? (times.find((time) => Date.parse(time) >= Date.parse(wanted!)) ?? times[0]) : times.find((time) => Date.parse(time) === Date.parse(wanted ?? ""))) ?? null;
  }
  // One more pet for a booking that is being made.
  const token = query.get("more");
  const more = token ? must(await serverDb().from("bookings").select("token, agreed_at, visits(pet_name)").eq("token", token).eq("branch_id", branch.id).limit(1))[0] : null;
  if (token && (!more || more.agreed_at)) throw redirect(more ? `/booking/${token}` : `/book?shop=${branch.slug}`);
  return { asks, admin: !!context.get(looking), more: more ? { token: more.token, pet: more.visits.length + 1 } : null, branch, title, services, extras, service, chosen, size, tooBig: !!asks.size && query.get("size") === "over" && !!branch.kg_max, wanted, any, days, taken, start };
}

export async function action({ request }: Route.ActionArgs) {
  if (await tooMany(request, "hold")) return { error: SLOW_DOWN, taken: null };
  const form = await request.formData();
  const { branch, shop, open } = await findBranch(text(form, "shop"));
  if (!open) return { error: "This shop is not taking new online bookings right now.", taken: null };
  const [service, size, start, extras] = [text(form, "service"), shop.asks.size ? text(form, "size") : "small", text(form, "start"), form.getAll("extra").map(String)];
  if (!isId(service) || !extras.every(isId) || !isSize(size) || Number.isNaN(Date.parse(start))) return { error: "Please check your choices.", taken: null };
  const more = text(form, "more");
  if (more) {
    const added = await serverDb().rpc("add_pet", { p_token: more, p_service: service, p_extras: extras, p_size: size, p_start: start });
    if (added.error?.message === "time_taken") return { error: null, taken: start };
    if (added.error && !["hold_ended", "not_found", "already_paying"].includes(added.error.message)) return { error: explain(added.error), taken: null };
    return redirect(`/booking/${more}`);
  }
  const held = await serverDb().rpc("hold_time", { p_branch: branch.id, p_service: service, p_extras: extras, p_size: size, p_start: start });
  if (held.error?.message === "time_taken") return { error: null, taken: start };
  if (held.error) return { error: explain(held.error), taken: null };
  return redirect(`/booking/${held.data}`);
}

export default function NewBookingPage(props: Route.ComponentProps) {
  return <NewBooking {...props} />;
}
