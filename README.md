# KnotOS local demo

Run `npm install` and `npm run dev`, then open the Vite URL. Use `npm run build` for the production bundle. The demo starts with three fictional weddings and stores changes in this browser under `knotos.demo.v1`.

Open **Wedding studio → New enquiry**, issue the agreement, and open its signing link in the same browser. Signing creates the 30-task checklist. The wedding tabs connect vendor selection, scheduling, check-ins, invoices, payments and guests. **Profitability** shows the portfolio totals. Aditi & Rohan has a signed agreement, a catering award, a booking receipt and competing floral quotes ready to demonstrate.

The following setup notes describe the earlier Supabase backend for developers. The local prototype runs independently of that backend.

## Requirements and local setup

- Node.js 20+
- A Supabase project with email/password authentication enabled

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Supabase anon/publishable key). These are public browser configuration values. Never set a service-role key in any `VITE_` variable or commit secrets.
3. In Supabase **SQL Editor**, run `supabase/migrations/001_schema.sql`, then `supabase/migrations/002_core_rpcs.sql`, in that order. Both are initial-project migrations; don't rerun edited SQL over an already migrated shared database.
4. In **Authentication → Providers**, enable Email. In **Authentication → Users**, create each staff Auth account manually; self-registration is intentionally not provided.
5. In **SQL Editor**, insert each approved account into `public.staff_profiles` using that Auth user's UUID:

   ```sql
   insert into public.staff_profiles (id, display_name, role)
   values ('AUTH_USER_UUID', 'Staff Name', 'founder'); -- or 'planner'
   ```

   Use the same statement for each approved staff user. The role is an operational label; both roles have the same access. Do not create staff rows from the client.
6. Run `npm run dev`, open the Vite URL and sign in with an initialized staff account.

The first migration creates all 17 shared tables, constraints, staff RLS, and the private `wedding-docs` PDF bucket. The second creates M1 CRM/agreement/confirmation/completion RPCs. Applying the migrations has not been performed or runtime-validated from this repository environment.

## Commands

- `npm run dev` — development server
- `npm run typecheck` — TypeScript check
- `npm run build` — typecheck and production build
- `npm run preview` — serve the built app locally

## Team onboarding

Start from the shared scaffold and branch before editing:

- **M2:** `feat/vendors-live`; owns `src/features/vendors/`, `supabase/migrations/003_vendor_rpcs.sql`, and `scripts/seed-vendors.mjs`. Implement vendor slots/quotes/award selection and live schedule/check-ins/incidents using shared `weddings.id`, types, Supabase client, and exact RPC contracts in `ARCHITECTURE.md`. Do not edit migration 001/002 or shared types without coordinating with M1.
- **M3:** `feat/finance`; owns `src/features/finance/`, `supabase/migrations/004_finance_rpcs.sql`, and `scripts/seed-finance.mjs`. Implement ledger, extras, invoices, reconciliation, and founder reporting using the defined finance contracts. Booking payment creation remains solely in `confirm_wedding`.
- **M4:** `feat/ui-guests`; owns `src/layouts/`, shared UI components/styles, `src/features/guests/`, `supabase/migrations/005_guest_rpcs.sql`, `scripts/seed-guests.mjs`, and QA/demo docs. Replace the current minimal shell/tokens as needed while preserving route contracts; implement guest administration and public RSVP.

Read `ARCHITECTURE.md` and `AGENTS.md` before work. Each contributor should run `npm run build`, commit focused owned-path changes, and send M1 their branch/commit, migration readiness, build result, and blockers. M1 reviews and applies migrations only in order: 001, 002, 003, 004, 005. Never use a service-role key in the browser or send credentials in source control/chat.
