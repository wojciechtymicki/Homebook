-- Home Hub recipes: phase 1 schema
-- Everything belongs to a household; both partners are members of the same household.

create extension if not exists pgcrypto;

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our kitchen',
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index on public.household_members(user_id);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null,
  description text,
  servings int not null default 2 check (servings > 0),
  prep_minutes int,
  cook_minutes int,
  -- [{ "qty": 200, "unit": "g", "name": "flour", "note": "sifted" }]
  ingredients jsonb not null default '[]'::jsonb,
  -- ["Preheat oven", "Mix..."]
  steps jsonb not null default '[]'::jsonb,
  language text not null default 'pl' check (language in ('pl', 'en')),
  -- { "en": { "title": ..., "description": ..., "ingredients": [...], "steps": [...] } }
  translations jsonb not null default '{}'::jsonb,
  source_url text,
  image_path text,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.recipes(household_id, updated_at desc);

create table public.recipe_groups (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  emoji text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (household_id, name)
);

create table public.recipe_group_items (
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  group_id uuid not null references public.recipe_groups(id) on delete cascade,
  primary key (recipe_id, group_id)
);
create index on public.recipe_group_items(group_id);

-- keep updated_at fresh
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

-- membership helper (security definer avoids RLS recursion)
create function public.is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = hid and user_id = auth.uid());
$$;

-- RLS
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_groups enable row level security;
alter table public.recipe_group_items enable row level security;

create policy "members read household" on public.households for select using (public.is_member(id));
create policy "members rename household" on public.households for update using (public.is_member(id));

create policy "members see members" on public.household_members for select using (public.is_member(household_id));
create policy "update own membership" on public.household_members for update using (user_id = auth.uid());
create policy "leave household" on public.household_members for delete using (user_id = auth.uid());

create policy "members all recipes" on public.recipes for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all groups" on public.recipe_groups for all
  using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "members all group items" on public.recipe_group_items for all
  using (exists (select 1 from recipe_groups g where g.id = group_id and public.is_member(g.household_id))
     and exists (select 1 from recipes r where r.id = recipe_id and public.is_member(r.household_id)))
  with check (exists (select 1 from recipe_groups g where g.id = group_id and public.is_member(g.household_id))
     and exists (select 1 from recipes r where r.id = recipe_id and public.is_member(r.household_id)));

-- create a household with the default groups and join it
create function public.create_household(p_name text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into households(name) values (coalesce(nullif(trim(p_name), ''), 'Our kitchen')) returning id into hid;
  insert into household_members(household_id, user_id, display_name) values (hid, auth.uid(), p_display_name);
  insert into recipe_groups(household_id, name, emoji, sort_order) values
    (hid, 'Favorites', '❤️', 0), (hid, 'Lunch', '🥗', 1), (hid, 'Dinner', '🍝', 2), (hid, 'Keto', '🥑', 3);
  return hid;
end $$;

-- join an existing household with the partner's invite code
create function public.join_household(p_code text, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into hid from households where invite_code = upper(trim(p_code));
  if hid is null then raise exception 'invalid invite code'; end if;
  insert into household_members(household_id, user_id, display_name)
    values (hid, auth.uid(), p_display_name) on conflict do nothing;
  return hid;
end $$;

revoke execute on function public.create_household(text, text) from anon;
revoke execute on function public.join_household(text, text) from anon;

-- live sync between both phones
alter publication supabase_realtime add table public.recipes, public.recipe_groups, public.recipe_group_items;

-- photo storage: files live under <household_id>/<file>
insert into storage.buckets (id, name, public) values ('recipe-images', 'recipe-images', false)
  on conflict (id) do nothing;

create policy "members read images" on storage.objects for select
  using (bucket_id = 'recipe-images' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "members upload images" on storage.objects for insert
  with check (bucket_id = 'recipe-images' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "members update images" on storage.objects for update
  using (bucket_id = 'recipe-images' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "members delete images" on storage.objects for delete
  using (bucket_id = 'recipe-images' and public.is_member(((storage.foldername(name))[1])::uuid));
