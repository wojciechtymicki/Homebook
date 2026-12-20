# Home Hub prototype: all features, free Google AI

Date: 2026-12-20. Branch: `prototype` (from `claude/phase-2-import`).

## Intent

Finish every feature the app should have (phases 2 to 5 in `NOTES.md`) so the owner can try the whole app for real on his iPhone before choosing and paying for an AI model. The owner tests alone first, with no sign-in; sharing with his wife and Google sign-in come later.

A realistic test must include two things working for real, not as samples:

- importing a recipe from a link;
- taking a photo of a recipe (cookbook page, handwritten card, screenshot) and getting the recipe extracted.

## Goals

1. Link import: recipe data embedded in the page first (no AI), AI fallback for pages without it.
2. Photo import: up to 4 photos of one recipe, read by AI into an editable draft.
3. Change servings on a recipe and see every ingredient amount rescaled.
4. Shopping list per recipe, at the chosen servings, that can be copied or shared.
5. Polish/English translation of a recipe, with a toggle in the recipe view.
6. Dinner roulette: spin to pick a random recipe, optionally limited to one group.
7. "What's for dinner?" questions that suggest recipes from the household's own book.
8. Testable on the iPhone through the Vercel preview link for the branch.

## Non-goals

- Choosing the final AI model. The prototype uses Google's free tier; the decision comes after testing.
- Merging to `main` or changing the live app.
- Sign-in of any kind (Google sign-in comes later), sharing a kitchen between people.
- A separate test Supabase project. The preview uses the live project and its data (accepted by the owner).
- Meal planning across days, a combined shopping list for several recipes, nutrition.

## Anti-goals (failure even if it "works")

- Any secret key in the repo or in a `VITE_` variable.
- The live app (`main`) changing or breaking.
- A recipe silently translated or altered on import: it is saved in its original language, and the user reviews every draft before saving.
- Swapping the model later requiring more than one file and one secret to change.

## Constraints

- Frontend: React + Vite PWA, existing patterns in `src/lib/api.ts`, `src/lib/session.tsx`, `src/pages/*`.
- Server: one Supabase Edge Function (Deno), `import-recipe`, deployed to project `zifzywmhaopustrmwudw`. The live app doesn't call it, so deploying it does not change the live app.
- AI: Google AI Studio free key, stored only as a Supabase function secret. Free-tier daily limits apply; on the free tier Google may use the inputs to improve its products (owner informed).
- Ingredients are already stored as `{ qty, unit, name, note }`; `formatIngredient(ing, factor)` already scales. `recipes.translations` (jsonb) already exists for the other language. One additive migration (`0003`): the `cuisine` field and the trigger fix. Never use `supabase db push` (migrations 0001 and 0002 were applied by hand and aren't in the CLI's history); the owner runs `0003` in the SQL editor.
- Each deploy, secret change, push and SQL run needs the owner's explicit OK.

## Approaches considered (for photo scanning)

1. **Free Google AI key (chosen).** Real photo and link extraction now, and the same key lets us compare Gemma and Gemini Flash on the owner's own recipes, which is the model trial he wants. Costs: free-tier limits and Google's data use on the free tier.
2. iPhone Live Text plus a rule-based "paste recipe text" splitter. Free and private, but an extra step, fragile on messy pages and handwriting, and it doesn't test a model.
3. Text recognition in the browser (Tesseract). Free, but poor on layout, handwriting and Polish; not a realistic test.

The owner picked 1.

## Design

### AI layer (server)

- One module, `supabase/functions/_shared/ai.ts`, exposes two calls: `extractRecipe(input)` (page text or images to a recipe draft) and `translateRecipe(recipe, targetLang)`.
- The provider is chosen by secret `AI_PROVIDER` (`google` now; the existing Claude code kept as the `anthropic` option) and the model by `AI_MODEL`. The Google key lives in secret `GOOGLE_AI_API_KEY`.
- The rest of the function (JSON-LD parsing, photo copy to storage, auth and membership checks) stays as on the phase-2 branch and doesn't know which provider runs.
- Output is validated against the same recipe shape before it reaches the app; a malformed answer becomes a clear error ("Couldn't read this recipe, try another photo"), not a half-filled draft.
- During testing we try Gemma and Gemini Flash by changing `AI_MODEL` only.

### Translation (server + app)

- The edge function gets a second action, `translate`, taking a recipe id. It reads the recipe as the signed-in user (so RLS applies), translates title, description, ingredient names and notes, and steps into the other language, and stores the result in `recipes.translations[<lang>]`. Amounts and units stay numeric; only words change.
- **Automatic (owner's decision):** every save from the prototype (new recipe, edit, import after review) clears the stored translation and then asks the function to translate. The save itself never waits on or fails because of translation: the recipe is saved first, translation runs after.
- Drafts are never translated before review; only saved recipes are.
- In the recipe view, a "PL / EN" toggle shows the other language. While a translation is running it says "Translating…"; if it failed or hit the free daily limit, it says so with a "Try again" button.
- The two translation quirks (a recipe jumping to the top of the list when its translation is written; an edit from the live app keeping a stale translation) are fixed now, in the same database change as the cuisine field (owner's decision): the `updated_at` trigger ignores changes to `translations` and `cuisine` only, and clears translations when the recipe's content changes.

### Cuisine (owner's decisions)

- Every recipe can have one cuisine from a fixed list: Polish, Italian, French, Greek & Mediterranean, Spanish, Middle Eastern, Indian, Chinese, Japanese, Thai & Vietnamese, Mexican, American, Other; or none.
- Stored in a new optional `recipes.cuisine` field (one additive migration that the owner approves and runs in the SQL editor, together with the trigger fix above). The live app ignores the field.
- How it's set: the page's own schema.org `recipeCuisine` when present (no AI cost); otherwise the AI picks it while reading a photo or a page without embedded data; for an embedded-data recipe without a cuisine tag, the AI picks it in the same background call that translates the recipe after saving. The editor has a cuisine dropdown, including "None".
- Shown as a small tag on the recipe page and as a filter in the roulette next to the group filter; not in the main recipe list.

### Servings and shopping list (app only)

- The recipe view gets a servings stepper (− / number / +). It changes the displayed amounts only; the recipe's saved servings don't change.
- A "Shopping list" button opens a list of the ingredients at the chosen servings with checkboxes (ticks kept on the device for that recipe), plus "Share" (iPhone share sheet) and "Copy". The shared text is plain: title, servings, one ingredient per line.

### Dinner tab (app only)

- A fifth tab, "Dinner", with two parts.
- **Roulette:** pick a group and/or a cuisine (each with "All"), tap Spin, a wheel of recipe names spins and lands on one, with "Open recipe" and "Spin again". With one or no recipes in the filter it says so instead of spinning.
- **What's for dinner?** Six questions, one per screen, each skippable (owner's decisions):
  1. How much time do you have? 15 min / 30 min / 1 hour / No rush. Strict: recipes known to take longer (prep + cook) are hidden; recipes with no time saved stay, ranked lower and marked "time unknown".
  2. Which cuisine? Only cuisines at least one recipe has, plus "Any"; one pick.
  3. What kind of meal? The household's groups (Favorites, Lunch, Dinner, Keto, plus custom ones); one pick.
  4. How much effort? Quick and easy (≤ 8 ingredients and ≤ 5 steps) / Normal / I feel like cooking (> 12 ingredients or > 8 steps). Ranking only, never hides.
  5. Anything you want to use up? Free text; recipes using those ingredients rank first.
  6. Anything to avoid? Free text; strict: recipes containing any of those words are hidden.
  Matching ignores Polish diacritics, as search already does. The result is up to 3 suggestions with a one-line reason each ("30 min, Italian, uses chicken"). If nothing fits, the app names the answer that ruled out the most recipes and offers to drop it ("Nothing in Keto under 15 min. Try without the time limit?"). No AI.

### Import screen

- Only two ways to add a recipe (owner's decision): **Paste a link** and **Take a picture**. "Start blank" is removed. Every import opens the editor as a draft to check before saving, and saved recipes can still be edited.
- "Take a picture" opens the iPhone menu (Take Photo or Photo Library), so screenshots and photos already taken also work; up to 4 photos of one recipe (owner confirmed). The photo is read by AI into the recipe. Photo imports are saved without a picture; one can be added in the editor (owner's decision).
- Every saved recipe can still be edited and deleted (owner confirmed).
- Error messages say what to do next (try a photo, try again tomorrow when the free limit is hit).

### No sign-in (prototype only)

- Owner's decision: no sign-in screen. On first open the app creates an anonymous Supabase account for that device (`signInAnonymously`) and, if it has no kitchen yet, creates one automatically ("My kitchen") with the default groups. The login and create/join-kitchen screens are not shown in the prototype.
- Row-level security, the household scoping and the edge function's user and membership checks keep working unchanged, because an anonymous user is still a signed-in user to Supabase.
- Requires the owner to switch on "Allow anonymous sign-ins" in Supabase (Authentication settings). The live app is unaffected: it keeps its password sign-in.
- Accepted trade-offs: the prototype starts with an empty kitchen, separate from the real one; if Safari's data is cleared or the home-screen app removed, that kitchen is lost. While anonymous sign-ins are on, anyone who has the public app key could create throwaway accounts on the project; switch them off when testing ends.
- Google sign-in (with merging of existing accounts and removal of passwords) is a later, separate step. Supabase can later attach a Google identity to an anonymous account, so prototype data could be kept.

### Testing

- Deploy `import-recipe` and set the secrets (with the owner's OK; the key is typed by the owner in his own terminal).
- Push the `prototype` branch (with OK) to get the Vercel preview link. Keep Vercel's sign-in protection on for preview links (owner's decision); the owner signs in to Vercel once on the iPhone.
- The owner tests only from the Home Screen app (Safari is used just to install it), because Home Screen apps keep data separately from Safari.
- The prototype kitchen starts empty (owner's decision).
- Model comparison: `gemini-3.6-flash` against `gemma-4-31b-it` only, on a fixed set of 8 to 10 of the owner's recipes (printed pages, handwritten cards, screenshots, Polish and English links), scoring the number of fixes each import needed, in a scorecard in `NOTES.md`.
- Unit tests for the pure logic: scaling and shopping-list text, the questionnaire ranking, roulette filtering, AI output validation.

## Left to the builder

- Exact Google model IDs and whether the chosen Gemma model accepts images and structured JSON output on the Gemini API (check the current docs; if not, ask for JSON in the prompt and validate).
- Whether Supabase's built-in token check on functions works with this project's new keys (NOTES.md item 4); fall back to `--no-verify-jwt`, since the function checks the user itself.
- Wheel animation details, exact layouts and copy, following the existing CSS.
- Test runner choice (Vitest fits Vite).

- Whether the Vercel preview link needs a Vercel sign-in on the iPhone; if so, the owner signs in once in Safari for testing.

## Decisions log

- Owner: free Google AI key (set as `GOOGLE_AI_API_KEY`); translate automatically on save; mood reuses groups; test alone first on the live database; only link and photo to add a recipe; no sign-in in the prototype.
- Owner (grilling round, 2026-12-20): prototype starts empty; test from the Home Screen app only; Vercel preview protection on; photo imports without a picture; link and photo only, edit and delete kept; up to 4 photos; six-question quiz (time, cuisine, kind of meal, effort, use up, avoid) with strict time and avoid; cuisine field from a fixed list, set by the page tag or AI, editable, shown on the recipe page and in the roulette; one combined migration; compare two models with a scorecard.
- Builder's calls: on-device ticks for the shopping list; servings stepper doesn't change the saved recipe; `main` merged into `prototype` so `NOTES.md` is present.
