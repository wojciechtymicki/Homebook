-- 0003: cuisine tag on recipes, and translation-friendly updated_at.
-- Run once in the Supabase SQL editor (never `supabase db push`). Safe to run twice.
-- The live app keeps working: it ignores the new column, and the trigger only
-- changes what happens to updated_at and translations.

-- One cuisine per recipe, from the app's fixed list (supabase/functions/_shared/cuisines.ts).
alter table public.recipes add column if not exists cuisine text
  check (cuisine in (
    'polish', 'italian', 'french', 'mediterranean', 'spanish', 'middle_eastern', 'indian',
    'chinese', 'japanese', 'thai_vietnamese', 'mexican', 'american', 'other'
  ));

-- Before this, every update bumped updated_at, so writing a translation moved a recipe
-- to the top of the list, and an edit kept a translation of the old text.
create or replace function public.recipes_before_update() returns trigger
language plpgsql as $$
begin
  -- the recipe's words changed and nobody supplied new translations: drop the stale ones
  if (new.title, new.description, new.ingredients, new.steps, new.language)
       is distinct from (old.title, old.description, old.ingredients, old.steps, old.language)
     and new.translations is not distinct from old.translations then
    new.translations = '{}'::jsonb;
  end if;
  -- only a real change moves the recipe up the list; translations and cuisine don't count
  if (to_jsonb(new) - 'translations' - 'cuisine' - 'updated_at')
       is distinct from (to_jsonb(old) - 'translations' - 'cuisine' - 'updated_at') then
    new.updated_at = now();
  end if;
  return new;
end $$;

drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.recipes_before_update();
