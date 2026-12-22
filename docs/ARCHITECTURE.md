# Architecture

The walking skeleton deliberately keeps the editor independent from Supabase:

```text
React and React Konva
          |
          v
Zustand editor state
          |
          v
LayoutRepository interface
          |
          v
SupabaseLayoutRepository
          |
          v
Supabase Data API / PostgreSQL JSONB
```

React components read and mutate the Zustand store while editing. Konva drag events only update that in-memory domain state. A remote write happens only when the user chooses **Save Layout**.

`LayoutRepository` defines the persistence boundary. UI and editor state never call `supabase.from(...)`. `SupabaseLayoutRepository` is the only implementation that knows the Supabase API and maps database rows into domain `LayoutTemplate` objects. A future repository can implement the same interface without rewriting the canvas/editor.

`LayoutDefinition` is an explicit serializable domain format. It is stored directly in `layouts.definition` as JSONB, exported to a JSON file, and validated before import. It is not a serialized Konva stage.

## Authentication

`AuthProvider` subscribes to Supabase Auth session changes. Router guards redirect unauthenticated users away from `/app`; Supabase RLS independently limits every `layouts` query to the authenticated row owner. The browser receives only the publishable key.

## Deployment

Vite produces static files in `dist`. `vercel.json` rewrites every requested route to `index.html`, allowing React Router to resolve SPA routes such as `/app` after a direct visit or browser refresh.

## Venue management

`/venues` uses the same session guard as `/app`. Protected content remounts when
its authenticated user changes, discarding the previous user's local view state.
`VenuesPage` loads records through `VenueRepository`; the reusable inline
`VenueForm` handles input and pending/error feedback. No component queries the
`venues` table directly. `SupabaseVenueRepository` maps snake_case records to
`Venue` and implements list, lookup, create, update and delete. Its singleton
uses the existing authenticated browser client, matching the layout repository.

Ownership is omitted from write payloads. PostgreSQL assigns `auth.uid()` and
RLS checks ownership for every operation, including both the previous and next
row on update. Names are trimmed and required; blank descriptions become null.
Partial updates preserve omitted fields. Inaccessible lookups return null;
persistence errors propagate. The public repository contract is unchanged.

The existing layout `venue_id` is legacy text with a placeholder default and no
foreign key. This sprint does not assign layouts to venues or infer counts.
Venue detail navigation is reserved for a future ticket; Open is disabled with
an explanation. The layout editor remains at `/app`.

The sample PDF/QR tool lives under `features/dev-tools` and is clearly labeled
as a development tool. It remains available in the editor. It does not create
real tickets or implement ticket validation.
