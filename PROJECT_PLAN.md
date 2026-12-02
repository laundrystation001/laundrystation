# Laundry Station Website and Dashboard — Project Plan

## Project goal
Build a simple, mobile-friendly system for Laundry Station with a public website and a private dashboard for its two shops. The first priority is replacing the paper order register for walk-in customers, while keeping the design ready for website and WhatsApp orders later.

**Domain:** `laundrystations.in` (as provided by the owner; verify spelling before deployment)

## Confirmed shop locations
1. **Mussoorie Road:** C32H+PWP, Mussoorie Rd, near DIT University, Salan Gaon, Bhagwant Pur, Dehradun, Kirsali Gaon, Uttarakhand 248009.
2. **Canal Road:** Canal Rd, Kishanpur, Dehradun, Uttarakhand 248009.

Google Business Profile cleanup and updates can be handled later. Do not rely on the current profiles to determine the final addresses.

## Users and access
- Two users: the owner and his mother.
- Both users may see and manage orders from both shops.
- Use individual accounts so changes can be attributed to a person.
- Clearly show the selected shop on every order and allow switching it before saving.
- Remember each device's last selected shop, but show it prominently to prevent mistakes.
- Support a remembered sign-in on trusted devices so the dashboard opens from a one-tap home-screen shortcut. Keep authentication; do not make customer and finance data public.

## First release: counter workflow
1. User opens the dashboard and selects/confirm the shop.
2. Select an existing customer by phone number or enter a new customer's name and phone.
3. Add one or more garments/services, quantity or weight, unit price, and optional notes.
4. Set the due date and record the total, advance payment, payment method, and remaining balance.
5. Save the order. Generate a unique, readable receipt number automatically. The database must also assign an immutable unique order ID.
6. Print a customer slip using the installed printer (printer model and paper format are not yet confirmed).
7. Search later by receipt number or phone; show the full order and history.
8. Update order status: Received → Processing → Ready → Delivered/Collected. Support cancellation without deleting the audit record.
9. Record later/partial payments against the same order.

### Order assignment rules
- Default to the shop selected on that device; allow the user to change it before saving.
- Search both shops by default and show the shop clearly in results.
- Store separately: shop that received the clothes, and return/pickup/delivery location if different.
- Link each payment and expense to the shop where the money was actually received or spent.
- Warn about a recent open order for the same phone number, but allow a legitimate repeat order.
- Never silently report an unsaved/offline order as saved; show sync state and a safe retry path.

## Dashboard and finance
Show separate, clearly named figures:
- Order value (booked work)
- Payments collected (cash actually received, with date and method)
- Outstanding customer balance
- Expenses paid
- Net cash movement (payments collected minus expenses paid)

Do not label order value minus expenses as profit unless costs are recorded consistently. Provide filters for date range and shop. Include due today, overdue, ready for pickup, unpaid orders, and a simple daily summary. Every order, payment, and expense should record shop and user.

### Expense entry
At minimum: amount, category, date, shop, payment method, and optional note. Initial categories can include supplies/detergent, rent, electricity, delivery, repairs, wages, and other; owner can revise these.

### Exports and recovery
Provide spreadsheet-friendly export for orders, payments, and expenses. Plan and test database backups and recovery before relying on the system for business records. Do not store production customer data in source control or development fixtures.

## Website and future order channels
- Public website: services, confirmed prices, both locations, contact details, business hours, pickup/delivery information, and an order request/contact option.
- Every online or WhatsApp request should become an order record in the same dashboard.
- For the initial version, website requests may be reviewed and confirmed by the shop before they become confirmed orders.
- WhatsApp can start with manual entry by the shop and a button that opens a prefilled WhatsApp message containing the bill/receipt. Fully automated WhatsApp intake/replies require WhatsApp Business Platform setup and may incur fees; treat as a later phase.
- Keep order source (Walk-in, Website, WhatsApp) in the data model from the beginning.

## Pricing information received
A photo of the Laundry Station rate card was shared. It lists dry cleaning, laundry by kg, steam ironing, shoe laundry, upholstery cleaning, express laundry, home furnishing, add-ons, and monthly packages. Some prices are blurry or ambiguous. **Do not hard-code unverified prices.** Confirm current prices and units (per item, kg, seat, panel, square foot, package, etc.) with the owner before configuring the price list. Support quoted/inspection pricing where needed.

## Technical direction and cost constraints
- Keep the app lightweight and easy to maintain; minimize custom backend code, but use a secure shared database and authentication. Browser-only/local storage is not suitable as the system of record for two shops.
- Prefer managed services with free tiers for a pilot, but verify current limits, backup policy, data retention, and overage/billing behavior before selecting providers. “Free” is subject to provider terms and usage limits.
- Candidate direction: static/edge-hosted web app plus managed database/auth (e.g. Vercel or Cloudflare hosting with a managed database/auth provider). Choose only after checking requirements and current plans.
- Use environment variables for credentials. Never commit secrets, customer data, or real financial records.
- Enforce access rules in the backend/database, not only by hiding UI elements.
- Use the purchased domain for the public site and dashboard route/subdomain after deployment setup is agreed.

## Delivery phases
### Phase 1 — Confirm requirements
Confirm current service rates, laundry-by-kg pricing, units, shop hours/phones, payment methods, default due-date rules, pickup/delivery and cross-shop handoff rules, printer format, and any tax/invoice requirements.

### Phase 2 — Build order core
Implement authentication, shop selection, customer lookup, order entry, unique receipt IDs, order search/status, payment recording, and a print-friendly slip. Test with sample data only.

### Phase 3 — Finance dashboard
Add expenses, daily and shop-wise summaries, outstanding balances, filters, exports, and backup/recovery checks.

### Phase 4 — Public website and order requests
Build the website, connect domain, and route online requests into the same order system.

### Phase 5 — WhatsApp and Google Business Profiles
Start with prefilled/manual WhatsApp flow; evaluate official automation and costs later. Resolve access and correct duplicates/listings in Google Business Profiles after the core system is stable.

## Decisions still needed
- Verify domain spelling: `laundrystations.in` versus earlier mention `laundrystation.in`.
- Confirm all price-card rates and billing units.
- Confirm phone numbers, shop hours, payment methods, advance/credit rules, and due-date defaults.
- Confirm which user account should be the owner/admin and whether both users can edit/cancel any order.
- Confirm if clothes can be picked up or delivered from a different shop than the one that received them.
- Confirm printer connection/model and slip size later, when printer work begins.
- Confirm tax/GST invoice requirements with the business owner/accountant before production billing.

## Working rules for coding assistants
- Read this file and inspect the existing project before making changes.
- Keep implementation aligned with the agreed first-release scope; ask before introducing paid services or changing access/data policies.
- Make changes in small, reviewable steps and explain how to run them.
- Use sample records only in development; never invent production prices or addresses.
- Do not expose credentials or customer information in logs, screenshots, commits, or public pages.
- Do not deploy or connect real customer data until authentication, access controls, backups, and the business owner's approval are in place.

## Public website plan
The website is a distinct customer-facing experience that shares the same backend and order records as the dashboard. It should be mobile-first, fast, readable, and easy to use for local customers.

### Suggested pages/sections
- **Home:** Laundry Station identity, short value proposition, prominent Call/WhatsApp and pickup-request actions.
- **Services and prices:** laundry by kg, dry cleaning, steam ironing, shoe laundry, upholstery/home furnishing, express service, add-ons, and packages. Publish prices only after the owner confirms the current rate card and units; mark inspection/starting prices clearly.
- **How it works:** explain drop-off or pickup request, order confirmation, processing, ready notification, and collection/delivery.
- **Locations:** separate cards for Mussoorie Road and Canal Road, each with its confirmed address, phone, hours, and map/directions link when verified.
- **Pickup/order request:** short form for name, phone, preferred shop, address/area if pickup is requested, service category, preferred pickup time, and notes. Do not make customers enumerate every garment or final price online in the first release unless the owner confirms that process.
- **Contact/FAQs:** business hours, accepted payment methods, approximate turnaround guidance, delivery/pickup area and terms, garment-care questions, and contact options.
- **Reviews:** link to the correct location profiles after the Google Business Profile locations are verified; do not embed or promise review functionality before then.

### Customer journey and order handling
1. Customer visits the website on a phone and chooses Call/WhatsApp or submits a pickup/order request.
2. A submitted form is saved as a **request / awaiting shop confirmation**, not silently treated as an accepted order or final quote.
3. The dashboard shows new requests in a clearly visible queue with source `Website`.
4. Shop confirms service, item details, price, shop responsible, pickup/delivery arrangement, and due date with the customer.
5. On confirmation, create/convert it into the normal order flow and generate the unique order/receipt number.
6. Shop can share the confirmed summary or receipt via a prefilled WhatsApp message. The website must clearly distinguish request confirmation from order acceptance and final price.

### Website requirements and safeguards
- Use the registered domain after verifying whether it is `laundrystations.in` or `laundrystation.in`.
- Keep customer-facing pages public, but keep all dashboard routes and customer/order data private behind authentication and backend access rules.
- Validate form inputs, normalize Indian phone numbers, provide clear success/error states, and protect the request form from spam (rate limits or a lightweight anti-spam check).
- Collect only information needed to respond to the request. Explain that submitting a request does not finalize price or pickup until the shop confirms.
- Add page title/description, social preview, accessible colors/text, and local search basics (accurate business name, service areas, location details). Avoid publishing unverified hours, pricing, or claims.
- Public website must not expose order search by guessable receipt number. If customer-facing tracking is added later, use a secure, unguessable link or phone verification.

### Website release sequence
1. Publish static information pages and click-to-call/WhatsApp links using confirmed business details.
2. Add the request form and dashboard queue only after backend, spam controls, and access rules are ready.
3. Add customer tracking, online payment, or fully automated WhatsApp only after the owner approves the exact workflow and any ongoing fees.
