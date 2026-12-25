# Events and reservations: tickets 017–025

## Delivered scope

- 017: Event and EventTable domain and repositories; owned events/event_tables.
- 018: Name → Date → Venue → Layout Template → confirmation wizard with loading,
  empty/error states, filtered templates and guarded pending submissions.
- 019: creation RPC copies the currently persisted definition under a shared lock;
  the event snapshot is independent of future template changes.
- 020: tables generated from the snapshot with stable original IDs, unique numbers
  and capacities counting only chairs associated to each table. Zero-chair tables
  and layouts without tables are valid.
- 021: Reservation and Guest domain and owned persistence. Contact is required;
  only explicitly listed guests consume seats (including the contact if listed).
- 022: authorized atomic reservation RPC, row-level serialization, strict grants,
  rollback and idempotency. No reservation edit, cancellation or delete workflow.
- 023: consistent overview, capacity/reserved/available table and persisted guests.
- 024: guest add/remove, accessible insufficient-table choices, review/confirmation,
  input preservation on errors and refreshed availability after mutations.
- 025: event snapshot occupancy with labels and colors; explicit, isolated geometry
  editing, guarded navigation and optimistic revision checks.

## Routes and architecture

- `/events`: owned event list; `/events/new`: creation wizard.
- `/events/:eventId`: overview, reservations and reservation form.
- `/events/:eventId/layout`: read-only occupancy.
- `/events/:eventId/layout/edit`: event-specific geometry editor.

All routes use the existing auth guard and remount on user/event changes.
Navigation is available from `/app`, venues list and venue detail.
React components depend on EventRepository/ReservationRepository; only Supabase
implementations use the existing publishable authenticated client. No component
or Zustand store queries Supabase. EventTable and Guest are aggregate members:
EventRepository reads tables with overview; ReservationRepository writes guests
atomically with their reservation. They have no independent mutation repository.
Composite write RPC responses explicitly use `.single()`; scalar JSON overview
uses the regular response ([PostgREST representation](https://docs.postgrest.org/en/stable/references/api/resource_representation.html)). Overview is one database statement so counts,
guests and geometry share a statement snapshot. Refresh occurs after local writes,
when focusing the window, every 15 seconds and on explicit Refresh. This is polling,
not Supabase Realtime; the server always makes the final capacity decision.

LayoutSurface is controlled: definition, optional selection/transform callbacks
and occupancy overlays. Read-only does not subscribe to or mutate the editor store,
attach transforms, permit dragging or install delete handlers. LayoutCanvas remains
the Zustand adapter for template editing. Event geometry uses local component state
and the same transformation rules; it never loads event data into the template store.

## Schema and authorization

New migration: `20261223120000_events_reservations.sql`, after
`20261222120000_layout_templates.sql`. No historical migration was modified.

`events`: owner, venue, source template, independent layout_snapshot JSONB,
name, calendar date, revision and timestamps. Composite foreign keys require a
matching template, venue and owner. `event_tables`: event/owner, source_table_id,
number, capacity and reservation_revision (serialization token, not an occupancy
counter). `reservations`: event/owner/table, contact, creation timestamp.
`guests`: reservation/event/owner, name and ordered position.

All four tables enable RLS with authenticated owner-only SELECT. Direct INSERT,
UPDATE, DELETE and other privileges are revoked from PUBLIC/anon/authenticated;
there are no write policies. RPCs are the sole application write boundary.
SECURITY DEFINER RPCs have an empty search_path, qualified application/auth objects,
explicit auth.uid() checks and execute granted only to authenticated. The private
validation helper cannot be invoked by clients. Overview uses SECURITY INVOKER
and RLS. The frontend never receives privileged credentials.

All historical relationships use RESTRICT. A venue/template with events cannot
be deleted; repositories report a dependency error. Events, tables, reservations
and guests have no application deletion path. Account deletion is also restricted
by historical ownership. Archival/retention needs a separately designed workflow.

## Transactional guarantees

`create_event`: locks the saved template with FOR SHARE, validates the version-1
domain (finite supported values, dimensions, IDs, unique numbers, chair references),
copies its JSON and inserts every event table in the same transaction. No client
snapshot is accepted. Empty layouts produce zero tables, not fabricated capacity.
Invalid legacy templates must be corrected and saved before event creation.

`create_reservation`: authenticates owner/event/table, locks the event table FOR
UPDATE, counts persisted guests, checks capacity and inserts reservation + guests
atomically. The contact does not add an extra seat. Successful writes also advance
the locked table's reservation_revision. Under READ COMMITTED, a waiter observes
the committed rows before recounting. Under REPEATABLE READ/SERIALIZABLE, a stale
waiter encounters a serialization failure because the locked row was updated;
it cannot proceed using an older guest snapshot. There is no client write path
that can skip the lock or inflate capacity.

Both create RPCs accept a client-generated UUID request ID. Retrying the same
successful request returns the existing record; changing its payload is rejected.
UI refs block rapid duplicate submits, retain IDs for retries and replace IDs when
input changes. The UI refreshes availability after errors and preserves input.
Request IDs are not persisted across browser reloads: a new intentional form is a
new operation. Deadlock/serialization/network errors propagate and can be retried
with the same request ID. Reservation editing/cancellation/table changes are not
exposed, so no additional capacity transition exists in this delivery.

## Event geometry limits

Only x/y, rotation and dimensions of existing objects can change. Canvas size,
object IDs/types, table numbers/shapes, chair tableId and metadata remain fixed.
No add/delete/duplicate/reassignment controls exist in this mode. Database validation
compares the complete structural payload by ID and rejects structural changes,
even with a direct RPC call. It does not rebuild event_tables: identity and capacity
remain fixed, including when reservations already exist. Reservations and geometry
can operate concurrently because geometry cannot affect seat counts.

Optimistic event revision prevents overwriting another editor. A conflict keeps
local input and requires reloading the current event before retrying. Geometry
updates preserve the source template. Dirty drafts and pending saves block route
exit; beforeunload guards tab refresh/close. Browser confirmation depends on normal
browser rules. Corner resize and rotation reuse normalized domain transforms;
chairs follow table movement/rotation and do not scale on resize.

## Local verification and limits

Use Node 22.24.0 (CI major). `npm test` includes:

- PGlite executing all migrations and actual SQL/RLS/functions with authenticated
  and anonymous roles and an auth.uid() stand-in. Covers snapshot independence,
  table derivation, ownership, foreign keys, direct-write denial, exact/exceeded
  capacity, idempotency, validation, geometry revision/structure restrictions and
  injected mid-write failures proving rollback.
- Queued requests against one PGlite connection prove the tested sequential
  transactional behavior; they do NOT prove independent-session concurrency.
- Mocked Supabase repository contracts/errors and domain validation tests, plus
  the real Supabase client with mocked HTTP to verify singular RPC response headers.
- jsdom/React interaction tests for wizard, filtering, confirmation, insufficient
  choices, capacity errors/input preservation, pending duplicate prevention,
  overview and geometry navigation. Konva is mocked in DOM tests; rendering props
  assert read-only has no mutation handlers and occupancy labels/colors are supplied.
- Existing auth, layouts, venues and real PDF/QR generation regressions.

No real remote Supabase requests, independent PostgreSQL-session race tests, browser
canvas gesture tests or production smoke tests were executed. A local DOM is not
an end-to-end browser. No user browser was controlled. No dependencies were added.

### Recorded quality gates

Validated with Node 22.24.0. Baseline had 44 passing tests.

- `npm run format:files -- <explicit modified paths>`: passed, task files only.
- `npm exec -- prettier --check <same paths>`: passed.
- `npm run lint`: passed without warnings.
- `npm test`: passed, 86 tests in 15 files, including 16 new PostgreSQL integration
  tests and 12 new workflow interaction tests.
- `npm run build`: passed, including TypeScript. The pre-existing warning for a
  minified chunk larger than 500 kB remains (approximately 1.33 MB uncompressed).
- `git diff --check`: passed. Branch remains `feature/017_to_025`.

The delivery is locally validated; remote API/deployment and independent-session
race/real canvas gesture checks remain unverified. No commit, push, merge,
deployment or remote migration was performed.

### Independent-session race test (authorized isolated database)

1. Create an event table with two free seats. Open two SQL sessions with the same
   authenticated user's JWT claims and `SET LOCAL ROLE authenticated` inside BEGIN.
2. Session A: call create_reservation with two guests and a fresh request UUID;
   keep the transaction open.
3. Session B: call the same RPC/table with a different request UUID and two guests.
   It must wait on the event-table row.
4. COMMIT A. B must fail with insufficient seats under READ COMMITTED. ROLLBACK B.
   The overview must show exactly two guests and one reservation.
5. Repeat on a fresh event under REPEATABLE READ, establishing B's snapshot before
   A commits. B must fail serialization (or capacity if no stale snapshot), never
   overbook. Retry using the same request ID after rollback and fresh availability.
6. Test A rollback: B should then be able to reserve. Repeat a successful request ID
   and verify no extra reservation or guests. Never run fixtures in production.

## Migration and release checklist

Migration is prepared and tested locally only; remote application/history was not
queried or changed. The expected new pending migration is
`20261223120000_events_reservations.sql`; confirm actual remote history manually.
Keep any earlier unapplied migrations in chronological order.

1. Back up and verify the intended remote project and migration history.
2. Preview with `npx supabase db push --dry-run --remote`.
3. After explicit approval, apply using `npx supabase db push --remote`.
4. Deploy the matching frontend only after schema/RPC availability. The old venue
   and template frontend remains functional; the new event routes require this
   migration. Existing records/definitions are untouched. New RESTRICT foreign
   keys deliberately prevent deleting sources once events exist.
5. If migration fails, its explicit transaction rolls back. Fix with a new migration
   if a version has already been applied. Never reset or mark unapplied changes
   as applied. After events exist, do not drop their tables to roll back a frontend:
   roll back the frontend and retain schema/data, or use a reviewed forward fix.
6. Finish the authorized release flow: main → CI → Vercel → smoke tests.

### Manual smoke tests

1. Sign out and visit every event route; confirm redirect to Login. Sign in as A.
2. Create/save a venue template with tables and associated chairs, plus stage,
   pillar and wall. Include one zero-chair table. Create an event through all wizard
   steps and verify name/date/venue and exact per-table capacities.
3. Modify and save the original template, then reload the event. Its snapshot and
   capacities must remain unchanged. Attempt source deletion and expect a dependency
   error. A template from another venue/user must be rejected by the creation RPC.
4. Reserve a group; inspect Contact and Guests in the confirmation before saving.
   Verify only guests are counted, remove/add guest rows and check table choices
   update. Insufficient choices remain focusable and show an explanation.
5. Fill a table exactly, then attempt an extra guest from a stale second window.
   Expect rejection, retained form input and updated availability. Reload overview
   and inspect stored guest names, totals and occupancy. Test the race above.
6. Open Layout occupancy. Inspect every shape/chair and Empty/Partial/Full labels,
   attempt drag/delete and confirm no mutations. Create a reservation elsewhere;
   refresh/focus the view (or wait 15 seconds) and verify counts update.
7. Enter Edit event geometry. Drag/rotate/resize a table and inspect its chairs.
   Verify there are no structural editing controls. Leave with dirty changes and
   choose Keep editing, then Save. Reload and confirm geometry, reservations and
   capacities persist, while the source template is unchanged. In two editors,
   save one and verify the other's stale revision is rejected without losing input.
8. Verify A cannot read/write B's events/reservations or link a foreign table. Repeat
   via authenticated direct RPC clients, not only UI navigation.
9. Recheck venue create/edit, template editing/import/export/duplication and the
   existing `/app` development PDF/QR preview.
