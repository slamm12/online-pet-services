import { useEffect, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { createMemoryRouter, Link, Outlet, redirect, RouterProvider, useActionData, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { takenTimes } from "./calendar";
import { PROMO_WRONG, readDetails, text } from "./details";
import { addDays, atManila, dayKey, longDay, SIZES, visitMinutes, type Extra, type Size } from "./format";
import { foundOf, homeOf, shortestOf, type BranchRow, type Found } from "./home";
import { neverKeep } from "./kept";
import Booking from "./page-booking";
import CallFirst from "./page-call";
import NewBooking from "./page-new";
import Shop from "./page-shop";
import type { Page, Promo, Settings } from "./settings";
import { Pop } from "./ui";

/** What Settings sends: everything as it is on the page now, saved or not. */
export type TrialData = { settings: Settings; slug: string; pictures: string; branches: number; promos: Promo[]; tab: Page };
/** "show" opens the part that a page of Settings changes. "restart" goes to the start of the booking page. */
export type ToTrial = { trial: "data" | "show" | "restart"; data: TrialData };

type BookingData = Parameters<typeof Booking>[0]["loaderData"];
type Visit = BookingData["visit"];
type Made = { visits: Visit[]; customer: BookingData["customer"]; promo: BookingData["promo"]; agreed: boolean; paid: boolean; /** Made by the preview itself, to show one step. It follows every change in Settings. */ sample?: boolean };

let now: TrialData;
let made: Made | null = null;
const TOKEN = "trial";

function found(): Found {
  const { settings: { business, branch, services, rules, form }, slug, branches } = now;
  const row = {
    ...branch, ...services, ...rules, id: "trial", shop_id: "trial", slug, special_days: branch.special,
    services: services.services.map((one, position) => ({ ...one, id: one.id ?? `new-${position}`, name: one.name || "New service", minutes: Math.max(5, one.minutes), position })),
    extras: services.extras.map((one, position) => ({ ...one, id: one.id ?? `new-${position}`, name: one.name || "New extra", position })),
    shops: { ...business, ...form, code: business.name.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase() || "?", paused: false, branches: [{ count: branches }] },
  } as unknown as BranchRow;
  const all = foundOf(row, pictureUrl);
  // A new shop can already try what is there. What is still missing stands in Settings.
  return { ...all, open: all.services.length > 0 && branch.hours.some(Boolean), needs: [] };
}
const pictureUrl = (path: string) => now.pictures + path;
/** Every time the shop is open. Real bookings are not in the trial, so nothing is taken. */
function freeTimes({ branch, special }: Found, minutes: number) {
  const today = dayKey();
  const blocks = now.settings.branch.lunch ? [{ starts_at: atManila(today, "12:00"), ends_at: atManila(today, "13:00"), repeats: "daily" }] : [];
  return takenTimes({ hours: branch.hours, special, blocks } as Parameters<typeof takenTimes>[0], [], minutes, today, addDays(today, branch.ahead_days), Date.now() + branch.lead_hours * 36e5);
}

const isSize = (value: string | null): value is Size => SIZES.includes(value as Size);
const later = (minutes: number) => new Date(Date.now() + minutes * 6e4).toISOString();
function visitOf({ branch, services, extras, shop }: Found, service: string, chosen: string[], size: Size, start: string): Visit | null {
  const one = services.find(({ id }) => id === service);
  if (!one) return null;
  const more = extras.filter(({ id }) => chosen.includes(id));
  return {
    id: crypto.randomUUID(), status: "held", starts_at: start, ends_at: new Date(Date.parse(start) + visitMinutes(branch, one, more, shop.asks.size ? size : "small") * 6e4).toISOString(), hold_until: later(10),
    service_name: one.name, base_price: one.price_small, price_big: one.price_big, price_xl: one.price_xl, knots_some: one.knots_some, knots_heavy: one.knots_heavy, extras: more.map(({ name, price }) => ({ name, price })),
    size, pet_name: "", pet_kind: "", pet_breed: "", pet_gender: "", pet_age: "", answers: [], discount: 0, photo: false, card: false, ask_starts_at: null,
  } as unknown as Visit;
}
/** A booking that stands at one step, to show it beside the settings that change it. */
function sample(step: "details" | "prices"): Made | null {
  const all = found();
  const start = freeTimes(all, 60).flatMap(([, times]) => times).find((time) => Date.parse(time) > Date.now() + all.branch.cutoff_hours * 36e5) ?? freeTimes(all, 5)[0]?.[1][0];
  const visit = all.open && start ? visitOf(all, all.services[0].id, [], "small", start) : null;
  if (!visit) return null;
  const cat = all.branch.accepts === "cats";
  const pet = step === "prices" && { pet_name: cat ? "Luna" : "Choco", pet_kind: cat ? "Cat" : "Dog", pet_breed: cat ? "Puspin" : "Aspin", pet_gender: "Female" };
  return { visits: [{ ...visit, ...pet }], customer: step === "prices" ? { name: "Ana Cruz", email: "ana@example.com", mobile: "0917 000 0000" } : { name: "", email: "", mobile: "" }, promo: null, agreed: false, paid: false, sample: true };
}

const gross = (visit: Visit) => visit.base_price + (visit.extras as Extra[]).reduce((sum, extra) => sum + extra.price, 0);
/** The same sums as private.price_booking in the database. */
function price(booking: Made) {
  booking.visits = booking.visits.map((visit, i) => {
    const off = booking.promo?.percent ? Math.round((gross(visit) * booking.promo.percent) / 100) : booking.promo?.amount && i === 0 ? booking.promo.amount : 0;
    return { ...visit, discount: Math.max(0, Math.min(gross(visit) - 1, off)) };
  });
}
function bookingData(url: URL): BookingData | Response {
  if (made?.sample) made = sample(made.visits[0].pet_name ? "prices" : "details");
  if (!made) return redirect(`/book?shop=${now.slug}`);
  const { branch, shop, title } = found();
  const { visits, customer, promo, agreed, paid } = made;
  const asked = visits.find((one) => one.id === url.searchParams.get("edit"));
  const over = !paid && visits.some((one) => Date.parse(one.hold_until!) <= Date.now());
  const step = paid ? "booked" : over ? "ended" : asked && !agreed ? "details" : visits.some((one) => !one.pet_name) ? "details" : agreed ? "pay" : "prices";
  const visit = (step === "details" && (asked ?? visits.find((one) => !one.pet_name))) || visits[0];
  const cutoff = Date.now() + branch.cutoff_hours * 36e5;
  return {
    step, token: TOKEN, link: `/booking/${TOKEN}`, title, branch, shop, visits, visit, promo, editing: !!asked, amount: visits.reduce((sum, one) => sum + gross(one) - one.discount, 0), reference: "TRIAL", paid, source: "online",
    // Nothing is emailed, so the last page does not say so.
    customer: paid ? { ...customer, email: "" } : customer, tooLate: visits.filter((one) => Date.parse(one.starts_at) < cutoff).map((one) => one.id), waitingForMoney: false, pretend: true,
  } as unknown as BookingData;
}

const args = (request: Request) => new URL(request.url);
async function shopLoader({ request }: LoaderFunctionArgs) {
  const url = args(request);
  const all = found();
  const { shortest, rounded } = shortestOf(all);
  const free = all.open ? freeTimes(all, shortest) : [];
  const home = homeOf(all, url.pathname === "/book" ? url.searchParams.get("week") : null, { free, longer: all.open && rounded !== shortest ? freeTimes(all, rounded) : [], gone: [] }, pictureUrl);
  return { home, title: home.title, admin: false, unread: 0, colors: home.colors, icon: null };
}
async function newLoader({ request }: LoaderFunctionArgs) {
  const query = args(request).searchParams;
  const all = found();
  const { branch, shop, services, title, open } = all;
  if (!open) return redirect(`/book?shop=${branch.slug}`);
  const { asks } = shop;
  const extras = asks.extras ? all.extras : [];
  const service = services.find((one) => one.id === query.get("service")) ?? null;
  const chosen = extras.filter((extra) => query.getAll("extra").includes(extra.id));
  const size = !asks.size ? "small" : isSize(query.get("size")) ? query.get("size") : null;
  const wanted = query.get("time") && !Number.isNaN(Date.parse(query.get("time")!)) ? new Date(query.get("time")!).toISOString() : null;
  const days = service && size ? freeTimes(all, visitMinutes(branch, service, chosen, size as Size)) : null;
  const same = (wanted && days?.find(([day]) => day === dayKey(wanted))?.[1]) || [];
  const start = (query.has("any") ? same.find((time) => time >= wanted!) ?? same[0] : same.find((time) => time === wanted)) ?? null;
  const more = query.has("more") && made && !made.agreed ? { token: TOKEN, pet: made.visits.length + 1 } : null;
  return { asks, admin: false, more, branch, title, services, extras, service, chosen, size, tooBig: !!asks.size && query.get("size") === "over" && !!branch.kg_max, wanted, any: query.has("any"), days, taken: [], start };
}
async function newAction({ request }: LoaderFunctionArgs) {
  const form = await request.formData();
  const all = found();
  const size = text(form, "size");
  const visit = isSize(size) || !all.shop.asks.size ? visitOf(all, text(form, "service"), form.getAll("extra").map(String), isSize(size) ? size : "small", text(form, "start")) : null;
  if (!visit) return { error: "Please check your choices.", taken: null };
  if (text(form, "more") && made && !made.agreed) { made.visits.push(visit); price(made); } else made = { visits: [visit], customer: { name: "", email: "", mobile: "" }, promo: null, agreed: false, paid: false };
  return redirect(`/booking/${TOKEN}`);
}
async function callLoader() {
  const { branch, title } = found();
  return { slug: branch.slug, title, phone: branch.phone, max: branch.kg_max, biters: branch.allow_biters };
}
async function bookingAction({ request }: LoaderFunctionArgs) {
  const form = await request.formData();
  const here = redirect(`/booking/${TOKEN}`);
  if (!made) return redirect(`/book?shop=${now.slug}`);
  const { branch, shop, services, extras } = found();
  const visit = made.visits.find((one) => one.id === text(form, "visit")) ?? made.visits[0];
  const first = visit === made.visits[0];
  made.sample = false;
  const change = (part: Partial<Visit>) => { made!.visits = made!.visits.map((one) => (one.id === visit.id ? { ...one, ...part } : one)); };
  switch (form.get("do")) {
    case "details": {
      const read = readDetails(form, shop.questions, branch.allow_biters, first ? null : made.customer);
      if ("error" in read) return { error: read.error };
      if (read.call) {
        if (made.visits.length > 1) return { error: `The shop needs to talk to you first about ${read.pet.name}. Please call ${branch.phone}. You can press Remove this pet and book the others now.` };
        made = null;
        return redirect(`/book/call?shop=${branch.slug}`);
      }
      made.customer = read.you;
      change({ pet_name: read.pet.name, pet_kind: read.pet.kind, pet_breed: read.pet.breed, pet_gender: read.pet.gender, pet_age: read.pet.age, answers: read.answers });
      return here;
    }
    case "picture":
      change({ photo: form.has("picture") });
      return { error: null };
    case "promo": {
      const code = text(form, "code").toUpperCase();
      const [promo, today] = [now.promos.find((one) => one.code === code), dayKey()];
      const wrong = !code ? "" : !promo ? PROMO_WRONG.unknown : !promo.active ? PROMO_WRONG.off : promo.end_date < today ? PROMO_WRONG.ended : promo.start_date > today ? `This code starts on ${longDay(promo.start_date)}.` : "";
      made.promo = promo && !wrong ? { code, percent: promo.percent, amount: promo.amount } : null;
      price(made);
      return { error: null, promo: wrong };
    }
    case "agree":
      if (!form.get("agree")) return { error: "Please tick the box to agree." };
      made.agreed = true;
      made.visits = made.visits.map((one) => ({ ...one, hold_until: later(30) }));
      return here;
    case "pretend-paid":
      made.paid = true;
      made.visits = made.visits.map((one) => ({ ...one, status: "booked" }));
      return here;
    case "back": {
      const others = made.visits.length > 1;
      if (others) { made.visits = made.visits.filter((one) => one !== visit); price(made); } else made = null;
      const again = new URLSearchParams({ shop: branch.slug, time: visit.starts_at, size: visit.size, step: "time" });
      if (others) again.set("more", TOKEN);
      const service = services.find((one) => one.name === visit.service_name);
      if (service) again.set("service", service.id);
      (visit.extras as Extra[]).forEach((extra) => extras.filter((one) => one.name === extra.name).forEach((one) => again.append("extra", one.id)));
      return redirect(`/book/new?${again}`);
    }
    case "remove":
      if (made.visits.length > 1) { made.visits = made.visits.filter((one) => one !== visit); price(made); }
      return here;
  }
  made = null;
  return redirect(`/book?shop=${branch.slug}`);
}

/** Gives the site's own pages what the server would give them. */
const page = <P extends object>(Page: ComponentType<P>) => function TrialPage() {
  const props: unknown = { loaderData: useLoaderData(), actionData: useActionData() };
  return <Page {...(props as P)} />;
};
const NotHere = () => <Pop title="This is not part of the trial" shop="Trial booking" close={`/book?shop=${now.slug}`} message><p>Customers can do this with a real booking.</p><div className="go row"><Link className="btn" to={`/book?shop=${now.slug}`}>Back to the booking page</Link></div></Pop>;

function Frame() {
  // Links to other pages of the site would leave the trial.
  useEffect(() => {
    const press = (event: MouseEvent) => { const link = (event.target as Element).closest("a"); if (link && !event.defaultPrevented && link.target !== "_blank") event.preventDefault(); };
    addEventListener("click", press);
    return () => removeEventListener("click", press);
  }, []);
  return <><p className="trialbar"><strong>Trial.</strong> Nothing is saved or sent.</p><Outlet /></>;
}

/** Where to look for what a page of Settings changes. */
function placeOf(tab: Page): [string, string?] {
  const home = `/book?shop=${now.slug}`;
  made = tab === "form" ? sample("details") : tab === "rules" || tab === "promos" ? sample("prices") : null;
  if (made) return [`/booking/${TOKEN}${tab === "form" && found().shop.questions.length ? "?part=pet" : ""}`];
  if (tab === "services" && found().open) return [`/book/new?shop=${now.slug}`];
  return [home, tab === "branch" ? ".where" : undefined];
}

/** Moves only the preview. scrollIntoView would also move Settings around it. */
function toPlace(place?: string) {
  const part = place && document.querySelector(place);
  scrollTo(0, part ? part.getBoundingClientRect().top + scrollY - 100 : 0);
}

export function startTrial(box: HTMLElement) {
  neverKeep();
  // The preview follows the page beside it, so it must not take the keyboard away from there.
  const focus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (options) { if (document.hasFocus()) focus.call(this, options); };
  // For the same reason, showing a part of the preview must not move the page beside it.
  const into = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function () {
    const { top, bottom } = this.getBoundingClientRect();
    (this.closest(".pop.w") ?? window).scrollBy({ top: bottom > innerHeight ? bottom - innerHeight + 16 : Math.min(0, top - 100), behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  };
  const root = createRoot(box);
  let router: ReturnType<typeof createMemoryRouter> | undefined;
  const show = async (to: string, place?: string) => {
    // Fades to the next part, so that the page does not jump while it changes.
    box.style.cssText = "opacity:0";
    await router!.navigate(to);
    setTimeout(() => { toPlace(place); box.style.cssText = "transition:opacity .18s"; }, 60);
  };
  const hear = (event: MessageEvent<ToTrial>) => {
    if (event.origin !== location.origin || event.source !== parent || !event.data?.trial) return;
    now = event.data.data;
    if (!router) {
      const [start, place] = placeOf(now.tab);
      router = createMemoryRouter([{
        id: "root", loader: () => ({ test: true, phone: innerWidth < 960, inside: false }), Component: Frame, HydrateFallback: () => null, children: [
          { id: "routes/shop", loader: shopLoader, Component: page(Shop), children: [
            { path: "book", element: null }, { path: "book/new", loader: newLoader, action: newAction, Component: page(NewBooking) }, { path: "book/call", loader: callLoader, Component: page(CallFirst) },
            { path: "booking/:token", loader: ({ request }) => bookingData(args(request)), action: bookingAction, Component: page(Booking) },
          ] },
          { path: "*", Component: NotHere },
        ],
      }], { initialEntries: [start] });
      root.render(<RouterProvider router={router} />);
      setTimeout(() => toPlace(place), 300);
    } else if (event.data.trial === "show") void show(...placeOf(now.tab));
    else if (event.data.trial === "restart") { made = null; void show(`/book?shop=${now.slug}`); }
    else void router.revalidate();
  };
  addEventListener("message", hear);
  parent.postMessage({ trial: "ready" }, location.origin);
  return () => { removeEventListener("message", hear); HTMLElement.prototype.focus = focus; Element.prototype.scrollIntoView = into; root.unmount(); router?.dispose(); };
}
