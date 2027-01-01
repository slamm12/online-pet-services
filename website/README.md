# The booking website

The first working version. It uses React Router and TypeScript on Cloudflare Workers, with Supabase for the database and logins, and Resend for emails. The pages use the HTML and styles of the demo, [`demo/index.html`](../demo/index.html), without its black demo bar. Parts of the demo that do not work here yet are left out instead of shown as buttons that do nothing.

## What works

- **Customers:** a shop's page at `/book?shop=happy-paws-makati`, free times, service, extras and weight, a 10-minute hold, details and questions, prices and rules, payment, and a page with the reference number that updates by itself.
- **Payment is a placeholder.** A button pretends the payment arrived. See `app/server/payments.ts` and `app/routes/webhooks.paymongo.ts` for where PayMongo goes.
- **Emails:** booking confirmation, notice to the shop, 1-hour reminder, cancellation, late payment, and password reset.
- **Owners and staff:** log in, reset a password, see branches with totals, a weekly calendar, a booking's details, add phone and walk-in bookings, block time, mark as done or no-show, and cancel.

## Not built yet

PayMongo, online rescheduling, several pets in one booking, promo codes, shop photos, logos and colours, pet and vaccine card photos, check-in with additional charges, pet history, the dashboard and customer list, shop settings pages, inviting staff, the notification bell, and the administrator's pages. Shops are added directly in the database for now.

## Run it on your computer

You need Node.js 22 or newer and Docker.

```
npm install
npm run db:start        # starts a local Supabase with sample shops
npx supabase status     # shows the local keys
```

Make a file called `.dev.vars` with the local secret key. Leave the Resend key empty, and emails are shown in the terminal instead of sent.

```
SUPABASE_SECRET_KEY=the local "Secret" key
RESEND_API_KEY=
```

```
npm run dev             # http://localhost:5173/book?shop=happy-paws-makati
npm run add-user -- owner@example.com happy-paws-makati owner
npm test                # booking rules, including many people pressing one time at once
npm run typecheck
```

## The test website on Cloudflare

Address: https://booking-test.onlinepetservices.workers.dev

Cloudflare builds and uploads the `developer` branch after every push. These are the settings under the `booking-test` Worker, Settings, Builds:

| Setting | Value |
| --- | --- |
| Repository and branch | `slamm12/online-pet-services`, `developer` |
| Build command | `npm run build:test` |
| Deploy command | `npx cf deploy --prebuilt` |
| Root directory | `website` |

Settings that are not secret are in `cloudflare.config.ts`.

Two values are secret. Save them only in Cloudflare, under the Worker's Settings, Variables and Secrets. **Never put them in this repository, because it is public.**

| Name | Where to get it |
| --- | --- |
| `SUPABASE_SECRET_KEY` | Supabase, Project Settings, API Keys, Secret keys |
| `RESEND_API_KEY` | Resend, API Keys, with sending access only |

Until a domain is verified in Resend, emails only reach the address of the Resend account itself.

## Before real customers use it

- Replace the payment placeholder. While it is on, anyone can "pay" by pressing a button.
- Remove the sample shops, and have a lawyer check the privacy notice.
- Verify a domain in Resend and change `EMAIL_FROM`.
- In Supabase, turn off new sign-ups, because logins are only made for shops. Move to a paid plan for backups.

## How double bookings are prevented

The database decides, not the page. Every change that takes a place goes through the `guard_visit` trigger in `supabase/migrations`. It locks the branch, counts the pets at that time again, and refuses the change when the shop is full. Online, phone and walk-in bookings all pass through it.
