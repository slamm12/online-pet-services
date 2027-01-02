# The booking website

The first working version. It uses React Router and TypeScript on Cloudflare Workers, with Supabase for the database and logins, and Resend for emails. The pages use the HTML and styles of the demo, [`demo/index.html`](../demo/index.html), without its black demo bar. Parts of the demo that do not work here yet are left out instead of shown as buttons that do nothing.

## What works

- **Customers:** a shop's page at `/book?shop=happy-paws-makati`, free times, service, extras and weight, a 10-minute hold, details and questions, prices and rules, payment, and a page with the reference number that updates by itself.
- **Payment is a placeholder.** A button pretends the payment arrived. See `app/server/payments.ts` and `app/routes/webhooks.paymongo.ts` for where PayMongo goes.
- **Emails:** booking confirmation, notices to the shop, 1-hour reminder, new times, cancellation, late payment, refunds, pick-up, invites and password reset.
- **Owners and staff:** log in, reset a password, branches with totals, a weekly calendar, bookings by phone and walk-ins, blocked time, check-in and prices at the shop, reschedule requests, cancelling with a reason, pet history, the notification bell, lists, the dashboard, settings, promo codes, logins for staff, the shop's plan and messages.
- **After a shop cancels:** the customer picks a free new time or asks for a full refund. The shop sends the money itself, then presses Refund sent.
- **Pet photos and vaccine cards:** private. Only the shop's own logins can open them, through `app/routes/visit.photo.ts`.
- **Administrators:** add shops and logins, change plans, record payments, answer messages, and look at a shop's settings, at `/admin`. An administrator login cannot open the pages of owners and staff, so use another login to own a shop.

## Not built yet

PayMongo: real payments, automatic refunds, and connecting a shop's payment account. Prices and Subscribe on the home page.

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

To make a login an administrator, run this in the database. No page can do it, on purpose:

```
insert into private.admins (user_id) select id from auth.users where email = 'owner@example.com';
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
