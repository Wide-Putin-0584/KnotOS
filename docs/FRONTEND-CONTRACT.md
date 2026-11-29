# Frontend handoff
Base: dcec5d6; submitted main is preserved by codex/shortlisted-preserved.
Design worktree: ../KnotOS-frontend-design, branch codex/frontend-design.
Functionality: codex/m4-functionality. Do not merge into main.

Codex owns migrations, scripts, src/types, src/lib, src/app and feature services.
Antigravity owns src/styles.css, src/components/ui and visual layout changes.
Guest pages and layout navigation are initially delivered by Codex; merge the functionality commit before editing those pages. Do not concurrently edit these files.

Routes remain /weddings/:weddingId/guests and public /rsvp/:token.
GuestsPage and RsvpPage default export. GuestStats accepts {weddingId:string}.
Guest services: listGuests(weddingId), createGuest(weddingId,input), updateGuest(weddingId,id,patch), deleteGuest(weddingId,id), issueRsvpLink(weddingId,id), setRsvp(weddingId,id,input), getPublicGuest(token), submitRsvp(token,input), guestStats(rows), exportGuests(rows).
All async services return database records or throw Error. UI must display errors and refetch following writes.
GuestInput: name, optional phone/email/meal_preference/notes; party_size; side (bride/groom/other); category (family/friends/vip/other).
RSVPInput: rsvp (accepted/declined), attending_count, optional meal_preference.
Statistics are invited party sizes, confirmed attending counts, pending and declined party sizes. No synthetic counts.
Tokens are returned only when issued, never logged/persisted by frontend. Reissuing invalidates old links. Public reads exclude contact details, notes and unrelated records.
Deletion is explicitly authorized in this task and uses a staff-only wedding-scoped RPC, overriding the earlier no-delete MVP decision.
