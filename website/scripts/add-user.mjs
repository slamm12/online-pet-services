/**
 * Adds a login on the LOCAL copy, for trying the owner and staff pages.
 *   npm run add-user -- owner@example.com happy-paws-makati owner
 *   npm run add-user -- staff@example.com happy-paws-makati staff
 * It prints a password that works only on this computer.
 */
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const [email, slug, role] = process.argv.slice(2);
if (!email || !slug || !["owner", "staff"].includes(role)) {
  console.error("Use: npm run add-user -- EMAIL BRANCH-LINK-NAME owner|staff");
  process.exit(1);
}
const status = execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const read = (name) => status.match(new RegExp(`^${name}="?([^"\n]+)`, "m"))[1];
const db = createClient(read("API_URL"), read("SECRET_KEY"), { auth: { persistSession: false } });

const branch = await db.from("branches").select("id, shop_id").eq("slug", slug).single().throwOnError();
const password = randomBytes(12).toString("base64url");
const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (error) throw error;
await db.from("members").insert({ user_id: data.user.id, shop_id: branch.data.shop_id, role, branch_id: role === "staff" ? branch.data.id : null, email: data.user.email }).throwOnError();
console.log(`${email} can log in with this password: ${password}`);
