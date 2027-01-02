import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { env } from "cloudflare:workers";
import { createContext, data, redirect, type MiddlewareFunction } from "react-router";
import type { Database } from "./database.types";

/** A database connection for the signed-in person. It can only reach their own shop's data. */
export function openSession(request: Request) {
  const cookies: [string, string][] = [];
  const secure = new URL(request.url).protocol === "https:";
  const db = createServerClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { httpOnly: true, secure, sameSite: "lax", path: "/" },
    cookies: {
      getAll: () => parseCookieHeader(request.headers.get("Cookie") ?? "").map(({ name, value }) => ({ name, value: value ?? "" })),
      setAll: (list) => list.forEach(({ name, value, options }) => cookies.push([name, serializeCookieHeader(name, value, options)])),
    },
  });
  return { db, addCookies: (headers: Headers) => cookies.forEach(([, cookie]) => headers.append("Set-Cookie", cookie)) };
}
/** True when this browser has a login saved. It may be over, so check it before showing anything private. */
export const hasSession = (request: Request) => /(^|;\s*)sb-[^=;]*-auth-token/.test(request.headers.get("Cookie") ?? "");
export type SessionDb = ReturnType<typeof openSession>["db"];

/** The first page after logging in. Staff go on from "/branches" to their calendar. */
export const startPage = async (db: SessionDb, url: URL) => safeNext(url.searchParams.get("next")) ?? ((await db.rpc("is_admin")).data ? "/admin" : "/branches");

/** Sends someone who is already logged in to their own first page. Everyone else stays. */
export async function toOwnPages(request: Request, url: URL) {
  if (!hasSession(request)) return;
  const { db, addCookies } = openSession(request);
  if (!(await db.auth.getUser()).data.user) return;
  const headers = new Headers();
  const next = await startPage(db, url);
  addCookies(headers);
  throw redirect(next, { headers });
}

/** For pages that need a login: context.get(signedIn) */
export const signedIn = createContext<{ db: SessionDb; email: string }>();

export const requireLogin: MiddlewareFunction<Response> = async ({ request, url, context }, next) => {
  const session = openSession(request);
  const { auth } = session.db;
  const toLogin = () => redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`);
  // To only show a page, the signature on the login is enough to start reading. The full check runs beside it, and
  // nothing is sent before it passes. To change something, the full check comes first.
  const claims = request.method === "GET" ? (await auth.getClaims().catch(() => null))?.data?.claims : null;
  const check = auth.getUser();
  if (!claims) {
    const { data } = await check;
    if (!data.user) throw toLogin();
    context.set(signedIn, { db: session.db, email: data.user.email ?? "" });
  } else context.set(signedIn, { db: session.db, email: claims.email ?? "" });
  const response = await next();
  if (!(await check).data.user) throw toLogin();
  session.addCookies(response.headers);
  return response;
};

/** The pages of owners and staff are not for an administrator. Whoever opens one with that login goes to the administrator's pages. */
export const shopsOnly: MiddlewareFunction<Response> = async ({ request, context }, next) => {
  const check = Promise.resolve(context.get(signedIn).db.rpc("is_admin"));
  const pass = async () => {
    const { data: admin, error } = await check;
    if (error) throw new Error(error.message);
    if (admin === true) throw redirect("/admin");
  };
  // As in requireAdmin: a page is sent only after the check passes, and a change waits for it.
  if (request.method !== "GET") await pass();
  const response = await next();
  await pass();
  return response;
};

/** The administrator's connection while a system administrator looks at a shop's booking page. Null for everyone else. */
export const looking = createContext<SessionDb | null>(null);

/**
 * For the pages customers use. Customers have no login, so nothing is checked for them. An administrator may look at a
 * shop's page, but may not book, pay or change anything there, and may not open a customer's booking.
 */
export const administratorsOnlyLook: MiddlewareFunction<Response> = async ({ request, url, context }, next) => {
  if (!hasSession(request)) return next();
  const session = openSession(request);
  const { data: admin, error } = await session.db.rpc("is_admin");
  // Not sure who this is: pages still open, but nothing is saved.
  if (error && request.method !== "GET") throw new Error(error.message);
  if (admin === true) {
    if (request.method !== "GET" || url.pathname.startsWith("/booking/")) throw data({ admin: true }, { status: 403 });
    context.set(looking, session.db);
  }
  const response = await next();
  session.addCookies(response.headers);
  return response;
};

/** Only pages on this website, so a link cannot send people somewhere else after they log in. */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])[^\s\\]*$/.test(next) ? next : null);
