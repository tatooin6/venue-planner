# Sprint A: Tickets 002–006

## Assessment

Work started on `feature/02_to_08` with a clean working tree. README and
ARCHITECTURE were reviewed; no applicable AGENTS.md was found. Ticket 001's
foundation is present: React/Vite SPA, AuthProvider and guarded `/app`,
LayoutTemplate domain, Zustand editor, LayoutRepository/Supabase implementation,
two immutable layout migrations, JSON validation/import/export, PDF/QR,
CI and Vercel SPA configuration. Production deployment was not reverified.
There is no prerequisite blocker for these changes.

The project uses npm/package-lock, Vitest's Node environment, oxlint, strict
TypeScript and Tailwind/native controls. There is no shadcn/ui or DOM interaction
test environment. No dependencies were added. No generated Supabase database
types are maintained. The unused Venue type previously placed under the layout
editor is now integrated into the venues feature with nullable descriptions.

## Delivered changes

- 002: TicketSpike moved to dev-tools/TicketPreview. Sample labels replace
  experimental terminology. PDF construction is testable separately; QR and PDF
  remain available in the editor.
- 003: `20261221170000_create_venues.sql` adds UUID identity, auth user ownership,
  nonblank name, nullable description, timestamps, owner index, updated_at trigger
  and four authenticated ownership policies. Historical migrations are unchanged.
- 004: Venue/CreateVenueInput/UpdateVenueInput and the exact five-operation
  repository contract. Supabase details stay in the implementation. Database
  auth.uid() supplies ownership; arbitrary runtime input fields are excluded.
- 005: protected `/venues`, loading/empty/error/retry/list states, name and optional
  description cards. Layout counts are omitted because legacy venue_id does not
  establish a reliable association. Open is disabled pending a detail route.
- 006: shared inline create/edit form, required trimmed name, nullable description,
  prefilled edit fields, pending lock, cancellation, retained input after errors,
  persisted response reflected in the collection and success feedback. No delete UI.

## Database status and security validation

The migration has NOT been applied locally or remotely. No database was reset,
no migration history repaired, and no existing records changed. It depends on
`public.set_updated_at()` from migration 001. Existing layouts are unaffected.

Static review: SELECT/DELETE use auth.uid() = user_id; INSERT uses WITH CHECK;
UPDATE has both USING and WITH CHECK. All policies target authenticated. This
blocks cross-owner writes and ownership reassignment; anonymous callers have
no matching policy. Application operations use only the publishable client.

Actual database/RLS integration tests were NOT run. Docker daemon was unavailable
and psql was absent. Mocked repository tests do not establish RLS enforcement.
Before release, validate the migration and the two-user cases below in an isolated
Supabase environment. Applying to a linked remote project needs separate explicit
authorization; do not run db push as part of this implementation.

## Validation

Baseline: `npm run lint`, `npm test` (5 tests), `npm run build` passed.
The same commands passed sequentially after tickets 002, 003, 004 and 005
(5, 5, 17 and 17 tests respectively), and after the initial 006 implementation.
Final results are reported in the implementation response.

Automated coverage includes layout-definition regressions, mocked repository
operations/failures, normalization and owner-payload exclusion, static form
rendering/prefill/escaping, initial page rendering, mocked auth service behavior,
and real QR generation embedded in a PDF. Static React rendering does not execute
effects or form interactions. Interactive create/edit/cancel/error/retry behavior,
router session redirects, remote layout persistence and PDF download need the
manual checks below. No end-to-end browser tests were executed.

The large JavaScript chunk warning existed in the baseline production build and
remains. It does not fail the build. Bundle splitting is outside this sprint.

## Manual verification

1. In an isolated Supabase instance, apply migrations in order (001, 002, then
   20261221170000). Inspect venues columns, owner index, RLS policies and trigger.
   Confirm existing layout data survives. Do not reset an existing database.
   Use the CLI's normal migration workflow only after verifying the target and
   obtaining any required authorization for remote changes.
2. Configure the existing publishable environment variables. Run `npm run dev`.
   Visit `/venues` signed out: expect `/login`. Sign in: navigate to Venues from
   the editor and refresh `/venues` to check SPA routing.
3. With no records, confirm the empty state; then create persisted venues. Check
   loading with network throttling and error/Retry with a failed read request.
4. Select + New Venue. Try blank and whitespace-only names. Save a valid name
   with optional description. Confirm one request while pending, success feedback,
   card appearance and persistence after refresh. Blank description must be null.
5. Edit a card: confirm prefill, update name/description, save and refresh. Cancel
   another edit and verify no write. Simulate a failed mutation; confirm input
   remains and resubmission works after network recovery.
6. Use two separate authenticated clients A and B with publishable credentials.
   Create one venue each. Confirm each list contains only its owner's records.
   From A, query B's ID (expect no row), update/delete B's ID (expect no affected
   row), INSERT with B's user_id (expect RLS error), and update A's user_id to B
   (expect RLS error). Confirm B's row and ownership remain unchanged. Repeat
   private reads/writes signed out and verify no access. Check updated_at advances
   on an authorized edit. Also verify A cannot change B through the UI.
7. At `/app`, create tables/chairs, drag, save, reload and reopen. Export/import
   JSON and confirm layout data and positions survive.
8. In Ticket preview (development tool), confirm the QR appears. Generate PDF,
   open the downloaded sample-ticket.pdf and inspect Sample Event, Sample Guest,
   Table 4 and QR. Scan the QR to confirm its token matches the PDF token.

## Pending work

Remote migration and isolated database security execution; interactive smoke
checks; venue details; meaningful layout associations/counts. Delete UI, layout
assignment, events, duplication and dashboards are deliberately excluded.
No commits, pushes, merges or deployments were performed. The release workflow
remains main → successful CI → Vercel deployment → smoke tests, separately authorized.

## Final quality gates

- `npm run lint`: passed.
- `npx tsc -b`: passed (also included in the build script).
- `npm test`: passed, 25 tests across 6 files.
- `npm run build`: passed; pre-existing chunk-size warning remains.
- `git diff --check`: passed.
- PostgreSQL migration execution, live RLS integration and browser smoke tests:
  not executed, as detailed above.
