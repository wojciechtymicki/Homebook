# Handoff notes

State as of 2026-12-20.

## Done and live (branch `main`)

Phase 1 is deployed on Vercel (auto-deploys from `main`) against Supabase project `zifzywmhaopustrmwudw`.

- Email + password sign-in, a shared "kitchen" (household) joined with an invite code.
- Recipes with photo, servings, prep/cook minutes, ingredients and steps.
  Ingredient lines are parsed into `{ qty, unit, name, note }` by `src/lib/ingredients.ts` (Polish and English units), ready for rescaling.
- Groups (Favorites, Lunch, Dinner, Keto created by default, plus custom ones), search, live sync via Supabase realtime.
- PWA manifest, icons and service worker (`vite-plugin-pwa`) for iPhone "Add to Home Screen".

## Database

Run the files in `supabase/migrations/` in order in the Supabase SQL editor:

1. `0001_init.sql`: tables, row-level security, `create_household` / `join_household` functions, `recipe-images` storage bucket.
2. `0002_grants.sql`: table grants for the `authenticated` role. Needed because newer Supabase projects don't expose new tables to the API by default (symptom: "permission denied for table households").

Everything is scoped to a household through `public.is_member(household_id)`; photos live in storage under `<household_id>/<file>`.

## Phase 2 work in progress (branch `claude/phase-2-import`, not deployed)

Builds and type-checks, but has not been run against the real project.

- `supabase/functions/import-recipe/index.ts`: Supabase Edge Function. For a link it reads schema.org `Recipe` JSON-LD (no AI cost), falling back to Claude (`claude-opus-5-5`, structured JSON output) on the page text. For photos it sends up to 4 images to Claude. It also copies the page's dish photo into storage. Returns a draft; nothing is saved until the user presses Save.
- `src/pages/Import.tsx`: new Add screen (link, photos, or blank) that opens the editor pre-filled with the draft.

To finish it:
1. `supabase functions deploy import-recipe` (Supabase CLI, logged in and linked to the project).
2. `supabase secrets set ANTHROPIC_API_KEY=...` (key from console.anthropic.com; never commit it).
3. Test with a few Polish and English recipe sites and a cookbook photo, then merge to `main`.
4. Check the function still gets `SUPABASE_ANON_KEY` in its environment with the new publishable keys; if not, read the publishable key from another env var.

## Remaining phases

3. Rescale servings (multiply parsed `qty`, `formatIngredient(ing, factor)` already supports it) and a per-recipe shopping list to copy or share.
4. Polish/English translation: store the other language in `recipes.translations` (column exists), translate on import/save via the edge function, toggle in the recipe view.
5. Dinner roulette wheel (filter by group) and a short "what's for dinner?" questionnaire (time, mood, group, ingredients on hand).
