# KnotOS — AGENTS.md

**For every AI coding agent and human contributor.** Read `ARCHITECTURE.md` first; it is the authoritative schema, naming, API, seed and QA contract. Do not redesign it. This file is the execution policy. CODEVERSE 2.0, The Royal Knot, VIT Bhopal. Feature freeze **06:00 IST, 29 Nov 2026**, submission **09:00 IST**.

## 1. Non-negotiable instructions

- Stack: React/Vite/TypeScript/Tailwind/Supabase PostgreSQL/Auth/Storage/Recharts/Vercel; React Router and Supabase JS SDK. No microservices, Express, Next, Prisma, Redux, paid APIs, OCR or extra dependencies without M1 approval.
- All features use `weddings.id` as `wedding_id`. Never introduce another client/wedding mapping or duplicate data store. Use shared types (`src/types/database.ts`, `domain.ts`), Supabase singleton and CSS tokens. All scoped reads/writes filter `wedding_id`; related child IDs must be verified. No mock fallback or fake dashboard statistics.
- Money is integer paise; timestamp/date rules are in ARCHITECTURE. No frontend-only accounting or status mutation. Confirmation, award selection and finance writes are atomic RPCs; lock wedding row first. Keep payment refs/idempotency keys stable across retries. Do not let client insert ledger, award, milestone or task records. No deletes or edits of immutable finance/signed records.
- Staff RLS is mandatory. Public agreement/RSVP use hashed tokens via narrowly scoped RPCs. Never expose service-role keys, real contacts, raw tokens, passwords or `.env.local`. Never disable RLS to fix UI. Never log sensitive data. Don't claim certified signature or actual payment processing.
- Only edit assigned paths. No unrelated rewrites, formatting churn, package updates or shared file changes. Ask M1 for shared schema/type/router changes, then continue with owned files. Use exact page filenames and service contracts from ARCHITECTURE. Default-export route pages. Reuse shared UI components or simple native controls until M4's components are merged.
- Read existing code before editing. Implement one coherent vertical slice, run typecheck/build, inspect diff, and report precise changes. Do not claim deployment, tests or DB migration succeeded without evidence. No unfinished placeholder in P0 route on main; if feature incomplete, state it explicitly and hide unfinished navigation only with M1 approval.

## 2. Ownership and branch rules

| Member | Branch | Owns | First deliverable |
|---|---|---|---|
| M1 (architect/integrator) | `feat/core` | bootstrap, shared schema/types, Auth, CRM, agreement, confirmation/tasks, router, deployment, seed orchestrator | migration 001 + env + route stubs + typed service signatures; share immediately |
| M2 | `feat/vendors-live` | `features/vendors/`, migration 003, `scripts/seed-vendors.mjs` | 3 quotes → award RPC → actual live schedule/check-in/incident screens |
| M3 | `feat/finance` | `features/finance/`, migration 004, `scripts/seed-finance.mjs` | payment cap/idempotency → reconciliation → founder dashboard |
| M4 | `feat/ui-guests` | layouts, UI components, styles, `features/guests/`, migration 005, `scripts/seed-guests.mjs`, docs QA/demo | shell and shared UI first; RSVP; smoke tests and slides/pitch |

M1 alone edits package/lockfile, config, main/App/router, shared `lib`, shared `types`, 001/002, README and architecture docs. M2/M3/M4 submit schema changes as explicit requests, never modify 001 after freeze without M1. M1 commits route placeholders at exact owned file paths initially; each owner replaces only their placeholders on their branch. Merge shared scaffold before branching; if branches already exist, rebase/merge main once. One Supabase project for integrated app, optional separate disposable dev project for destructive/concurrent tests. Only M1 applies shared migrations; developers provide reviewed SQL. Do not run `db reset` on integrated demo project.

Commit small with `feat(core): ...`, `feat(vendors): ...`, `feat(finance): ...`, `feat(guests): ...`. Push working increments early; merge one branch at a time, M1 runs build after each. Never force-push main. M1 resolves shared conflicts; owner resolves feature conflicts. If unavailable, commit isolated changes and notify M1 with branch/commit.

## 3. Immediate agent task orders

### M1
1. Bootstrap existing repo (do not overwrite working code), install agreed deps once, configure Vercel rewrites, AuthProvider/RequireStaff/Supabase singleton; add `.env.example` and gitignore. Create staff accounts via dashboard/admin.
2. Implement/apply 001 DDL+RLS/storage; review constraints and export shared types. Commit/push immediately; send branch, project URL and public anon key securely to teammates. Stub pages/router to allow parallel builds; never share service-role key.
3. Implement CRM form, consultation/proposal status, signed agreement link/receipt, 30-task + 3-milestone confirmation RPC (booking ledger inside), task board. Ensure auth gate except /login,/sign/:token,/rsvp/:token. Test repeated confirmation and failed deposit rollback.
4. Integrate other migrations in order 003/004/005 after 002; regenerate types, merge features, run seed; deploy Vercel and verify all deep links. Own final repository and submission. Do not implement teammates' screens unless agreed.

### M2
1. Implement `create_slot`, `save_quotation`, `select_quotation`, `check_in_vendor` contracts; all critical writes use same wedding lock. Use vendor slots with quotes keyed by vendor and category, not generic vendor selection.
2. Build vendor slot/quote entry and compare screen, side-by-side line/menu/per-plate/overtime/PDF. Select one winner and refetch; M3 consumes `awards.id`. Seed 18 slots and 3 catering quotes.
3. Build live timeline sorted by scheduled_at, actual check-ins with computed lateness and incidents with owner/resolution. Poll 15s and provide refresh. No external realtime dependency. QA two concurrent winners and duplicate check-in.

### M3
1. Implement immutable ledger and caps, replay/conflict behavior, extras/approval, invoice matching/approval, reconciliation aggregate functions. Do not write booking deposits outside confirm RPC. Coordinate award IDs with M2.
2. Build Finance page with 3 milestones, client extras, vendor advances/settlements, draft mismatch vs agreed amount, pending/approved, due dates. Form generates stable idempotency key/reference and handles error/retry.
3. Implement founder season revenue/cost/profit/due/vendor performance queries and Recharts dashboard, CSV. Use actual records, not chart mock data; label projected and finalized correctly. Test overpayment, duplicate refs, mismatches, cross-wedding. Seed demo and 24 summary finance via shared orchestrator.

### M4
1. Commit shared tokens/shell/layout/components promptly; communicate export names. Keep responsive and readable. Don't block others on a component kit: provide native fallback and minimal styles.
2. Build guest CRUD (create/edit limited fields), RSVP link/response, summary counts, public mobile page. Seed 100 parties. Ensure public token is scoped and guest count cannot exceed party size.
3. QA incognito + mobile, record pass/fail in docs/QA.md, screenshot real app. Create presentation and demo script, align with 6 AM freeze. Prioritize connected story and evidence over visual effects. Presentation should cover problem, solution, architecture, demo, measurable outcomes from seed, constraints/next steps.

## 4. Sprint clock (IST; starting around 02:14)

These are team targets, not organizer changes. The official schedule includes jamming 02:30–03:30; confirm participation expectations with organizers and preserve coding coverage where permitted. If time slips, reduce visual/optional scope, not data correctness.

| Time | Gate |
|---|---|
| 02:14–02:30 | Freeze architecture/ownership, M1 shares schema + routes/types contract; M4 shell stub; start independent feature work |
| 02:30–03:30 | M1 migrations/Auth/confirmation; M2 quote RPC + compare; M3 ledger/reconciliation; M4 UI shell/RSVP (adapt to jamming attendance) |
| 03:30–04:30 | First working vertical slices: create/sign/confirm, award, finance, guest; run build on each branch; merge shared contracts |
| 04:30–05:15 | Integrate main, apply reviewed RPC migrations, seed W01 + 24 summaries, Vercel preview; M4 starts end-to-end QA/presentation |
| 05:15–05:45 | Fix P0 failures, race/RLS smoke tests, verify 25 rows and reconciliation totals; capture real demo/screenshots |
| 05:45–06:00 | Freeze stable main and deploy; record commit SHA, URL, known issues, demo credentials separately; final build/incognito test |
| 06:00–08:15 | No new features; only blocking fixes if needed, polish presentation and README, rehearse 3–5 min demo |
| 08:15–08:40 | Upload repository, prototype URL and presentation per organizer process; verify links/permissions |
| 08:40–09:00 | Submission buffer; verify receipt/confirmation where available |

If time compressed: keep core flow real (CRM/sign/confirm, quote award, live check-in, invoice/ledger, 25-wedding dashboard), drop decorative animations, advanced filters, realtime sockets, PDF upload polish, bulk guests. Use typed signed receipt and manual quote entry. Public RSVP remains a simple form. Do not replace backend with fake local data. If a required feature cannot be finished, disclose it in README and presentation.

## 5. Agent kickoff and handoff

Paste this instruction into any coding agent, replacing M# with your member number:

> Read ARCHITECTURE.md and AGENTS.md completely. You are M#. Inspect current repo and git status. Implement only the files assigned to M# and the exact schema/service/route contracts. Start with the first deliverable, then vertical-slice UI. Keep wedding_id shared; use real Supabase data and transaction RPCs. Do not add packages or edit common files; request changes from M1. Run npm run build and relevant smoke tests. Commit focused changes. Report changed files, migration/functions, test results, dependencies on teammates and blockers. Do not claim unrun tests passed.

At each gate, report: branch + commit SHA; completed working path; migrations/RPCs ready or not; `npm run build` result; QA evidence; blocked dependency; next action. Send to team chat. M1 shares actual applied migration list and generated type commit. If a coding agent proposes a new stack/schema, reject and restate contract. Use free/light agents for UI boilerplate; reserve stronger reasoning for SQL invariants, merge conflicts and debugging. Never allow two agents to edit the same files simultaneously.

## 6. Demo order (M4 coordinates; M1 drives)

1. Login and founder overview (25 weddings, two loss-making, due/overdue). Explain all data is fictional, profit projected vs finalized.
2. Create a fresh enquiry with date outside seeded season filter; consultation/proposal, issue signed link, open public page, type signer/consent. Confirm booking deposit; show 30 tasks + 3 milestones and safe replay.
3. On showcase W01 compare three catering quotes; show existing winner and closed competitors; demonstrate fresh selection in another slot on disposable wedding if needed. Show late DJ, florist generator and bridal car incident; record check-in or resolve issue.
4. Finance: 60 extra plates → ₹7.2L vendor cost/₹7.8L client charge; draft invoice mismatches ₹0.8L; fix/approve; show ₹40.8L remaining and safe duplicate-payment rejection (use disposable case or explicitly state demo changes ledger). Show season profitability and CSV.
5. Guest RSVP 400 invited, 300 accepted; submit one pending party via public link, verify counts. Explain RLS, shared wedding ID, atomic transaction design. Show live deployment and GitHub commit.

Do not present simulated seed outcomes as real business metrics. Keep initial showcase stable for judging; rehearsal uses separate dev/disposable rows. Verify organizer-specific submission process separately (PDF specifies deliverables/deadline, not submission portal instructions).
