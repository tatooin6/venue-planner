# Venue Layouts

Foundation for an application that manages reusable venue layout templates. It currently includes authentication, a JSONB-backed layout editor, client-side JSON import/export, PDF/QR generation, and Vercel SPA deployment.

## Stack

- React, TypeScript (strict), Vite, React Router, Tailwind CSS
- Zustand for editable canvas state
- React Konva for the interactive canvas
- Supabase Auth and Postgres Data API, behind repository interfaces
- jsPDF and qrcode, entirely client-side
- Konva

## Requirements

- Node.js 22 (same major version as CI)
- A Supabase project
- A Vercel account for production validation

## Local setup

1. Install the locked dependencies with `npm ci`.
2. Copy `.env.example` to `.env.local`.
3. In Supabase Dashboard, open **Connect** and copy the project URL and publishable key into `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Configure the Supabase CLI and follow the migration workflow below. For an existing database created manually, reconcile its migration history before applying pending files.
5. In Supabase Dashboard, create an administrator under **Authentication > Users > Add user** using email and password. Public sign-up is not implemented by this application.
6. Start the application with `npm run dev`.

The frontend only uses the Supabase publishable key. Never add the service-role key to a Vite environment variable.

## Commands

- `npm run dev` starts Vite locally.
- `npm run lint` checks JavaScript and TypeScript with ESLint.
- `npm run lint:fix` applies available ESLint fixes across the project.
- `npm run lint:files -- <path>` checks specific files; `npm run lint:fix:files -- <path>` fixes them.
- `npm run test` runs the small Vitest domain-validation suite.
- `npm run build` checks TypeScript with `tsc -b` and produces the production build in `dist`.
- `npm run preview` serves the latest build locally; open the URL printed in the terminal (usually `http://localhost:4173`).
- `npx supabase migration list` compares local and remote migration history.
- `npx supabase db push --dry-run --remote` lists pending migrations without applying them.
- `npx supabase db push --remote` applies pending migrations to the linked remote project.

## Vercel deployment

1. Push this single repository to your Git provider and import it in Vercel.
2. Use Vercel's detected Vite settings: build command `npm run build`, output directory `dist`.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in **Project Settings > Environment Variables** for Production (and Preview if desired).
4. Deploy.
5. In Supabase Dashboard under **Authentication > URL Configuration**, add the Vercel production URL to allowed redirect URLs if your Supabase project configuration requires it.

`vercel.json` rewrites all paths to `index.html`, so React Router can load and refresh `/app` without a Vercel 404.

## Manual production checklist

1. Verify private route redirects while signed out, then sign in.
2. Open a venue, create a template, add/transform tables and chairs, save and reload.
3. Duplicate and export/import a template and verify independent copies.
4. Create an event from the saved template, verify capacity, then change the source
   template and confirm the event snapshot stays independent.
5. Create reservations to the exact limit and confirm excess guests are rejected.
6. Reload event overview and occupancy. Enter/save/exit event geometry editing;
   verify capacities, reservations and source template remain unchanged.
7. Verify owner isolation with a second user and run the detailed
   [smoke and concurrency checks](docs/EVENTS_RESERVATIONS.md).
8. At `/app`, generate the sample PDF/QR and inspect the download.

## Venues, templates, events and reservations

`/venues` manages venues and `/venues/:venueId` manages their layout templates.
`/events` lists events; `/events/new` creates an independent snapshot of a saved
layout. Event overview supports reservations and derived occupancy. The read-only
snapshot view has an explicit event-only geometry editor. Source templates are
never changed by event editing. `/app` retains the development PDF/QR preview.

See [Events and reservations](docs/EVENTS_RESERVATIONS.md) for schema/RPC security,
local test coverage, concurrency limits and the manual smoke checklist.

New migration: `20261223120000_events_reservations.sql`, after the existing
`20261222120000_layout_templates.sql`. It has not been applied remotely by this
implementation. Follow the manual workflow: review
`npx supabase db push --dry-run --remote`, then, only after approval,
`npx supabase db push --remote`. Preserve existing data and verify migration history;
never reset the remote database. Sources with historical events cannot be deleted.

## Scope limits

Reservation editing/cancellation, events beyond creation and geometry editing,
payments, check-in, real tickets and public pages remain outside this delivery.
Availability refreshes after local writes, on focus and every 15 seconds; PostgreSQL
always validates capacity atomically. Production smoke tests and independent-session
concurrency verification remain manual release steps.

## Supabase migrations and working commits

### CLI setup

The CLI was added once as a development dependency:

```bash
npm install --save-dev supabase
npx supabase --version
npx supabase init
npx supabase login
npx supabase link
npx supabase migration list
```

`init` creates `supabase/config.toml`; `login` authenticates the CLI; `link` selects the remote project. On a fresh clone, use `npm ci` to install the already recorded dependency and skip `init` if the configuration exists. Verify the linked project before applying changes. No local Docker stack is needed for this remote-only workflow.

### One-time reconciliation of manual changes

These commands were used after confirming that both migrations' changes already existed remotely:

```bash
npx supabase migration repair 001 002 --status applied
npx supabase migration list
npx supabase db push --dry-run --remote
```

`migration repair` updates the history only; it does not run the SQL or verify the schema. Never mark an unapplied migration as applied. The list should show `001` and `002` in both Local and Remote. The observed dry-run result was `Remote database is up to date.` This means there are no pending files according to history, not that every schema detail or application flow has been tested.

This repair is not part of the normal workflow. A new empty database should execute the migrations, not mark them as already applied. Keep applied migration files unchanged and add new files for subsequent changes.

### Normal workflow for a ticket

1. Create a feature branch and implement the change.
2. If the database needs a change, generate a new migration and write its SQL:

   ```bash
   npx supabase migration new describe_the_change
   ```

3. Review the SQL and confirm the intended remote project. Preview and apply pending migrations:

   ```bash
   npx supabase db push --dry-run --remote
   npx supabase db push --remote
   npx supabase migration list
   ```

4. Verify the application:

   ```bash
   npm run lint
   npm test
   npm run build
   npm run preview
   ```

5. Open the preview URL, sign in, load a layout, move a table, save, refresh and load the same layout again. Also verify JSON export/import when changing the layout domain.
6. Commit the implementation and migration together, including dependency lockfile/configuration changes when relevant. Open a PR to `main` and require `CI checks` to pass.
7. After merge and Vercel deployment, repeat the production smoke checklist.

`npm run dev` supports everyday development. `npm run preview` serves the build already generated in `dist`; rebuild after code or environment changes. Preview uses the Supabase URL and publishable key embedded at build time, so local preview can write to the remote database.

### Small example: an optional layout description

This is an illustration for a future ticket, not a migration already applied:

```bash
npx supabase migration new add_layout_description
```

Write this in the generated timestamped SQL file:

```sql
alter table public.layout_templates
  add column description text;
```

Then review with `db push --dry-run`, apply with `db push`, adapt the TypeScript model/repository/UI as needed, and perform the automated and manual checks above. Existing layouts keep working because the new field is optional. Commit the new migration together with its related code; do not edit `001` or `002`.

### Files to commit

- Application code and tests for the ticket.
- New SQL migrations and `supabase/config.toml` / `supabase/.gitignore` when introduced.
- `package.json` and `package-lock.json` for CLI dependency changes.
- Updated project documentation.

Keep `.env.local`, credentials and `supabase/.temp` out of Git.

References: [Supabase CLI setup](https://supabase.com/docs/guides/local-development/cli/getting-started), [database migrations](https://supabase.com/docs/guides/deployment/database-migrations), [migration repair](https://supabase.com/docs/reference/cli/supabase-migration-repair).
