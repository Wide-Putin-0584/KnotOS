# M4 validation — 29 November 2026

Submission preserved at dcec5d6 by codex/shortlisted-preserved. Integration base codex/integration-base. Functionality branch codex/m4-functionality. Design worktree ../KnotOS-frontend-design on codex/frontend-design.

Migration 005_guest_rpcs.sql applied successfully to the linked existing project. Migrations 001–004 were not changed.

Passed:
- npm run typecheck; npm run build; git diff --check.
- scripts/test-guests.sql: rollback-only database CRUD, response replay, attendance constraints, private-field exclusion, token rotation, wedding scope, nonstaff guard and anonymous privileges.
- scripts/test-guests.mjs: real staff login; guest create/edit/delete; public read and accept/decline through anonymous client; two concurrent identical responses; fresh independent client sees persisted response; over-party rejection; rotated-token rejection; anonymous direct reads/writes and create RPC denied.
- Existing finance read RPCs get_reconciliation/get_season/get_vendor_performance/get_upcoming returned successfully.
- Seed executed twice. Six households remain; actual totals: 21 invited, 9 confirmed, 9 pending, 2 declined. Confirmed counts actual attendees, so totals need not add to invited when an accepted party has fewer attendees.
- Browser navigation to protected guest route reaches login gate.

Not verified: authenticated browser CRUD, browser-refresh persistence, visual/mobile QA, CSV download in browser, full M1/M2/M3 mutation regression and deployment. API persistence is verified using a newly created client, not represented as browser-refresh testing.
Build warning: ~971 kB JS chunk; non-blocking.
No credentials, raw tokens or private API results are recorded here.
