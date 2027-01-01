# Step 1: Feature plan for the first version

Dec 31, 2026 · Jed

The first version does one job: a customer opens a shop’s link, picks a time, pays a fixed base price with QR Ph, and the booking appears on the shop’s calendar. Everything that does not serve that job waits.

This plan builds on the [Step 0 goals brief](https://claude.ai/artifact/GTKZZKjFuNx7ZqGT52dJFF). No groomer has been interviewed yet, so the list can still change. Each feature has a basis:

- **Jed asked:** it comes from what Jed described.

- **Suggested:** a recommendation or guess that Jed can change.

- **Open:** it cannot be settled until someone answers a question.

The screens for these features are drawn in the [Step 2 wireframes](https://claude.ai/artifact/NKqD8CqteZtUNV5s5KTYMf).

## The four roles

| Role | Main job in the first version | Signs in? |
|---|---|---|
| Customer | Book, pay and reschedule | No. Customers have no accounts. They use the shop’s link and the link in their confirmation |
| Groomer (scheduler) | Keep the calendar right, and assess each pet on arrival for additional charges | Yes. Each staff member has their own login, for one branch’s calendar and check-in only |
| Account owner | Set up the shop, follow bookings at each branch, and hold the subscription | Yes |
| System administrator | Add shops, help owners set up their schedule and branding, and track subscriptions | Yes |

An account owner can also do everything a groomer can, so a solo groomer needs only one login.

## First version features

### Home page

| No. | Feature | What it does | Basis |
|---|---|---|---|
| H1 | Public home page | It presents the platform to grooming businesses, tells them how to subscribe, and has the sign-in link. |  Jed asked  |
| H2 | Request a demo | A groomer fills in a short form on the website. The request lands in the administrator’s messages (A12), and the answer goes out by email, because the groomer has no login yet. Jed does not want Messenger here. |  Jed asked  |

Jed asked for a home page. That it speaks to grooming businesses is an assumption, because the shop directory for pet owners comes later.

### Customer

| No. | Feature | What it does | Basis |
|---|---|---|---|
| C1 | Shop home page | The shop’s own link opens its home page. The logo and the shop’s name come first, then three rows: a description and a photo carousel, half and half, the services with large prices, and a large calendar of available times. The logo, the shop’s name and the booking button stay in view while the customer scrolls. The photos have no arrows, only dots, and fade to the next one every 5 seconds. Suggested: they pause while someone points at or touches them, pressing a dot shows that photo for 5 seconds before they carry on, and they stay still on devices set to reduce motion. On a phone, the photos go under the description and the button stays at the bottom. The calendar starts at the current week, covers the shop’s open hours, such as 9 AM to 5 PM, and shows only the times a customer can book, never what is already booked. The customer can choose an available time there. On a phone, pressing a time only highlights it, and the “Ready for booking” button then opens the booking pop-up on the services step with that time shown. Pressing the time again clears it, which is suggested. On a computer, pressing a time or the button opens the pop-up (C2, C3). Jed asked for a pop-up that ends with the reference number. Suggested: it has four steps, fills the screen on a phone, and sits over the dimmed home page on a computer. Pressing outside does not close it, and closing part-way asks first. It also says that customers can book by phone or walk in and pay cash, at the same price. A shop with several branches has one home page per branch. It works on a phone and on a computer. |  Jed asked  |
| C2 | Service for each pet | In the booking pop-up, the customer picks a service for each pet they are bringing, and any add-ons such as teeth cleaning. Each service shows what is included. |  Suggested  |
| C3 | Open times | The booking pop-up shows the shop’s available dates and times, and the customer picks from them. Only times long enough for this booking are shown, and booked times never appear. If a time chosen on the home page turns out too short for the service and extras, the pop-up says so and offers the nearest times that fit. Offering a start time every 30 minutes is suggested. |  Jed asked  |
| C4 | Several pets in one booking | The customer books a slot for each pet and pays online once. |  Jed asked  |
| C5 | Booking details | The customer gives a name, mobile number, email, and each pet’s name, type, breed, gender, age and photo. Breed and gender are picked from a list. No account or password. The exact fields are suggested. |  Jed asked  |
| C6 | Price and policy summary | Before payment, the customer sees the shop’s prices by size and knots, and the reschedule, cancellation, no-show and emergency rules. They tick a box to agree to these, and to the shop’s own terms if it has any. The page also shows the expected total for the pet’s size, how much of it is paid at the shop, and the email the booking goes to. If the visit is already past the reschedule cutoff, it warns that there is no online reschedule and no refund for cancelling. The refund when the shop cancels or in an emergency still applies. |  Jed asked  |
| C7 | QR Ph payment | The customer pays one fixed amount online: the base (lowest) price of the service plus any add-ons they chose, with no fee on top. The slot is held while they pay. On a phone, a button saves the QR code, so the customer can upload it in their bank or e-wallet app. |  Jed asked  |
| C8 | Confirmation | A success message with a large reference number for the booking appears on screen, and an email follows. Both carry the shop’s own message, if it wrote one. The screen shows the email it was sent to, and asks the customer to call the shop if it is wrong. There is no QR code for the booking. The only QR code is the QR Ph payment code. |  Jed asked  |
| C9 | Reschedule | A link in the confirmation lets the customer move the booking, more than once if needed. |  Jed asked  |
| C10 | Shop cancellation choice | If the shop cancels, the customer picks a new slot or a full refund. |  Suggested  |
| C11 | Email notifications | All booking updates go to the customer by email, including the shop’s answer to a reschedule request. Customers have no login, so they have no notification bell. Text messages come later. |  Jed asked  |
| C12 | Questions about the pet | Before paying, the customer answers what a receptionist normally asks: vaccinations (with a photo of the card), health problems or medicine, past bites, spots the pet hates being touched, last grooming, and the haircut they want. These are the ready-made questions, which are suggested. The owner can change them and add more (O16). |  Jed asked  |
| C13 | Additional charges disclaimer | Before payment, the page says: “You pay the base price and your extras now. Additional charges could be added for your pet’s size and coat, as listed here. We will tell you the total and ask for your OK before we start.” A shorter version on the confirmation screen and in the email is suggested. |  Jed asked  |
| C14 | Privacy notice and consent | Before sending their details, the customer can read what is collected, why, who sees it, how long it is kept and whom to contact. They tick a box to agree. The notice says that the shop keeps a customer list and a history of the pet’s visits. Using one standard text, filled in with the shop’s name and contact details, is suggested. So is keeping visit history for 2 years after the last visit, and vaccine cards until they expire. |  Jed asked  |
| C15 | “Your pet is ready” email | When grooming is done, the customer gets an email saying the pet can be picked up. Showing anything still to pay at the shop is suggested. |  Jed asked  |
| C16 | Reminder email | The customer gets an email 1 hour before the visit. Leaving out the reschedule link is suggested, because the 24-hour cutoff has passed by then. The email shows the time, address, shop phone number and the shop’s message instead. The confirmation email keeps the reschedule link. |  Jed asked  |
| C17 | Extras and size | The customer picks add-ons and gives the pet’s rough weight, or answers “Not sure”. The weight sets how much time to save. It also sets the expected total shown before payment (C6). It does not change the price they pay online, and the shop still checks the size in person. “Not sure” saves the same time as a big pet. |  Suggested  |
| C18 | Pets that must call first | If the shop does not take a pet online, such as one over its weight limit or one that has bitten someone, the customer sees the shop’s phone number before paying. |  Suggested  |
| C19 | Promo code | Before paying, the customer can type a code. The page shows the discount and the new amount, and the QR Ph code is for that amount. A code that is wrong, has ended or has not started shows a short message, such as “This code starts on April 1.” The customer can still pay without it. |  Jed asked  |

### Groomer (scheduler)

Each staff member has their own login, tied to one branch. It opens that branch’s calendar, where staff do the jobs below that the owner allows (O14). They also see the pet’s history from the shop’s other branches. It has no access to billing or settings.

| No. | Feature | What it does | Basis |
|---|---|---|---|
| G1 | Booking calendar | Every paid booking appears by itself, with the pet, service and customer details. |  Jed asked  |
| G2 | Availability | The groomer sets open hours, holidays and special hours, and uses Block time to stop bookings for a while, with a start date and time and an end date and time. Customers simply do not see those times. Suggested: an All day choice, a repeat for lunch breaks, a private reason, and a list of bookings already in that time before saving. Those bookings are never cancelled automatically. Also suggested: to repeat every day, the start and end date must be the same, and repeating blocked time can be removed for one day or for all days. |  Jed asked  |
| G3 | Notifications | The shop gets an email for each new, moved or cancelled booking and each reschedule request. Everyone who logs in also has a notification bell with the number of unread notifications. Suggested: shops see reschedule requests, new bookings, cancellations and, for owners, messages. Staff see only their own branch and what their permissions allow. Pressing a notification opens the right page. |  Jed asked  |
| G4 | Reschedule approval | If the shop requires approval, a request reaches the shop by email and in the notification bell. The groomer accepts or declines it, and the customer gets the answer by email. |  Jed asked  |
| G5 | Phone and walk-in bookings | The groomer adds these by hand so that nobody books the same slot online. The page works out the time needed from the service, add-ons and size. The customer pays cash, at the same price as online. |  Jed asked  |
| G6 | Cancel a booking | The groomer cancels, and the customer gets the choice in C10. Staff also use this for emergencies such as typhoons. |  Suggested  |
| G7 | Check a booking on arrival | A Check in page lists today’s bookings. Staff type the reference number or tap the booking. Jed decided there is no camera or scanning. Staff can also mark a pet as a no-show. This appears only after the start time, asks first, and can be undone. |  Suggested  |
| G8 | Check-in and assessment | The receptionist sees the customer’s answers, including the shop’s own questions, then picks the size (small, big, very big) and knots (none, some, heavy). The site shows the total. Staff record the customer’s OK before grooming starts, and any additional charge is paid at the shop. Saving the time and the staff member’s name, and taking the charge by QR Ph or cash, are suggested. So is adding the extra time for size and knots, with a warning if it runs into the next booking. |  Jed asked  |
| G9 | Pet is ready | Staff tap one button when grooming is done, and the customer gets the email in C15. If the booking has no email, staff call instead. |  Jed asked  |
| G10 | Pet history | Staff see a pet’s past visits: date, branch, service, size, knots, final price and notes such as “nervous with dryers”. The rules are under Matching a pet to its history. |  Jed asked  |
| G11 | Confirm and fix matches | When only some details match, staff ask the customer at check-in and choose whether it is the same pet. They can also correct details and remove a visit joined by mistake. |  Suggested  |
| G12 | Calendar and menus on a phone | On a phone, every owner, staff and administrator page has a slim top bar with a burger menu and the notification bell. Jed asked for the burger menu and left the calendar design open. Suggested: the calendar opens on today and shows one day as a list in time order, with a row of days to switch. The next booking stands out and has a Check in button. Free times can be booked with one tap. Tables become boxes, and settings become a list. |  Jed asked  |

### Account owner

| No. | Feature | What it does | Basis |
|---|---|---|---|
| O1 | Shop profile and services | The owner sets the shop’s name, logo, theme colors, contact details, the length of each service, and its prices by size and knots. The lowest is the base price that customers pay online. The owner can also offer add-ons and hide a service. Leaving a page with unsaved changes asks first: save, do not save, or stay. Jed asked for branding. The full list is under Shop settings. |  Jed asked  |
| O2 | Booking rules | The owner chooses automatic or approved reschedules, the cutoff, how many pets fit at once, the clean-up time between pets, and which pets must call first. |  Jed asked  |
| O3 | Booking link | The owner copies the link for each branch, with a ready-made message to paste into Facebook’s automatic reply. Both copy buttons are on the Branches page and at the end of setup. |  Jed asked  |
| O4 | Payment account | The shop’s own merchant account is connected, so customer payments go straight to it. |  Open  |
| O5 | Paid booking notice | The owner is notified of each paid booking by email and in the notification bell, and sees it on the calendar. |  Jed asked  |
| O6 | Staff logins | The owner adds and removes staff on one page. Each person gets their own login, tied to a branch, and sees only what the owner allows (O14). The page shows how many logins the plan allows. When all are used, adding a person leads to O11. Jed agreed to this so that the owner can see who did what, and can remove one person when they leave. |  Jed asked  |
| O7 | Bookings and payments list | A table of bookings at every branch shows what was booked, paid online, paid at the shop and refunded. The owner can search it and filter it by each column. |  Jed asked  |
| O8 | Your plan | The owner sees what the plan includes, how much is used (such as “4 of 4 logins”), the add-ons, the monthly total and the next due date. |  Suggested  |
| O9 | Branches | The owner signs in once and sees every branch on one page. Opening a branch shows its booking calendar and its total bookings for this week and this month. Each branch has its own booking page and link. |  Jed asked  |
| O10 | Terms and conditions | The owner can write the shop’s own terms, on the same page as the booking form questions (O16), and the words beside the box customers tick. Customers can read the terms and must agree before they pay. If the owner writes none, nothing extra appears. |  Jed asked  |
| O11 | Message about the plan | The owner sees the price of another login or branch, and sends the administrator a message on the website’s Messages page. The answer appears on the same page. The administrator then changes the plan (A9). An email that tells the owner about a new answer is suggested. |  Jed asked  |
| O12 | Dashboard | One page shows today’s bookings, income, no-shows and returning pets, for all branches or one. Counting income as what customers paid online and at the shop, after promo discounts and refunds, is suggested. |  Jed asked  |
| O13 | Customer list | The owner sees everyone who has booked, with contact details, pets, visits and total paid, and can download the list as a file for Excel or Google Sheets. Recording who downloaded it and when is suggested. Customers must agree before the shop sends them offers. |  Jed asked  |
| O14 | Staff permissions | The owner turns five things on or off for each person: check in pets and see prices; add, move and cancel bookings; see customer contact details; see the dashboard and income; download the customer list. The last two start off. What is off is hidden and cannot be opened. The five choices are suggested. |  Jed asked  |
| O15 | Promo codes | The owner creates a code and first picks the discount type: a percentage or a fixed amount in pesos. The next field then asks only for that kind of number, and changing the type clears it. The code also has a start date and an end date, and can turn it off. Jed asked for the start date. It is already filled in with today, so the owner changes it only for a later promo. These days count when the customer books, not when they visit. The code lowers the price paid online, not the additional charges at the shop. The shop gives up the discount, so its income shows the lower price. A percentage goes from 1 to 99, and a fixed amount must be less than the shop’s lowest base price, because QR Ph needs an amount to pay. A fixed amount comes off once for the whole booking, even with two pets. Jed asked for the start date and the discount type. The other rules are suggested. |  Jed asked  |
| O16 | Booking form questions | The owner types a question and picks how customers answer: text, radio buttons or a drop-down list with the owner’s own choices. Suggested: each question can be a must-answer, moved, shown or hidden, a few ready-made questions come with the site, and a preview shows what customers see. The name, contact details, and pet name, type, breed, gender and age are always asked, because emails and pet history need them. The same questions apply to every branch. |  Jed asked  |

### System administrator

| No. | Feature | What it does | Basis |
|---|---|---|---|
| A1 | Add a shop | The administrator creates the shop, its branches with their links, and the owner’s login. |  Suggested  |
| A2 | Track subscriptions | The administrator sees each shop’s monthly total and due date, and records its payments. Billing is done by hand at first. |  Suggested  |
| A3 | Pause a shop | The page stops taking new bookings. Bookings already paid for stay in place. Pause asks for a reason first, then emails the owner the reason and how to resume. |  Suggested  |
| A4 | Bookings of every shop | A table shows the bookings of every shop, with a search and a filter on each column. The administrator uses it to find a booking and its payment status when someone reports a problem. |  Jed asked  |
| A5 | Fee per online booking | The administrator sets the flat fee that the shop pays for each online booking above the number in its plan. Jed decided that customers pay no fee. Including some bookings in the plan is suggested, and the amount is still open. |  Open  |
| A7 | Setup help | The administrator can open a shop’s settings and help the owner tailor the schedule, branding and prices. |  Jed asked  |
| A8 | Shop users | The administrator adds and removes owners and staff at any shop. Each new user gets an email with a link to choose their own password. The page shows how many logins the shop’s plan allows, and what one more costs. |  Jed asked  |
| A9 | Plan and add-ons for each shop | The administrator changes one shop’s limits, prices, trial, discount and features. The page works out the monthly total. The full list is under Plans and add-ons. |  Jed asked  |
| A10 | Default plan | One page holds the numbers that every new shop starts with. A change here does not touch shops that already subscribed. |  Suggested  |
| A11 | Warning before lowering a limit | If the shop already uses more than the new limit, the administrator sees what will happen before saving. Nobody loses access and no booking is removed. |  Suggested  |
| A12 | Messages | One page holds the messages from shops and the demo requests from the home page. The administrator answers shops there, and the notification bell shows new ones. Jed asked to keep communication inside the website. |  Jed asked  |
| A13 | Client details | Each shop has a page with the owner’s name and contact details, the date the client started, the messages between the shop and the administrator, and a description that only the administrator sees and edits. Suggested additions: the best way and time to reach the owner, a second contact, the Facebook page, the last payment and the owner’s last login. Call, Email and Message buttons sit beside the contact details. |  Jed asked  |
| A14 | Shops list | Every shop is one row with the same columns, and its buttons sit on one line in the same order. A website address is a link wherever the administrator or owner sees it. |  Jed asked  |

### Sign-in and error pages

Sign-in and password reset are for administrators, owners and staff. Customers have no accounts.

| No. | Feature | What it does | Basis |
|---|---|---|---|
| S1 | Sign-in page | One page for administrators, owners and staff. Each person lands on the pages their role can see. Owners land on the dashboard, and staff on their branch calendar. |  Suggested  |
| S2 | Forgot password | The person enters their account email and receives a link to choose a new password. |  Jed asked  |
| S3 | Reset link limits | The link works once and expires after 1 hour. The page shows the same message whether or not the email has an account, so nobody can use it to find out who has one. |  Suggested  |
| S4 | Error pages | A clear page appears when a link is wrong, a reset or invite link has expired or something breaks. It says what to do next. |  Jed asked  |
| S5 | Payment problem pages | The customer is told whether they paid, whether the slot is booked, and not to pay twice. The pages cover a payment still being checked, time running out, and a payment that arrives after the slot is gone. |  Suggested  |
| S6 | First password | A new owner or staff member gets an invite email, opens its link, sets a password and is signed in. |  Jed asked  |
| S7 | Invite limits | The invite link works once and expires after 7 days. The person can ask for a new one, which goes to the same email address. The owner and administrator see who has not accepted yet and can send the invite again. An invited person counts as one login. |  Suggested  |

## Plain words on every screen

Jed asked for screens that people who are not tech savvy can use without help, with the standard terms that websites already use. This applies to every customer, owner and staff screen. The details are suggested:

- **Name things with standard website terms.** People already know them from other sites. Do not invent a new name for something that has a common one.

- **Show only what this step needs.** Leave out how the website works behind the scenes.

- **Fill in the usual answer.** People change only what is different.

- **Say what to do next.** An error message says what happened and what to do, in one or two short sentences.

- **Keep what customers must know.** The prices, refund rules, privacy notice and their agreement stay, in simpler words.

Jed chose to keep these terms: no-show, permissions, terms and conditions, additional charges for size and coat, and base price. By the same rule, the screens also say dashboard, reschedule, reference number, theme colors and payment account.

A few screen labels are shorter than the terms in this plan: a slot is a “time”, add-on services are “extras”, and sign in is “log in”.

## Sizes on a phone

Jed asked for smaller text that feels like an app. These suggested sizes apply to every page on a phone. The computer pages keep their sizes.

| Part | Size in pixels |
|---|---|
| Page title | 20 |
| Section title, and the title in the booking pop-up | 17 |
| Body text, buttons and names in lists | 15 |
| Small text and labels | 13 |
| Text inside text boxes and drop-downs | 16, because iPhones zoom in on anything smaller |
| Buttons | 46 high, with a tap area of at least 44 for everything that can be pressed |
| Top bar | 56 high |
| Space at the sides | 16 |
| Space between items, and inside boxes | 12 |
| Space between big sections | 26 |

## Booking rules

These rules are suggested unless noted. The wireframes in Step 2 need them, because each one becomes a screen or a message. The reasons for the cash, price list and emergency rules are in [Running the platform legally in the Philippines](https://claude.ai/artifact/NBg455ek1ku8TUwbEoit3v).

| Situation | What happens |
|---|---|
| Two people want the same time | Requirement from Jed: bookings are real time, and two customers can never get the same place. To be solved when the site is built. |
| Customer has paid | Requirement from Jed: the payment company tells the site that the payment arrived, the site checks it, and the customer sees in real time that the booking is confirmed. The open page changes by itself, and nobody at the shop checks anything by hand. To be built at the delivery stage. PayMongo is the likely payment company, but it is not final. |
| How a payment is checked (suggested) | Each booking gets its own QR Ph code. Before confirming, the site checks that the message really comes from the payment company, and that the amount and the booking match. If the same message arrives twice, the booking is confirmed only once. |
| How a time is held (suggested) | The first customer to choose a time holds it for 10 minutes while they fill in their details, and others see it as taken straight away. If two tap at the same moment, the site accepts one and offers the other the next times that fit. If the first customer stops, the time opens again. |
| Shop that takes several pets at once (suggested) | A time stays open until every place is booked or held. Online, phone, walk-in and moved bookings all use the same places. |
| Customer starts paying | The slot is then held for 30 minutes, which matches the default life of a [PayMongo QR code](https://docs.paymongo.com/docs/payment-acceptance-qr-ph). A shorter time would free unpaid slots sooner, if the payment provider allows it. Suggested: a customer who closes the pop-up before paying can continue from the home page on the same device while the slot is held. |
| Payment does not arrive in time | The slot opens again and the customer is told that nothing was booked. |
| Payment arrives after the time was released (suggested) | If the time is still free, the booking is confirmed. If someone else has it, the customer gets the same choice as a shop cancellation: a new time or a full refund. |
| Several pets | Pets can share a time if the shop has room. Otherwise they take separate slots. One online payment covers all the base prices and add-ons. |
| When a booking can start | Every 30 minutes, if the whole booking fits. Hourly starts plus clean-up time would leave much of the day empty. Suggested. |
| Booking close to lunch or closing time | Grooming must end before the break or closing time. Clean-up can run past it. Suggested. |
| How much time a booking takes | Service, plus add-ons, plus extra time for size, plus clean-up. Full groom (1 hour), teeth cleaning (15 minutes), a big dog (30 minutes) and clean-up (15 minutes) take 2 hours on the calendar. |
| Size or knots need more time at check-in | The booking gets longer on the calendar. Staff are warned if it runs into the next booking, and decide what to do. |
| Pet the shop does not take online | The customer is asked to call the shop. Nothing is booked or paid. |
| Customer wants to pay cash | They book by phone or walk in, and the shop adds the booking. The price is the same as online. Jed agreed to this. |
| Pet arrives at the shop | The shop assesses the pet in person. Staff tell the customer the total from the price list and record their OK before grooming starts. Any additional charge is paid at the shop. Jed asked for this. |
| Customer says no to an additional charge | The shop does the service at the base price if it can. If it cannot, the customer gets a refund. |
| Reschedule, automatic shop | The booking moves at once and both sides are notified. Jed asked for this setting. |
| Reschedule, approval shop | The old slot stays booked and the new one is held until the groomer answers. If the groomer declines, the old slot stands. Jed asked for this setting. |
| Reschedule after the cutoff | The customer has to contact the shop. The default cutoff is 24 hours before the appointment. |
| Customer cancels or does not show up | No automatic refund for a cancellation, and no refund for a no-show. Jed decided the no-show rule. Emergencies are the exception. The page says all of this before payment. |
| Emergency, such as a typhoon or a government suspension | The customer gets a free new slot or a refund, even if they did not arrive. Jed agreed to this. |
| Shop cancels | The customer picks a new slot or a full refund. |
| Subscription is unpaid | After the grace days in its plan, the administrator can pause new bookings. In the first version it never happens automatically: Jed pauses and resumes shops by hand. Customers who already paid keep their appointments. |

**Link format:** yoursite.com/book?shop=happy-paws-makati. The last part is a short name for each branch, or for the shop if it has only one. It should not change once the shop has shared it.

## Shop settings

A shop can open for bookings once the required settings are filled in. The owner enters them, or the administrator does it with them. Jed named the brand name, services, disclaimer, address, images, description, additional information, theme colors, and terms and conditions. The rest are suggested.

### Whole business

These are entered once and appear on every branch’s page.

| Setting | What is entered | Required | Example | Where the customer sees it |
|---|---|---|---|---|
| Brand name | Short text | Yes | Happy Paws | Booking page, confirmation and emails |
| Logo | One image | No | Paw logo | Booking page and emails |
| Theme colors | Colors for the buttons, button text, page background and page text | No | Dark green buttons with white text | Every page of the shop’s booking flow |
| Description | A few sentences. The owner can change the font, size, bold, italic, underline and lists | No | A calm grooming salon for dogs and cats. | Top of the shop home page |
| Terms and conditions | Text written by the owner | No | \[The shop’s own terms\] | A link beside the box they tick before payment |
| Payment account | Connection to the shop’s own merchant account | Yes | Connected | Not shown. It receives the QR Ph payments |

### Each branch

| Setting | What is entered | Required | Example | Where the customer sees it |
|---|---|---|---|---|
| Branch name | Short text | Yes | Makati | Booking page, confirmation and emails |
| Booking link name | Short name set by the administrator | Yes | happy-paws-makati | In the link itself |
| Address | Street, barangay and city | Yes | \[Street\], \[Barangay\], Makati | Booking page and confirmation |
| Map link | Link to a map | No | Google Maps link | Booking page |
| Phone number | Mobile or landline | Yes | 09XX XXX XXXX | Booking page, confirmation and error pages |
| Facebook page | Link | No | facebook.com/\[page\] | Booking page |
| Photos | Up to five images | No | Shop front, grooming area | Booking page |
| Additional information | Short text | No | Parking is behind the shop. | Booking page and confirmation |
| Open hours | Opening and closing time for each day | Yes | Monday to Saturday, 9 AM to 5 PM | As open slots |
| Breaks and days off | Blocked time on the calendar: start date and time, end date and time, repeat | No | 12 PM to 1 PM | Not shown as available |
| Holidays and special hours | Start date, end date, and closed or special hours | No | December 24, 9 AM to 3 PM | Only the available times show |
| Booking notice email | Email that receives new, moved and cancelled bookings | Yes | makati@\[shop\].com | Not shown |

### Each service

Services and prices belong to a branch, because they can differ by city. A new branch can copy them from another branch.

| Setting | What is entered | Required | Example | Where the customer sees it |
|---|---|---|---|---|
| Service name | Short text | Yes | Full groom | Service list, payment and confirmation |
| Service description | What is included, with the same formatting tools | No | Bath, haircut, nails and ears | Service list |
| Length | Hours or minutes | Yes | 1 hour | Service list. It also decides which slots fit |
| Base price | Price for a small pet | Yes | ₱\[base price\] | Service list and payment |
| Big and very big prices | One price for each size | Yes | ₱\[price\] | Price list before payment, and at check-in |
| Extra for knots | One amount for some knots, one for heavy | No | ₱\[extra\] | Price list before payment, and at check-in |
| Size guide | Weight range for each size | Yes | Small: up to \[weight\] kg | Price list before payment. It also helps staff judge size the same way |
| Shown on the booking page | On or off | Yes | On | The service is hidden when it is off |
| Extra time for size and knots | Minutes for big, very big, some knots and heavy knots | No | 30, 60, 15 and 30 minutes | In which slots fit. Knots are added at check-in |
| Add-on services | Name, price and minutes for each. They can be added to any service | No | Teeth cleaning, ₱\[price\], 15 minutes | After choosing a service, and in the payment |

### Booking rules for each branch

| Setting | What is entered | Required | Example | Where the customer sees it |
|---|---|---|---|---|
| Booking disclaimer | Text, already filled in with a standard version | Yes | This is the base price. Additional charges could be added for your pet’s size and coat, as listed here. We will tell you the total and ask for your OK before we start. | Before payment, on the confirmation and in the email |
| Pets accepted | Dogs, cats or both | Yes | Dogs and cats | Pet details |
| Pets at the same time | A number | Yes | 2 | As open slots |
| How soon a customer can book | Hours before the slot | Yes | 2 hours | As open slots |
| How far ahead a customer can book | Number of days | Yes | 30 days | As open dates |
| Reschedules | Automatic, or the shop approves each one | Yes | Shop approves | When moving a booking |
| Reschedule cutoff | Hours before the appointment | Yes | 24 hours | Before payment and when moving a booking |
| Vaccine card | Required or optional | Yes | Required | Questions about the pet |
| Clean-up time after each pet | Minutes | No | 15 minutes | Not shown. It decides which slots fit |
| Pets that must call first | A weight limit, and whether a pet that has bitten someone can book online | No | Heavier than 40 kg, or has bitten someone | A page asking them to call |
| Message in the emails | Short text | No | Please arrive 10 minutes early. | Confirmation screen, confirmation email and reminder email |

### Not set by the shop

The shop cannot change these in the first version:

- **Plan, limits, add-on prices, fee per online booking and due date**: set by the administrator for each shop. See Plans and add-ons.

- **No refund for no-shows except in emergencies, and a full refund if the shop cancels:** the same rule everywhere, so customers know what to expect. A shop’s own terms cannot change these rules, or the customer’s right to agree to extra charges first.

## Plans and add-ons

The administrator controls these numbers. A default plan applies to every new shop, and each number can be changed for one shop. No price is final. Jed gave the 2 logins, and the ₱100 as an example price. The other rows are suggested, and an amount in brackets is still to be decided.

| Setting | Default | What it controls |
|---|---|---|
| Logins included | 2 | The owner and one person who handles bookings |
| Price for each extra login | ₱100 a month (not final) | Added to the shop’s monthly total |
| Branches included | 1 | How many branches the shop can open |
| Price for each extra branch | ₱\[amount\] a month | Added to the shop’s monthly total |
| Online bookings included | \[number\] a month | Bookings covered by the monthly price |
| Fee for each extra online booking | ₱\[amount\] | Paid by the shop, never by its customers |
| Monthly price | ₱\[amount\] | The base subscription |
| Free trial | \[number\] days | When the first payment is due |
| Grace days | \[number\] days | How long to wait before the administrator may pause a late shop |
| Discount and its end date | None | A lower total for one shop, such as an early customer |
| Features on or off | Pet history, theme colors and own terms are on | What the shop can use. Text messages join this list when they are ready |

### How the limits work

- **Monthly total:** the site adds the monthly price, extra logins, extra branches and extra bookings, then takes off the discount. The owner sees the same total. Payments are recorded by hand for now.

- **Logins:** every owner, staff member and invited person counts as one. When all are used, the page shows the price of one more and a button that opens Messages on the website.

- **Online bookings:** they never stop at the limit, so the shop does not lose customers. Each extra one costs the fee.

- **What counts as an online booking (suggested):** a booking for several pets counts as one. Cancelled and refunded bookings do not count.

- **Payments (suggested):** recording a payment moves the due date one month, and a paused shop can take bookings again. Jed decided that, in the first version, the administrator records these payments and uses Pause and Resume by hand.

- **Adding something:** the owner messages the administrator on the website and agrees to the price, then the administrator changes the plan. The shop pays nothing more until then.

- **Lowering a limit:** if the shop already uses more, everyone keeps access and all bookings stay. The owner gets an email and 14 days to remove something or pay for it. The shop cannot add more meanwhile. After 14 days the administrator decides, and nothing is removed automatically.

## Matching a pet to its history

Customers have no accounts, so the site has to recognize a returning pet from the booking details. Jed’s key is four fields: **email, pet name, breed and gender**. The rest of this section is recommended around that key.

### How it works

1.  **Every customer and every pet gets a hidden ID.** History is attached to the pet’s ID. The four fields only find the right ID, so correcting an email or a breed does not lose the history.

2.  **The email finds the customer.** Then the pet’s name, breed and gender find the pet among that customer’s pets.

3.  **Small typing differences are ignored.** “Choco”, “CHOCO” and “ choco ” are the same.

4.  **Breed and gender are picked from a list.** Breed includes “Mixed” and “Not sure”, and gender includes “Not sure”. An answer of “Not sure” never counts as a match.

5.  **A dog never matches a cat.** Age is not used, because it changes.

6.  **The mobile number stands in for a missing email.** This is for phone and walk-in customers.

### What the site does with each result

| Result | What happens |
|---|---|
| All four fields match one pet | The booking joins that pet’s history automatically |
| Email and pet name match, but breed or gender does not | Staff are asked at check-in |
| Email, breed and gender match, but the name does not | Staff are asked, because it could be a nickname or a second pet |
| Email is different, but the mobile number and all pet details match | Staff are asked, because the customer may have changed email |
| No email given, and the mobile number and all pet details match | The booking joins that pet’s history automatically |
| More than one pet matches | Staff are asked to pick |
| Anything else | A new pet record starts, under the same customer if the email matches |

Nothing is joined while staff have not answered. The pet can still be checked in and groomed.

### Examples

The shop already has one record: ana@\[email\].com, Choco, Shih Tzu, male.

| New booking | Result |
|---|---|
| ANA@\[email\].com, choco, Shih Tzu, male | Joined automatically. Capital letters are ignored |
| ana@\[email\].com, Choco, Mixed, male | Staff are asked. The breed is different |
| ana@\[email\].com, Choco, Shih Tzu, not sure | Staff are asked. “Not sure” is not a match |
| ana@\[email\].com, Choko, Shih Tzu, male | Staff are asked. It may be a typing mistake or a second dog |
| ana@\[email\].com, Luna, Poodle, female | New pet under the same customer |
| ana.new@\[email\].com with the same mobile number, Choco, Shih Tzu, male | Staff are asked. If it is the same pet, the new email is saved and the history stays |
| Walk-in with no email, the same mobile number, Choco, Shih Tzu, male | Joined automatically by mobile number |
| ben@\[email\].com with a different mobile number, Choco, Shih Tzu, male | New customer and new pet. Another customer can have a similar dog |

### Who can see the history

- **Inside one business only.** All its branches share the history. Other businesses on the platform never see it, even for the same customer.

- **Never on the public booking page.** The page does not say “welcome back” or fill in details, because anyone could type someone else’s email there.

- **Mistakes can be undone.** Staff can remove a visit that belongs to another pet. The site keeps a record of who made the change and when. Joining two records comes later.

## What comes later

| Feature | When | Why it waits |
|---|---|---|
| Text messages to customers and shops | Soon after launch | Jed chose email only from day one. One Philippine provider lists texts at ₱0.56 each before VAT (semaphore.co) |
| “Time to book again” email | After the first version | Jed wants it next time. It uses pet history, and customers need a way to opt out |
| Customer accounts with saved pets | Not planned for now | Jed does not want customer accounts for now |
| Automatic subscription payments from shops | Future release | Jed decided: with a few shops, payments are recorded by hand. Suggested flow for later: a monthly bill by email with its own QR code, a “paid until” date that moves when the payment arrives, a reminder and grace days if it is late, then an automatic pause of new bookings that ends once the shop pays |
| Live chat on the website, between customers and shops, and between shop owners and the administrator | Future release | Jed asked for it later. Until then, customers call the shop, and owners use the Messages page |
| One combined calendar for all branches | Soon after launch | Separate branch calendars cover the need at first |
| Add-on requests that the administrator approves with one button | After launch | Jed agreed. Until then, shops ask in Messages and the administrator changes the plan. The screens are already drawn |
| Joining duplicate pet records | After launch | Jed agreed. Staff already confirm unclear matches at check-in |
| Platform totals page: paying shops, bookings and income | After launch | Jed agreed. The list of shops covers the need while there are few |
| Sales reports and charts by week or month | Soon after launch | The dashboard with today’s numbers comes first |
| Limit on how often a booking can be moved | After the first version | Shops can already approve each move |
| Choice of groomer | After the first version | It makes booking longer. Groomers should say if they need it |
| More promo options: a limit on uses, certain services only, and phone or walk-in bookings | After the first version | A percentage or fixed amount with a start and end date is enough to start |
| Prices for busy days | After the first version | One fixed base price is simpler to launch and test |
| Ready-made staff roles | After the first version | Five on or off choices cover a small team |
| Shop directory with locations | Once enough shops have joined | Jed’s “eventually”. An almost empty directory helps nobody |
| Reviews | With the directory | Jed’s “eventually”. Reviews need completed bookings first |
| Products that shops sell | With the directory | Jed’s “eventually” |
| Mobile app, other online payment methods | Not planned yet | Left out in the brief (guess) |

A public directory with reviews may also bring [extra legal duties](https://claude.ai/artifact/QV6gKGZf2UjjDHVHoExp1r), such as verifying each groomer’s identity.

## What is still unconfirmed

The payment items matter most, because they could change how money moves through the site. Wireframes can start before these are settled, but building should not.

| Unconfirmed item | Features affected | Who can settle it |
|---|---|---|
| Groomers want this and would pay for it | All of them | Two or three groomers |
| How groomers charge for size and knots, and how much time they add | C2, C3, C6, G8, O1 | Groomers |
| What groomers do when a customer refuses an additional charge | G8 | Groomers |
| Which questions a receptionist needs answered before grooming | C5, C12 | Groomers |
| Which shop settings are missing or not needed | O1, O2 | Groomers |
| Whether branches share one payment account or each need their own | O4, O9 | Groomers and payment provider |
| How many pets a shop takes at once | C4, O2 | Groomers |
| How phone and walk-in bookings are handled today | G5 | Groomers |
| Payments go straight to the shop’s own account | C7, O4 | Payments lawyer and payment provider |
| Solo groomers can open a merchant account | O4 | Payment provider |
| With PayMongo: the approval time, the papers a small groomer needs, the price for many shops, and whether the site gets the payment message for every shop. Already answered: a shop’s merchant account [accepts QR Ph by default](https://docs.paymongo.com/docs/onboarding-aas-key-concepts) once PayMongo activates it | C7, C8, O4 | PayMongo, then Jed chooses the payment company |
| How much the shop pays for each online booking, and whether refunded bookings are free of the fee, as suggested | A5 | Payments lawyer, groomers, then Jed |
| Who pays the provider’s charges on a refund | C10, G6 | Payment provider, then Jed |
| Cancellation terms, and a legal check of the no-show, emergency and additional charge rules | C6, C9, C10, O2 | Jed, then a payments lawyer |
| Subscription price and what it is based on | A2, O8, O9 | Groomers, then Jed |
| Every plan amount: extra login (₱100 is not final), extra branch, online bookings included, free trial and grace days | A5, A9, A10, O8, O11 | Groomers, then Jed |
| The home page is for grooming businesses | H1 | Jed |
| Keeping pet history for 2 years after the last visit, and vaccine cards until they expire. This is a suggestion | C14, G10 | A lawyer |

On refunds, PayMongo says [its fees still apply](https://developers.paymongo.com/docs/refunding-a-split-payment) when a split payment is returned. A full refund could therefore cost the shop or the platform a little each time.
