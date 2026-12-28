-- Private Oracle story library: books, chapters and recoverable chapter revisions.
begin;

create table if not exists public.oracle_stories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  synopsis text not null default '' check (char_length(synopsis) <= 1200),
  genre text not null default '' check (char_length(genre) <= 80),
  status text not null default 'DRAFT' check (status in ('DRAFT','IN_PROGRESS','COMPLETE','ARCHIVED')),
  cover_repository_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists oracle_stories_owner_updated_idx on public.oracle_stories(owner_id, updated_at desc);
alter table public.oracle_stories enable row level security;
revoke all on public.oracle_stories from anon, authenticated;
grant select, insert, update, delete on public.oracle_stories to authenticated;
create policy oracle_stories_owner_all on public.oracle_stories for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()))
  with check (owner_id = (select auth.uid()) and (select private.is_active_member()));

create table if not exists public.oracle_story_chapters (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.oracle_stories(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  body text not null default '' check (char_length(body) <= 50000),
  chapter_order integer not null default 1 check (chapter_order > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(story_id, chapter_order)
);
create index if not exists oracle_story_chapters_owner_idx on public.oracle_story_chapters(owner_id, story_id, chapter_order);
alter table public.oracle_story_chapters enable row level security;
revoke all on public.oracle_story_chapters from anon, authenticated;
grant select, insert, update, delete on public.oracle_story_chapters to authenticated;
create policy oracle_story_chapters_owner_all on public.oracle_story_chapters for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())));

create table if not exists public.oracle_story_revisions (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.oracle_story_chapters(id) on delete cascade,
  story_id uuid not null references public.oracle_stories(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  saved_at timestamptz not null default now()
);
create index if not exists oracle_story_revisions_owner_idx on public.oracle_story_revisions(owner_id, chapter_id, saved_at desc);
alter table public.oracle_story_revisions enable row level security;
revoke all on public.oracle_story_revisions from anon, authenticated;
grant select, insert, delete on public.oracle_story_revisions to authenticated;
create policy oracle_story_revisions_owner_all on public.oracle_story_revisions for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())));

commit;
