# Laundry Station

A React and Vite project for the Laundry Station website and counter dashboard. See [PROJECT_PLAN.md](PROJECT_PLAN.md) for requirements.

## Run locally

Open this folder in VS Code and run these commands with Node.js 24.

```sh
npm ci
npm run dev
```

Open the localhost URL printed in your terminal. The home page lists services, both shops and a sample request form. The development dashboard is at `/dashboard`.

## Walk through a sample shift

1. Open the dashboard and choose either demo staff profile. The browser remembers the session for up to eight hours and the last shop selection until you clear it.
2. Choose the shop receiving the garments. Enter phone `0000000001` and select **Use Demo Customer**, or enter a fictional name. Add one or more garments or services, quantities or weights and sample unit prices. Select a due date. If you enter an advance, choose where it was received and enter a sample payment method.
3. Preview and save the sample order. Open its slip for browser printing, or check the WhatsApp draft link using fictional data. Search across both shops by receipt number or phone. Advance the status, review the history, or record a partial payment.
4. Go to **Finance**. Record a sample expense and check the date and shop filters, daily summary and CSV exports. Cancellations remove booked value and outstanding balance from the summary. Payments already collected remain cash movement. The sample workflow does not model refunds.
5. Submit a fictional request from the home page. In **Website requests**, review it, confirm the final order details and save it as a Website order. The queue marks the request confirmed only after the order is created.

The sample server holds records in memory. Refreshing the page keeps saved sample records. Restarting the dev server clears them. Demo profiles simulate staff attribution and session behavior on localhost. Use fictional data in every workflow. A build without environment variables contains the information site only.

```sh
npm test
npm run build
npm run preview
```

## Zero-cost pilot configuration

The proposed stack is Cloudflare Pages Free for hosting, Cloudflare Turnstile Free for public form checks, and Supabase Free for staff authentication and PostgreSQL. Cloudflare documents 500 free Pages builds per month and a shared Workers Free quota of 100,000 function requests per day. Supabase documents two Free projects per owner/admin, possible project pausing, and manual off-site backups. Review the full allowances and policies before provisioning. Keep each service on its free tier. The existing domain's registration and renewal are separate. Vercel Hobby is restricted to personal, non-commercial use.

- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Cloudflare Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/)
- [Cloudflare Turnstile plans](https://developers.cloudflare.com/turnstile/plans/)
- [Supabase Free plan and billing](https://supabase.com/docs/guides/platform/billing-on-supabase)
- [Vercel Hobby terms](https://vercel.com/docs/plans/hobby#fair-use-guidelines)

After the owner approves provisioning:

1. Create a free Supabase project. Apply the SQL files under `supabase/migrations` in order. Disable public signups. Create individual staff users and register each user's Auth UUID and display name in `public.laundry_staff`. Leave `can_cancel` off until the owner confirms permissions. Public and ordinary authenticated database roles cannot directly read the tables.
2. Create a free Pages project with `npm run build` as the build command and `dist` as the output directory. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as build variables when the live dashboard is approved. The publishable key is browser-safe. Never expose database credentials or server secrets through a `VITE_` variable.
3. For request intake, create a free Turnstile widget for the approved hostname. Set its public key as `VITE_TURNSTILE_SITE_KEY` at build time. Set `TURNSTILE_SECRET_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY` as Pages Function runtime variables, with both secret keys stored as secrets. The function verifies fresh challenges, validates the input, and sends an idempotent write to the database with per-address and per-phone limits.
4. Verify staff sign-in on both devices, sign-out and disabled-account behavior, both shops' reporting, cancellation permissions, duplicate retry protection, and that form submissions reach the queue without issuing an order receipt. Complete a recovery drill with sample data. Attach a verified domain only after approval.

The sample recovery test restores a disposable PostgreSQL instance and checks that staff records, receipts, payments, expenses and request links survived. For the free Supabase project, arrange regular encrypted off-site logical dumps. Follow the official restore guide using a separate approved test environment before using real records. Export CSVs for reporting. Use database dumps for recovery. [Supabase backups](https://supabase.com/docs/guides/platform/backups) · [Backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

Before deploying the order adjustments dashboard to an existing project, apply `supabase/migrations/202612100001_order_adjustments.sql`. In Supabase Auth, copy the confirmed owner's user UUID and substitute it below. The owner must sign out and back in to load the permission.

Before using the delete-order action on an existing project, apply `supabase/migrations/202612150001_delete_orders.sql` in the Supabase SQL Editor. The live `laundry_write` database function must be updated for deletion to appear to the staff dashboard.

Before using manual monthly billing on an existing project, apply `supabase/migrations/202612150002_monthly_billing.sql` in the Supabase SQL Editor. This adds monthly accounts, repeat visits, monthly payments, archive/continue controls, and the owner-only correction actions.

```sql
update public.laundry_staff
set can_manage_orders = true
where id = '<owner-auth-user-uuid>'::uuid and active
returning id, name;
```

Confirm the statement returns one row for the owner. In local sample mode, **Demo Owner** has this permission.

### Business details to confirm

- Staff names and who can cancel orders. Enter staff emails and passwords directly in Supabase.
- Verified contact numbers, hours, prices and units, and any quoted services. Apply confirmed public information in `src/businessDetails.js`.
- Payment and refund rules, default due dates, pickup area and whether clothes may be returned at a different shop. The form records a separate return location when staff enter one. It does not set a default due date.
- Printer model, paper size, GST/invoice requirements, exact domain spelling, and the verified Google Business Profile links for both shops. The receipt currently uses the browser's print layout and has no tax-invoice fields. Automated WhatsApp and profile edits are separate rollout steps.

## Data storage and recovery

- A hosted pilot uses one Supabase PostgreSQL database for both shops. The database records orders and their items, payments, expenses, website requests, receipt numbers, and who created or changed a record. Payments and expenses record the shop where the money moved.
- Supabase Auth identifies staff. Database functions check the staff allowlist before returning or changing records. On the public site, Cloudflare verifies Turnstile and submits requests through a private database function. No customer order lookup is exposed publicly.
- Draft orders stay in memory while staff switch dashboard sections. The browser remembers the last shop and, on a trusted device, can remember sign-in. Session storage holds retry IDs and hashed request fingerprints, with no plain-text order or customer details in those entries. If a browser tab is closed after a connection failure, search existing records before entering the order or payment again.
- Export CSVs for business reporting. Schedule encrypted database backups outside GitHub and rehearse restoring into a separate environment. The free plan calls for operating your own backups. The local sample server is temporary and resets when it stops.
