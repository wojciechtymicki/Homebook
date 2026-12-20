# Home Hub Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A no-sign-in prototype of Home Hub with real link and photo import (Google AI free tier), servings and shopping list, automatic PL/EN translation, and a Dinner tab (roulette + three questions).

**Architecture:** The React PWA signs in anonymously and auto-creates a kitchen, so all existing RLS and household scoping keep working. All AI work runs in the `import-recipe` Supabase Edge Function behind a small provider interface (`google` now, `anthropic` kept), chosen by secrets. Everything that doesn't need AI (scaling, shopping list, roulette, questions) is pure app-side logic with unit tests.

**Tech Stack:** React 19, Vite 8, TypeScript 7, react-router 7, Supabase JS 2.120, Deno (Edge Functions), Vitest (new, app tests), `deno test` (function tests), Gemini API `generateContent` over `fetch`.

**Spec:** `docs/superpowers/specs/2026-12-20-prototype-design.md`

## Global Constraints

- Work only on branch `prototype`. Never push to or merge into `main`.
- No secret in the repo or in any `VITE_` variable. Server secrets: `GOOGLE_AI_API_KEY` (already set), `AI_PROVIDER`, `AI_MODEL`, `ANTHROPIC_API_KEY` (placeholder, unused while `AI_PROVIDER=google`).
- Ask the owner before every deploy, secret change, push, Supabase setting change or SQL run. The owner types keys himself.
- No database migration in this plan. Recipes are saved in their original language; translations go only into `recipes.translations`.
- Gemini call: `POST https://generativelanguage.googleapis.com/v1beta/models/{AI_MODEL}:generateContent`, header `x-goog-api-key: <GOOGLE_AI_API_KEY>`, body fields camelCase: `contents[].parts[]` with `{ text }` or `{ inlineData: { mimeType, data } }`, `generationConfig.responseMimeType = "application/json"`, and `generationConfig.responseJsonSchema` **only for models whose id starts with `gemini-`** (Gemma structured output is not documented: for `gemma-*` put the schema in the prompt instead). Text is at `candidates[0].content.parts[].text`. (Verified against Google's docs on 2026-12-20; `generateContent` is labelled legacy but supported, and is the only endpoint the Gemma docs show.)
- Default `AI_MODEL`: `gemini-3.6-flash`. Second model to compare during testing: `gemma-4-31b-it`. Both listed as free of charge; exact free-tier limits are not published per model.
- Default kitchen for a new device: name `My kitchen`, display name `Me` (existing `create_household` RPC adds Favorites, Lunch, Dinner, Keto).
- UI copy in English. Recipe content stays in its own language.

## Review Focus

1. **Anonymous sign-ins switched off in Supabase** (or the call fails): the app shows "Can't start the app: anonymous sign-ins are off in Supabase" with a Retry button, never an endless spinner. Test in Task 4.
2. **Free daily AI limit reached** (HTTP 429 from Google): import shows "Today's free AI limit is used up. Try again tomorrow."; a save still succeeds and the recipe shows a "Try again" translation button. Tests in Task 2 and Task 6.
3. **AI answer unusable** (not JSON, wrapped in ``` fences, missing fields, `found: false` for a blurry photo or non-recipe page, translated ingredient list of a different length): a clear "Couldn't read a recipe there" error, never a half-filled draft or a mismatched translation. Tests in Task 1.
4. **Odd recipe numbers:** servings 0 or missing, ingredients with no amount ("sól do smaku"), stepper pushed below 1: no `NaN`, unscaled lines stay as written, stepper floor is 1. Tests in Task 5.
5. **Dinner with little to work with:** empty kitchen, a group with one recipe, every question skipped, nothing matches the time limit: roulette says why it can't spin; questions return the best matches it has or "No recipe fits, try fewer answers". Tests in Task 7.

---

### Task 1: Recipe schema and AI output validation (function side)

**Files:**
- Create: `supabase/functions/deno.json` — `{ "nodeModulesDir": "none" }` so Deno ignores the app's `node_modules`.
- Create: `supabase/functions/_shared/recipe.ts`
- Test: `supabase/functions/_shared/recipe_test.ts`

**Interfaces:**
- Produces:
  - `type Lang = 'pl' | 'en'`
  - `interface ExtractedRecipe { title: string; description: string | null; servings: number | null; prep_minutes: number | null; cook_minutes: number | null; ingredients: string[]; steps: string[]; language: Lang }`
  - `interface Ingredient { qty: number | null; unit: string | null; name: string; note?: string | null }`
  - `interface TranslatableRecipe { title: string; description: string | null; ingredients: Ingredient[]; steps: string[]; language: Lang }`
  - `interface Translation { title: string; description: string | null; ingredients: Ingredient[]; steps: string[] }` (the shape stored in `recipes.translations[lang]`, same as the app's `Pick<Recipe,'title'|'description'|'ingredients'|'steps'>`)
  - `const EXTRACT_SCHEMA` (the existing `RECIPE_SCHEMA` from `import-recipe/index.ts`, moved here unchanged)
  - `const TRANSLATE_SCHEMA` — object `{ title: string, description: string|null, ingredients: [{ unit: string|null, name: string, note: string|null }], steps: string[] }`, all required, `additionalProperties: false`
  - `class RecipeReadError extends Error` (message is user-facing)
  - `parseModelJson(text: string): unknown` — strips one surrounding ```json fence, then `JSON.parse`; throws `RecipeReadError("Couldn't read a recipe there. Try a clearer photo or another link.")` on failure
  - `validateExtracted(x: unknown): ExtractedRecipe` — throws `RecipeReadError` with `"No recipe found there."` when `found === false`, the read error above when the title is empty or ingredients or steps are empty; coerces non-integer or non-positive numbers to `null`; unknown language becomes `'pl'` if the text has Polish letters, else `'en'`
  - `validateTranslation(x: unknown, original: TranslatableRecipe): Translation` — throws `RecipeReadError("Couldn't translate this recipe. Try again.")` if the ingredient or step count differs; copies each `qty` from `original.ingredients[i]`, takes `unit`, `name`, `note` from the model

- [ ] **Step 1: Write the failing tests** in `recipe_test.ts` (`Deno.test`, `assertEquals`/`assertThrows` from `jsr:@std/assert`):
  - `parseModelJson('```json\n{"a":1}\n```')` → `{ a: 1 }`; `parseModelJson('nope')` throws `RecipeReadError`.
  - `validateExtracted({ found: false, ... })` throws with message `"No recipe found there."`.
  - `validateExtracted` with `servings: 2.5`, `prep_minutes: -3` → `servings: null`, `prep_minutes: null`; with `ingredients: []` throws.
  - `validateTranslation` with 2 translated ingredients for a 3-ingredient original throws; with matching counts returns `qty` from the original (`200`) and `name` from the model (`"flour"`).
- [ ] **Step 2: Run** `cd supabase/functions && deno test _shared/` — expect FAIL (module not found).
- [ ] **Step 3: Implement** `_shared/recipe.ts` with the signatures above.
- [ ] **Step 4: Run** `cd supabase/functions && deno test _shared/` — expect PASS.
- [ ] **Step 5: Commit** `git add supabase/functions/deno.json supabase/functions/_shared/recipe.ts supabase/functions/_shared/recipe_test.ts && git commit -m "Validate AI recipe output"`

### Task 2: AI providers (Google and Anthropic)

**Files:**
- Create: `supabase/functions/_shared/ai.ts`, `supabase/functions/_shared/ai_google.ts`, `supabase/functions/_shared/ai_anthropic.ts`
- Test: `supabase/functions/_shared/ai_google_test.ts`, `supabase/functions/_shared/ai_test.ts`

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:
  - `type AiInput = { kind: 'page'; url: string; text: string } | { kind: 'photos'; images: { data: string; mediaType: string }[] }`
  - `interface AiProvider { extractRecipe(input: AiInput): Promise<ExtractedRecipe>; translateRecipe(recipe: TranslatableRecipe, target: Lang): Promise<Translation> }`
  - `class AiError extends Error { kind: 'limit' | 'auth' | 'blocked' | 'service' }` with user-facing messages: limit → `"Today's free AI limit is used up. Try again tomorrow."`; auth → `"The AI key isn't working. Check GOOGLE_AI_API_KEY in Supabase."`; blocked → `"The AI declined to read this."`; service → `"The AI service had a problem. Try again in a moment."`
  - `getProvider(env: (name: string) => string | undefined): AiProvider` — reads `AI_PROVIDER` (default `google`), `AI_MODEL` (default `gemini-3.6-flash` for google, `claude-opus-5-5` for anthropic), and the provider's key; throws `AiError('auth')` if the key is missing.
  - In `ai_google.ts`: `type GooglePart = { text: string } | { inlineData: { mimeType: string; data: string } }`; `buildGoogleRequest(model: string, parts: GooglePart[], schema: object): object`; `readGoogleResponse(status: number, json: unknown): string` returning the joined text; `googleProvider(apiKey: string, model: string, fetchFn = fetch): AiProvider`.
  - In `ai_anthropic.ts`: `anthropicProvider(apiKey: string, model: string): AiProvider` — the existing `askClaude` logic from `import-recipe/index.ts` moved here, plus a translate call using `TRANSLATE_SCHEMA`.
- Prompts: keep the existing `INSTRUCTIONS` text for extraction (moved to `_shared/recipe.ts` as `EXTRACT_INSTRUCTIONS`). Translation prompt: "Translate this recipe from {Polish|English} to {English|Polish}. Keep every ingredient and step in the same order and count. Translate units to the usual unit words of the target language. Return only JSON matching the schema." For `gemma-*` models append "Return only JSON, no other text, matching this JSON Schema:" plus the schema.

- [ ] **Step 1: Write the failing tests** in `ai_google_test.ts`:
  - `buildGoogleRequest('gemini-3.6-flash', [{ text: 'x' }], EXTRACT_SCHEMA)` has `generationConfig.responseMimeType === 'application/json'` and `generationConfig.responseJsonSchema === EXTRACT_SCHEMA`.
  - `buildGoogleRequest('gemma-4-31b-it', ...)` has `responseMimeType` but no `responseJsonSchema`, and its last text part contains `"JSON Schema"`.
  - `readGoogleResponse(200, { candidates: [{ content: { parts: [{ text: '{"a"' }, { text: ':1}' }] }, finishReason: 'STOP' }] })` → `'{"a":1}'`.
  - `readGoogleResponse(429, {...})` throws `AiError` kind `limit`; `401` and `403` → `auth`; `500` → `service`; `200` with `promptFeedback.blockReason: 'SAFETY'` or `finishReason: 'SAFETY'` → `blocked`; `finishReason: 'MAX_TOKENS'` → `RecipeReadError`.
  - `googleProvider('k', 'gemini-3.6-flash', fakeFetch).extractRecipe({ kind: 'photos', images: [{ data: 'AAA', mediaType: 'image/jpeg' }] })` calls the URL `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent` with header `x-goog-api-key: k` and returns a validated `ExtractedRecipe`.
  - In `ai_test.ts`: `getProvider(() => undefined)` throws `AiError` kind `auth`; with `AI_PROVIDER=google` and a key it returns a provider.
- [ ] **Step 2: Run** `cd supabase/functions && deno test _shared/` — expect FAIL.
- [ ] **Step 3: Implement** `ai.ts`, `ai_google.ts`, `ai_anthropic.ts` with the signatures above.
- [ ] **Step 4: Run** `cd supabase/functions && deno test _shared/ && deno check _shared/*.ts` — expect PASS.
- [ ] **Step 5: Commit** `git add supabase/functions/_shared && git commit -m "Add Google and Anthropic AI providers"`

### Task 3: Edge function uses the provider and gains a translate action

**Files:**
- Modify: `supabase/functions/import-recipe/index.ts`

**Interfaces:**
- Consumes: `getProvider`, `AiError`, `RecipeReadError`, `validateTranslation` input types (Tasks 1–2).
- Produces (HTTP contract the app uses):
  - `POST { householdId, url }` or `{ householdId, images }` → `200 { draft }` (unchanged shape, `ImportDraft` in `src/lib/api.ts`).
  - `POST { action: 'translate', recipeId }` → reads the recipe with the user's client (RLS), translates to the other language, writes `translations = { [target]: Translation }` with the user's client, returns `200 { language: target }`.
  - Errors: `AiError` limit → 429, other `AiError` and `RecipeReadError` → 422, auth/membership as today (401/403); body always `{ error: <user-facing message> }`.

- [ ] **Step 1: Replace** `askClaude` calls with `getProvider(Deno.env.get).extractRecipe(...)`; keep JSON-LD, page text, image copy, auth and membership checks as they are. Delete the moved Claude code.
- [ ] **Step 2: Add** the `translate` branch before the import branches: membership is checked by reading the recipe through RLS (no row → 404 `"Recipe not found."`).
- [ ] **Step 3: Update** the catch block to map `AiError`/`RecipeReadError` to the statuses above.
- [ ] **Step 4: Run** `cd supabase/functions && deno check import-recipe/index.ts && deno test _shared/` — expect PASS.
- [ ] **Step 5: Commit** `git add supabase/functions/import-recipe/index.ts && git commit -m "Import and translate through the AI provider"`

### Task 4: No sign-in: anonymous account and automatic kitchen

**Files:**
- Modify: `package.json` (devDependency `vitest`, script `"test": "vitest run"`)
- Create: `src/lib/bootstrap.ts`
- Test: `src/lib/bootstrap.test.ts`
- Modify: `src/lib/session.tsx`, `src/App.tsx`, `src/pages/Settings.tsx`

**Interfaces:**
- Produces:
  - `ensureSession(client: Pick<SupabaseClient, 'auth'>): Promise<Session>` — returns the stored session, or calls `auth.signInAnonymously()`; on error throws `Error("Can't start the app: anonymous sign-ins are off in Supabase.")` when the error message mentions anonymous sign-ins being disabled, else the original message.
  - `ensureHousehold(getMine: () => Promise<Household | null>, create: (name: string, displayName: string) => Promise<unknown>): Promise<Household>` — returns the existing kitchen or creates `My kitchen` / `Me` and reads it back.
  - `AppState` gains `startError: string | null` and `retry: () => void`.

- [ ] **Step 1: Install** `npm install -D vitest` and add the `test` script.
- [ ] **Step 2: Write the failing tests** in `bootstrap.test.ts` with fake clients: stored session returned without calling `signInAnonymously`; no session → `signInAnonymously` called once; `signInAnonymously` error `"Anonymous sign-ins are disabled"` → the friendly message; `ensureHousehold` with none calls `create('My kitchen', 'Me')` once and returns the read-back kitchen; with one existing it doesn't call `create`.
- [ ] **Step 3: Run** `npm test` — expect FAIL.
- [ ] **Step 4: Implement** `bootstrap.ts`; in `session.tsx` call `ensureSession` on start and `ensureHousehold` in `refresh`, setting `startError` on failure.
- [ ] **Step 5: Update** `App.tsx`: remove the `Login` and `Setup` branches; when `startError` is set, show it with a Retry button (calls `retry`). In `Settings.tsx` hide the invite section, "Signed in as" and Sign out (signing out would lose the kitchen); keep "Install on iPhone".
- [ ] **Step 6: Run** `npm test && npm run build && npm run lint` — expect PASS, no new lint warnings.
- [ ] **Step 7: Commit** `git add package.json package-lock.json src && git commit -m "Prototype: start without sign-in"`
- [ ] **Step 8: Checkpoint with the owner (ask first, one at a time):** owner turns on "Allow anonymous sign-ins" in Supabase; then, with his OK, `supabase secrets set AI_PROVIDER=google AI_MODEL=gemini-3.6-flash` and `supabase functions deploy import-recipe`. If calls fail with 401 before reaching the function, redeploy with `--no-verify-jwt` (the function checks the user itself). Run `npm run dev`, open http://localhost:5173: the app opens straight to an empty "My kitchen". Import one recipe link and one photo through the existing Add screen to prove the AI works end to end before building the rest.

### Task 5: Add screen with two options; servings and shopping list

**Files:**
- Modify: `src/pages/Import.tsx`, `src/pages/RecipeEdit.tsx`, `src/pages/RecipeView.tsx`, `src/App.tsx`, `src/index.css`
- Create: `src/lib/shopping.ts`, `src/components/ServingsStepper.tsx`, `src/pages/ShoppingList.tsx`
- Test: `src/lib/shopping.test.ts`

**Interfaces:**
- Consumes: `formatIngredient(ing, factor)` from `src/lib/ingredients.ts`.
- Produces:
  - `scaleFactor(baseServings: number | null | undefined, servings: number): number` — `servings / base`, or `1` when base is missing or ≤ 0.
  - `clampServings(n: number): number` — integer, minimum 1, maximum 99.
  - `shoppingListText(recipe: Pick<Recipe,'title'|'servings'|'ingredients'>, servings: number): string` — `"<title> (<servings> servings)"`, blank line, one `formatIngredient(ing, factor)` per line.
  - `loadTicks(recipeId: string): Set<number>` / `saveTicks(recipeId: string, ticks: Set<number>): void` — `localStorage` key `shopping:<recipeId>`.
  - Route `/recipe/:id/shopping?servings=N`.

- [ ] **Step 1: Write the failing tests** in `shopping.test.ts`: `scaleFactor(4, 2) === 0.5`; `scaleFactor(0, 3) === 1`; `scaleFactor(null, 3) === 1`; `clampServings(0) === 1`; `clampServings(2.6) === 3`; `shoppingListText` for `{ title: 'Pierogi', servings: 4, ingredients: [{ qty: 500, unit: 'g', name: 'mąki' }, { qty: null, unit: null, name: 'sól do smaku' }] }` at 2 servings equals `"Pierogi (2 servings)\n\n250 g mąki\nsól do smaku"`.
- [ ] **Step 2: Run** `npm test` — expect FAIL.
- [ ] **Step 3: Implement** `shopping.ts`.
- [ ] **Step 4: Run** `npm test` — expect PASS.
- [ ] **Step 5: Build the UI:** `Import.tsx` keeps exactly two cards, **Paste a link** and **Take a picture** (file input `accept="image/*" multiple`, no `capture`, up to 4), and drops "Start blank". `/new` without a draft in router state redirects to `/add`. `RecipeView` gets the `ServingsStepper` (− / number / +, using `clampServings`) feeding `formatIngredient(ing, factor)`, and a "Shopping list" link to the new route. `ShoppingList` shows checkboxes (ticks via `loadTicks`/`saveTicks`), **Share** (`navigator.share({ text })`, falling back to clipboard) and **Copy**.
- [ ] **Step 6: Run** `npm test && npm run build && npm run lint` — expect PASS.
- [ ] **Step 7: Commit** `git add src && git commit -m "Two-way Add screen, servings and shopping list"`

### Task 6: Automatic translation

**Files:**
- Create: `src/lib/translation.ts`
- Test: `src/lib/translation.test.ts`
- Modify: `src/lib/api.ts` (`saveRecipe` clears translations; `requestTranslation`), `src/pages/RecipeEdit.tsx`, `src/pages/RecipeView.tsx`

**Interfaces:**
- Consumes: the `translate` action from Task 3.
- Produces:
  - `otherLang(lang: Lang): Lang`
  - `type TranslationState = { status: 'ready' } | { status: 'running' } | { status: 'failed'; message: string } | { status: 'none' }`
  - `translationState(recipe: Recipe, running: ReadonlySet<string>, failed: ReadonlyMap<string, string>): TranslationState` — `ready` when `recipe.translations[otherLang(recipe.language)]` exists, else `running`/`failed`/`none`.
  - `requestTranslation(recipeId: string): Promise<void>` in `api.ts` — invokes the function with `{ action: 'translate', recipeId }`, surfacing `{ error }` like `callImport` does.
  - A tiny store in `translation.ts`: `startTranslation(recipeId, run: () => Promise<void>, onDone: () => void): void`, `useTranslationStore(): { running: ReadonlySet<string>; failed: ReadonlyMap<string, string> }` (module-level state + `useSyncExternalStore`).
  - `saveRecipe` sends `translations: {}` on every insert and update.

- [ ] **Step 1: Write the failing tests** in `translation.test.ts`: `otherLang('pl') === 'en'`; `translationState` → `ready` with `translations.en` present on a Polish recipe, `running` when the id is in `running`, `failed` with the stored message, else `none`; `startTranslation` with a rejecting `run` (`new Error("Today's free AI limit is used up. Try again tomorrow.")`) leaves the id in `failed` with that message and out of `running`.
- [ ] **Step 2: Run** `npm test` — expect FAIL.
- [ ] **Step 3: Implement** `translation.ts`, `requestTranslation`, and the `translations: {}` in `saveRecipe`.
- [ ] **Step 4: Run** `npm test` — expect PASS.
- [ ] **Step 5: Wire the UI:** after a successful save in `RecipeEdit`, call `startTranslation(savedId, () => requestTranslation(savedId), refresh)` without awaiting, then navigate. `RecipeView` shows a `PL | EN` toggle: original language by default; the other side shows the stored translation (ingredients through the same scaled `formatIngredient`), or "Translating…", or the failure message with **Try again**, or (state `none`, e.g. recipes saved by the live app) a **Translate** button.
- [ ] **Step 6: Run** `npm test && npm run build && npm run lint` — expect PASS.
- [ ] **Step 7: Commit** `git add src && git commit -m "Translate recipes automatically after saving"`

### Task 7: Dinner tab: roulette and three questions

**Files:**
- Create: `src/lib/text.ts` (move `norm` out of `RecipeList.tsx` as `normalize(s: string): string`), `src/lib/dinner.ts`, `src/pages/Dinner.tsx`, `src/components/Roulette.tsx`, `src/components/DinnerQuestions.tsx`
- Test: `src/lib/dinner.test.ts`
- Modify: `src/pages/RecipeList.tsx` (import `normalize`), `src/App.tsx` (route `/dinner`, fifth tab "🎲 Dinner" between Add and Groups), `src/index.css`

**Interfaces:**
- Produces:
  - `recipesInGroup(recipes: Recipe[], groupId: string | null): Recipe[]`
  - `pickRandom<T>(items: T[], rand: () => number = Math.random): T | null`
  - `interface DinnerAnswers { maxMinutes: 15 | 30 | 60 | null; groupId: string | null; useUp: string }`
  - `interface Suggestion { recipe: Recipe; reason: string }`
  - `suggestDinner(recipes: Recipe[], answers: DinnerAnswers, groups: RecipeGroup[]): Suggestion[]` — at most 3.

Ranking (the spec leaves the formula open; this is the decision):
- Group: if `groupId` is set, only recipes in that group.
- Time: `total = (prep_minutes ?? 0) + (cook_minutes ?? 0)`, unknown when both are null. If `maxMinutes` is set, drop recipes with a known `total > maxMinutes`; known and within the limit scores +2; unknown scores 0.
- Use-up: split `normalize(useUp)` on commas and whitespace, keep words of 3+ letters; +1 for each word found in any `normalize(ingredient.name)`. Recipes with no match stay in.
- Sort by score desc, then title; take 3.
- Reason, joined with ", ": `"<total> min"` when known, the group's name when chosen, `"uses <words>"` when any matched. Empty → `"from your recipes"`.

Roulette: pick the winner with `pickRandom` first, then show a wheel of at most 12 names that includes the winner and rotate it (CSS transform, about 3 s, ease-out) to land on the winner; then **Open recipe** and **Spin again**. With 0 recipes: "Add a recipe first."; with 1: "Only one recipe here: <title>" plus **Open recipe**.

Questions: one per screen, each with **Skip**: 1) "How much time do you have?" 15 / 30 / 60 / No limit; 2) "What are you in the mood for?" group chips; 3) "Anything you want to use up?" text field. Then up to 3 suggestion cards with their reasons, or "No recipe fits, try fewer answers" with **Start over**.

- [ ] **Step 1: Write the failing tests** in `dinner.test.ts`:
  - `pickRandom([], ...) === null`; `pickRandom(['a','b','c'], () => 0.99) === 'c'`.
  - `recipesInGroup` keeps only recipes whose `recipe_group_items` contain the id; `null` returns all.
  - `suggestDinner` with all answers skipped on 5 recipes returns 3, sorted by title, reasons `"from your recipes"` or `"<n> min"`.
  - `maxMinutes: 30` drops a 45-minute recipe, keeps a 20-minute one (reason starts `"20 min"`) ranked above one with no times.
  - `useUp: "kurczak, ryż"` ranks a recipe with ingredients `kurczaka` and `ryżu` first with reason containing `"uses kurczak, ryz"` (normalized words) — assert `reason.includes('uses')`.
  - Empty recipe list → `[]`.
- [ ] **Step 2: Run** `npm test` — expect FAIL.
- [ ] **Step 3: Implement** `text.ts`, `dinner.ts`, and switch `RecipeList` to `normalize`.
- [ ] **Step 4: Run** `npm test` — expect PASS.
- [ ] **Step 5: Build** `Dinner.tsx` (Roulette on top with a group filter chip row incl. "All", Questions below), `Roulette.tsx`, `DinnerQuestions.tsx`, the tab and route.
- [ ] **Step 6: Run** `npm test && npm run build && npm run lint` — expect PASS.
- [ ] **Step 7: Commit** `git add src && git commit -m "Dinner tab: roulette and what's for dinner"`

### Task 8: Try it on the iPhone

**Files:**
- Modify: `.gitignore` (already has the Supabase CLI state lines; commit them here)
- Modify: `NOTES.md` (prototype status, secrets used, the two accepted translation quirks and the migration that fixes them before merge, how to switch `AI_MODEL`), `CLAUDE.md` (add `npm test`, `deno test` and the `supabase/functions/_shared` layout; commit it here).

- [ ] **Step 1: Redeploy** the function if Tasks 5–7 changed it (they shouldn't): with the owner's OK, `supabase functions deploy import-recipe`.
- [ ] **Step 2: Push** with the owner's OK: `git push -u origin prototype`. Read the Vercel preview URL from the GitHub commit status (`gh api repos/wojciechtymicki/Homebook/commits/$(git rev-parse HEAD)/statuses`) or the owner's Vercel dashboard. If the link asks for a Vercel sign-in, the owner signs in once in Safari.
- [ ] **Step 3: Owner tests on the iPhone** (Safari, then Add to Home Screen): 3 Polish and 3 English recipe links (at least one without embedded data), a printed cookbook page, a handwritten card, a screenshot; servings and shopping list share; translation both ways; roulette and questions. Then switch `AI_MODEL=gemma-4-31b-it` (owner's OK) and repeat the photo tests to compare.
- [ ] **Step 4: Commit** `git add .gitignore NOTES.md CLAUDE.md && git commit -m "Document the prototype"`, push with the owner's OK.
