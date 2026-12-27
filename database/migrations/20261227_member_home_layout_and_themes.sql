alter table public.member_preferences
  add column if not exists home_sections jsonb not null default '["contacts","gallery","oracle"]'::jsonb,
  add column if not exists theme_code text not null default 'obsidian'
    check (theme_code in ('obsidian','ember','midnight','ivory'));

alter table public.member_preferences enable row level security;
drop policy if exists member_preferences_select_own on public.member_preferences;
create policy member_preferences_select_own on public.member_preferences
  for select to authenticated using ((select auth.uid()) = member_id);
drop policy if exists member_preferences_insert_own on public.member_preferences;
create policy member_preferences_insert_own on public.member_preferences
  for insert to authenticated with check ((select auth.uid()) = member_id);
drop policy if exists member_preferences_update_own on public.member_preferences;
create policy member_preferences_update_own on public.member_preferences
  for update to authenticated using ((select auth.uid()) = member_id)
  with check ((select auth.uid()) = member_id);
