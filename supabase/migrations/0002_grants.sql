-- Newer Supabase projects don't expose new tables to the API automatically.
-- Give signed-in users table access; row-level security still limits them to their own kitchen.
grant usage on schema public to authenticated;
grant select, update on public.households to authenticated;
grant select, update, delete on public.household_members to authenticated;
grant select, insert, update, delete on public.recipes, public.recipe_groups, public.recipe_group_items to authenticated;
grant execute on function public.create_household(text, text), public.join_household(text, text), public.is_member(uuid) to authenticated;
