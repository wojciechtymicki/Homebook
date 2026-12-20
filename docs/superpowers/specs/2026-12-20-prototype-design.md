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
- Ingredients are already stored as `{ qty, unit, name, note }`; `formatIngredient(ing, factor)` already scales. `recipes.translations` (jsonb) already exists for the other language. No migration is expected.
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
- Known quirks accepted during solo testing (builder's call, owner to check): writing a translation bumps `updated_at`, so that recipe moves to the top of the list on both phones; and an edit made from the live app doesn't clear translations, so the prototype could show a stale one. Fix before merging to `main` with a small migration (the owner approves and runs it): the `updated_at` trigger ignores changes to `translations` only, and clears translations when the recipe's content changes.

### Servings and shopping list (app only)

- The recipe view gets a servings stepper (− / number / +). It changes the displayed amounts only; the recipe's saved servings don't change.
- A "Shopping list" button opens a list of the ingredients at the chosen servings with checkboxes (ticks kept on the device for that recipe), plus "Share" (iPhone share sheet) and "Copy". The shared text is plain: title, servings, one ingredient per line.

### Dinner tab (app only)

- A fifth tab, "Dinner", with two parts.
- **Roulette:** pick a group or "All", tap Spin, a wheel of recipe names spins and lands on one, with "Open recipe" and "Spin again". With one or no recipes in the filter it says so instead of spinning.
- **What's for dinner?** Three quick questions, one per screen, each skippable:
  1. How much time do you have? (15 / 30 / 60 / no limit, compared with prep + cook minutes; recipes with no times count as unknown and rank lower, not out.)
  2. What are you in the mood for? (the household's groups, as chips, e.g. Lunch, Keto, Favorites; the owner can add mood groups such as "Comfort" or "Light". Mood reuses groups: owner's decision.)
  3. Anything you want to use up? (free text, matched against ingredient names, ignoring Polish diacritics, as search already does.)
  The result is the top 3 matches with a one-line reason each ("30 min, uses chicken"). No AI.

### Import screen

- Only two ways to add a recipe (owner's decision): **Paste a link** and **Take a picture**. "Start blank" is removed. Every import opens the editor as a draft to check before saving, and saved recipes can still be edited.
- "Take a picture" opens the iPhone menu (Take Photo or Photo Library), so screenshots and photos already taken also work; up to 4 photos of one recipe. The photo is read by AI into the recipe (builder's call on keeping the library option).
- Error messages say what to do next (try a photo, try again tomorrow when the free limit is hit).

### No sign-in (prototype only)

- Owner's decision: no sign-in screen. On first open the app creates an anonymous Supabase account for that device (`signInAnonymously`) and, if it has no kitchen yet, creates one automatically ("My kitchen") with the default groups. The login and create/join-kitchen screens are not shown in the prototype.
- Row-level security, the household scoping and the edge function's user and membership checks keep working unchanged, because an anonymous user is still a signed-in user to Supabase.
- Requires the owner to switch on "Allow anonymous sign-ins" in Supabase (Authentication settings). The live app is unaffected: it keeps its password sign-in.
- Accepted trade-offs: the prototype starts with an empty kitchen, separate from the real one; if Safari's data is cleared or the home-screen app removed, that kitchen is lost. While anonymous sign-ins are on, anyone who has the public app key could create throwaway accounts on the project; switch them off when testing ends.
- Google sign-in (with merging of existing accounts and removal of passwords) is a later, separate step. Supabase can later attach a Google identity to an anonymous account, so prototype data could be kept.

### Testing

- Deploy `import-recipe` and set the secrets (with the owner's OK; the key is typed by the owner in his own terminal).
- Push the `prototype` branch (with OK) to get the Vercel preview link; test on the iPhone with real Polish and English links, cookbook pages and handwritten cards, on both Gemma and Gemini Flash.
- Unit tests for the pure logic: scaling and shopping-list text, the questionnaire ranking, roulette filtering, AI output validation.

## Left to the builder

- Exact Google model IDs and whether the chosen Gemma model accepts images and structured JSON output on the Gemini API (check the current docs; if not, ask for JSON in the prompt and validate).
- Whether Supabase's built-in token check on functions works with this project's new keys (NOTES.md item 4); fall back to `--no-verify-jwt`, since the function checks the user itself.
- Wheel animation details, exact layouts and copy, following the existing CSS.
- Test runner choice (Vitest fits Vite).

- Whether the Vercel preview link needs a Vercel sign-in on the iPhone; if so, the owner signs in once in Safari for testing.

## Decisions log

- Owner: free Google AI key (set as `GOOGLE_AI_API_KEY`); translate automatically on save; mood reuses groups; test alone first on the live database; only link and photo to add a recipe; no sign-in in the prototype.
- Builder's calls: on-device ticks for the shopping list; servings stepper doesn't change the saved recipe; three dinner questions (time, mood/group, ingredients); accept the translation quirks above until merge; `main` merged into `prototype` so `NOTES.md` is present.
