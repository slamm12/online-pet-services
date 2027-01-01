# Running the platform legally in the Philippines

Dec 31, 2026

**Design, mockups and a test version can go ahead without a lawyer.** Real customer payments should wait for the short list at the end of this page.

The research supports most of the feature plan, with four changes:

| Part of the plan | Change | Why |
|---|---|---|
| Convenience fee for customers | Charge the shop instead, and set the customer fee to ₱0 | DTI requires the same selling price for QR and other payment methods |
| QR Ph as the only way to pay | Let customers book by phone or walk-in and pay cash, at the same price | The same DTI order says consumers must have the option to pay in cash |
| “Additional charges could be added” | Show the price list by size and knots, and get the customer’s agreement before grooming | A vague warning leaves room for disputes |
| No refund for a no-show | Keep it, but add an emergency exception and a clear cutoff | Courts can reduce a penalty they find excessive |

## Payments

### How similar platforms do it

| Platform | Who receives the customer’s payment |
|---|---|
| [NowServing](https://help.nowserving.ph/en/article/11-how-do-i-get-a-refund), doctor bookings in the Philippines | The doctor directly. Refunds for a doctor’s no-show need the doctor’s approval |
| [Prosperna](https://help.prosperna.com/payments/connect-xendit-ph-merchants), online stores in the Philippines | The shop’s own Xendit account, when the shop connects one |
| [foodpanda Philippines](https://www.foodpanda.ph/contents/terms-and-conditions.htm) | foodpanda acts as the vendor’s agent and takes responsibility for payments and refunds |

The first two match this platform’s plan. Foodpanda’s model puts the platform in charge of the money, which is the route to avoid.

### Does the platform need to register with BSP?

**Probably not, if a licensed provider moves the money and the platform only supplies the booking software.** BSP’s [registration FAQ](https://www.bsp.gov.ph/PaymentAndSettlement/FAQ_OPS_Registration.pdf) says a company that supplies technology to a payment operator is not an operator for that reason alone. It becomes one if it performs payment activities in its own name.

BSP leaves each business to assess itself, and the FAQ does not mention booking sites. To stay on the safe side of that line:

- Each shop has its own verified merchant account, and its name appears on the payment.

- Customer money never enters the platform’s account or a shared balance.

- Refunds come from the shop’s account.

- The provider confirms the setup in writing.

If BSP did require registration, the fee is ₱20,000. A [proposed 12-month freeze](https://www.philstar.com/business/2026/09/07/2554437/bsp-plans-pause-new-payment-system-operators) could delay it.

## Business registration and tax

### The platform

Register before charging the first shop. The usual order is:

1.  **Choose a business form.** A sole proprietor registers a name with DTI and is personally liable for debts. A [One Person Corporation](https://www.pwc.com/ph/en/as-easy-as-abc/one-person-corporation-vs-single-proprietor.html) registers with SEC and generally limits liability to the company’s assets, with more paperwork.

2.  **Get the barangay clearance and mayor’s permit.** Requirements vary by city, including for home-based businesses.

3.  **Register with BIR** on or before the start of business. The [₱500 annual fee is gone](https://taxcalculator.com.ph/business/how-to-register-business-bir-philippines).

4.  **Register books and invoices**, then invoice each shop for its subscription.

Subscription and per-booking fees are the platform’s income. A sole proprietor expecting sales of ₱3 million or less can choose an 8% tax on sales above ₱250,000. The default is regular income tax plus 3% percentage tax. Sales above ₱3 million bring VAT.

### The shops

- **Grooming facilities register with the Bureau of Animal Industry.** The Department of Agriculture’s [registration form](https://rfo3.da.gov.ph/wp-content/uploads/pages/Regulatory/AnimalWelfare/downloadable/RF%20AHWD-04%20Animal%20Facilities%20Registration%20Form.pdf) lists grooming, at ₱300 for the first year and ₱900 for a three-year renewal.

- Each shop also needs its own business and BIR registration, and invoices its own customers.

- At setup, ask each shop for its business registration, BIR certificate and animal facility registration. This also prepares for a public directory, where identity checks become a duty.

## Booking rules checked against consumer law

### Convenience fee: move it to the shop

DTI’s [Order 21-03](https://law.upd.edu.ph/wp-content/uploads/2021/06/DTI-Administrative-Order-No-21-03.pdf) covers consumer services. It says the selling price stays the same whether the customer pays by card, QR code, transfer or other digital means.

The order does not mention platform or booking fees, so a fee for using the site might be defensible. But QR Ph is the only way to pay online here, so the fee would look like a charge for paying by QR. The safer choice is a per-booking fee paid by the shop, taken from its share of the payment. The shop can reflect it in one price that applies to everyone.

### Paying online only: keep a cash route

The order also says consumers must have the option to pay in cash, and that denying it is initial proof of a violation. It was aimed at installment-only sellers and does not address online prepayment.

The planned phone and walk-in bookings solve this if the shop accepts cash for them at the same price. Say so on the booking page.

### Base price and additional charges: allowed, with more detail

The [Internet Transactions Act](https://www.alleba.com/laws/ra-11967) requires sellers to show prices. The shop already enters its prices by size and knots, so show that list before payment.

Suggested wording: “You are paying the base price. The final price depends on your pet’s size and coat, as listed here. We will tell you the total and ask for your OK before we start.”

If the customer declines the extra charge and the shop cannot do the base service, a refund is the safest default.

### No-shows and customer cancellations: allowed, but not absolute

- Law firm guidance says clear terms agreed at booking are [generally enforceable](https://www.respicio.ph/commentaries/online-appointment-cancellation-and-refund-policies-in-the-philippines). It also warns that keeping 100% of the price can be challenged as excessive.

- Three things help here: only the base price is kept, rescheduling is free before the cutoff, and the rule is shown before payment.

- Add an exception for typhoons, government suspensions and similar events: a free new slot or a refund.

- Avoid the bare phrase “no refunds”. Name the situation, such as “no refund if you do not arrive”.

### Shop cancellation: good as planned

A new slot or a full refund, at the customer’s choice, fits the general rule that a provider who fails to perform returns the payment.

One detail for the design: PayMongo’s QR Ph refund is a [claim link that lasts 3 days](https://docs.paymongo.com/docs/qrph-refunds). The site needs a reminder and a way to send a new link. Its [fees still apply](https://developers.paymongo.com/docs/refunding-a-split-payment) on refunded split payments, so the shop agreement must say who pays them.

## Data privacy

**Pet health answers are not “sensitive personal information”, because that category covers people.** The customer’s name, mobile number and email are still personal data, and vaccination card photos may show an address.

The likely roles are the shop as controller of its customers’ data and the platform as its processor. That is a reading of the [privacy rules](https://privacy.gov.ph/wp-content/uploads/2023/06/IRR_RA-10173-as-amended.pdf), which mean the platform should:

- [ ] Show a privacy notice before collecting details: what is collected, why, who sees it, how long it is kept, and whom to contact.

- [ ] Sign a data processing agreement with each shop.

- [ ] Encrypt data, and limit each staff login to its own branch.

- [ ] Set a deletion date for photos and old bookings.

- [ ] Name a data protection officer. A solo founder can start with themselves, subject to confirmation.

- [ ] Have a breach plan. Serious breaches must be reported within 72 hours.

[Registration with the National Privacy Commission](https://privacy.gov.ph/wp-content/uploads/2023/05/Circular-2022-04.pdf) is mandatory at 250 employees, at 1,000 people’s sensitive information, or where processing is likely to put people’s rights at risk. A small platform probably falls outside, but must then file a sworn declaration saying so.

## Terms and notices to prepare

| Where | What it must cover |
|---|---|
| Platform home page | Business name, address, phone and email |
| Each shop’s booking page | Shop name, address and contact details, prices, payment options including cash, and how to complain |
| Before payment | Exact amount paid now, possible extra charges, and the reschedule, cancellation, no-show and refund rules, with a box to tick |
| Customer terms | The shop provides the grooming and receives the payment. The platform provides the booking tool |
| Shop agreement | Subscription and per-booking fees, who pays refund costs, response time for complaints, required permits, and data processing |
| Privacy notice | The items in the data privacy section |

Complaints need an answer within 7 calendar days. After that, a customer may go to DTI or court ([summary of the rules](https://www.nagashima.com/en/publications/publication20240702-1/)).

## What can go ahead, and what must wait

| Stage | Safe without a professional | Needed first |
|---|---|---|
| Now | Wireframes, mockups, draft terms, and a test version using the provider’s test mode and made-up customers | Nothing |
| First paying shop | A demo, or a free trial with no real online payments | Business and BIR registration, a signed shop agreement, and an accountant’s check of the tax choice |
| First real customer payment | Nothing beyond testing | The provider’s written confirmation, plus one lawyer consultation on the questions below |

A free trial that uses real customer details still needs the privacy notice and the shop’s data agreement.

**Questions for the one lawyer consultation:**

- [ ] Is the platform outside BSP registration with this exact payment setup?

- [ ] Is online QR prepayment acceptable when cash is available by phone or walk-in?

- [ ] Are the no-show, extra charge and refund terms enforceable as written?

- [ ] Do the customer terms and shop agreement put responsibility in the right place?

**How firm this research is.** The DTI order, BSP FAQ, privacy rules and animal facility form were read from official or university copies. The Internet Transactions Act was read in an unofficial copy. Tax steps, business forms and no-show guidance come from law, accounting and tax sites. This is research, not legal or tax advice.
