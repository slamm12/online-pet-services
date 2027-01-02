/**
 * Checks the booking rules inside the database. Needs the local copy: npm run db:start
 * Every run makes its own shops, so it can be repeated.
 */
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { beforeAll, expect, test } from "vitest";
import { addDays, atManila, dayKey } from "../app/lib/format";
import type { Database } from "../app/server/database.types";
import { lookOf } from "../app/lib/theme";

const local = Object.fromEntries(
  execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    .split("\n").filter((line) => line.includes("=")).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).replaceAll('"', "")]),
);
const connect = (key: string) => createClient<Database>(local.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
const server = connect(local.SECRET_KEY);
const visitor = connect(local.PUBLISHABLE_KEY);

const run = Array.from({ length: 6 }, () => "abcdefghijklmnopqrstuvwxyz"[Math.floor(Math.random() * 26)]).join("");
// Ten days from now, so lead time and today's closing hours do not matter.
const DAY = addDays(dayKey(), 10);
const at = (time: string, day = DAY) => new Date(atManila(day, time)).toISOString();
const open = Array.from({ length: 7 }, () => [540, 1020]);

async function makeShop(name: string, capacity: number, more: object = {}) {
  const code = (name[0] + run.slice(0, 3)).toUpperCase();
  const shop = await server.from("shops").insert({ name, code }).select().single().throwOnError();
  const branch = await server.from("branches").insert({ shop_id: shop.data.id, slug: `${name}-${run}`, name, phone: "1", notice_email: "shop@example.com", hours: open, capacity, kg_max: 40, ...more }).select().single().throwOnError();
  const service = await server.from("services").insert({ branch_id: branch.data.id, name: "Full groom", minutes: 60, price_small: 700, price_big: 900, price_xl: 1200 }).select().single().throwOnError();
  const extra = await server.from("extras").insert({ branch_id: branch.data.id, name: "Teeth cleaning", price: 200, minutes: 15 }).select().single().throwOnError();
  return { shop: shop.data.id, branch: branch.data.id, service: service.data.id, extra: extra.data.id };
}
type Shop = Awaited<ReturnType<typeof makeShop>>;
const hold = (shop: Shop, start: string, size = "small", extras: string[] = []) =>
  server.rpc("hold_time", { p_branch: shop.branch, p_service: shop.service, p_extras: extras, p_size: size, p_start: start });
const times = async (shop: Shop, minutes = 60, day = DAY) =>
  (await server.rpc("customer_times", { p_branch: shop.branch, p_minutes: minutes, p_from: day, p_to: day }).throwOnError()).data!.map((time) => new Date(time).toISOString());
const details = (token: string) =>
  server.rpc("save_details", { p_token: token, p_name: "Ana", p_email: "Ana@Example.com", p_mobile: "0900", p_pet_name: "Choco", p_pet_kind: "Dog", p_pet_breed: "Shih Tzu", p_pet_gender: "Male", p_pet_age: "3", p_answers: [] });
/** Goes through every step up to the payment, and returns the payment's reference. */
async function toPayment(token: string) {
  await details(token).throwOnError();
  await server.rpc("agree_to_pay", { p_token: token }).throwOnError();
  const booking = (await server.from("bookings").select().eq("token", token).single().throwOnError()).data!;
  await server.from("payments").insert({ booking_id: booking.id, provider: "test", provider_ref: token, amount: booking.amount }).throwOnError();
  return booking;
}
const pay = (token: string, amount: number) => server.rpc("confirm_payment", { p_provider: "test", p_provider_ref: token, p_amount: amount });
const expire = (booking: string) => server.from("visits").update({ hold_until: new Date(Date.now() - 1000).toISOString() }).eq("booking_id", booking).throwOnError();

let one: Shop, two: Shop, other: Shop;
beforeAll(async () => {
  one = await makeShop("aone", 1);
  two = await makeShop("btwo", 2);
  other = await makeShop("coth", 1);
});

test("20 people press the same time at once and only one gets it", async () => {
  const results = await Promise.all(Array.from({ length: 20 }, () => hold(one, at("09:00"))));
  expect(results.filter((result) => result.data)).toHaveLength(1);
  expect(results.filter((result) => result.error?.message === "time_taken")).toHaveLength(19);
});

test("overlapping times at once: never more pets than the shop can take", async () => {
  const starts = ["09:00", "09:30", "10:00", "10:30"];
  const results = await Promise.all(Array.from({ length: 24 }, (_, i) => hold(two, at(starts[i % 4]))));
  const held = results.flatMap((result, i) => (result.data ? [Date.parse(at(starts[i % 4]))] : []));
  // 60 minutes of grooming and 15 of clean-up
  for (const moment of held) expect(held.filter((start) => start <= moment && moment < start + 75 * 6e4).length).toBeLessThanOrEqual(2);
  expect(held.length).toBeGreaterThanOrEqual(2);
});

test("the table itself refuses a double booking", async () => {
  const visit = { branch_id: other.branch, starts_at: at("09:00"), ends_at: at("10:00"), busy_until: at("10:15"), status: "booked", service_name: "x", base_price: 1, size: "small" };
  const booking = (await server.from("bookings").insert({ branch_id: other.branch, source: "phone" }).select().single().throwOnError()).data!;
  await server.from("visits").insert({ ...visit, booking_id: booking.id }).throwOnError();
  const second = await server.from("visits").insert({ ...visit, booking_id: booking.id, starts_at: at("10:00"), ends_at: at("10:30"), busy_until: at("10:30") });
  expect(second.error?.message).toBe("time_taken");
});

test("times respect open hours, clean-up, breaks, holidays and how long the visit takes", async () => {
  const shop = await makeShop("dtim", 1);
  const all = await times(shop);
  expect(all[0]).toBe(at("09:00"));
  expect(all.at(-1)).toBe(at("16:00")); // ends at 5 PM, and clean-up may run past it
  expect(await times(shop, 120)).not.toContain(at("15:30"));

  await server.from("blocks").insert({ branch_id: shop.branch, starts_at: atManila(DAY, "12:00"), ends_at: atManila(DAY, "13:00"), repeats: "daily" }).throwOnError();
  const lunch = await times(shop);
  expect(lunch).toContain(at("11:00"));
  for (const time of ["11:30", "12:00", "12:30"]) expect(lunch).not.toContain(at(time));
  expect(lunch).toContain(at("13:00"));
  expect(await times(shop, 60, addDays(DAY, 3))).not.toContain(at("12:00", addDays(DAY, 3)));

  // A big pet with teeth cleaning: 60 + 15 + 30 minutes, then 15 of clean-up. 9:00 to 11:00.
  const held = await hold(shop, at("09:00"), "big", [shop.extra]).throwOnError();
  const after = await times(shop);
  expect(after).not.toContain(at("10:30"));
  expect(after).toContain(at("11:00"));
  const booking = await server.from("bookings").select("amount").eq("token", held.data!).single();
  expect(booking.data!.amount).toBe(900); // base price and extra only, not the big price

  await server.from("special_days").insert({ branch_id: shop.branch, start_date: addDays(DAY, 1), end_date: addDays(DAY, 1) }).throwOnError();
  expect(await times(shop, 60, addDays(DAY, 1))).toEqual([]);
  expect((await hold(shop, at("09:10", addDays(DAY, 2)))).error?.message).toBe("time_taken");
  expect((await hold(shop, at("09:00", addDays(DAY, 60)))).error?.message).toBe("time_taken");
});

test("a paid booking is confirmed once, even if the payment message comes many times", async () => {
  const token = (await hold(one, at("13:00")).throwOnError()).data!;
  const booking = await toPayment(token);
  expect((await pay(token, booking.amount - 1)).error?.message).toBe("wrong_amount");
  const results = await Promise.all(Array.from({ length: 5 }, () => pay(token, booking.amount)));
  expect(results.map((result) => result.data)).toEqual(Array(5).fill("booked"));
  const emails = await server.from("emails").select("kind, recipient").eq("booking_id", booking.id).order("kind").throwOnError();
  expect(emails.data).toEqual([{ kind: "booked", recipient: "ana@example.com" }, { kind: "shop_new", recipient: "shop@example.com" }]);
});

test("an unpaid time opens again, and a late payment never takes someone else's time", async () => {
  const shop = await makeShop("elat", 1);
  const late = (await hold(shop, at("10:00")).throwOnError()).data!;
  const lateBooking = await toPayment(late);
  expect(await times(shop)).not.toContain(at("10:00"));
  await expire(lateBooking.id);
  expect(await times(shop)).toContain(at("10:00"));
  const quick = (await hold(shop, at("10:00")).throwOnError()).data!;
  await toPayment(quick);
  expect((await pay(late, 700)).data).toBe("late");
  expect((await pay(quick, 700)).data).toBe("booked");

  // Nobody else took this one, so the late payment still gets it.
  const free = (await hold(shop, at("14:00")).throwOnError()).data!;
  await expire((await toPayment(free)).id);
  expect((await pay(free, 700)).data).toBe("booked");
});

test("details and agreement are refused after the time ran out", async () => {
  const token = (await hold(one, at("15:00")).throwOnError()).data!;
  expect((await server.rpc("agree_to_pay", { p_token: token })).error?.message).toBe("no_details");
  const booking = await server.from("bookings").select("id").eq("token", token).single();
  await expire(booking.data!.id);
  expect((await details(token)).error?.message).toBe("hold_ended");
});

test("a paused shop takes no online bookings", async () => {
  const shop = await makeShop("fpau", 1);
  await server.from("shops").update({ paused: true }).eq("id", shop.shop).throwOnError();
  expect((await hold(shop, at("09:00"))).error?.message).toBe("shop_paused");
});

async function person(role: "owner" | "staff", shop: Shop, branch: string | null) {
  const email = `${role}-${run}-${Math.random().toString(36).slice(2)}@example.com`;
  const password = crypto.randomUUID();
  const user = await server.auth.admin.createUser({ email, password, email_confirm: true });
  await server.from("members").insert({ user_id: user.data.user!.id, shop_id: shop.shop, role, branch_id: branch }).throwOnError();
  const db = connect(local.PUBLISHABLE_KEY);
  await db.auth.signInWithPassword({ email, password });
  return db;
}

test("visitors can read and run nothing directly", async () => {
  for (const table of ["shops", "branches", "bookings", "visits", "payments", "emails", "members"] as const)
    expect((await visitor.from(table).select("*")).error?.code).toBe("42501");
  expect((await visitor.rpc("customer_times", { p_branch: one.branch, p_minutes: 60, p_from: DAY, p_to: DAY })).error?.code).toBe("42501");
  expect((await visitor.rpc("confirm_payment", { p_provider: "test", p_provider_ref: "x", p_amount: 1 })).error?.code).toBe("42501");
  expect((await visitor.rpc("set_visit_status", { p_visit: one.branch, p_status: "done" })).error?.code).toBe("42501");
});

test("owners see only their own shop, and staff only their own branch", async () => {
  const second = await server.from("branches").insert({ shop_id: one.shop, slug: `second-${run}`, name: "Second", phone: "1", notice_email: "x@example.com", hours: open }).select().single().throwOnError();
  const owner = await person("owner", one, null);
  const staff = await person("staff", one, second.data.id);
  const stranger = await person("owner", two, null);

  expect((await owner.from("branches").select("id")).data).toHaveLength(2);
  expect((await staff.from("branches").select("id")).data).toEqual([{ id: second.data.id }]);
  expect((await owner.from("visits").select("branch_id")).data!.every((visit) => visit.branch_id === one.branch)).toBe(true);
  expect((await owner.from("visits").select("id")).data!.length).toBeGreaterThan(0);
  expect((await staff.from("visits").select("id")).data).toEqual([]);

  const visit = (await server.from("visits").select("id").eq("branch_id", one.branch).eq("status", "booked").limit(1).single().throwOnError()).data!.id;
  const block = { branch_id: one.branch, starts_at: at("16:00"), ends_at: at("17:00") };
  for (const person of [staff, stranger]) {
    expect((await person.rpc("cancel_visit", { p_visit: visit })).error?.message).toBe("not_found");
    expect((await person.rpc("add_booking", { p_service: one.service, p_extras: [], p_size: "small", p_start: at("11:00"), p_source: "phone", p_name: "A", p_email: "", p_mobile: "", p_pet_name: "B", p_pet_kind: "Dog" })).error?.message).toBe("not_found");
    expect((await person.from("blocks").insert(block)).error?.code).toBe("42501");
  }
  // Nobody with a shop login can change bookings around the rules, or see the customers' secret links.
  expect((await owner.from("visits").update({ status: "done" }).eq("id", visit)).error?.code).toBe("42501");
  expect((await owner.from("bookings").select("token")).error?.code).toBe("42501");
  expect((await owner.from("payments").select("id")).error?.code).toBe("42501");
  expect((await owner.rpc("confirm_payment", { p_provider: "test", p_provider_ref: "x", p_amount: 1 })).error?.code).toBe("42501");

  // A phone booking uses the same places as online ones.
  const phone = { p_service: one.service, p_extras: [], p_size: "small", p_start: at("15:00"), p_source: "phone", p_name: "Ben", p_email: "", p_mobile: "", p_pet_name: "Max", p_pet_kind: "Dog" };
  expect((await owner.rpc("add_booking", phone)).data).toMatch(/^[A-Z]{2,4}-\d+$/);
  expect((await hold(one, at("15:00"))).error?.message).toBe("time_taken");
  expect((await owner.rpc("add_booking", phone)).error?.message).toBe("time_taken");

  // Cancelling opens the time again.
  await owner.rpc("cancel_visit", { p_visit: visit }).throwOnError();
  expect(await times(one)).toContain(at("13:00"));
});

test("a reminder is queued once, about an hour before, and only for booked visits", async () => {
  const shop = await makeShop("grem", 5);
  const make = async (minutes: number, status: string) => {
    const booking = await server.from("bookings").insert({ branch_id: shop.branch, source: "phone", customer_email: "r@example.com", created_at: new Date(Date.now() - 864e5).toISOString() }).select().single().throwOnError();
    const time = (more: number) => new Date(Date.now() + (minutes + more) * 6e4).toISOString();
    await server.from("visits").insert({ booking_id: booking.data.id, branch_id: shop.branch, starts_at: time(0), ends_at: time(30), busy_until: time(30), status, service_name: "x", base_price: 1, size: "small" }).throwOnError();
    return booking.data.id;
  };
  const [soon, later, cancelled] = [await make(55, "booked"), await make(90, "booked"), await make(50, "cancelled")];
  await server.rpc("queue_reminders").throwOnError();
  await server.rpc("queue_reminders").throwOnError();
  const queued = await server.from("emails").select("booking_id").in("booking_id", [soon, later, cancelled]).throwOnError();
  expect(queued.data).toEqual([{ booking_id: soon }]);
  // Two jobs at once never send the same email twice.
  const claims = await Promise.all([1, 2, 3].map(() => server.rpc("claim_emails", { p_booking: soon }).throwOnError()));
  expect(claims.flatMap((claim) => claim.data)).toHaveLength(1);
});

test("only the owner can change a shop's settings", async () => {
  const shop = await makeShop("hset", 1);
  const [owner, staff, stranger] = [await person("owner", shop, null), await person("staff", shop, shop.branch), await person("owner", two, null)];
  const business = { name: "New name", description: "", logo: "", button_color: "#17594a", button_text: "#ffffff", page_color: "#ffffff", text_color: "#111111", accent_color: "#f2b705" };
  const branch = { name: "Main", address: "1 Street", map_url: "", phone: "0900", notice_email: "a@example.com", info: "", hours: open, special: [{ start_date: DAY, end_date: DAY, opens: 600, closes: 900 }], photos: [] as string[] };
  const service = { name: "Bath", description: "", minutes: 45, price_small: 400, price_big: 500, price_xl: 600, knots_some: 0, knots_heavy: 0, hidden: false };
  const services = { kg_small: 10, kg_big: 25, big_minutes: 30, xl_minutes: 60, some_minutes: 15, heavy_minutes: 30, extras: [], services: [{ ...service, id: null }, { ...service, id: shop.service, name: "Full groom" }] };
  const rules = { disclaimer: "x", accepts: "both", email_message: "", kg_max: null, allow_biters: false, capacity: 2, clean_minutes: 0, lead_hours: 1, ahead_days: 30, cutoff_hours: 24, moves: "approve" };
  const calls = (db: typeof owner) => [
    db.rpc("save_business", { p_shop: shop.shop, p_data: business }), db.rpc("save_branch", { p_branch: shop.branch, p_data: branch }), db.rpc("save_services", { p_branch: shop.branch, p_data: services }),
    db.rpc("save_rules", { p_branch: shop.branch, p_data: rules }), db.rpc("save_form", { p_shop: shop.shop, p_data: { questions: [], terms: "x" } }),
  ];
  for (const db of [staff, stranger]) for (const call of calls(db)) expect((await call).error?.message).toBe("not_found");
  for (const db of [visitor, server]) for (const call of calls(db)) expect((await call).error?.code).toBe("42501");
  for (const table of ["shops", "branches", "services", "extras"] as const) expect((await owner.from(table).update({ name: "x" }).eq("id", shop.shop)).error?.code).toBe("42501");

  // A visit at 9:00 is outside the special hours, which start at 10:00.
  await owner.rpc("add_booking", { p_service: shop.service, p_extras: [], p_size: "small", p_start: at("09:00"), p_source: "phone", p_name: "A", p_email: "", p_mobile: "", p_pet_name: "B", p_pet_kind: "Dog" }).throwOnError();
  expect((await owner.rpc("save_branch", { p_branch: shop.branch, p_data: branch }).throwOnError()).data).toBe(1);
  for (const call of calls(owner)) await call.throwOnError();
  expect((await times(shop))[0]).toBe(at("10:00"));
  const list = (await server.from("services").select("id, name").eq("branch_id", shop.branch).order("position").throwOnError()).data!;
  expect(list.map((one) => one.name)).toEqual(["Bath", "Full groom"]);
  expect(list[1].id).toBe(shop.service);
  // Another shop's service and another shop's pictures are refused or left alone.
  await owner.rpc("save_services", { p_branch: shop.branch, p_data: { ...services, services: [{ ...service, id: two.service, name: "Mine" }] } }).throwOnError();
  expect((await server.from("services").select("name").eq("id", two.service).single()).data!.name).toBe("Full groom");
  expect((await owner.rpc("save_business", { p_shop: shop.shop, p_data: { ...business, logo: `${two.shop}/${crypto.randomUUID()}.jpg` } })).error?.message).toBe("bad_choice");
  expect((await owner.rpc("save_branch", { p_branch: shop.branch, p_data: { ...branch, hours: [[600, 500], ...open.slice(1)] } })).error?.message).toBe("bad_choice");
  // Nobody but the server can add files.
  for (const db of [owner, visitor]) expect((await db.storage.from("shop-photos").upload(`${shop.shop}/${crypto.randomUUID()}.jpg`, new Uint8Array([255, 216, 255]), { contentType: "image/jpeg" })).error).toBeTruthy();
});

test("customers reschedule by themselves, and never into a taken time", async () => {
  const shop = await makeShop("imov", 1);
  const token = (await hold(shop, at("09:00")).throwOnError()).data!;
  const booking = await toPayment(token);
  await pay(token, booking.amount).throwOnError();
  const visit = async () => (await server.from("visits").select("*").eq("booking_id", booking.id).single().throwOnError()).data!;
  const id = (await visit()).id;
  const move = (start: string, secret = token) => server.rpc("customer_move", { p_token: secret, p_visit: id, p_start: start });
  await hold(shop, at("13:00")).throwOnError();

  const free = (await server.rpc("customer_move_times", { p_token: token, p_visit: id }).throwOnError()).data!.map((time) => new Date(time).toISOString());
  expect(free).toContain(at("09:30")); // its own old time does not stand in the way
  for (const taken of ["09:00", "12:30", "13:00"]) expect(free).not.toContain(at(taken));
  expect((await move(at("13:00"))).error?.message).toBe("time_taken");
  expect((await move(at("10:00"), "wrong")).error?.message).toBe("not_found");
  expect((await visitor.rpc("customer_move", { p_token: token, p_visit: id, p_start: at("10:00") })).error?.code).toBe("42501");
  expect((await move(at("09:30")).throwOnError()).data).toBe("moved");
  expect(new Date((await visit()).ends_at).toISOString()).toBe(at("10:30"));
  const kinds = (await server.from("emails").select("kind").eq("visit_id", id).throwOnError()).data!.map((email) => email.kind).sort();
  expect(kinds).toEqual(["moved", "shop_moved"]);

  // Many people after the same time: one move or one booking wins.
  const race = await Promise.all([move(at("15:00")), ...Array.from({ length: 10 }, () => hold(shop, at("15:00")))]);
  expect(race.filter((result) => !result.error)).toHaveLength(1);

  // Closer than the cutoff.
  await server.from("branches").update({ cutoff_hours: 720 }).eq("id", shop.branch).throwOnError();
  expect((await move(at("11:00"))).error?.message).toBe("too_late");
});

test("when the shop wants to be asked, both times are kept until it answers", async () => {
  const shop = await makeShop("jask", 1, { moves: "approve" });
  const [owner, stranger] = [await person("owner", shop, null), await person("owner", two, null)];
  const token = (await hold(shop, at("09:00")).throwOnError()).data!;
  const booking = await toPayment(token);
  await pay(token, booking.amount).throwOnError();
  const visit = async () => (await server.from("visits").select("*").eq("booking_id", booking.id).single().throwOnError()).data!;
  const id = (await visit()).id;
  const ask = (start: string) => server.rpc("customer_move", { p_token: token, p_visit: id, p_start: start });
  const answer = (db: typeof owner, yes: boolean) => db.rpc("answer_move", { p_visit: id, p_yes: yes });

  expect((await ask(at("14:00")).throwOnError()).data).toBe("asked");
  expect((await ask(at("15:30"))).error?.message).toBe("already_asked");
  const free = await times(shop);
  for (const kept of ["09:00", "14:00", "13:00"]) expect(free).not.toContain(at(kept));
  expect((await server.from("visits").update({ starts_at: at("09:30"), ends_at: at("10:30"), busy_until: at("10:45") }).eq("id", id)).error).toBeNull(); // only its own times are near

  expect((await answer(stranger, true)).error?.message).toBe("not_found");
  for (const db of [visitor, server]) expect((await answer(db, true)).error?.code).toBe("42501");
  await answer(owner, false).throwOnError();
  expect(await times(shop)).toContain(at("14:00"));
  expect((await answer(owner, false)).error?.message).toBe("bad_choice");
  await ask(at("14:00")).throwOnError();
  await answer(owner, true).throwOnError();
  expect(new Date((await visit()).starts_at).toISOString()).toBe(at("14:00"));
  expect((await visit()).ask_starts_at).toBeNull();

  // The shop cancels, gives a new time, and cancels again. A finished visit cannot move.
  await ask(at("11:00")).throwOnError();
  await owner.rpc("cancel_visit", { p_visit: id }).throwOnError();
  expect(await times(shop)).toEqual(expect.arrayContaining([at("11:00"), at("14:00")]));
  expect((await stranger.rpc("staff_move", { p_visit: id, p_start: at("10:00") })).error?.message).toBe("not_found");
  await owner.rpc("staff_move", { p_visit: id, p_start: at("10:00") }).throwOnError();
  expect((await visit()).status).toBe("booked");
  await owner.rpc("cancel_visit", { p_visit: id }).throwOnError();
  await server.from("visits").update({ status: "done" }).eq("id", id).throwOnError();
  expect((await owner.rpc("staff_move", { p_visit: id, p_start: at("15:00") })).error?.message).toBe("bad_choice");
});

test("check-in: charges, a longer visit, a no, and what was paid", async () => {
  const shop = await makeShop("kchk", 1);
  const [owner, stranger] = [await person("owner", shop, null), await person("owner", two, null)];
  await server.from("services").update({ knots_some: 150, knots_heavy: 350 }).eq("id", shop.service).throwOnError();
  const book = async (start: string) => {
    const reference = (await owner.rpc("add_booking", { p_service: shop.service, p_extras: [shop.extra], p_size: "small", p_start: start, p_source: "phone", p_name: "A", p_email: "a@example.com", p_mobile: "", p_pet_name: "B", p_pet_kind: "Dog" }).throwOnError()).data!;
    return (await server.from("visits").select("id, bookings!inner(reference)").eq("bookings.reference", reference).single().throwOnError()).data!.id;
  };
  const see = async (id: string) => (await server.from("visits").select("*").eq("id", id).single().throwOnError()).data!;
  const [first, next] = [await book(at("09:00")), await book(at("10:30"))];
  const start = { p_visit: first, p_size: "big", p_knots: "heavy", p_yes: true };
  expect((await stranger.rpc("check_in", start)).error?.message).toBe("not_found");
  for (const db of [visitor, server]) expect((await db.rpc("check_in", start)).error?.code).toBe("42501");
  // 60 + 15 minutes, 30 for the size and 30 for knots. It runs into the next booking, and the shop may still start.
  await owner.rpc("check_in", start).throwOnError();
  const started = await see(first);
  expect(started).toMatchObject({ status: "started", size_charge: 200, knots_charge: 350, shop_due: 900 + 200 + 350 });
  expect(new Date(started.ends_at).toISOString()).toBe(at("11:15"));
  expect(await times(shop)).not.toContain(at("11:00"));
  expect((await owner.rpc("check_in", start)).error?.message).toBe("bad_choice");
  expect((await owner.rpc("set_visit_status", { p_visit: first, p_status: "done" })).error?.message).toBe("bad_choice");
  expect((await owner.rpc("finish_visit", { p_visit: first, p_note: "Nervous", p_email: true }).throwOnError()).data).toBe(true);
  expect((await owner.rpc("set_visit_status", { p_visit: first, p_status: "done" })).error?.message).toBe("bad_choice"); // not paid yet
  await owner.rpc("shop_paid", { p_visit: first, p_how: "cash" }).throwOnError();
  await owner.rpc("set_visit_status", { p_visit: first, p_status: "done" }).throwOnError();
  expect((await see(first)).status).toBe("done");

  // A no, then the base price only.
  await owner.rpc("check_in", { ...start, p_visit: next, p_yes: false }).throwOnError();
  expect((await see(next)).status).toBe("declined");
  await owner.rpc("after_no", { p_visit: next, p_do: "base" }).throwOnError();
  expect(await see(next)).toMatchObject({ status: "started", base_only: true, shop_due: 900 });
  // A no, and the visit ends. The time opens again.
  const last = await book(at("14:00"));
  await owner.rpc("check_in", { ...start, p_visit: last, p_yes: false }).throwOnError();
  await owner.rpc("after_no", { p_visit: last, p_do: "end" }).throwOnError();
  expect(await times(shop)).toContain(at("14:00"));
});

test("several pets in one booking: each has its own time, and one payment covers all", async () => {
  const shop = await makeShop("lpet", 1);
  const token = (await hold(shop, at("09:00")).throwOnError()).data!;
  const add = (start: string) => server.rpc("add_pet", { p_token: token, p_service: shop.service, p_extras: [shop.extra], p_size: "small", p_start: start });
  expect((await add(at("09:30"))).error?.message).toBe("time_taken"); // the first pet is there, and the shop takes one
  await details(token).throwOnError();
  await add(at("10:30")).throwOnError();
  await add(at("13:00")).throwOnError();
  const pets = async () => (await server.from("visits").select("*, bookings!inner(token, amount)").eq("bookings.token", token).order("created_at").throwOnError()).data!;
  let list = await pets();
  expect(list.map((one) => one.pet_name)).toEqual(["Choco", "", ""]);
  expect(list[0].bookings.amount).toBe(700 + 900 + 900);
  expect(new Set(list.map((one) => one.hold_until)).size).toBe(1);
  expect((await server.rpc("agree_to_pay", { p_token: token })).error?.message).toBe("no_details");
  await server.rpc("drop_pet", { p_token: token, p_visit: list[2].id }).throwOnError();
  expect(await times(shop)).toContain(at("13:00"));
  expect((await pets())[0].bookings.amount).toBe(1600);
  await server.rpc("save_details", { p_token: token, p_visit: list[1].id, p_name: "Ana", p_email: "ana@example.com", p_mobile: "0900", p_pet_name: "Mochi", p_pet_kind: "Cat", p_pet_breed: "Puspin", p_pet_gender: "Male", p_pet_age: "", p_answers: [] }).throwOnError();
  expect((await pets()).map((one) => one.pet_name)).toEqual(["Choco", "Mochi"]);
  for (const call of [visitor.rpc("drop_pet", { p_token: token, p_visit: list[1].id }), visitor.rpc("add_pet", { p_token: token, p_service: shop.service, p_extras: [], p_size: "small", p_start: at("15:00") })]) expect((await call).error?.code).toBe("42501");
  await server.rpc("agree_to_pay", { p_token: token }).throwOnError();
  expect((await add(at("15:00"))).error?.message).toBe("already_paying");
  const booking = (await server.from("bookings").select().eq("token", token).single().throwOnError()).data!;
  await server.from("payments").insert({ booking_id: booking.id, provider: "test", provider_ref: token, amount: booking.amount }).throwOnError();
  expect((await pay(token, 1600).throwOnError()).data).toBe("booked");
  list = await pets();
  expect(list.map((one) => one.status)).toEqual(["booked", "booked"]);
});

test("owner pages: each staff login sees and does only what the owner allows", async () => {
  const [shop, other] = [await makeShop("mown", 2), await makeShop("noth", 2)];
  const owner = await person("owner", shop, null);
  const staff = await person("staff", shop, shop.branch);
  const stranger = await person("owner", other, null);
  const book = async (start: string, mobile: string, email = "") => {
    const reference = (await owner.rpc("add_booking", { p_service: shop.service, p_extras: [], p_size: "small", p_start: start, p_source: "phone", p_name: "Ana Cruz", p_email: email, p_mobile: mobile, p_pet_name: "Choco", p_pet_kind: "Dog" }).throwOnError()).data!;
    return (await server.from("visits").select("id, booking_id, bookings!inner(reference)").eq("bookings.reference", reference).single().throwOnError()).data!;
  };
  const first = await book(at("09:00"), "+63 917 000 1111", "ana@example.com");
  const second = await book(at("14:00"), "0917 000 1111");
  await server.from("visits").update({ status: "done", shop_due: 700, shop_paid: "cash" }).eq("id", first.id).throwOnError();
  const me = (await staff.auth.getUser()).data.user!.id;
  const allow = (can: string[]) => owner.rpc("save_staff", { p_shop: shop.shop, p_user: me, p_name: "Ben", p_branch: shop.branch, p_can: can });
  const names = async (db: typeof owner) => (await db.rpc("contacts", { p_bookings: [first.booking_id] }).throwOnError()).data!;
  const day = new Date(Date.parse(at("09:00")) + 8 * 36e5).toISOString().slice(0, 10);

  // The same customer with two ways to write one number, and the pet that came before.
  const customers = async (db: typeof owner) => (await db.rpc("customer_list").throwOnError()).data as Record<string, unknown>[];
  expect(await customers(owner)).toMatchObject([{ name: "Ana Cruz", email: "ana@example.com", visits: 1, paid: 700 }]);
  expect((await owner.rpc("earlier_visits", { p_visits: [second.id] }).throwOnError()).data).toMatchObject([{ earlier: first.id }]);
  expect((await owner.rpc("day_visits", { p_day: day }).throwOnError()).data!.map((one) => [one.income, one.visits_before])).toEqual([[700, 0], [0, 1]]);
  const totals = async (db: typeof owner, more = {}) => (await db.rpc("visit_totals", { p_from: day, p_to: day, ...more }).throwOnError()).data as { visits: number; income: number }[];
  expect((await totals(owner)).reduce((sum, one) => [sum[0] + one.visits, sum[1] + one.income], [0, 0])).toEqual([2, 700]);
  expect([await totals(stranger), await totals(stranger, { p_branch: shop.branch }), await totals(owner, { p_from: "2020-01-01", p_to: "2020-02-01" })]).toEqual([[], [], []]);
  expect((await owner.rpc("visit_totals", { p_from: "2020-01-01", p_to: day })).error?.message).toBe("bad_choice");
  expect((await visitor.rpc("visit_totals", { p_from: day, p_to: day })).error?.code).toBe("42501");
  const find = (filter: object) => owner.rpc("find_visits", { p_shop: shop.shop, p_filter: filter as never }).throwOnError().then(({ data }) => (data as { total: number }).total);
  expect(await Promise.all([{}, { q: "0917000" }, { q: "choco" }, { q: "%" }, { status: "done" }, { pay: "none" }, { from: "2020-01-01", to: "2020-01-02" }, { page: 5 }].map(find))).toEqual([2, 2, 2, 0, 1, 1, 0, 2]);

  // Another shop's owner gets nothing.
  expect(await customers(stranger)).toEqual([]);
  expect(await names(stranger)).toEqual([]);
  for (const call of [stranger.rpc("find_visits", { p_shop: shop.shop, p_filter: {} }), stranger.rpc("staff_list", { p_shop: shop.shop }), stranger.rpc("remove_staff", { p_shop: shop.shop, p_user: me }), staff.rpc("staff_list", { p_shop: shop.shop }),
    staff.rpc("save_staff", { p_shop: shop.shop, p_user: me, p_name: "Ben", p_branch: shop.branch, p_can: ["dash"] })]) expect((await call).error?.message).toBe("not_found");

  // No ticks: the calendar only.
  await allow([]).throwOnError();
  expect((await staff.from("visits").select("id").throwOnError()).data).toHaveLength(2);
  expect(await names(staff)).toMatchObject([{ name: "", email: "", mobile: "", has_email: true }]);
  expect((await staff.from("bookings").select("customer_name")).error?.code).toBe("42501");
  expect((await staff.from("members").update({ can: ["dash"] }).eq("user_id", me)).error?.code).toBe("42501");
  expect([await customers(staff), (await staff.rpc("day_visits", { p_day: day })).data]).toEqual([[], []]);
  expect(await totals(staff)).toEqual([]);
  for (const call of [staff.rpc("cancel_visit", { p_visit: second.id }), staff.rpc("set_visit_status", { p_visit: second.id, p_status: "no_show" }), staff.rpc("finish_visit", { p_visit: second.id, p_note: "", p_email: false }),
    staff.rpc("staff_times", { p_service: shop.service, p_extras: [], p_size: "small", p_day: day })]) expect((await call).error?.message).toBe("not_allowed");
  expect((await staff.from("blocks").insert({ branch_id: shop.branch, starts_at: at("15:00"), ends_at: at("16:00"), repeats: "none" })).error?.code).toBe("42501");
  // The customer list without names and money, then with everything.
  await allow(["list"]).throwOnError();
  expect(await customers(staff)).toMatchObject([{ name: "", mobile: "", email: "", pets: "Choco", paid: null }]);
  await allow(["list", "contact", "dash", "manage", "checkin"]).throwOnError();
  expect(await customers(staff)).toMatchObject([{ name: "Ana Cruz", paid: 700 }]);
  await staff.rpc("cancel_visit", { p_visit: second.id }).throwOnError();
  // Removed: nothing is left.
  await owner.rpc("remove_staff", { p_shop: shop.shop, p_user: me }).throwOnError();
  expect((await staff.from("visits").select("id").throwOnError()).data).toEqual([]);
  for (const db of [visitor, owner]) expect((await db.from("invites").select("user_id")).error?.code).toBe("42501");
  expect((await owner.rpc("login_of", { p_email: "ana@example.com" })).error?.code).toBe("42501");
});

test("pet history: the same pet is found again, doubts are asked, and other shops see nothing", async () => {
  const [shop, other] = [await makeShop("phis", 3), await makeShop("qoth", 3)];
  const [owner, staff, stranger] = [await person("owner", shop, null), await person("staff", shop, shop.branch), await person("owner", other, null)];
  const visitOf = async (booking: string) => (await server.from("visits").select().eq("booking_id", booking).single().throwOnError()).data!;
  const online = async (time: string, pet: object = {}) => {
    const token = (await hold(shop, at(time)).throwOnError()).data!;
    await server.rpc("save_details", { p_token: token, p_name: "Ana", p_email: "ana@example.com", p_mobile: "0917 000 2222", p_pet_name: "Choco", p_pet_kind: "Dog", p_pet_breed: "Shih Tzu", p_pet_gender: "Male", p_pet_age: "3", p_answers: [], ...pet }).throwOnError();
    await server.rpc("agree_to_pay", { p_token: token }).throwOnError();
    const booking = (await server.from("bookings").select().eq("token", token).single().throwOnError()).data!;
    await server.from("payments").insert({ booking_id: booking.id, provider: "test", provider_ref: token, amount: booking.amount }).throwOnError();
    await pay(token, booking.amount).throwOnError();
    return visitOf(booking.id);
  };
  const first = await online("09:00");
  const again = await online("10:00", { p_pet_name: " choco " });
  const doubt = await online("11:00", { p_pet_breed: "Poodle" });
  expect(first.pet_id).toBeTruthy();
  expect(again.pet_id).toBe(first.pet_id);
  expect(doubt.pet_id).toBe(null);
  // A phone booking has no breed, and the same number is enough.
  await owner.rpc("add_booking", { p_service: shop.service, p_extras: [], p_size: "small", p_start: at("13:00"), p_source: "phone", p_name: "Ana", p_email: "", p_mobile: "+639170002222", p_pet_name: "Choco", p_pet_kind: "Dog" }).throwOnError();
  expect((await server.from("visits").select("id").eq("pet_id", first.pet_id!)).data).toHaveLength(3);

  await server.from("members").update({ can: [] }).eq("user_id", (await staff.auth.getUser()).data.user!.id).throwOnError();
  const matches = async (db: typeof owner) => (await db.rpc("pet_matches", { p_visit: doubt.id }).throwOnError()).data as Record<string, unknown>[];
  expect(await matches(owner)).toMatchObject([{ id: first.pet_id, email: "ana@example.com", same_email: true, same_name: true, same_breed: false, same_gender: true }]);
  expect(await matches(staff)).toMatchObject([{ email: null, mobile: null }]);
  const history = async (db: typeof owner) => (await db.rpc("pet_history", { p_pet: first.pet_id! })) as { data: { visits: { price: number | null }[]; changes: unknown[]; email: string } | null; error: { message: string } | null };
  expect((await history(staff)).data).toMatchObject({ email: "", changes: [], visits: [{ price: null }, { price: null }, { price: null }] });
  const fixed = { name: "Choco", breed: "Poodle", gender: "Male", age: "4", customer_name: "Ana", email: "ana@example.com", mobile: "0917" };
  for (const call of [staff.rpc("choose_pet", { p_visit: doubt.id }), staff.rpc("split_pet", { p_visit: first.id }), staff.rpc("fix_pet", { p_pet: first.pet_id!, p_data: fixed })]) expect((await call).error?.message).toBe("not_allowed");
  for (const call of [stranger.rpc("pet_matches", { p_visit: doubt.id }), stranger.rpc("choose_pet", { p_visit: doubt.id }), stranger.rpc("split_pet", { p_visit: first.id }), stranger.rpc("fix_pet", { p_pet: first.pet_id!, p_data: fixed }), stranger.rpc("pet_history", { p_pet: first.pet_id! })])
    expect((await call).error?.message).toBe("not_found");
  for (const db of [owner, visitor]) for (const table of ["pets", "pet_changes", "notes", "note_reads"] as const) expect((await db.from(table).select("*")).error?.code).toBe("42501");
  // Another shop's pet cannot be chosen.
  expect((await owner.rpc("choose_pet", { p_visit: doubt.id, p_pet: shop.shop })).error?.message).toBe("bad_choice");

  expect((await owner.rpc("choose_pet", { p_visit: doubt.id, p_pet: first.pet_id! }).throwOnError()).data).toBe(first.pet_id);
  expect((await history(owner)).data!.visits).toHaveLength(4);
  const moved = (await owner.rpc("split_pet", { p_visit: doubt.id }).throwOnError()).data!;
  expect(moved).not.toBe(first.pet_id);
  await owner.rpc("fix_pet", { p_pet: first.pet_id!, p_data: fixed }).throwOnError();
  expect((await history(owner)).data).toMatchObject({ breed: "Poodle", age: "4", visits: [{ price: 700 }, { price: 700 }, { price: 700 }] });
  expect((await history(owner)).data!.changes).toHaveLength(3);
  expect((await owner.rpc("earlier_visits", { p_visits: [again.id] })).data).toEqual([]);
  await server.from("visits").update({ status: "done" }).eq("id", first.id).throwOnError();
  expect((await owner.rpc("earlier_visits", { p_visits: [again.id] })).data).toMatchObject([{ earlier: first.id }]);
  // The customer list links to both records.
  expect((await owner.rpc("customer_list").throwOnError()).data).toMatchObject([{ records: [{ name: "Choco" }, { name: "Choco" }] }]);
});

test("promo codes: only the owner makes them, the dates count, and the price is right", async () => {
  const shop = await makeShop("rpro", 4);
  const [owner, staff, stranger] = [await person("owner", shop, null), await person("staff", shop, shop.branch), await person("owner", other, null)];
  const today = dayKey();
  const make = (db: typeof owner, code: string, more: object = {}) => db.rpc("save_promo", { p_shop: shop.shop, p_data: { code, percent: 10, start_date: today, end_date: today, ...more } });
  for (const db of [staff, stranger]) expect((await make(db, "HACK")).error?.message).toBe("not_found");
  expect((await make(server, "HACK")).error?.code).toBe("42501");
  await make(owner, "ten").throwOnError();
  await make(owner, "FIFTY", { percent: null, amount: 50 }).throwOnError();
  await make(owner, "LATER", { start_date: addDays(today, 2), end_date: addDays(today, 3) }).throwOnError();
  await make(owner, "OLD", { start_date: addDays(today, -3), end_date: addDays(today, -1) }).throwOnError();
  await make(owner, "OFF").throwOnError();
  const promos = (await owner.from("promos").select().order("code").throwOnError()).data!;
  expect(promos.map((one) => one.code)).toEqual(["FIFTY", "LATER", "OFF", "OLD", "TEN"]);
  expect((await staff.from("promos").select()).data).toEqual([]);
  expect((await owner.from("promos").update({ percent: 99 }).eq("code", "TEN")).error?.code).toBe("42501");
  await owner.rpc("save_promo", { p_shop: shop.shop, p_id: promos[2].id, p_data: { percent: 10, start_date: today, end_date: today, active: false } }).throwOnError();
  expect((await make(owner, "Ten")).error?.message).toBe("promo_exists");
  expect((await make(owner, "BIG", { percent: null, amount: 700 })).error?.message).toBe("promo_too_much");
  expect((await make(owner, "BACK", { end_date: addDays(today, -1) })).error?.message).toBe("promo_dates");
  for (const wrong of [{ percent: 100 }, { percent: 0 }, { percent: null }, { amount: 10 }]) expect((await make(owner, "WRONG", wrong)).error).toBeTruthy();

  const token = (await hold(shop, at("09:00"), "small", [shop.extra]).throwOnError()).data!;
  await server.rpc("add_pet", { p_token: token, p_service: shop.service, p_extras: [], p_size: "small", p_start: at("10:00") }).throwOnError();
  const use = async (code: string) => (await server.rpc("use_promo", { p_token: token, p_code: code }).throwOnError()).data;
  const now = async () => {
    const { data } = await server.from("bookings").select("amount, promo_code, visits(discount)").eq("token", token).order("created_at", { referencedTable: "visits" }).single().throwOnError();
    return [data!.amount, data!.promo_code, data!.visits.map((visit) => visit.discount)];
  };
  expect([await use("nope"), await use("old"), await use("off"), await use("later")]).toEqual(["unknown", "ended", "off", addDays(today, 2)]);
  expect(await now()).toEqual([1600, "", [0, 0]]);
  expect(await use(" ten ")).toBe("added");
  expect(await now()).toEqual([1440, "TEN", [90, 70]]);
  // A fixed amount comes off once. One more pet keeps the code, and removing the first one moves it.
  expect(await use("fifty")).toBe("added");
  expect(await now()).toEqual([1550, "FIFTY", [50, 0]]);
  await server.rpc("add_pet", { p_token: token, p_service: shop.service, p_extras: [], p_size: "small", p_start: at("11:00") }).throwOnError();
  expect(await now()).toEqual([2250, "FIFTY", [50, 0, 0]]);
  const ids = (await server.from("bookings").select("visits(id)").eq("token", token).order("created_at", { referencedTable: "visits" }).single().throwOnError()).data!.visits.map((visit) => visit.id);
  await server.rpc("drop_pet", { p_token: token, p_visit: ids[0] }).throwOnError();
  expect(await now()).toEqual([1350, "FIFTY", [50, 0]]);
  expect(await use("")).toBe("removed");
  expect(await now()).toEqual([1400, "", [0, 0]]);
  await use("ten");
  for (const visit of ids.slice(1)) await server.rpc("save_details", { p_token: token, p_visit: visit, p_name: "Ana", p_email: "a@example.com", p_mobile: "0900", p_pet_name: visit.slice(0, 5), p_pet_kind: "Dog", p_pet_breed: "", p_pet_gender: "", p_pet_age: "", p_answers: [] }).throwOnError();
  await server.rpc("agree_to_pay", { p_token: token }).throwOnError();
  expect((await server.rpc("use_promo", { p_token: token, p_code: "fifty" })).error?.message).toBe("already_paying");
  for (const db of [visitor, owner]) expect((await db.rpc("use_promo", { p_token: token, p_code: "ten" })).error?.code).toBe("42501");
  // Income counts what was paid.
  const booking = (await server.from("bookings").select("id").eq("token", token).single().throwOnError()).data!;
  await server.from("payments").insert({ booking_id: booking.id, provider: "test", provider_ref: token, amount: 1260 }).throwOnError();
  await pay(token, 1260).throwOnError();
  expect((await owner.rpc("day_visits", { p_day: DAY }).throwOnError()).data!.map((one) => one.income)).toEqual([630, 630]);
  expect((await owner.rpc("find_visits", { p_shop: shop.shop, p_filter: {} }).throwOnError()).data).toMatchObject({ rows: [{ discount: 70, promo: "TEN" }, { discount: 70, promo: "TEN" }] });
});

test("the bell, cancelling with a reason, a free new time and refunds", async () => {
  const shop = await makeShop("sbel", 2);
  const [owner, staff, stranger] = [await person("owner", shop, null), await person("staff", shop, shop.branch), await person("owner", other, null)];
  const user = (await staff.auth.getUser()).data.user!.id;
  const notes = async (db: typeof owner) => (await db.rpc("my_notes", { p_limit: 20 }).throwOnError()).data as { unread: number; rows: { id: string; kind: string; unread: boolean }[] };
  const kinds = async (db: typeof owner) => { const { unread, rows } = await notes(db); return [unread, ...rows.map((row) => row.kind)]; };
  const book = async (time: string) => {
    const token = (await hold(shop, at(time)).throwOnError()).data!;
    const booking = await toPayment(token);
    await pay(token, booking.amount).throwOnError();
    return { token, booking: booking.id, visit: (await server.from("visits").select("id").eq("booking_id", booking.id).single().throwOnError()).data!.id };
  };
  const one = await book("09:00");
  const two = await book("10:00");
  await server.from("members").update({ can: [] }).eq("user_id", user).throwOnError();
  expect([await kinds(owner), await kinds(staff), await kinds(stranger)]).toEqual([[2, "booking", "booking"], [2, "booking", "booking"], [0]]);
  // Each login has its own marks.
  await owner.rpc("read_notes", { p_note: (await notes(owner)).rows[0].id }).throwOnError();
  await stranger.rpc("read_notes").throwOnError();
  expect([(await notes(owner)).unread, (await notes(staff)).unread]).toEqual([1, 2]);
  await owner.rpc("read_notes").throwOnError();
  expect((await notes(owner)).unread).toBe(0);

  // What someone at the shop did is not new to them, and staff without "manage" do not see it.
  await owner.rpc("cancel_visit", { p_visit: one.visit, p_reason: "Typhoon" }).throwOnError();
  await owner.rpc("cancel_visit", { p_visit: two.visit }).throwOnError();
  expect([await kinds(owner), (await kinds(staff)).length]).toEqual([[0, "cancel", "cancel", "booking", "booking"], 3]);
  expect((await server.from("visits").select("status, cancel_reason").eq("id", one.visit).single()).data).toEqual({ status: "cancelled", cancel_reason: "Typhoon" });
  // A new time without asking the shop, even when it wants to be asked.
  await server.from("branches").update({ moves: "approve" }).eq("id", shop.branch).throwOnError();
  expect((await server.rpc("customer_move_times", { p_token: one.token, p_visit: one.visit }).throwOnError()).data!.length).toBeGreaterThan(5);
  expect((await server.rpc("customer_move", { p_token: one.token, p_visit: one.visit, p_start: at("15:00") }).throwOnError()).data).toBe("moved");
  expect((await server.from("visits").select("status, cancel_reason").eq("id", one.visit).single()).data).toEqual({ status: "booked", cancel_reason: "" });
  expect((await kinds(owner)).slice(0, 2)).toEqual([1, "moved"]);
  // A request is new until it is answered.
  await server.rpc("customer_move", { p_token: one.token, p_visit: one.visit, p_start: at("16:00") }).throwOnError();
  expect((await kinds(owner)).slice(0, 2)).toEqual([2, "request"]);
  await server.rpc("save_pet_picture", { p_token: one.token, p_visit: one.visit, p_what: "photo", p_path: "" }).then(({ error }) => expect(error?.message).toBe("hold_ended"));
  await owner.rpc("answer_move", { p_visit: one.visit, p_yes: false }).throwOnError();
  expect((await notes(owner)).unread).toBe(1);

  // A refund instead: asked once, then no new time, and sent once.
  expect((await server.rpc("ask_refund", { p_token: one.token, p_visit: one.visit })).error?.message).toBe("bad_choice");
  await server.rpc("ask_refund", { p_token: two.token, p_visit: two.visit }).throwOnError();
  for (const call of [server.rpc("ask_refund", { p_token: two.token, p_visit: two.visit }), server.rpc("customer_move", { p_token: two.token, p_visit: two.visit, p_start: at("11:00") })]) expect((await call).error?.message).toBe("not_found");
  expect((await staff.rpc("refund_sent", { p_visit: two.visit })).error?.message).toBe("not_allowed");
  expect((await stranger.rpc("refund_sent", { p_visit: two.visit })).error?.message).toBe("not_found");
  await owner.rpc("refund_sent", { p_visit: two.visit }).throwOnError();
  for (const call of [owner.rpc("refund_sent", { p_visit: two.visit }), owner.rpc("staff_move", { p_visit: two.visit, p_start: at("11:00") })]) expect((await call).error?.message).toBe("bad_choice");
  const emails = (await server.from("emails").select("kind").eq("booking_id", two.booking).order("created_at").throwOnError()).data!.map((email) => email.kind);
  expect(emails.sort()).toEqual(["booked", "cancelled", "refunded", "shop_new", "shop_refund"]);
});

test("pet photos and vaccine cards are private, and unused ones are found", async () => {
  const shop = await makeShop("tpic", 1);
  const owner = await person("owner", shop, null);
  const token = (await hold(shop, at("09:00")).throwOnError()).data!;
  const visit = (await server.from("bookings").select("visits(id)").eq("token", token).single().throwOnError()).data!.visits[0].id;
  const path = `${shop.shop}/${crypto.randomUUID()}.jpg`;
  const save = (p_path: string, p_what = "card") => server.rpc("save_pet_picture", { p_token: token, p_visit: visit, p_what, p_path });
  await server.storage.from("pet-photos").upload(path, new Uint8Array([255, 216, 255]), { contentType: "image/jpeg" });
  await save(path).throwOnError();
  for (const wrong of [`${other.shop}/${crypto.randomUUID()}.jpg`, "x.jpg", `${shop.shop}/../x.jpg`]) expect((await save(wrong)).error?.message).toBe("bad_choice");
  expect((await save(path, "note")).error?.message).toBe("bad_choice");
  // Nobody reaches the file without the website's server, not even the owner.
  for (const db of [owner, visitor]) {
    expect((await db.storage.from("pet-photos").download(path)).error).toBeTruthy();
    expect((await db.storage.from("pet-photos").createSignedUrl(path, 60)).error).toBeTruthy();
    expect((await db.storage.from("pet-photos").list(shop.shop)).data ?? []).toEqual([]);
    expect((await db.storage.from("pet-photos").upload(`${shop.shop}/${crypto.randomUUID()}.jpg`, new Uint8Array([255, 216, 255]), { contentType: "image/jpeg" })).error).toBeTruthy();
    expect((await db.rpc("unused_pictures")).error?.code).toBe("42501");
  }
  expect((await fetch(`${local.API_URL}/storage/v1/object/public/pet-photos/${path}`)).ok).toBe(false);
  expect((await server.storage.from("pet-photos").download(path)).data?.size).toBe(3);
  expect((await server.rpc("unused_pictures").throwOnError()).data).not.toContain(path);
});

test("a shop's accent color is optional, must be a color, and stays when nothing is sent about it", async () => {
  const shop = await makeShop("yellow", 1);
  const owner = await person("owner", shop, null);
  const business = { name: "Shop", description: "", logo: "", button_color: "#17594a", button_text: "#ffffff", page_color: "#ffffff", text_color: "#111111" };
  const save = (more: object) => owner.rpc("save_business", { p_shop: shop.shop, p_data: { ...business, ...more } });
  const now = async () => (await server.from("shops").select("accent_color").eq("id", shop.shop).single()).data?.accent_color;
  expect(await now()).toBe("");
  await save({ accent_color: "#f2b705" }).throwOnError();
  await save({}).throwOnError();
  expect(await now()).toBe("#f2b705");
  expect((await save({ accent_color: "red;}" })).error).toBeTruthy();
  await save({ accent_color: "" }).throwOnError();
  expect(await now()).toBe("");
});

test("a shop's border and font choices take only plain words and colors, and stay when nothing is sent about them", async () => {
  const shop = await makeShop("vines", 1);
  const [owner, other] = [await person("owner", shop, null), await person("owner", await makeShop("words", 1), null)];
  const business = { name: "Shop", description: "", logo: "", button_color: "#17594a", button_text: "#ffffff", page_color: "#ffffff", text_color: "#111111" };
  const save = (theme?: unknown, who = owner) => who.rpc("save_business", { p_shop: shop.shop, p_data: { ...business, ...(theme !== undefined && { theme }) } as never });
  const now = async () => (await server.from("shops").select("theme").eq("id", shop.shop).single()).data?.theme;
  expect(await now()).toEqual({});
  const look = { border_color: "#aa3300", border_size: "thick", font: "playful" };
  await save(look).throwOnError();
  await save().throwOnError();
  expect(await now()).toEqual(look);
  for (const bad of [{ font: "x;}</style>" }, { font: { a: "b" } }, ["a"], null, "x", { Font: "a" }]) expect((await save(bad)).error, JSON.stringify(bad)).toBeTruthy();
  expect((await save({}, other)).error).toBeTruthy();
  expect(await now()).toEqual(look);
});

test("an unknown look becomes the usual look", () => {
  expect(lookOf({ border_color: "red", border_size: "constructor", font: "toString" })).toEqual({ border_color: "", border_size: "medium", font: "playful" });
  expect(lookOf(null)).toEqual(lookOf({}));
});
