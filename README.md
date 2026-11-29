<p align="center">
  <img src="public/assets/seven-knot-logo.png" alt="Seven Knot Logo" width="120" />
</p>

<h1 align="center">Seven Knot</h1>
<p align="center"><strong>A Unified Wedding Management Platform</strong></p>
<p align="center">Built by <strong>Team Panchayat</strong> at <strong>CODEVERSE 2.0, VIT Bhopal</strong> for <em>The Royal Knot</em>.</p>

---

## Live Demonstration

| Resource | Link |
|---|---|
| **Live Website** | [https://seven-knot.vercel.app](https://seven-knot.vercel.app) |
| **Source Code (Release)** | [https://github.com/Wide-Putin-0584/KnotOS/tree/release/seven-knot-final](https://github.com/Wide-Putin-0584/KnotOS/tree/release/seven-knot-final) |
| **Repository Root** | [https://github.com/Wide-Putin-0584/KnotOS](https://github.com/Wide-Putin-0584/KnotOS) |
| **Demo Access Instructions** | [Jump to Demo Access](#demo-access-instructions) |
| **Project Architecture** | [ARCHITECTURE.md](ARCHITECTURE.md) |

> **Brand Note:** **Seven Knot** is the official product name of the platform. `KnotOS` is retained strictly as the original GitHub repository and internal package identifier.

---

## Project Overview

Seven Knot is an end-to-end wedding operations workspace designed for luxury destination wedding agencies managing multi-day celebrations across Jaipur and Udaipur. It unifies client enquiries, consultation scheduling, electronic contract signing, automated task checklists, competitive vendor procurement, live on-site event execution, guest RSVP management, immutable financial ledgers, and season-wide profitability reporting inside a single PostgreSQL-backed application.

Every operational table shares a canonical `weddings.id` foreign key so client contracts, approved extras, vendor awards, invoices, guest attendance, and ledger settlements stay synchronized without duplicate spreadsheets or fragmented manual handoffs.

---

## Problem Statement

Luxury wedding planners at **The Royal Knot** coordinate 25+ multi-day celebrations per season, each involving 400+ guests and dozens of external vendors. Managing these workflows manually creates recurring operational friction:

- **Scattered spreadsheets and communication:** Leads, consultations, and client preferences live in separate chat threads and documents.
- **Manual wedding planning:** Coordinators recreate 30-step milestone checklists manually for every signed full-service client.
- **Vendor quotation comparison:** Multi-vendor catering, decor, and production quotes with different per-plate rates, overtime rules, and exclusions are difficult to compare side-by-side.
- **Last-minute operational problems:** Vendor delays, check-in gaps, and live run-sheet incidents lack a shared, timestamped command center.
- **Untracked expenses:** Last-minute extra banquet plates or operational additions often miss client re-billing or vendor settlement checks.
- **Financial reconciliation:** Discrepancies between quoted baselines, approved extras, billed invoices, and partial advances go undetected until after events close.
- **Guest and RSVP management:** Household capacities, dietary preferences, and attendance updates are tracked manually without capacity enforcement.

---

## Our Solution

Seven Knot consolidates every stage of the wedding agency lifecycle around a shared React + TypeScript workspace backed by Supabase PostgreSQL:

- **Single Source of Truth (`weddings.id`):** Composite `(wedding_id, id)` foreign keys bind agreements, tasks, milestones, vendor slots, quotations, awards, timeline events, check-ins, incidents, extras, invoices, payments, work logs, and guests to one canonical wedding record.
- **Atomic Database Workflows:** Booking confirmation, winning quote selection, extra charge approval, invoice matching, and immutable payment recording run through PostgreSQL RPC transactions using row-level locks (`FOR UPDATE`) and integer paise arithmetic.
- **Token-Scoped Public Portals:** Clients sign agreements (`/sign/:token`) and wedding guests respond to invitations (`/rsvp/:token`) over mobile-ready public pages backed by SHA-256 hashed tokens (`token_hash`) without requiring staff accounts.

---

## Key Features

### Client CRM & Consultations
- Manage enquiries, couple details, guest counts, budget targets (INR), source attribution, consultation scheduling, and stage progression (`enquiry` -> `consultation` -> `proposal` -> `confirmed` -> `completed`).
- Filter weddings globally across status stages or inspect individual celebration workspaces.

### Digital Agreements & Public Signing
- Issue client terms and contract totals linked to a time-bound hashed URL (`/sign/:token`).
- Record typed electronic acceptance with explicit consent, timestamped receipt generation, and immutable storage once signed.

### Automated Wedding Planning
- Atomically confirm weddings with booking deposit verification to generate **30 full-service** (or **10 day-of**) structured planning tasks plus **3 staged payment milestones** (`booking` 30%, `advance` 50%, `final` 20%).
- Prevent duplicate task or milestone creation across repeated confirmation retries.
- Track task owners, IST due dates, categories, and execution status (`to_plan`, `in_progress`, `blocked`, `done`).

### Vendor Procurement & Quotation Comparison
- Maintain a shared agency vendor directory alongside wedding-specific vendor service slots.
- Capture structured quotations with itemized line items, per-plate estimates, overtime hourly rates, menu scope, inclusions, exclusions, and private PDF uploads via Supabase Storage (`wedding-docs`).
- Compare competing vendor quotations side-by-side and atomically award a winning vendor while closing competing bids in the same transaction.

### Live Wedding Operations
- Coordinate multi-day event run sheets sorted chronologically in `Asia/Kolkata` (IST).
- Record vendor check-ins with server timestamps, automatic overdue/late detection based on expected arrival windows, 15-second live polling refresh, and incident escalation/resolution tracking.

### Payments, Invoices & Reconciliation
- Track client receivables (`booking`, `advance`, `final` milestones, and approved extras) and vendor payables (`vendor_advance`, `vendor_settlement`).
- Log additional expenses/extra plates with independent vendor cost and client billing rates, subject to explicit approval before reconciliation.
- Upload draft vendor invoices with optional PDF storage attachments and verify exact baseline + approved-extras alignment before unlocking final settlement.
- Enforce immutable ledger entries guarded by stable client idempotency keys and unique receipt/UTR references.

### Founder Profitability & Analytics
- Inspect agency-wide revenue, collected cash, receivables, vendor payables, internal labour costs, and net season profit (labeled clearly as **Projected** vs **Finalized**).
- Visualize Wedding Revenue vs Cost using Recharts bar charts and review vendor punctuality and incident performance.

### Guest Management & Public RSVP
- Manage guest households across `bride`, `groom`, and `other` sides and `family`, `friends`, `vip`, and `other` categories with dietary notes.
- Issue per-household tokenized invitation links (`/rsvp/:token`), automatically invalidating prior tokens on reissue or household deletion.
- Enforce attendance bounds (`attending_count <= party_size`) at the database constraint layer.

### Reports & CSV Exports
- Export season P&L breakdown CSVs (`seven-knot-season-YYYY-MM-DD-to-YYYY-MM-DD.csv`), agency snapshot CSVs from the dashboard, and filtered wedding guest lists (`seven-knot-guests.csv`).

---

## Screenshots

| Agency Dashboard | Wedding Workspace (`Aditi & Rohan`) |
|---|---|
| ![Seven Knot Dashboard](docs/screenshots/dashboard.png) | ![Aditi & Rohan Workspace](docs/screenshots/wedding-workspace.png) |

| Vendor Quotation Comparison | Live Event Operations |
|---|---|
| ![Vendor Quote Comparison](docs/screenshots/vendor-quotes.png) | ![Live Wedding Operations](docs/screenshots/live-operations.png) |

| Wedding Finance & Reconciliation | Agency Profitability & Analytics |
|---|---|
| ![Wedding Finance & Ledger](docs/screenshots/wedding-finance.png) | ![Founder Reports & Analytics](docs/screenshots/founder-reports.png) |

| Guest & RSVP Management |
|---|
| ![Guest & RSVP Management](docs/screenshots/guest-management.png) |

---

## Technical Architecture

```mermaid
flowchart LR
    U["Agency Staff & Guests<br/>Desktop / Tablet / Mobile"] --> V["React + Vite + TypeScript SPA<br/>(Hosted on Vercel)"]
    V -->|"Email / Password Session"| SA["Supabase Auth<br/>(auth.users + staff_profiles)"]
    V -->|"Typed Service Calls & Public Tokens"| RPC["Application Services & PostgreSQL RPCs<br/>(SECURITY DEFINER + Row Locks)"]
    SA -->|"JWT Claims & is_staff() RLS"| PG[("Supabase PostgreSQL<br/>17 Tables Anchored by weddings.id")]
    RPC -->|"Atomic Transactions & Reconciliations"| PG
    V -->|"Staff PDF Uploads & Signed URLs"| ST["Supabase Storage<br/>(Private 'wedding-docs' Bucket)"]
```

### Shared Identity & Transaction Consistency
- **Unified Foreign Keys:** Every operational table references `weddings(id)` and uses composite uniqueness `(wedding_id, id)` so child records (such as awards referencing slots/quotes or payments referencing extras/milestones) cannot be linked across different weddings.
- **Integer Paise Representation:** All currency values are stored as `bigint` (`money_paise`) and handled in TypeScript using validated integer paise formatted for `en-IN` INR display (`₹`).
- **PostgreSQL RPC Guards:** Multi-step state changes (`confirm_wedding`, `select_quotation`, `check_in_vendor`, `approve_invoice`, `record_payment`, `submit_rsvp`) lock the parent wedding row first (`FOR UPDATE`), validate transitions server-side, and preserve ledger immutability.

---

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS v4, React Router v6, Lucide React
- **Data Visualization:** Recharts
- **Database, Auth & Storage:** Supabase PostgreSQL, Supabase Auth, Supabase Storage
- **Hosting & SPA Routing:** Vercel (`vercel.json` SPA rewrites)

---

## Business Workflow

```text
Enquiry ──▶ Consultation ──▶ Agreement (/sign/:token)
                                │
                                ▼
                     Wedding Confirmation
              (Booking Deposit + 30 Tasks + 3 Milestones)
                                │
          ┌─────────────────────┼─────────────────────┐
          ▼                     ▼                     ▼
  Vendor Selection       Live Operations      Guest & RSVP Sync
 (Slots -> 3 Quotes   (Run Sheet -> Check-In    (/rsvp/:token &
   -> Atomic Award)     -> Late/Incidents)    Headcount Planning)
          └─────────────────────┼─────────────────────┘
                                ▼
              Financial Reconciliation & Ledger
         (Extras -> Draft Invoice Match -> Settlements)
                                │
                                ▼
                  Season Reports & CSV Exports
```

Guest management and public RSVP updates connect directly into planning readiness and catering/extra-plate reconciliation (such as comparing planned guest counts against confirmed attendance and additional banquet plates).

---

## Demo Access Instructions

Seven Knot is live at **[https://seven-knot.vercel.app](https://seven-knot.vercel.app)**.

Two dedicated fictional agency accounts are provisioned in Supabase Auth and `public.staff_profiles`:

| Role Label | Email | Display Name | Scope Verified |
|---|---|---|---|
| **Founder** | `founder@sevenknot.com` | Seven Knot Founder | Full agency read/write across CRM, vendors, guests, live ops, finance, and analytics |
| **Planner** | `planner@sevenknot.com` | Seven Knot Planner | Full agency read/write across CRM, vendors, guests, live ops, finance, and analytics |

> **Role Behavior Note:** As specified in [ARCHITECTURE.md](ARCHITECTURE.md), `founder` and `planner` are operational attribution labels (`staff_profiles.role`). Both authenticated staff roles share identical RLS and RPC permissions (`public.is_staff()`) in this MVP. Non-staff authenticated accounts and unauthenticated users cannot read or mutate internal staff tables.
>
> **Demo Credentials:** Passwords are intentionally excluded from GitHub, README, frontend bundles, and Vercel client environment variables. During evaluation, credentials are stored locally in the gitignored `.env.demo.local` file and supplied directly to evaluators.

---

## Demonstration Walkthrough (`Aditi & Rohan`)

To explore the connected workflow without creating clutter, open **`Aditi & Rohan`** (`00000000-0000-4000-8000-000000000900`) from **My Weddings** or the Dashboard:

1. **Signed Agreement (`Agreement` tab):** Review the contract value (`₹2,50,00,000`), signed acceptance timestamp, and immutable terms record.
2. **30 Planning Tasks (`Planning Tasks` tab):** Inspect the 30 automatically generated full-service checklist tasks spanning planning, venue, design, vendors, guests, event, and closure.
3. **Three Catering Quotations (`Vendors` -> `Catering` -> `Compare & record quotes`):** Compare `Royal Caterers` (`₹7,20,000`), `Heritage Foods` (`₹6,60,000` — lowest quote), and `Palace Dining` (`₹8,40,000`) side-by-side with per-plate, overtime, menu, inclusions, and exclusions. *(Note: `Aditi & Rohan` catering is kept open before awarding so judges can observe the 3-quote matrix or award live if desired.)*
4. **Live Wedding Timeline & Late Vendor Detection (`Live Operations` tab):** Review the 3-day run sheet, vendor arrival status (`Marigold Decor Studio` checked in), overdue arrival flags (`BeatRoute DJ & Sound` and `Rajputana Heritage Fleet`), and active incidents.
5. **Financial Reconciliation (`Finance` tab):** Review client milestones, approved vs pending extras, vendor invoice matching/discrepancy checks, and immutable ledger rows.
6. **Guest Attendance & RSVP (`Guests` tab):** View the seeded 6 fictional households (`21` invited, `9` confirmed, `9` pending, `2` declined) and capacity-enforced `/rsvp/:token` workflows.
7. **Founder Reports (`Reports` sidebar item or `/reports`):** Inspect season Revenue vs Cost charts, wedding-level margins, upcoming dues, vendor reliability, and CSV export (`Export season CSV`).

### Warning: Actions That Modify Shared Demo Data
If you demonstrate interactive mutations live on the shared database, keep these database rules in mind:
- **Irreversible lifecycle transitions:** Selecting a winning vendor quote closes competing quotes and creates a vendor award; approving extras or invoices and recording payments append immutable records; confirming a new wedding generates permanent wedding, milestone, and task rows (`weddings` cannot be hard-deleted).
- **Recommended Safe Demo Practice:** Use a temporary guest household (or a separate QA wedding such as `Zoya & Aarav QA`) when demonstrating guest link issuance, live RSVP submission, or payment recording so `Aditi & Rohan`'s initial showcase state remains clean between judging rounds.

---

## Local Installation

### Prerequisites
- Node.js 20+
- A Supabase project with Email/Password authentication enabled (for new standalone setups)

### Setup Steps

```bash
# 1. Clone the repository and switch to the final release branch
git clone https://github.com/Wide-Putin-0584/KnotOS.git
cd KnotOS
git checkout release/seven-knot-final

# 2. Install dependencies
npm install

# 3. Configure environment variables (uses public Supabase URL + anon/publishable key only)
cp .env.example .env.local
```

Edit `.env.local` with your Supabase project values:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-or-publishable-key
```

### Database Migrations (Fresh Supabase Project Only)
Apply the SQL files in **exact order** (`001` -> `005`) via Supabase SQL Editor or CLI:

1. `supabase/migrations/001_schema.sql` — Tables, constraints, `is_staff()` RLS policies, private `wedding-docs` Storage bucket
2. `supabase/migrations/002_core_rpcs.sql` — CRM, agreement issuance/signing, booking confirmation & tasks RPCs
3. `supabase/migrations/003_vendor_rpcs.sql` — Vendor slot, quotation save, atomic vendor award & check-in RPCs
4. `supabase/migrations/004_finance_rpcs.sql` — Extras approval, invoice matching/approval, immutable payment ledger & reconciliation RPCs
5. `supabase/migrations/005_guest_rpcs.sql` — Guest CRUD, SHA-256 RSVP link rotation & public RSVP submission RPCs

Then create staff auth users in **Supabase Dashboard -> Authentication -> Users** and register their `id` in `public.staff_profiles`:

```sql
insert into public.staff_profiles (id, display_name, role)
values ('AUTH_USER_UUID', 'Staff Name', 'founder'); -- or 'planner'
```

> **Important:** Migrations `001`–`005` are already applied to the shared demonstration Supabase project. **Never run `supabase db reset` or re-apply modified migrations against the shared demo database.**

### Development, Typecheck & Build Commands

```bash
npm run dev        # Start local Vite development server
npm run typecheck  # Run TypeScript typechecking (tsc -b --pretty)
npm run build      # Verify TypeScript and build production bundle to dist/
npm run preview    # Preview the built production bundle locally
```

---

## Security & Data Integrity

- **Staff Authentication & RLS:** All 17 tables have Row Level Security enabled (`public.is_staff()`) and explicit column-level update grants for authenticated staff. Anonymous callers have no direct `SELECT`/`INSERT`/`UPDATE`/`DELETE` table privileges.
- **Private Document Bucket:** The `wedding-docs` Storage bucket is non-public (`public = false`) with 10 MB PDF size/MIME restrictions accessible only to staff.
- **Hashed Public Tokens:** Client agreement links (`/sign/:token`) and guest RSVP links (`/rsvp/:token`) store only SHA-256 `token_hash` digests in Postgres and rotate/invalidate older tokens immediately when reissued or when a guest household is deleted. Public RPCs return only narrowly scoped non-PII fields needed by the invitation or agreement view.
- **Key Hygiene:** Frontend configuration and Vercel environment variables use only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Service-role secrets are never bundled or committed.
- **Honest Scope:** Agreement signing is a consent-based electronic acceptance record (not a legally certified PKI/Aadhaar e-Sign service), and payments are manually reconciled receipt entries (not live payment-gateway transactions).

---

## Team Contributions

Built by **Team Panchayat** (CODEVERSE 2.0, VIT Bhopal):

| Track | GitHub / Branch | Implemented Scope |
|---|---|---|
| **M1 — Lead Architect & Integrator** | `@Wide-Putin-0584` (`Venky`, `integration-final`, `main`) | Database schema & RLS (`001_schema.sql`), core RPCs (`002_core_rpcs.sql`), Auth/Router architecture, CRM & Consultations, Agreement Portal, Automated 30-Task Confirmation, multi-module branch integration (`dcec5d6`, `4605ff7`), and M2/M4 release engineering. |
| **M2 — Vendor Procurement & Live Ops** | `pratik007`, `Venky-M2` | Vendor directory & slots, 3-quotation comparison matrix, atomic winner selection (`003_vendor_rpcs.sql`), multi-day live event timeline, late-vendor detection, and incident resolution (`33b311d`, `ca8de52`). |
| **M3 — Finance, Ledger & Analytics** | `@aaryan26bmr10023` (`member-3-finance`) | Client milestones, extras, vendor advances/invoices, immutable ledger reconciliation concepts, and Season Profitability Analytics (`dd51f6c`, `df99e7d`; unified onto `004_finance_rpcs.sql` in `dcec5d6`). |
| **M4 — Guest RSVP & Seven Knot Design** | `sukhad`, `codex/m4-functionality`, `codex/frontend-design` | Guest CRUD & SHA-256 public RSVP portal (`005_guest_rpcs.sql`), DB & API regression tests (`docs/QA-M4.md`), and the Seven Knot visual design system, brand assets, reusable UI library, and full responsive UI suite (`47c42ab`). |

*AI-Assisted Development Acknowledgment:* AI coding tools assisted with boilerplate generation, responsive styling, SQL invariant verification, and automated browser QA under continuous team architecture review and validation.

---

## Current Limitations & Future Scope

### Completed & Verified
- Full Supabase-backed CRM, electronic agreement signing, wedding confirmation (30 tasks + 3 milestones), vendor directory/3-quote selection, live ops run sheet/late detection/incidents, immutable finance ledger & reconciliation, founder season analytics + CSV export, and household guest RSVP portal deployed at **[https://seven-knot.vercel.app](https://seven-knot.vercel.app)**.

### Known Limitations & Honest Notes
- **Unified Staff Permissions:** `founder` and `planner` accounts share read/write RLS permissions in this MVP rather than enforcing separate financial approval RBAC boundaries.
- **Typography Fallback:** Body/UI styles specify `'D-Cooper'` with an automatic fallback to `'DM Sans'` because `D-Cooper` is not bundled locally or available on Google Fonts (`League Gothic`, `Bodoni Moda`, `Six Caps`, and `DM Sans` load via Google Fonts).
- **Non-Certified Sign/Payment Records:** Agreements record electronic acceptance timestamps and payments record external bank/UPI references rather than integrating third-party DSC e-Sign or payment gateway webhooks.
- **Bundle Size Warning:** Vite production builds produce a ~1.06 MB main JS bundle (Recharts + Supabase SDK) without route-level code-splitting yet.

### Future Scope
- Role-based approval limits separating planner drafts from founder-only financial sign-offs.
- Route-level lazy loading (`React.lazy`) to split Recharts and operational sub-views.
- Automated WhatsApp/email reminders for pending RSVPs and overdue milestone installments.
- Native Supabase Realtime subscriptions on live operations alongside the current 15-second poll fallback.
