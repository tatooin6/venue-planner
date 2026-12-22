# Venue Layouts

Foundation for an application that manages reusable venue layout templates. It currently includes authentication, a JSONB-backed layout editor, client-side JSON import/export, PDF/QR generation, and Vercel SPA deployment.

## Stack

- React, TypeScript (strict), Vite, React Router, Tailwind CSS
- Zustand for editable canvas state
- React Konva for the interactive canvas
- Supabase Auth and Postgres Data API, behind `LayoutRepository`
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
- `npx supabase db push --dry-run` lists pending migrations without applying them.
- `npx supabase db push` applies pending migrations to the linked remote project.

## Vercel deployment

1. Push this single repository to your Git provider and import it in Vercel.
2. Use Vercel's detected Vite settings: build command `npm run build`, output directory `dist`.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in **Project Settings > Environment Variables** for Production (and Preview if desired).
4. Deploy.
5. In Supabase Dashboard under **Authentication > URL Configuration**, add the Vercel production URL to allowed redirect URLs if your Supabase project configuration requires it.

`vercel.json` rewrites all paths to `index.html`, so React Router can load and refresh `/app` without a Vercel 404.

## Manual production checklist

1. Open `/app` directly while signed out and confirm redirect to `/login`.
2. Sign in with the administrator account.
3. Add one table and four chairs, drag them to distinct positions, and select/delete one object if desired.
4. Save the layout, refresh the page, choose it in **Saved layouts**, and confirm the positions match.
5. Export JSON, create a new layout, import the exported file, and verify the canvas is restored.
6. Save the imported layout and confirm it appears remotely after refresh.
7. Generate the ticket PDF and confirm it includes Sample Event, Sample Guest, Table 4, and a QR image.
8. Visit and refresh `https://<your-domain>/app` directly without a 404.

## Venue management

Authenticated users can list, create and edit venues at `/venues`. Apply the new
venues migration in an authorized environment before using persistence. See
[the Sprint A implementation notes](docs/SPRINT_A.md) for migration status, security
coverage, limitations and manual checks. Layout counts and venue detail navigation
are pending; the existing editor and development PDF/QR preview remain at `/app`.

## Scope limits

Event, reservation, guest, capacity, check-in, payment, ticket validation, public pages, and layout versioning workflows are not yet implemented. Layout import validates the supported version-1 shape but does not sanitize semantic placement or enforce business rules.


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
npx supabase db push --dry-run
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
   npx supabase db push --dry-run
   npx supabase db push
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
alter table public.layouts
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
