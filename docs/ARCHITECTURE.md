# Architecture

Venue Planner is a React/TypeScript/Vite SPA with React Router's authenticated data
router, Supabase Auth, Postgres RLS, Zustand and React Konva. The browser receives
only the publishable key. Auth guards remount private content when the user changes.

## Persistence boundaries

Components and editor state depend on repository interfaces. Supabase-specific
queries live only in implementations using the shared authenticated client:

- VenueRepository → SupabaseVenueRepository → venues.
- LayoutTemplateRepository → SupabaseLayoutTemplateRepository → layout_templates.
- EventRepository → SupabaseEventRepository → events and event RPCs.
- ReservationRepository → SupabaseReservationRepository → reservation RPC.

Domain entities use camelCase and repositories map database records consistently.
Database errors propagate; inaccessible single-resource reads return null. No
service-role client or new dependency injection framework is used.

## Templates and editor

`/venues` manages venues. `/venues/:venueId` lists scoped templates with derived
capacity and create/edit/duplicate/export/import actions.
`/venues/:venueId/layouts/:layoutId/edit` loads a matching template; `new` is a draft.
`/app` remains an entry page and development PDF/QR preview.

LayoutDefinition is an explicit version-1 JSON domain, not Konva serialization.
The export envelope is `{ format: 'venue-planner-template', version: 1, name,
definition }`; raw legacy version-1 definitions are converted explicitly. Import
ignores file ownership/venue metadata. Invalid legacy associations remain visible
for correction before saving; ambiguous duplicate IDs require correcting the file.

The Zustand editor stores only in-memory domain edits. LayoutCanvas adapts it to the
controlled LayoutSurface renderer. Transformer scale is normalized into dimensions
and rotation in the domain. Selection and controls are not persisted. Tables have
unique positive numbers. Chairs reference a table; capacity is derived from valid
associations. Moving/rotating a table carries its chairs; resizing does not scale
chairs. Deleting/duplicating tables handles associated chairs and new unique IDs.
Stage, pillar and wall are geometric objects without capacity. Dimensions are at
least 20 units and at most 80% of the canvas; canvas dimensions are 100–4096 units.

## Events and reservations

`/events` and `/events/new` list/create events. `/events/:eventId` provides overview
and reservations. `/events/:eventId/layout` renders snapshot occupancy read-only;
`/events/:eventId/layout/edit` edits only event geometry in isolated component state.

The create_event RPC copies the persisted template under a lock and generates
EventTables atomically. Templates and venues use ownership-composite foreign keys.
Events preserve snapshots; source deletion is restricted. EventTables retain the
original table IDs and capacities, including zero-chair tables. Rendering/capacity
never reads live template definitions after creation.

Reservations count explicitly listed guests, not contacts. A narrow authenticated
RPC locks a table before counting/inserting guests; writes update a serialization
revision to reject stale transactions under stronger isolation. All four new tables
have owner RLS and no direct client write grants or policies. Overview uses one
statement snapshot. Geometry RPCs cannot change object/table/chair structure and
use optimistic event revisions. See [Events and reservations](EVENTS_RESERVATIONS.md)
for transaction details, limits, verification and release instructions.

## Historical migration and deployment

Migration 20261222120000 renames layouts to layout_templates, preserves legacy
venue text and recovers invalid associations into one deterministic venue per owner.
It is a breaking table rename for the old frontend and requires coordinated release.
The new events/reservations migration follows it without editing historical files.

Vite builds static assets in dist; Vercel rewrites SPA routes to index.html. Schema
application, merging to main, deployment and smoke tests require their separately
authorized release workflow. The PDF/QR preview remains a development tool, not a
real ticket/check-in workflow.
