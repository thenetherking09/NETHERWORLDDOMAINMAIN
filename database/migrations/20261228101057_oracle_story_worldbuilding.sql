-- Oracle story world-building: private character and place references.
begin;
create table if not exists public.oracle_story_elements (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.oracle_stories(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  element_type text not null check (element_type in ('CHARACTER','PLACE')),
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  notes text not null default '' check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists oracle_story_elements_owner_idx on public.oracle_story_elements(owner_id, story_id, element_type, name);
alter table public.oracle_story_elements enable row level security;
revoke all on public.oracle_story_elements from anon, authenticated;
grant select, insert, update, delete on public.oracle_story_elements to authenticated;
drop policy if exists oracle_story_elements_owner_all on public.oracle_story_elements;
create policy oracle_story_elements_owner_all on public.oracle_story_elements for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())));
commit;