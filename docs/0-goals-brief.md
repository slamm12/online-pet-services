# Step 0 goals brief: pet grooming booking platform

Dec 31, 2026 · Jed

The product is a booking website that pet grooming businesses subscribe to. Their customers use it to pick a date and time, pay a fixed base price with QR Ph, and get a confirmed appointment.

Most of this brief comes from Jed’s description. **(Guess)** marks points that still need checking, and the Recommendations section holds suggested policies that Jed can change.

## Goals

1.  **For pet owners:** book and pay for a grooming slot online, in one visit to the site.

2.  **For grooming businesses:** have every booking arrive with its base price paid and already on the calendar.

3.  **For the platform:** earn recurring subscription income from many grooming businesses, all served by one website.

## Problem

Booking a groomer is a hassle for pet owners: they have to call or message each business on Facebook. The idea comes from a pet owner close to Jed who keeps running into this.

**Why groomers would pay:** fewer messages to answer, because booking, payment and scheduling happen automatically. This is Jed’s expectation. Groomers have not confirmed it, and none has been interviewed yet.

## Target businesses

Any business that offers grooming: solo groomers, single shops and shops with several branches.

## Measures of success

- The number of paying shops.

- Income that is higher than the cost of running the platform.

Neither has a target number yet.

## Personas

There are four roles. The account owner and the groomer are separate: one holds the subscription, the other works the schedule.

| Role | Who they are | What they need to do |
|---|---|---|
| System administrator | The team running the platform | Set up and support subscribing businesses, and manage their subscriptions **(guess on duties)** |
| Account owner | The grooming business owner who pays for the subscription | Get notified of each paid booking, and see every branch with its calendar and booking totals |
| Groomer (scheduler) | Staff at the business who manage the schedule. Each person has their own login, tied to one branch | Keep the availability calendar up to date, see new bookings, approve reschedules if the business requires it, and assess the pet on arrival for any additional charges **(guess on duties)** |
| Customer | The pet owner | Open the business’s link, choose a date and time, answer questions about the pet, pay, and receive confirmation |

Groomer and scheduler are one role. In a one-person shop, the account owner would also be the groomer **(guess)**.

## Booking journey

1.  The customer messages the grooming business, for example on Facebook.

2.  An automatic reply sends them the business’s own booking link.

3.  The link opens that business’s page on the platform.

4.  The customer chooses a service for each pet **(guess)**, then a date and an open time from the business’s availability calendar.

5.  They enter their contact details and answer the questions a receptionist normally asks: vaccinations, health problems, past bites, sensitive spots, last grooming and the haircut they want.

6.  They see the service’s price list by size and coat, a disclaimer about additional charges, and the booking rules, and tick a box to agree. They pay the base price with QR Ph.

7.  Once the payment is confirmed, the slot is booked.

8.  The customer sees a success notification and receives a confirmation email.

9.  The business is notified by email, and the booking appears on the business calendar.

10. When the pet arrives, the shop assesses it in person. Staff tell the customer the total and record their OK before grooming starts. Any additional charge is paid at the shop.

If plans change, the customer can reschedule, more than once if needed. Each business chooses whether reschedules go through automatically or wait for its confirmation.

The business does not re-enter anything: every online booking reaches the calendar by itself.

## Product direction

- **Business model:** B2B subscription. Grooming businesses pay the platform; pet owners use it to book.

- **One website, one link per business:** all businesses share a single domain, and a parameter in the link identifies which business the customer is booking with. The exact link format can wait for Step 1.

- **Branches:** each branch has its own booking page and calendar. The owner uses one login, sees all branches on one page, and opens a branch to see its calendar and total bookings for the week and the month.

- **Payment:** the customer pays a fixed amount by QR Ph at the time of booking: the base (lowest) price of the service, with no fee on top. The shop assesses the pet in person, and any additional charge is paid there. Customers who prefer cash can book by phone or walk in, at the same price.

- **Disclaimer:** before paying, the customer sees the prices by size and coat, and is told that additional charges could be added once the pet is assessed at the shop. Grooming starts only after they agree to the total.

- **Notifications:** the customer gets an on-screen confirmation and an email. The business is notified by email. Text messages come later.

**What comes first:** each business gets its own booking page, with a calendar where customers can see its availability. A returning customer should be able to open a favorite groomer’s page on their phone, then book and pay.

**Slots:** one customer can book several slots in one go, for example for two pets. Each business sets how many pets it can take at the same time **(guess)**.

**Later vision:** one platform where pet owners can find different grooming businesses, see their services, products and locations, and read and leave reviews. This comes once enough shops have joined.

**Left out for now (guess):** a mobile app, and online payment methods other than QR Ph.

## Recommendations

- **Income:** the business’s subscription is the main income. The shop also pays a small flat fee for each online booking. Jed decided that customers pay no convenience fee, because the trade department (DTI) requires the same price for QR and other payment methods. The amount is still open. The sources are in [Running the platform legally in the Philippines](https://claude.ai/artifact/NBg455ek1ku8TUwbEoit3v).

- **Where payments land:** each payment goes straight to the grooming business’s own merchant account at a licensed payment provider, and the platform never holds customer money. Collecting it first would likely need a licence from the central bank (BSP) and at least ₱5 million in capital. The reasons and sources are in [Where customer payments should land](https://claude.ai/artifact/QV6gKGZf2UjjDHVHoExp1r).

- **If the business cancels:** the customer chooses a new slot or a full refund.

- **If the customer cancels:** they can reschedule, but a change of mind does not bring an automatic refund. Each business sets its own cutoff, with 24 hours before the appointment as the default.

- **If the customer does not show up:** no refund, except in an emergency such as a typhoon or a government suspension. Then they get a free new slot or a refund. Jed has decided this. The site states it before they pay.

## What early research shows

- **QR Ph can support this journey.** PayMongo, a Philippine payment provider, creates a [single-use code with the amount filled in](https://docs.paymongo.com/docs/payment-acceptance-qr-ph) and notifies the website when it is paid. Codes expire after 30 minutes by default, so an unpaid slot needs a hold time.

- **It has a per-booking cost.** PayMongo lists QR Ph at [1.34% per transaction, plus VAT](https://paymongo.com/pricing).

- **The provider must support refunds.** PayMongo supports [full and partial refunds](https://docs.paymongo.com/docs/qrph-refunds), which the customer claims through a link. Xendit lists QR Ph refunds as [not supported](https://docs.xendit.co/docs/qrph).

- **Competitors exist.** Fresha already offers pet groomers [online booking, upfront payment and reminders](https://www.fresha.com/for-business/pet-grooming). That page does not mention QR Ph or the Philippines, which may be an opening **(guess)**.

Provider details were checked on December 31, 2026. No provider has been chosen.

## Still open before Step 1

- [ ] **Groomers:** talk to two or three to confirm they would pay for this. Jed will come back to how to reach them.

- [ ] **Recommendations:** Jed confirms or changes the ones above.

- [ ] **Prices:** set the subscription price, what it is based on, and the shop’s fee for each online booking, after asking groomers.

- [ ] **Legal check:** ask a payments lawyer whether the platform must register with BSP even if it never holds the money, and whether taking a fee from the shop for each booking changes the answer.

- [ ] **First area:** choose the city to start in.

- [ ] **Target:** set how many paying shops would count as success, and by when.

## Questions to ask groomers

1.  How do you take bookings today, and what goes wrong most often?

2.  How much time do you spend answering booking messages?

3.  How often do customers fail to show up?

4.  How do you charge for breed, size and knots, and how much time do they add?

5.  What do you always ask a customer before grooming their pet?

6.  What do you do when a customer refuses an additional charge?

7.  How many pets can you handle at the same time?

8.  How would phone and walk-in bookings get onto the same calendar?

9.  What do you pay for software now, and what would you pay for this?

10. Would you pay a small fee for each online booking, on top of the subscription?

## Finishing Step 0

Step 0 is done when the open items above are settled and groomers have confirmed the problem is real. Their answers then shape the feature list in Step 1.
