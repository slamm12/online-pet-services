/** Checks that only an administrator can use the administrator's functions. Needs the local copy: npm run db:start */
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { beforeAll, expect, test } from "vitest";
import type { AdminShop } from "../app/lib/plan";
import type { Database } from "../app/server/database.types";

const local = Object.fromEntries(
  execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    .split("\n").filter((line) => line.includes("=")).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).replaceAll('"', "")]),
);
const connect = (key: string) => createClient<Database>(local.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
const server = connect(local.SECRET_KEY);
const visitor = connect(local.PUBLISHABLE_KEY);
const run = Math.random().toString(36).slice(2, 8);
const sql = (query: string) => execFileSync("docker", ["exec", "supabase_db_website", "psql", "-U", "postgres", "-qAtc", query], { encoding: "utf8" }).trim();

async function login(name: string) {
  const email = `${name}-${run}@example.com`;
  const password = crypto.randomUUID();
  const id = (await server.auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
  const db = connect(local.PUBLISHABLE_KEY);
  await db.auth.signInWithPassword({ email, password });
  return { id, email, db };
}
type Person = Awaited<ReturnType<typeof login>>;
let admin: Person, owner: Person, staff: Person, nobody: Person, shop: string;
const read = async () => ((await admin.db.rpc("admin_shops", { p_shop: shop }).throwOnError()).data as unknown as AdminShop[])[0];

beforeAll(async () => {
  [admin, owner, staff, nobody] = await Promise.all(["admin", "owner", "staff", "nobody"].map(login));
  sql(`insert into private.admins (user_id) values ('${admin.id}')`);
  shop = (await admin.db.rpc("admin_add_shop", { p_name: `Test ${run}`, p_branch: "Pasig", p_owner: "Owner", p_email: owner.email, p_user: owner.id }).throwOnError()).data!;
  const branch = (await read()).branches[0].id;
  await admin.db.rpc("admin_add_user", { p_shop: shop, p_user: staff.id, p_name: "Staff", p_role: "staff", p_branch: branch }).throwOnError();
});

test("owners, staff, other logins, visitors and the website's server cannot use any administrator function", async () => {
  const before = await read();
  const calls: { [K in keyof Database["public"]["Functions"] as K extends `admin_${string}` ? K : never]: Database["public"]["Functions"][K]["Args"] } = {
    admin_shops: { p_shop: shop }, admin_default_plan: undefined as never,
    admin_save_client: { p_shop: shop, p_client: { about: "hacked" } }, admin_save_plan: { p_shop: shop, p_plan: { price: 0 } },
    admin_save_default_plan: { p_plan: { price: 0 } }, admin_set_paused: { p_shop: shop, p_paused: true, p_reason: "Other" },
    admin_record_payment: { p_shop: shop, p_due: before.plan.due_on, p_amount: 1, p_how: "Cash" },
    admin_add_shop: { p_name: "x", p_branch: "x", p_owner: "x", p_email: "x", p_user: nobody.id },
    admin_add_branch: { p_shop: shop, p_name: "x", p_address: "", p_phone: "" },
    admin_add_user: { p_shop: shop, p_user: nobody.id, p_name: "x", p_role: "owner" }, admin_remove_user: { p_shop: shop, p_user: staff.id },
    admin_inbox: undefined as never, admin_thread: { p_id: shop }, admin_answer: { p_id: shop, p_words: "x" }, admin_visits: { p_filter: {} },
  };
  // A new administrator function must be added to the list above.
  expect(sql("select string_agg(proname, ',' order by proname) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'admin%'").split(",")).toEqual(Object.keys(calls).sort());
  for (const [name, args] of Object.entries(calls)) {
    for (const person of [owner, staff, nobody]) expect((await person.db.rpc(name as never, args as never)).error?.message, name).toBe("not_found");
    for (const db of [visitor, server]) expect((await db.rpc(name as never, args as never)).error?.code, name).toBe("42501");
  }
  expect(await read()).toEqual(before);
});

test("nobody can make themselves an administrator or change their own role", async () => {
  for (const person of [owner, staff, nobody]) {
    expect((await person.db.rpc("is_admin")).data).toBe(false);
    expect((await person.db.schema("private" as never).from("admins" as never).insert({ user_id: person.id } as never)).error).toBeTruthy();
    expect((await person.db.from("admins" as never).insert({ user_id: person.id } as never)).error).toBeTruthy();
    expect((await person.db.from("members").insert({ user_id: person.id, shop_id: shop, role: "owner" })).error?.code).toBe("42501");
    expect((await person.db.from("members").update({ role: "owner", branch_id: null }).eq("user_id", person.id)).error?.code).toBe("42501");
    expect((await person.db.from("shops").update({ paused: false }).eq("id", shop)).error?.code).toBe("42501");
    await person.db.auth.updateUser({ data: { role: "admin", is_admin: true } });
    expect((await person.db.rpc("is_admin")).data).toBe(false);
  }
  expect((await server.schema("private" as never).from("admins" as never).insert({ user_id: nobody.id } as never)).error).toBeTruthy();
  expect((await admin.db.rpc("is_admin")).data).toBe(true);
  // An administrator who owns no shop sees none on the owner's pages.
  expect((await admin.db.from("branches").select("id")).data).toEqual([]);
  expect((await admin.db.from("bookings").select("id")).data).toEqual([]);
});

test("plan: limits, extras, payments and the due date", async () => {
  const start = await read();
  expect([start.plan.in_trial, start.users.length, start.plan.extra_logins]).toEqual([true, 2, 0]);
  const extra = await login("extra");
  await admin.db.rpc("admin_add_user", { p_shop: shop, p_user: extra.id, p_name: "Second", p_role: "owner" }).throwOnError();
  await admin.db.rpc("admin_add_branch", { p_shop: shop, p_name: "Taguig", p_address: "", p_phone: "0900" }).throwOnError();
  expect((await admin.db.rpc("admin_add_branch", { p_shop: shop, p_name: "taguig ", p_address: "", p_phone: "" })).error?.message).toBe("same_branch");
  const more = await read();
  expect([more.plan.extra_logins, more.plan.extra_branches, more.branches.length]).toEqual([1, 1, 2]);

  // Using more than the plan: 14 days are given, and nothing more can be added.
  await admin.db.rpc("admin_save_plan", { p_shop: shop, p_plan: { extra_logins: 0, trial_days: 20, due_on: "2030-01-01" } }).throwOnError();
  const over = await read();
  expect(over.plan.over_until).toBeTruthy();
  expect(Date.parse(over.plan.due_on) - Date.parse(over.plan.started_on)).toBe(20 * 864e5);
  expect((await admin.db.rpc("admin_add_user", { p_shop: shop, p_user: nobody.id, p_name: "x", p_role: "owner" })).error?.message).toBe("over_limit");
  expect((await admin.db.rpc("admin_remove_user", { p_shop: shop, p_user: extra.id }).throwOnError()).data).toBe(true);
  expect((await read()).plan.over_until).toBe(null);
  expect((await admin.db.rpc("admin_remove_user", { p_shop: shop, p_user: owner.id })).error?.message).toBe("last_owner");

  // The same month is saved once, and a shop paused for a late payment takes bookings again.
  await admin.db.rpc("admin_set_paused", { p_shop: shop, p_paused: true, p_reason: "Payment is late" }).throwOnError();
  const payment = { p_shop: shop, p_due: over.plan.due_on, p_amount: 999, p_how: "Cash" };
  const results = await Promise.all([1, 2, 3].map(() => admin.db.rpc("admin_record_payment", payment)));
  expect(results.filter((result) => !result.error)).toHaveLength(1);
  const paid = await read();
  expect([paid.paused, paid.plan.in_trial, paid.payments.length]).toEqual([false, false, 1]);
  expect(paid.plan.due_on > over.plan.due_on).toBe(true);
  // Another reason stays paused until someone presses Resume.
  await admin.db.rpc("admin_set_paused", { p_shop: shop, p_paused: true, p_reason: "Other" }).throwOnError();
  await admin.db.rpc("admin_record_payment", { ...payment, p_due: paid.plan.due_on }).throwOnError();
  expect((await read()).paused).toBe(true);
});

test("messages and demo requests reach only the right people, and owners see their own plan", async () => {
  const words = async (person: Person) => ((await person.db.rpc("my_messages").throwOnError()).data as { words: string; from_us: boolean }[]).map((one) => one.words);
  await owner.db.rpc("send_message", { p_words: "Hello" }).throwOnError();
  for (const person of [staff, nobody, admin]) for (const call of [person.db.rpc("send_message", { p_words: "x" }), person.db.rpc("my_messages")]) expect((await call).error?.message).toBe("not_found");
  expect((await owner.db.rpc("send_message", { p_words: " " })).error).toBeTruthy();
  const inbox = async () => (await admin.db.rpc("admin_inbox").throwOnError()).data as { id: string; demo: boolean; name: string; unread: number }[];
  expect((await inbox()).find((one) => one.id === shop)).toMatchObject({ demo: false, unread: 1 });
  expect((await admin.db.rpc("admin_thread", { p_id: shop }).throwOnError()).data).toMatchObject({ messages: [{ words: "Hello", from_us: false }] });
  expect((await inbox()).find((one) => one.id === shop)!.unread).toBe(0);
  await admin.db.rpc("admin_answer", { p_id: shop, p_words: "Hi!" }).throwOnError();
  expect([(await owner.db.rpc("messages_waiting")).data, (await staff.db.rpc("messages_waiting")).data]).toEqual([1, 0]);
  expect(await words(owner)).toEqual(["Hello", "Hi!"]);
  expect((await owner.db.rpc("messages_waiting")).data).toBe(0);

  const ask = { person: "Ben", shop: `Demo ${run}`, email: "ben@example.com", mobile: "", city: "Cebu", words: "" };
  for (const db of [visitor, owner.db, admin.db]) expect((await db.rpc("request_demo", { p_data: ask })).error?.code).toBe("42501");
  await server.rpc("request_demo", { p_data: ask }).throwOnError();
  const demo = (await inbox()).find((one) => one.name === ask.shop)!;
  expect(demo).toMatchObject({ demo: true, unread: 1 });
  expect((await admin.db.rpc("admin_thread", { p_id: demo.id }).throwOnError()).data).toMatchObject({ demo: { email: "ben@example.com", city: "Cebu" } });
  expect((await admin.db.rpc("admin_answer", { p_id: crypto.randomUUID(), p_words: "x" })).error).toBeTruthy();

  const plan = (await owner.db.rpc("my_plan").throwOnError()).data as Record<string, unknown>;
  expect(Object.keys(plan).sort()).toEqual(["bookings", "branches", "paused", "plan", "users"]);
  for (const person of [staff, nobody]) expect((await person.db.rpc("my_plan")).data).toBe(null);
});

test("an administrator can change a shop's settings, but not its staff or promo codes, and other shops stay closed to owners", async () => {
  const branch = (await read()).branches[0].id;
  const other = (await server.from("branches").select("id, shop_id").neq("shop_id", shop).limit(1).single()).data!;
  const form = { questions: [], terms: `Terms ${run}`, tick: "" };
  const terms = async (id: string) => (await server.from("shops").select("terms").eq("id", id).single()).data!.terms;
  expect((await admin.db.rpc("save_form", { p_shop: shop, p_data: form })).error).toBeNull();
  expect(await terms(shop)).toBe(form.terms);
  for (const person of [owner, staff, nobody]) {
    expect((await person.db.rpc("save_form", { p_shop: other.shop_id, p_data: form })).error?.message).toBe("not_found");
    expect((await person.db.rpc("save_rules", { p_branch: other.id, p_data: {} })).error?.message).toBe("not_found");
    expect((await person.db.rpc("find_visits", { p_shop: other.shop_id, p_filter: {} })).error?.message).toBe("not_found");
  }
  expect((await staff.db.rpc("save_form", { p_shop: shop, p_data: form })).error?.message).toBe("not_found");
  expect((await admin.db.rpc("staff_list", { p_shop: shop })).error?.message).toBe("not_found");
  expect((await admin.db.rpc("save_promo", { p_shop: shop, p_data: {} })).error?.message).toBe("not_found");
  expect((await admin.db.rpc("save_rules", { p_branch: nobody.id, p_data: {} })).error?.message).toBe("not_found");
  expect(branch).toBeTruthy();
});

test("the last download of the customer list shows who did it, only inside that shop", async () => {
  expect((await staff.db.rpc("list_downloaded")).error?.message).toBe("not_allowed");
  expect((await nobody.db.rpc("list_downloaded")).error?.message).toBe("not_allowed");
  await owner.db.rpc("list_downloaded").throwOnError();
  expect((await owner.db.rpc("last_download")).data).toMatchObject({ who: "Owner" });
  for (const person of [staff, nobody, admin]) expect((await person.db.rpc("last_download")).data).toBeNull();
  for (const person of [owner, staff, admin]) expect((await person.db.from("list_downloads").select("who")).error?.code).toBe("42501");
});

test("an administrator finds the bookings of every shop, by shop", async () => {
  type Found = { total: number; rows: { branch: string }[] };
  const all = (await admin.db.rpc("admin_visits", { p_filter: {} }).throwOnError()).data as Found;
  const { count } = await server.from("visits").select("id", { count: "exact", head: true }).neq("status", "held");
  expect(all.total).toBe(count);
  const one = (await server.from("visits").select("branches(shops(id, name))").neq("status", "held").limit(1).single()).data!.branches.shops;
  const some = (await admin.db.rpc("admin_visits", { p_filter: { place: one.id } }).throwOnError()).data as Found;
  expect(some.total).toBeGreaterThan(0);
  expect(some.rows.every((row) => row.branch === one.name)).toBe(true);
});
