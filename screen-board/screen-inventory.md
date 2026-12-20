# Screen inventory: Home Hub

Generated from `flow.json` by the screen-board skill. Do not edit by hand.

**12 screens · 50 states · 58 connections** · frame width 402px

Open the board: run the dev server, then `/screen-board/board.html` (`#tab=key` or `#tab=flow&frame=<id>`).

## App start

### App start

Source: `src/App.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Loading | `start--loading` | `/` | loading |  |
| Couldn't start | `start--error` | `/` | start-error |  |
| Not configured | `start--unconfigured` | `/` | unconfigured |  |

Leads to:

- Retry (`button "Retry"`, navigate) → App start · Loading `start--loading`

## Recipes

### Recipes

Source: `src/pages/RecipeList.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Default ★ | `recipes--default` | `/` | default |  |
| Filtered by group | `recipes--filtered` | `/` | default |  |
| Search, no match | `recipes--no-match` | `/` | default |  |
| Empty | `recipes--empty` | `/` | empty |  |

Leads to:

- Open recipe (`link "Żurek"`, navigate) → Recipe · Default (PL) `recipe--default`
- Add (`link "Add"`, navigate) → Add · Default `add--default`
- Filter by group (`button "Soups"`, navigate) → Recipes · Filtered by group `recipes--filtered`
- Clear filter (`button "All"`, back) → Recipes · Default `recipes--default`
- Add a recipe (`link "Add a recipe"`, navigate) → Add · Default `add--default`

### Recipe

Source: `src/pages/RecipeView.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Default (PL) ★ | `recipe--default` | `/recipe/r-zurek` | default |  |
| Translated (EN) | `recipe--english` | `/recipe/r-zurek` | default |  |
| No translation yet | `recipe--untranslated` | `/recipe/r-aglio` | default |  |
| Translating | `recipe--translating` | `/recipe/r-aglio` | translate-busy |  |
| Translation failed | `recipe--translate-failed` | `/recipe/r-aglio` | translate-error |  |
| Not found | `recipe--not-found` | `/recipe/missing` | default |  |

Leads to:

- Back (`button "Back"`, back) → Recipes · Default `recipes--default`
- Edit (`link "Edit"`, navigate) → Recipe editor · Edit `editor--edit`
- Shopping list (`link "Shopping list"`, navigate) → Shopping list · Default `shopping--default`
- Show English (`button "EN"`, navigate) → Recipe · Translated (EN) `recipe--english`
- Delete (after confirm) (`button "Delete recipe"`, submit-success) → Recipes · Default `recipes--default`
- Show Polish (`button "PL"`, back) → Recipe · Default (PL) `recipe--default`
- Translate (`button "Translate"`, navigate) → Recipe · Translating `recipe--translating`
- Translation fails (`button "Translate"`, validation-fail) → Recipe · Translation failed `recipe--translate-failed`
- Try again (`button "Try again"`, navigate) → Recipe · Translating `recipe--translating`
- Back (`link "Back"`, back) → Recipes · Default `recipes--default`

### Recipe editor

Source: `src/pages/RecipeEdit.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Edit ★ | `editor--edit` | `/recipe/r-zurek/edit` | default |  |
| Validation: title empty | `editor--title-missing` | `/recipe/r-zurek/edit` | default |  |
| Saving | `editor--saving` | `/recipe/r-zurek/edit` | save-busy |  |
| Save failed | `editor--save-error` | `/recipe/r-zurek/edit` | save-error |  |
| Check the import (link) | `editor--import-link` | `/add` | default |  |
| Check the import (AI) | `editor--import-ai` | `/add` | import-ai | In the app this state comes from a photo; the board reaches it through a link import that returns an AI draft. |

Leads to:

- Cancel (`button "Cancel"`, back) → Recipe · Default (PL) `recipe--default`
- Save · valid (`button "Save recipe"`, submit-success) → Recipe · Default (PL) `recipe--default`
- Save · title empty (`button "Save recipe"`, validation-fail) → Recipe editor · Validation: title empty `editor--title-missing`
- Saving… (`button "Save recipe"`, navigate) → Recipe editor · Saving `editor--saving`
- Save fails (`button "Saving…"`, validation-fail) → Recipe editor · Save failed `editor--save-error`
- Save new recipe (`button "Save recipe"`, submit-success) → Recipe · Default (PL) `recipe--default`
- Cancel (`button "Cancel"`, back) → Add · Default `add--default`
- Save new recipe (`button "Save recipe"`, submit-success) → Recipe · Default (PL) `recipe--default`
- Cancel (`button "Cancel"`, back) → Add · Default `add--default`

### Shopping list

Source: `src/pages/ShoppingList.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Default ★ | `shopping--default` | `/recipe/r-zurek/shopping?servings=4` | default |  |
| Some ticked | `shopping--ticked` | `/recipe/r-zurek/shopping?servings=4` | default |  |

Leads to:

- Back (`button "Back"`, back) → Recipe · Default (PL) `recipe--default`

## Add a recipe

### Add

Source: `src/pages/Import.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Default ★ | `add--default` | `/add` | default |  |
| Validation: link empty | `add--empty` | `/add` | default |  |
| Validation: not a link | `add--not-a-url` | `/add` | default |  |
| Reading the page | `add--busy` | `/add` | import-busy |  |
| Import failed | `add--error` | `/add` | import-error |  |

Leads to:

- Import link (`button "Import"`, submit-success) → Add · Reading the page `add--busy`
- Import · empty (`button "Import"`, validation-fail) → Add · Validation: link empty `add--empty`
- Import · not a link (`button "Import"`, validation-fail) → Add · Validation: not a link `add--not-a-url`
- Photo read by AI (`label "Take or choose photos"`, submit-success) → Recipe editor · Check the import (AI) `editor--import-ai`
- Draft ready (`.notice.busy`, submit-success) → Recipe editor · Check the import (link) `editor--import-link`
- No recipe found (`.notice.busy`, validation-fail) → Add · Import failed `add--error`

## What's for dinner?

### Dinner · Roulette

Source: `src/components/Roulette.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Ready ★ | `roulette--default` | `/dinner` | default |  |
| Winner | `roulette--winner` | `/dinner` | default |  |
| Filters match nothing | `roulette--no-match` | `/dinner` | default |  |
| Only one recipe | `roulette--single` | `/dinner` | single |  |
| No recipes | `roulette--empty` | `/dinner` | empty |  |

Leads to:

- Spin (`button "Spin"`, navigate) → Dinner · Roulette · Winner `roulette--winner`
- Help me choose (`tab "Help me choose"`, navigate) → Dinner · Help me choose · 1 · Time `quiz--time`
- Open recipe (`link "Open recipe"`, navigate) → Recipe · Default (PL) `recipe--default`
- Open recipe (`link "Open recipe"`, navigate) → Recipe · Default (PL) `recipe--default`

### Dinner · Help me choose

Source: `src/components/DinnerQuiz.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| 1 · Time | `quiz--time` | `/dinner` | default |  |
| 2 · Cuisine | `quiz--cuisine` | `/dinner` | default |  |
| 3 · Kind of meal | `quiz--meal` | `/dinner` | default |  |
| 4 · Effort | `quiz--effort` | `/dinner` | default |  |
| 5 · Use up | `quiz--use-up` | `/dinner` | default |  |
| 6 · Avoid | `quiz--avoid` | `/dinner` | default |  |
| Ideas | `quiz--ideas` | `/dinner` | default |  |

Leads to:

- Pick a time (`button "30 minutes"`, navigate) → Dinner · Help me choose · 2 · Cuisine `quiz--cuisine`
- Roulette (`tab "Roulette"`, back) → Dinner · Roulette · Ready `roulette--default`
- Pick a cuisine (`button "Any"`, navigate) → Dinner · Help me choose · 3 · Kind of meal `quiz--meal`
- Pick a meal (`button "Any"`, navigate) → Dinner · Help me choose · 4 · Effort `quiz--effort`
- Pick effort (`button "Quick and easy"`, navigate) → Dinner · Help me choose · 5 · Use up `quiz--use-up`
- Next (`button "Next"`, navigate) → Dinner · Help me choose · 6 · Avoid `quiz--avoid`
- Show ideas (`button "Show ideas"`, submit-success) → Dinner · Help me choose · Ideas `quiz--ideas`
- Open an idea (`link "Open"`, navigate) → Recipe · Default (PL) `recipe--default`
- Start over (`button "Start over"`, back) → Dinner · Help me choose · 1 · Time `quiz--time`

## Groups & settings

### Groups

Source: `src/pages/Groups.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Default ★ | `groups--default` | `/groups` | default | Rename and Delete open native prompt()/confirm() dialogs, which the board cannot show. |
| Empty | `groups--empty` | `/groups` | empty |  |
| Add failed | `groups--error` | `/groups` | groups-error | Adding with an empty name does nothing and shows no message. |

Leads to:

- Show group (`link "Soups"`, navigate) → Recipes · Filtered by group `recipes--filtered`
- Add · server error (`button "Add"`, validation-fail) → Groups · Add failed `groups--error`

### Home

Source: `src/pages/Settings.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Default | `settings--default` | `/settings` | default |  |

## Built but not routed (prototype)

### Sign in

Source: `src/pages/Login.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Sign in | `login--signin` | `/?screen=login` | default | Not routed in the prototype: App.tsx starts an anonymous session instead. |
| Create account | `login--signup` | `/?screen=login` | default |  |
| Validation: email empty | `login--empty` | `/?screen=login` | default |  |
| Wrong password | `login--error` | `/?screen=login` | login-error |  |
| Check your email | `login--check-email` | `/?screen=login` | signup-confirm |  |

Leads to:

- Create an account (`button "New here? Create an account"`, navigate) → Sign in · Create account `login--signup`
- Sign in (`button "Sign in"`, submit-success) → Recipes · Default `recipes--default`
- Sign in · empty (`button "Sign in"`, validation-fail) → Sign in · Validation: email empty `login--empty`
- Sign in · wrong password (`button "Sign in"`, validation-fail) → Sign in · Wrong password `login--error`
- Have an account? (`button "Have an account? Sign in"`, back) → Sign in · Sign in `login--signin`
- Create account (`button "Create account"`, submit-success) → Sign in · Check your email `login--check-email`

### Kitchen setup

Source: `src/pages/Setup.tsx`

| State | Frame ID | Route | Scenario | Notes |
|---|---|---|---|---|
| Default | `setup--default` | `/?screen=setup` | default | Not routed in the prototype: every device gets its own kitchen automatically. |
| Validation: code empty | `setup--code-missing` | `/?screen=setup` | default |  |
| Wrong code | `setup--error` | `/?screen=setup` | setup-error |  |

Leads to:

- Create kitchen (`button "Create"`, submit-success) → Recipes · Default `recipes--default`
- Join · valid code (`button "Join"`, submit-success) → Recipes · Default `recipes--default`
- Join · code empty (`button "Join"`, validation-fail) → Kitchen setup · Validation: code empty `setup--code-missing`
- Join · wrong code (`button "Join"`, validation-fail) → Kitchen setup · Wrong code `setup--error`
- Sign out (`button "Sign out"`, navigate) → Sign in · Sign in `login--signin`

## Everywhere

- Tab · Recipes (`nav.tabbar a[href="/"]`) → Recipes · Default
- Tab · Add (`nav.tabbar a[href="/add"]`) → Add · Default
- Tab · Dinner (`nav.tabbar a[href="/dinner"]`) → Dinner · Roulette · Ready
- Tab · Groups (`nav.tabbar a[href="/groups"]`) → Groups · Default
- Tab · Home (`nav.tabbar a[href="/settings"]`) → Home · Default

## Notes and gaps

- **Recipe editor · Check the import (AI)** (`editor--import-ai`): In the app this state comes from a photo; the board reaches it through a link import that returns an AI draft.
- **Groups · Default** (`groups--default`): Rename and Delete open native prompt()/confirm() dialogs, which the board cannot show.
- **Groups · Add failed** (`groups--error`): Adding with an empty name does nothing and shows no message.
- **Sign in · Sign in** (`login--signin`): Not routed in the prototype: App.tsx starts an anonymous session instead.
- **Kitchen setup · Default** (`setup--default`): Not routed in the prototype: every device gets its own kitchen automatically.
