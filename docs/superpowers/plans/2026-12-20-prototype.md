# Home Hub Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A no-sign-in prototype of Home Hub with real link and photo import (Google AI free tier), cuisine tags, servings and shopping list, automatic PL/EN translation, and a Dinner tab (roulette + six-question quiz).

**Architecture:** The React PWA signs in anonymously and auto-creates a kitchen, so the existing RLS and household scoping keep working. All AI work runs in the `import-recipe` Supabase Edge Function behind a small provider interface (`google` now, `anthropic` kept), chosen by secrets. One additive migration adds `recipes.cuisine` and fixes the `updated_at`/translation trigger. Everything without AI (scaling, shopping list, roulette, quiz) is pure app-side logic with unit tests.

**Tech Stack:** React 19, Vite 8, TypeScript 7, react-router 7, Supabase JS 2.120, Deno (Edge Functions), Vitest + PGlite (new, app and SQL tests), `deno test` (function tests), Gemini API `generateContent` over `fetch`.

**Spec:** `docs/superpowers/specs/2026-12-20-prototype-design.md`

## Global Constraints

- Work only on branch `prototype`. Never push to or merge into `main`.
- No secret in the repo or in any `VITE_` variable. Server secrets: `GOOGLE_AI_API_KEY` (set), `AI_PROVIDER`, `AI_MODEL`, `ANTHROPIC_API_KEY` (placeholder, unused while `AI_PROVIDER=google`).
- Ask the owner before every deploy, secret change, push, Supabase setting change or SQL run. The owner types keys and runs SQL himself.
- Never run `supabase db push`: 0001 and 0002 were applied by hand and aren't in the CLI history. `0003` is run by the owner in the SQL editor.
- Recipes are saved in their original language; translations live only in `recipes.translations`.
- Gemini call: `POST https://generativelanguage.googleapis.com/v1beta/models/{AI_MODEL}:generateContent`, header `x-goog-api-key`, camelCase body: `contents[].parts[]` of `{ text }` or `{ inlineData: { mimeType, data } }`; `generationConfig.responseMimeType = "application/json"`; `generationConfig.responseJsonSchema` only for model ids starting `gemini-` (for `gemma-*` the schema goes in the prompt). Text at `candidates[0].content.parts[].text`. (Google docs, 2026-12-20.)
- Default `AI_MODEL`: `gemini-3.6-flash`. Comparison model: `gemma-4-31b-it`.
- New device kitchen: name `My kitchen`, display name `Me`.
- Cuisine keys (single source `supabase/functions/_shared/cuisines.ts`, imported by the app too): `polish` Polish 🇵🇱, `italian` Italian 🇮🇹, `french` French 🇫🇷, `mediterranean` Greek & Mediterranean 🇬🇷, `spanish` Spanish 🇪🇸, `middle_eastern` Middle Eastern 🧆, `indian` Indian 🇮🇳, `chinese` Chinese 🇨🇳, `japanese` Japanese 🇯🇵, `thai_vietnamese` Thai & Vietnamese 🇹🇭, `mexican` Mexican 🇲🇽, `american` American 🇺🇸, `other` Other 🌍.
- UI copy in English; recipe content in its own language.

## Review Focus

1. **Anonymous sign-ins off in Supabase:** the app shows "Can't start the app: anonymous sign-ins are off in Supabase." with Retry, never an endless spinner. Test in Task 4.
2. **Free daily AI limit reached (HTTP 429):** import shows "Today's free AI limit is used up. Try again tomorrow."; a save still succeeds and the recipe offers "Try again" for its translation. Tests in Tasks 2 and 7.
3. **Unusable AI answer** (not JSON, wrapped in ``` fences, missing fields, `found: false`, translated lists of a different length, a cuisine outside the list): a clear error or `cuisine: null`, never a half-filled draft or mismatched translation. Tests in Task 1.
4. **Odd recipe numbers:** servings 0 or missing, ingredients without an amount, stepper below 1: no `NaN`, unscaled lines as written, stepper floor 1. Tests in Task 6.
5. **Quiz with little to work with:** empty kitchen, every question skipped, answers that rule out everything, roulette filter with 0 or 1 recipes. Tests in Task 8.

---

### Task 1: Recipe validation and cuisines (function side)

**Files:**
- Create: `supabase/functions/deno.json` (`{ "nodeModulesDir": "none" }`), `supabase/functions/_shared/cuisines.ts`, `supabase/functions/_shared/recipe.ts`
- Test: `supabase/functions/_shared/recipe_test.ts`, `supabase/functions/_shared/cuisines_test.ts`

**Interfaces:**
- Produces, in `cuisines.ts` (pure TS, no Deno APIs, imported by the app with a `.ts` extension):
  - `const CUISINES: readonly { key: Cuisine; label: string; flag: string }[]` (the list in Global Constraints, that order)
  - `type Cuisine = 'polish' | ... | 'other'`
  - `isCuisine(x: unknown): x is Cuisine`
  - `cuisineFromText(text: string | string[] | null | undefined): Cuisine | null` — maps schema.org `recipeCuisine` values in English or Polish (e.g. "Italian", "kuchnia włoska", "Polska", "Asian" → null, "Thai" → `thai_vietnamese`, "Greek" → `mediterranean`) by lower-cased keyword stems; unknown → `null`.
- Produces, in `recipe.ts`:
  - `type Lang = 'pl' | 'en'`; `interface Ingredient { qty: number | null; unit: string | null; name: string; note?: string | null }`
  - `interface ExtractedRecipe { title; description: string | null; servings: number | null; prep_minutes: number | null; cook_minutes: number | null; ingredients: string[]; steps: string[]; language: Lang; cuisine: Cuisine | null }`
  - `interface TranslatableRecipe { title: string; description: string | null; ingredients: Ingredient[]; steps: string[]; language: Lang }`
  - `interface Translation { title: string; description: string | null; ingredients: Ingredient[]; steps: string[] }`
  - `interface TranslationResult { translation: Translation; cuisine: Cuisine | null }`
  - `EXTRACT_SCHEMA` (existing `RECIPE_SCHEMA` plus required `cuisine`: enum of the keys or null), `EXTRACT_INSTRUCTIONS` (existing `INSTRUCTIONS` plus a line "cuisine: pick the closest from the list, or null if unclear"), `TRANSLATE_SCHEMA` (`title`, `description` string|null, `ingredients: [{ unit: string|null, name: string, note: string|null }]`, `steps: string[]`, `cuisine` enum or null; all required, `additionalProperties: false`)
  - `class RecipeReadError extends Error` (user-facing message)
  - `parseModelJson(text: string): unknown` — strips one surrounding ```/```json fence, `JSON.parse`; failure → `RecipeReadError("Couldn't read a recipe there. Try a clearer photo or another link.")`
  - `validateExtracted(x: unknown): ExtractedRecipe` — `found === false` → `RecipeReadError("No recipe found there.")`; empty title, ingredients or steps → the read error; non-integer or ≤ 0 numbers → `null`; bad language → `'pl'` if Polish letters appear, else `'en'`; cuisine not in the list → `null`
  - `validateTranslation(x: unknown, original: TranslatableRecipe): TranslationResult` — ingredient or step count mismatch → `RecipeReadError("Couldn't translate this recipe. Try again.")`; `qty` always from `original.ingredients[i]`

- [ ] **Step 1: Write failing tests** (`Deno.test`, `jsr:@std/assert`): fenced JSON parses; `'nope'` throws `RecipeReadError`; `found: false` → "No recipe found there."; `servings: 2.5`, `prep_minutes: -3` → `null`; `ingredients: []` throws; `cuisine: 'klingon'` → `null`; translation with 2 ingredients for 3 throws; matching counts keep `qty: 200` from the original and `name: 'flour'` from the model. `cuisineFromText('kuchnia włoska') === 'italian'`, `('Polish') === 'polish'`, `(['Thai']) === 'thai_vietnamese'`, `('Greek') === 'mediterranean'`, `('Fusion') === null`, `(null) === null`.
- [ ] **Step 2: Run** `cd supabase/functions && deno test _shared/` → FAIL.
- [ ] **Step 3: Implement** `cuisines.ts` and `recipe.ts`.
- [ ] **Step 4: Run** `cd supabase/functions && deno test _shared/` → PASS.
- [ ] **Step 5: Commit** `git add supabase/functions/deno.json supabase/functions/_shared && git commit -m "Validate AI recipe output and add cuisines"`

### Task 2: AI providers (Google and Anthropic)

**Files:**
- Create: `supabase/functions/_shared/ai.ts`, `_shared/ai_google.ts`, `_shared/ai_anthropic.ts`
- Test: `_shared/ai_google_test.ts`, `_shared/ai_test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `type AiInput = { kind: 'page'; url: string; text: string } | { kind: 'photos'; images: { data: string; mediaType: string }[] }`
  - `interface AiProvider { extractRecipe(input: AiInput): Promise<ExtractedRecipe>; translateRecipe(recipe: TranslatableRecipe, target: Lang): Promise<TranslationResult> }`
  - `class AiError extends Error { kind: 'limit' | 'auth' | 'blocked' | 'service' }` — messages: limit "Today's free AI limit is used up. Try again tomorrow."; auth "The AI key isn't working. Check GOOGLE_AI_API_KEY in Supabase."; blocked "The AI declined to read this."; service "The AI service had a problem. Try again in a moment."
  - `getProvider(env: (name: string) => string | undefined): AiProvider` — `AI_PROVIDER` default `google`; `AI_MODEL` default `gemini-3.6-flash` (google) / `claude-opus-5-5` (anthropic); missing key → `AiError('auth')`
  - `ai_google.ts`: `type GooglePart = { text: string } | { inlineData: { mimeType: string; data: string } }`; `buildGoogleRequest(model: string, parts: GooglePart[], schema: object): object`; `readGoogleResponse(status: number, json: unknown): string`; `googleProvider(apiKey: string, model: string, fetchFn: typeof fetch = fetch): AiProvider`
  - `ai_anthropic.ts`: `anthropicProvider(apiKey: string, model: string): AiProvider` — the existing `askClaude` code moved here (keeps `fallbacks: 'default'`), plus translate with `TRANSLATE_SCHEMA`.
- Translation prompt: "Translate this recipe from {Polish|English} to {English|Polish}. Keep every ingredient and step in the same order and count. Translate unit words to the usual ones in the target language; never change numbers. Also pick the cuisine from the list, or null. Return only JSON matching the schema." For `gemma-*`: append "Return only JSON, no other text, matching this JSON Schema:" and the schema.

- [ ] **Step 1: Write failing tests:** gemini request has `responseMimeType` and `responseJsonSchema === EXTRACT_SCHEMA`; gemma request has no `responseJsonSchema` and its last text part includes "JSON Schema"; `readGoogleResponse(200, two text parts)` joins them; 429 → `limit`; 401/403 → `auth`; 500 → `service`; `promptFeedback.blockReason: 'SAFETY'` or `finishReason: 'SAFETY'` → `blocked`; `finishReason: 'MAX_TOKENS'` → `RecipeReadError`; `googleProvider('k','gemini-3.6-flash', fakeFetch).extractRecipe(photos)` hits `.../models/gemini-3.6-flash:generateContent` with header `x-goog-api-key: k` and returns a validated recipe; `getProvider(() => undefined)` → `AiError` `auth`.
- [ ] **Step 2: Run** `cd supabase/functions && deno test _shared/` → FAIL.
- [ ] **Step 3: Implement** the three files.
- [ ] **Step 4: Run** `cd supabase/functions && deno test _shared/ && deno check _shared/*.ts` → PASS.
- [ ] **Step 5: Commit** `git add supabase/functions/_shared && git commit -m "Add Google and Anthropic AI providers"`

### Task 3: Migration 0003 and the import function

**Files:**
- Create: `supabase/migrations/0003_cuisine_and_translations.sql`
- Test: `supabase/tests/0003.test.ts` (Vitest + `@electric-sql/pglite`)
- Modify: `package.json` (devDependencies `vitest`, `@electric-sql/pglite`; script `"test": "vitest run"`), `supabase/functions/import-recipe/index.ts`

**Interfaces:**
- Migration (additive, idempotent where possible):
  - `alter table public.recipes add column if not exists cuisine text check (cuisine in (<the 13 keys>))`
  - `create or replace function public.recipes_before_update() returns trigger` — if any of `title, description, ingredients, steps, language` changed and `translations` did not, set `new.translations = '{}'`; set `new.updated_at = now()` only if the row changed in any column other than `translations`, `cuisine`, `updated_at` (compare `to_jsonb(new) - ...` with `to_jsonb(old) - ...`).
  - `drop trigger if exists recipes_touch on public.recipes; create trigger recipes_touch before update on public.recipes for each row execute function public.recipes_before_update();`
- Function HTTP contract:
  - `{ householdId, url }` / `{ householdId, images }` → `200 { draft }`; `draft` gains `cuisine: Cuisine | null` (from `cuisineFromText(recipe.recipeCuisine)` for embedded data, from the AI otherwise). Photo drafts keep `image_path: null`.
  - `{ action: 'translate', recipeId }` → reads the recipe with the user's client (RLS; no row → 404 "Recipe not found."), translates to the other language, updates `translations = { [target]: translation }` and, only if `cuisine` is null, `cuisine`; returns `200 { language }`.
  - `AiError` limit → 429; other `AiError` and `RecipeReadError` → 422; body always `{ error }`.

- [ ] **Step 1: Install** `npm install -D vitest @electric-sql/pglite`, add the `test` script.
- [ ] **Step 2: Write failing SQL tests** in `0003.test.ts`: create a minimal `public.recipes` (id, title, description, ingredients jsonb, steps jsonb, language, translations jsonb default '{}', updated_at timestamptz) and the old trigger, run the migration file, then: updating only `translations` keeps `updated_at` and translations; updating only `cuisine` keeps `updated_at`; updating `title` bumps `updated_at` and clears translations; updating `title` and `translations` together keeps the new translations; `cuisine = 'klingon'` fails the check; running the migration twice doesn't fail.
- [ ] **Step 3: Run** `npm test` → FAIL.
- [ ] **Step 4: Write** the migration → `npm test` PASS.
- [ ] **Step 5: Update** `import-recipe/index.ts`: use `getProvider(Deno.env.get)`; delete the moved Claude code; add `cuisine` to drafts; add the `translate` branch; map errors as above.
- [ ] **Step 6: Run** `cd supabase/functions && deno check import-recipe/index.ts && deno test _shared/` → PASS.
- [ ] **Step 7: Commit** `git add package.json package-lock.json supabase && git commit -m "Cuisine migration; import and translate through the AI provider"`

### Task 4: No sign-in

**Files:**
- Create: `src/lib/bootstrap.ts`; Test: `src/lib/bootstrap.test.ts`
- Modify: `src/lib/session.tsx`, `src/App.tsx`, `src/pages/Settings.tsx`

**Interfaces:**
- `ensureSession(auth: Pick<SupabaseClient['auth'], 'getSession' | 'signInAnonymously'>): Promise<Session>` — stored session, else `signInAnonymously()`; an error mentioning anonymous sign-ins being disabled → `Error("Can't start the app: anonymous sign-ins are off in Supabase.")`, others rethrown.
- `ensureHousehold(getMine: () => Promise<Household | null>, create: (name: string, displayName: string) => Promise<unknown>): Promise<Household>` — creates `My kitchen` / `Me` when none, then reads it back.
- `AppState` gains `startError: string | null` and `retry: () => void`.

- [ ] **Step 1: Write failing tests** with fakes: stored session → no `signInAnonymously` call; no session → one call; error "Anonymous sign-ins are disabled" → the friendly message; `ensureHousehold` creates once when none, never when one exists.
- [ ] **Step 2: Run** `npm test` → FAIL.
- [ ] **Step 3: Implement** `bootstrap.ts`; use it in `session.tsx`.
- [ ] **Step 4: Update** `App.tsx`: remove the `Login` and `Setup` branches; show `startError` with Retry. `Settings.tsx`: hide the invite section, "Signed in as" and Sign out; keep "Install on iPhone" plus a line "Prototype: this kitchen lives only in this app on this phone."
- [ ] **Step 5: Run** `npm test && npm run build && npm run lint` → PASS, no new lint warnings.
- [ ] **Step 6: Commit** `git add src && git commit -m "Prototype: start without sign-in"`

### Task 5: Checkpoint with the owner (live)

No code. Ask before each step, one at a time:

- [ ] **Step 1:** Owner turns on "Allow anonymous sign-ins" (Supabase → Authentication → Sign In / Providers).
- [ ] **Step 2:** Owner runs `supabase/migrations/0003_cuisine_and_translations.sql` in the SQL editor. Verify read-only: `select column_name from information_schema.columns where table_name='recipes' and column_name='cuisine'` (owner runs it, or with OK via `supabase db query` if available).
- [ ] **Step 3:** With OK: `supabase secrets set AI_PROVIDER=google AI_MODEL=gemini-3.6-flash`, then `supabase functions deploy import-recipe`. If requests fail with 401 before the function runs, redeploy with `--no-verify-jwt`.
- [ ] **Step 4:** `npm run dev`, open http://localhost:5173 in the Browser pane: the app opens on an empty "My kitchen". Import one recipe link with embedded data and one photo (a sample recipe image made locally). Expected: drafts filled, cuisine set where possible.

### Task 6: Add screen, cuisine in the editor and recipe page, servings and shopping list

**Files:**
- Create: `src/lib/shopping.ts`, `src/components/ServingsStepper.tsx`, `src/pages/ShoppingList.tsx`; Test: `src/lib/shopping.test.ts`
- Modify: `src/pages/Import.tsx`, `src/pages/RecipeEdit.tsx`, `src/pages/RecipeView.tsx`, `src/lib/types.ts` (`Recipe.cuisine: Cuisine | null`; `RecipeDraft` includes it), `src/lib/api.ts` (`ImportDraft.cuisine`), `src/App.tsx`, `src/index.css`

**Interfaces:**
- `scaleFactor(baseServings: number | null | undefined, servings: number): number` (base missing or ≤ 0 → 1); `clampServings(n: number): number` (round, 1–99); `shoppingListText(recipe: Pick<Recipe,'title'|'servings'|'ingredients'>, servings: number): string` (`"<title> (<n> servings)"`, blank line, one `formatIngredient(ing, factor)` per line); `loadTicks(recipeId): Set<number>` / `saveTicks(recipeId, ticks)` (localStorage `shopping:<id>`).
- Route `/recipe/:id/shopping?servings=N`.

- [ ] **Step 1: Write failing tests:** `scaleFactor(4,2) === 0.5`; `scaleFactor(0,3) === 1`; `scaleFactor(null,3) === 1`; `clampServings(0) === 1`; `clampServings(2.6) === 3`; `shoppingListText({ title: 'Pierogi', servings: 4, ingredients: [{ qty: 500, unit: 'g', name: 'mąki' }, { qty: null, unit: null, name: 'sól do smaku' }] }, 2) === "Pierogi (2 servings)\n\n250 g mąki\nsól do smaku"`.
- [ ] **Step 2: Run** `npm test` → FAIL. **Step 3: Implement** `shopping.ts`. **Step 4: Run** → PASS.
- [ ] **Step 5: UI:** `Import.tsx` has exactly two cards, **Paste a link** and **Take a picture** (`accept="image/*" multiple`, no `capture`, first 4 used); `/new` without a draft redirects to `/add`. `RecipeEdit` gets a cuisine `<select>` (None + `CUISINES`), filled from the draft, saved with the recipe. `RecipeView` shows the cuisine tag (`flag label`), the `ServingsStepper` feeding `formatIngredient(ing, factor)`, and a "Shopping list" link. `ShoppingList` shows checkboxes, **Share** (`navigator.share`, else clipboard) and **Copy**.
- [ ] **Step 6: Run** `npm test && npm run build && npm run lint` → PASS.
- [ ] **Step 7: Commit** `git add src && git commit -m "Two-way Add screen, cuisine, servings and shopping list"`

### Task 7: Automatic translation

**Files:**
- Create: `src/lib/translation.ts`; Test: `src/lib/translation.test.ts`
- Modify: `src/lib/api.ts`, `src/pages/RecipeEdit.tsx`, `src/pages/RecipeView.tsx`

**Interfaces:**
- `otherLang(lang: Lang): Lang`
- `type TranslationState = { status: 'ready' } | { status: 'running' } | { status: 'failed'; message: string } | { status: 'none' }`
- `translationState(recipe: Recipe, running: ReadonlySet<string>, failed: ReadonlyMap<string, string>): TranslationState`
- `startTranslation(recipeId: string, run: () => Promise<void>, onDone: () => void): void`; `useTranslationStore(): { running: ReadonlySet<string>; failed: ReadonlyMap<string, string> }` (module state + `useSyncExternalStore`)
- `requestTranslation(recipeId: string): Promise<void>` in `api.ts` (function `{ action: 'translate', recipeId }`, errors surfaced like `callImport`)
- `saveRecipe` sends `translations: {}` on insert and update.

- [ ] **Step 1: Write failing tests:** `otherLang('pl') === 'en'`; `translationState` → `ready` with `translations.en` on a Polish recipe, `running` when in `running`, `failed` with the message, else `none`; `startTranslation` with a rejecting `run` ("Today's free AI limit is used up. Try again tomorrow.") ends with the id in `failed`, not `running`, and calls `onDone`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: UI:** after a successful save, `startTranslation(savedId, () => requestTranslation(savedId), refresh)` without awaiting, then navigate. `RecipeView` gets a `PL | EN` toggle: the other side shows the translation (scaled ingredients), "Translating…", the failure message with **Try again**, or, for state `none`, a **Translate** button.
- [ ] **Step 6: Run** `npm test && npm run build && npm run lint` → PASS.
- [ ] **Step 7: Commit** `git add src && git commit -m "Translate recipes automatically after saving"`

### Task 8: Dinner tab: roulette and quiz

**Files:**
- Create: `src/lib/text.ts` (`normalize(s: string): string`, moved from `norm` in `RecipeList.tsx`), `src/lib/dinner.ts`, `src/pages/Dinner.tsx`, `src/components/Roulette.tsx`, `src/components/DinnerQuiz.tsx`; Test: `src/lib/dinner.test.ts`
- Modify: `src/pages/RecipeList.tsx`, `src/App.tsx` (route `/dinner`, tab "🎲 Dinner" between Add and Groups), `src/index.css`

**Interfaces:**
- `filterRecipes(recipes: Recipe[], f: { groupId: string | null; cuisine: Cuisine | null }): Recipe[]`
- `pickRandom<T>(items: T[], rand: () => number = Math.random): T | null`
- `type Effort = 'easy' | 'normal' | 'big'`; `effortOf(r: Recipe): Effort` (easy: ≤ 8 ingredients and ≤ 5 steps; big: > 12 ingredients or > 8 steps)
- `interface QuizAnswers { maxMinutes: 15 | 30 | 60 | null; cuisine: Cuisine | null; groupId: string | null; effort: Effort | null; useUp: string; avoid: string }`
- `interface Suggestion { recipe: Recipe; reason: string }`
- `interface QuizResult { suggestions: Suggestion[]; relax: { answer: keyof QuizAnswers; message: string } | null }`
- `suggestDinner(recipes: Recipe[], answers: QuizAnswers, groups: RecipeGroup[]): QuizResult`

Rules (the spec's decisions, in order):
- Hide: `avoid` words (split on commas/whitespace, 3+ letters, `normalize`d) found in any ingredient name; group ≠ `groupId`; cuisine ≠ `cuisine`; known `total = prep + cook` > `maxMinutes` (total unknown when both null).
- Score: known time within the limit +2; effort match +1; +1 per `useUp` word found in ingredient names.
- Sort by score desc, then title; take 3.
- Reason, joined by ", ": `"<total> min"` or `"time unknown"` (only when a limit was set), cuisine label when chosen, group name when chosen, `"quick"`/`"a proper cook"` on effort match, `"uses <words>"`; empty → `"from your recipes"`.
- If 0 results but the kitchen has recipes: for each set strict answer (maxMinutes, cuisine, groupId, avoid), count how many recipes it alone hides; `relax` names the one hiding the most, message e.g. `"Nothing fits. Try without the time limit?"` / `"...without the cuisine?"` / `"...without the kind of meal?"` / `"...without the avoid list?"`.

Roulette: group chips and cuisine chips (each with "All"); winner from `pickRandom(filterRecipes(...))`; wheel of up to 12 names including the winner, CSS rotate ~3 s ease-out landing on it; then **Open recipe** / **Spin again**. 0 recipes: "Add a recipe first." (or "Nothing matches these filters."); 1: "Only one recipe here: <title>" with **Open recipe**.

Quiz: six screens in spec order, each with **Skip** and **Back**: time (15 / 30 / 1 hour / No rush), cuisine (cuisines present in the kitchen + Any), kind of meal (groups + Any), effort (Quick and easy / Normal / I feel like cooking), use up (text), avoid (text). Results: up to 3 cards with reason and **Open**; or the `relax` message with a button that drops that answer; **Start over**.

- [ ] **Step 1: Write failing tests:** `pickRandom([]) === null`; `pickRandom(['a','b','c'], () => 0.99) === 'c'`; `filterRecipes` by group and by cuisine; `effortOf` at the boundaries (8 ingredients + 5 steps → easy; 13 ingredients → big; 9 steps → big); all skipped on 5 recipes → 3 by title with `"from your recipes"`; `maxMinutes: 30` hides 45 min, ranks 20 min (`"20 min"`) above unknown (`"time unknown"`); `avoid: "pieczarki"` hides a recipe with `pieczarkami`; `useUp: "kurczak, ryż"` ranks the recipe with `kurczaka` and `ryżu` first with a reason including `"uses"`; Keto + 15 min with no match → `relax.answer === 'maxMinutes'` when the time limit hides more; empty kitchen → no suggestions, `relax: null`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `text.ts`, `dinner.ts`; switch `RecipeList` to `normalize`. **Step 4: Run** → PASS.
- [ ] **Step 5: Build** `Dinner.tsx`, `Roulette.tsx`, `DinnerQuiz.tsx`, tab and route.
- [ ] **Step 6: Run** `npm test && npm run build && npm run lint` → PASS.
- [ ] **Step 7: Commit** `git add src && git commit -m "Dinner tab: roulette and quiz"`

### Task 9: Review, push and iPhone test

**Files:**
- Modify: `.gitignore` (Supabase CLI state lines), `NOTES.md` (prototype status, secrets, how to switch `AI_MODEL`, migration 0003 applied, scorecard table: recipe, type, model, fixes needed, notes), `CLAUDE.md` (add `npm test`, `deno test`, `supabase/functions/_shared`, never `db push`)

- [ ] **Step 1:** Whole-branch review by a fresh reviewer; fix what it finds; `npm test && npm run build && npm run lint && (cd supabase/functions && deno test _shared/)` → PASS.
- [ ] **Step 2: Commit** `git add .gitignore NOTES.md CLAUDE.md && git commit -m "Document the prototype"`.
- [ ] **Step 3:** With OK, redeploy the function if it changed since Task 5, then `git push -u origin prototype`. Find the preview URL (`gh api repos/wojciechtymicki/Homebook/commits/$(git rev-parse HEAD)/statuses` or the Vercel dashboard).
- [ ] **Step 4:** Owner signs in to Vercel once in Safari, installs to the Home Screen, tests only from the icon with the 8–10 recipe set on `gemini-3.6-flash`, then (with OK) `AI_MODEL=gemma-4-31b-it`, filling the scorecard.
