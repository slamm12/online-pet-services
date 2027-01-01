import { createRequestHandler } from "react-router";
import { runJobs } from "../app/server/jobs";

const handle = createRequestHandler(() => import("virtual:react-router/server-build"), import.meta.env.MODE);

export default {
  async fetch(request) {
    const response = await handle(request);
    const headers = new Headers(response.headers);
    // Booking links contain a secret, so they are never passed on to other websites or saved by shared caches.
    headers.set("Referrer-Policy", "same-origin");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "DENY");
    if (!headers.has("Cache-Control")) headers.set("Cache-Control", "private, no-store");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
  async scheduled() {
    await runJobs();
  },
} satisfies ExportedHandler<Env>;
