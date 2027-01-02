import { createRequestHandler } from "react-router";
import { runJobs } from "../app/server/jobs";

const handle = createRequestHandler(() => import("virtual:react-router/server-build"), import.meta.env.MODE);

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const response = await handle(request);
    const headers = new Headers(response.headers);
    // Booking links contain a secret, so they are never passed on to other websites or saved by shared caches.
    headers.set("Referrer-Policy", "same-origin");
    headers.set("X-Content-Type-Options", "nosniff");
    // Settings shows the shop's booking page inside its own. No other website may show any page inside its own.
    headers.set("X-Frame-Options", ["/book", "/try"].includes(url.pathname) ? "SAMEORIGIN" : "DENY");
    // The preview and trial in Settings run in the browser alone. The browser itself stops them from sending anything.
    if (url.pathname === "/try" && import.meta.env.PROD) headers.set("Content-Security-Policy", "connect-src 'none'; form-action 'none'; frame-ancestors 'self'");
    // Pointing at a link reads its page early. The browser may keep that for 10 seconds, until the press. Every save
    // changes a cookie, and a page kept with the old cookie is not used, so nobody sees old data after saving.
    if (request.method === "GET" && response.status === 200 && request.headers.get("Sec-Purpose")?.startsWith("prefetch")) {
      headers.set("Cache-Control", "private, max-age=10");
      headers.set("Vary", "Cookie");
    } else if (request.method !== "GET") headers.append("Set-Cookie", `saved=${Date.now()}; Path=/; HttpOnly; SameSite=Lax${url.protocol === "https:" ? "; Secure" : ""}`);
    if (!headers.has("Cache-Control")) headers.set("Cache-Control", "private, no-store");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
  async scheduled() {
    await runJobs();
  },
} satisfies ExportedHandler<Env>;
