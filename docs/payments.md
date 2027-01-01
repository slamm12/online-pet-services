# Where customer payments should land

Dec 31, 2026

## Recommendation

**Send each payment straight to the groomer’s own merchant account at a licensed payment provider.** The platform’s own bank account should never receive customer money.

The deciding rule comes from the central bank (BSP), not DTI:

- **Collecting for shops is a licensed activity.** BSP defines merchant acquisition as accepting and processing payments for a merchant under an agreement, resulting in a transfer of funds to the merchant. It needs BSP authority first and at least ₱5 million in capital ([Circular 1198](https://www.bsp.gov.ph/Regulations/Issuances/2024/1198.pdf)).

- **Collecting first and passing the money on closely matches that definition.** The circular does not name booking platforms, so this is a reading of the text, not a BSP ruling.

- **New registrations may be paused.** In September 2026 BSP proposed a [12-month freeze](https://www.philstar.com/business/2026/09/07/2554437/bsp-plans-pause-new-payment-system-operators) on new payment operator applications. No final version turned up as of 31 December 2026.

DTI’s rules under the Internet Transactions Act cover seller details, invoices, complaints and refunds. Nothing found in them says whose account must receive the payment.

## What each option requires

| | Groomer’s account (recommended) | Platform’s account first |
|---|---|---|
| BSP | The payment provider holds the licence. Confirm that the platform itself needs no registration. | Likely a Merchant Acquisition License, with ₱5 million minimum capital |
| Handling the money | The provider settles to the groomer | Keep it apart from platform funds and pay groomers within 2 business days |
| Withholding tax | Falls on the last party controlling the payment, which should be the provider | The platform withholds, issues Form 2307 and collects groomers’ BIR papers |
| Invoice to the pet owner | Groomer | Still the groomer, as the seller of the service |
| Refunds | From the groomer’s balance | From the platform, which may already have paid the groomer |
| Groomer setup | Open a merchant account, usually with a DTI or SEC certificate, ID and payout account | Lighter payment setup, but BIR papers go to the platform |

The withholding is [1% of half the amount remitted](https://assets.kpmg.com/content/dam/kpmg/ph/pdf/InTAX/2024/RR%20No.%2016-2023.pdf), or about ₱2.50 on ₱500. It starts once a seller passes ₱500,000 a year across all platforms. The [last party controlling the payment](https://www.forvismazars.com/ph/en/insights/tax-alerts/bir-rmc-8-2024) must withhold it.

### How the recommended option works

- The platform opens a sub-account for each groomer at a payment provider. [PayMongo](https://developers.paymongo.com/docs/paymongo-platforms) and [Xendit](https://help.xendit.co/hc/en-us/articles/6787784288665-What-is-the-difference-between-managed-and-owned-sub-accounts) both offer this.

- With Xendit, choose “managed” accounts. The groomer’s name appears to customers and the groomer goes through Xendit’s onboarding. “Owned” accounts are controlled by the platform, which weakens the case for this option.

- PayMongo lists sub-accounts from ₱75 a month each and QR Ph at [1.34% per payment](https://www.paymongo.com/blog/how-to-get-qr-ph-code), or ₱6.70 on ₱500.

- Both can split a payment, so a per-booking fee paid by the shop could be added later. Charging it to customers is riskier under DTI’s same-price rule, covered in [Running the platform legally in the Philippines](https://claude.ai/artifact/NBg455ek1ku8TUwbEoit3v).

- Solo groomers without a DTI registration may get lower limits or be turned down. Business collections should also [not go into personal accounts](https://www.paymongo.com/blog/bsp-updates-2026).

### Duties under either option

- **The platform** invoices groomers for the subscription and handles its own business and tax registration.

- **The groomer** shows prices and contact details, delivers the service as advertised, and [issues an invoice or receipt](https://www.alleba.com/laws/ra-11967).

- **E-invoicing** for covered online sellers is due by [30 April 2027](https://www.tallocpa.com/insights/rmc-123-2026-e-invoicing-deadline). Micro taxpayers are exempt.

- **The DTI Trustmark** is [voluntary until the end of 2027](https://mb.com.ph/2026/12/25/dti-pushes-trustmark-mandate-further-out-as-sellers-push-back), and new applications are paused for now.

A public directory with reviews and several groomers would look more like an “e-marketplace” under the Act. That adds duties such as verifying each groomer’s identity, and possible liability if the platform is careless.

## Refunds and cancellations

Full prepayment appears to be allowed: no rule against it turned up. The refund policy must be shown before the customer pays.

| Situation | What the rules suggest | Suggested policy |
|---|---|---|
| Groomer cancels or does not show | [Refund generally owed](https://www.respicio.ph/commentaries/refund-rights-for-unused-services-in-the-philippines) under the Civil Code | Full refund, or a new slot if the customer prefers |
| Service is poor or not as advertised | Customer may choose a [redo, refund or price cut](https://www.respicio.ph/commentaries/57k6jl2tpagh98xmazpegj95y8egak) under Consumer Act Article 102 | Groomer resolves it and the site records the complaint |
| Customer changes their mind | No general right to a refund found | Free reschedule up to a cutoff, then the groomer’s stated terms |
| Customer does not show | Generally no refund | State this clearly before payment |

- **Avoid a blanket “no refunds” line.** DTI [does not allow “no return, no exchange” policies](https://fairtrade.dti.gov.ph/?p=1729), though change of mind is an exception. Its guidance is mostly about goods.

- **QR Ph refunds differ by provider.** [Xendit](https://docs.xendit.co/docs/qrph.md) lists them as unsupported. [PayMongo](https://docs.paymongo.com/docs/qrph-refunds) sends the customer a claim link valid for 3 days, paid from the merchant’s available balance.

## What still needs checking

**Read in the issuance itself:** the BSP licence, capital and 2-day settlement rules, and the BIR withholding rate and threshold. The Internet Transactions Act was read in an unofficial copy.

**From secondary sources only:** the Consumer Act and Civil Code refund points, the e-invoicing date, the Trustmark status and the proposed BSP freeze.

**Ask a payments lawyer:**

- [ ] Does a booking site that only triggers payments into groomers’ accounts need to register with BSP as an operator of payment system? The [definition is broad](https://yugatech.com/business/what-is-an-operator-of-payment-system-ops) and can include platform providers. BSP’s FAQ suggests not, if the platform only supplies technology.

- [ ] Does splitting off a per-booking fee change that answer?

- [ ] Are the no-show and late-cancellation terms enforceable as written?

**Ask an accountant:**

- [ ] When must a groomer invoice a prepaid booking: at payment or at the service? [Practice varies](https://www.paymongo.com/blog/sales-invoice-vs-official-receipt).

- [ ] Will the payment provider do the withholding, so the platform has none to do?

**Ask the payment provider:**

- [ ] Do sub-accounts support QR Ph, and how are refunds and fees handled?

- [ ] Which documents does a solo groomer need?

This is research, not legal or tax advice. Sources are linked beside each point.
