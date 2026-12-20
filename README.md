# Homebook

Our shared household recipe book: an iPhone-installable web app (PWA) backed by Supabase.

## Features

Done (phase 1):
- Shared kitchen: one partner creates it, the other joins with an invite code. Changes sync live between phones.
- Recipes with photo, servings, prep/cook time, ingredients (parsed into amount, unit and name) and steps.
- Groups such as Favorites, Lunch, Dinner, Keto, plus your own.
- Search across titles and ingredients (works without Polish diacritics).
- Installable on iPhone: Safari > Share > Add to Home Screen.

Planned:
2. Import a recipe from a link or a photo
3. Rescale to any number of servings, shopping list per recipe
4. Automatic Polish/English translation
5. Dinner roulette wheel and a short "what's for dinner?" questionnaire

## Setup

1. Create a free project at [supabase.com](https://supabase.com).
2. In the Supabase SQL editor, run `supabase/migrations/0001_init.sql`.
3. The public Supabase URL and key are in `.env.production`. For another project, copy `.env.example` to `.env.local` and fill it in.
4. `npm install` then `npm run dev`.

Optional: in Supabase Authentication > Providers > Email, turn off "Confirm email" so new accounts can sign in right away.

## Deploy

Import the repo in [Vercel](https://vercel.com) and deploy (no settings needed: framework Vite is detected). Add the Vercel URL under Supabase Authentication > URL Configuration.

See `NOTES.md` for the current state, database fixes and remaining work.

## Stack

React + Vite + TypeScript, `vite-plugin-pwa`, Supabase (Postgres with row-level security, auth, storage, realtime).
