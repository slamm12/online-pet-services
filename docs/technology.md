# Technology for the booking website

Dec 31, 2026 · Jed

**The website can run for about ₱2,000 a month at launch, plus about ₱84 a month for each shop’s payment account.** At an example price of ₱1,000 a month, three paying shops would cover that. Planning and testing can use free plans, so nothing needs to be bought yet.

## The parts and what each one does

Think of the website as a shop building: the domain is its address, hosting is the land, the code is the building, and the database is the filing cabinet.

| Part | What it is for | Recommendation |
|---|---|---|
| Page languages | HTML is the content of a page, CSS is its look, and JavaScript makes it respond, such as when a customer taps a time slot | HTML, CSS and TypeScript, which is JavaScript with built-in error checking |
| Framework | A ready-made structure for the code, so common things are not written from zero | [React Router](https://developers.cloudflare.com/workers/framework-guides/web-apps/react-router/) |
| Domain | The address people type, such as yoursite.com | One .com, bought at Cloudflare |
| Hosting | The computers that keep the site online and run its code | [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/pricing/) |
| Database | Stores shops, branches, services, slots, bookings and payment records | [Supabase](https://supabase.com/pricing.md), in its [Singapore location](https://supabase.com/docs/guides/platform/regions) |
| Logins | Checks passwords and what each person may see | Supabase, included |
| Photo storage | Keeps shop images, pet photos and vaccination cards | Supabase, included |
| Email | Sends confirmations, shop alerts and password resets | [Resend](https://resend.com/pricing.md) |
| Payments | Creates each QR Ph code and reports when it is paid | [PayMongo](https://docs.paymongo.com/docs/payment-acceptance-qr-ph-api) |
| Code storage | Keeps the code and every past version of it | [GitHub](https://github.com/pricing), free plan |

This is one website for every shop. Adding a branch adds a record in the database and a new link, not a new website, domain or hosting plan.

## How one booking uses them

1.  The customer taps the shop’s link in Facebook. **Hosting** opens the page, and the **database** supplies that branch’s services and free slots.

2.  The customer picks a slot. The **database** holds it for 30 minutes, so nobody else can take it.

3.  **PayMongo** creates a QR Ph code for the exact amount. It also [expires after 30 minutes](https://docs.paymongo.com/docs/payment-acceptance-qr-ph-api) by default.

4.  The customer pays, and the money goes to the shop’s own account.

5.  PayMongo [sends the website an automatic message](https://docs.paymongo.com/docs/payment-acceptance-qr-ph) that the payment arrived. Only this message confirms the booking, never a screenshot from the customer.

6.  **Email** goes to the customer and the shop, and the booking appears on the shop’s calendar.

## What it costs each month

Pesos use the year-end rate of [₱64.28 per US dollar](https://www.philstar.com/business/2026/12/30/2579881/peso-asias-second-worst-performer-ends-2026-64281). Most of these bills are in dollars, so a weaker peso raises them.

| Item | While testing | At launch | When busier |
|---|---|---|---|
| Domain, [\$11.17 a year](https://costgoat.com/compare/domains/com) | ₱60 | ₱60 | ₱60 |
| Hosting, [\$5](https://developers.cloudflare.com/workers/platform/pricing/) | ₱0 | ₱321 | ₱321 |
| Database, logins and photos, [\$25](https://supabase.com/pricing.md) | ₱0 | ₱1,607 | ₱1,607 |
| Email, [free, then \$20](https://resend.com/pricing.md) | ₱0 | ₱0 | ₱1,286 |
| **Total** | **₱60** | **₱1,988** | **₱3,274** |

The domain is paid once a year, about ₱718. These totals leave out taxes and card charges on foreign purchases, and any use beyond each plan’s limits.

- **Pay for the database from the first real shop.** The free plan has [no automatic backups and pauses after a week without use](https://supabase.com/pricing.md).

- **Email is the first limit to watch.** The free plan stops at [100 emails a day](https://resend.com/pricing.md). At three emails per booking, that is about 33 bookings a day across all shops.

### Costs that grow with each shop

| Cost | Amount | Who pays |
|---|---|---|
| PayMongo account for each shop | [From ₱75 a month](https://developers.paymongo.com/docs/paymongo-platforms), or ₱84 with 12% VAT | The platform |
| QR Ph fee on each payment | [1.34% plus VAT](https://paymongo.com/pricing), about ₱7.50 on ₱500 | The shop, suggested |

PayMongo sets the final price for each platform, so ₱75 is a starting figure. A shop with several branches may need more than one account if each branch is paid separately.

### Shops needed to cover the running costs

| Example subscription | At launch | When busier |
|---|---|---|
| ₱300 a month | 10 shops | 16 shops |
| ₱500 a month | 5 shops | 8 shops |
| ₱1,000 a month | 3 shops | 4 shops |

The prices are examples, not a suggestion of what groomers would pay. This covers only the technology. Building the site, business registration, the lawyer, the accountant, selling and Jed’s own time are extra.

## Why these choices

- **Cloudflare for hosting:** it costs \$5 a month, against [\$20 for Vercel Pro](https://vercel.com/pricing), a popular alternative. Vercel is the easier home for Next.js, a common framework. Cloudflare’s own route for Next.js is [still in beta](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/), which is why React Router is recommended here.

- **Supabase for the database:** one bill covers the database, logins and photos. It runs on PostgreSQL, a widely used free database, so the data can move elsewhere later.

- **PayMongo for payments:** it offers [accounts for each shop](https://developers.paymongo.com/docs/paymongo-platforms) under one platform, and its QR Ph refunds are documented. Xendit [lists QR Ph refunds as unsupported](https://docs.xendit.co/docs/qrph.md).

- **A .com name:** it is familiar and inexpensive, and one name covers every shop.

## What the build must include

- [ ] **No double bookings.** The database itself must refuse a slot that is already full, even when two people tap at once.

- [ ] **Separation between shops.** Each owner sees only their branches, and each staff member only their own branch.

- [ ] **Private pet photos and vaccination cards.** They need a set deletion date and are never public.

- [ ] **A separate copy of the photos.** Supabase’s backups [do not include uploaded files](https://supabase.com/docs/guides/platform/backups).

- [ ] **Password emails sent through Resend.** Supabase’s built-in email is [only for testing](https://supabase.com/docs/guides/auth/auth-smtp).

## Still to confirm

- [ ] Ask PayMongo whether shop accounts under a platform can accept QR Ph, and at what price. Its platform page does not say, and the payment plan depends on it.

- [ ] Choose a brand name, then check that its .com is free before settling on it.

- [ ] Decide who builds the site. A developer who strongly prefers Next.js could use Vercel instead, at about ₱964 more a month.

Prices were read from the linked pages on 31 December 2026, some from copies saved up to a few weeks earlier. The domain price comes from a comparison site that checked it on 1 December 2026. Xendit’s refund position comes from the earlier [payment research](https://claude.ai/artifact/QV6gKGZf2UjjDHVHoExp1r).
