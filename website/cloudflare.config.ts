import { bindings, defineConfig, triggers } from "cf/config";

/**
 * Settings for the website on Cloudflare. Nothing here is secret: this file is on GitHub, for anyone to read.
 * The secret keys are saved in Cloudflare instead. See README.md.
 *
 * "npm run dev" uses the local copy. "npm run build:test" uses the test website.
 */
const SITES = {
  local: {
    APP_URL: "http://localhost:5173",
    SUPABASE_URL: "http://127.0.0.1:54321",
    // Every local Supabase has this same key.
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH",
  },
  test: {
    APP_URL: "https://booking-test.onlinepetservices.workers.dev",
    SUPABASE_URL: "https://mannctoevvdulzaucvjq.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "sb_publishable_SAqJMmyw1w6R8EiObNy1Cw_4Sb363gy",
  },
};
const site = process.env.SITE === "test" ? SITES.test : SITES.local;

export default defineConfig({
  worker: {
    name: "booking-test",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "./workers/app.ts",
    workersDev: true,
    previewUrls: false,
    // Runs next to the Supabase database in Singapore, because each page asks it several things.
    placement: { region: "aws:ap-southeast-1" },
    observability: { enabled: true },
    // Sends waiting emails and the 1-hour reminders.
    triggers: [triggers.scheduled({ schedule: "*/5 * * * *" })],
    env: {
      APP_URL: bindings.text(site.APP_URL),
      SUPABASE_URL: bindings.text(site.SUPABASE_URL),
      SUPABASE_PUBLISHABLE_KEY: bindings.text(site.SUPABASE_PUBLISHABLE_KEY),
      // "placeholder" shows a pretend payment button. PayMongo comes later.
      PAYMENTS: bindings.text("placeholder"),
      // Without a domain, Resend only delivers from this address, and only to the Resend account's own email.
      EMAIL_FROM: bindings.text("Online Pet Services <onboarding@resend.dev>"),
      SUPABASE_SECRET_KEY: bindings.secret(),
      RESEND_API_KEY: bindings.secret(),
      // Stops one visitor from taking every free time, or asking for many password emails.
      LIMITER: bindings.rateLimit({ namespace: "1001", simple: { limit: 10, period: 60 } }),
    },
  },
});
