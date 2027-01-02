import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { env } from "cloudflare:workers";
import { createContext, redirect, type MiddlewareFunction } from "react-router";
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

/** For pages that need a login: context.get(signedIn) */
export const signedIn = createContext<{ db: SessionDb; email: string }>();

export const requireLogin: MiddlewareFunction<Response> = async ({ request, url, context }, next) => {
  const session = openSession(request);
  const { data } = await session.db.auth.getUser();
  if (!data.user) {
    throw redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  context.set(signedIn, { db: session.db, email: data.user.email ?? "" });
  const response = await next();
  session.addCookies(response.headers);
  return response;
};

/** Only pages on this website, so a link cannot send people somewhere else after they log in. */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])[^\s\\]*$/.test(next) ? next : null);
