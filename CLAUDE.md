# Home Hub (Homebook)

A shared recipe book for one household (two people), installed on iPhone as a PWA. Current state and the phase plan are in `NOTES.md`; read it before starting work.

## Stack

- React 19 + Vite 8 + TypeScript, `react-router-dom` 7, `vite-plugin-pwa` (service worker, manifest, image caching).
- Supabase (project `zifzywmhaopustrmwudw`): auth (email/password on `main`; anonymous sign-in on the `prototype` branch, one kitchen per device), Postgres with row-level security, storage bucket `recipe-images`, realtime for live sync.
- Supabase Edge Functions (Deno) for server work that needs a secret: `import-recipe` reads recipes from links and photos and translates them. The AI behind it is chosen by the `AI_PROVIDER` / `AI_MODEL` secrets (`supabase/functions/_shared/ai.ts`): Google Gemini now, Claude kept as an option.
- Hosting: Vercel, SPA rewrites in `vercel.json`.
- Lint: `oxlint`. Tests: Vitest (`npm test`, app logic and SQL migrations via PGlite) and `deno test _shared/` in `supabase/functions`.

## Layout

```
src/
  App.tsx              routes and tab bar
  pages/               one file per screen (RecipeList, RecipeView, RecipeEdit, Groups, Settings, Import, ShoppingList, Dinner; Login and Setup unused on prototype)
  components/          shared UI (RecipeImage)
  lib/supabase.ts      Supabase client, reads VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
  lib/api.ts           all data access (recipes, groups, image upload, signed URLs)
  lib/session.tsx      auth session, current household, realtime subscriptions
  lib/ingredients.ts   ingredient line parser/formatter (Polish + English units, scaling factor)
  lib/types.ts         shared types
public/                icons for the PWA
supabase/migrations/   SQL, numbered, applied by hand in order
supabase/functions/    Edge Functions (Deno), one folder per function
```

Data is scoped to a household: every table checks `public.is_member(household_id)` in RLS, and photos are stored under `<household_id>/<file>`. Keep that pattern for any new table or bucket.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # tsc -b && vite build
npm run lint
npm test
```

`vite dev` does not read `.env.production`. Put the same two `VITE_` values in `.env.local` (gitignored), or the app shows "Almost there". Local dev talks to the live Supabase project, so data you create there is real.

## Deploy

- Frontend: pushing to `main` auto-deploys to Vercel production. Work on a branch and merge only when it's ready to go live.
- Edge Functions: `supabase functions deploy <name>` with the Supabase CLI logged in and linked (`supabase link --project-ref zifzywmhaopustrmwudw`). Function secrets: `supabase secrets set NAME=value`.

## Database migrations

- Add a new numbered file in `supabase/migrations/` (`0003_...sql`); never edit one that has already been applied.
- Apply it by running it in the Supabase SQL editor, in order. New tables also need grants for the `authenticated` role (see `0002_grants.sql`) and RLS policies using `is_member`.
- Keep `NOTES.md` up to date when a migration is applied.

## Secrets: hard rule

- Never commit secret keys: no Supabase secret / `service_role` key (`sb_secret_...`), no Anthropic API key, no database password, no tokens.
- The only key allowed in the repo is the Supabase publishable key (`sb_publishable_...`, in `.env.production`). It is safe because RLS enforces access.
- Server-side secrets such as `ANTHROPIC_API_KEY` live only in Supabase function secrets (`supabase secrets set`), never in a `VITE_` variable: anything `VITE_` is shipped to the browser.
- Check `git diff --cached` for keys before every commit.

## Working agreements

- Ask before pushing, deploying, running SQL against the project, or setting secrets.
- Claude API code uses model `claude-opus-5-5` with the official `@anthropic-ai/sdk`.
- UI copy is English; recipe content can be Polish or English and must not be translated unless the feature asks for it.
