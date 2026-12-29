-- Phase 1: shared story, lore, media archive, and contribution foundations.
begin;

create table if not exists public.oracle_story_lore (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.oracle_stories(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  content text not null check (char_length(content) between 1 and 20000),
  canon_state text not null default 'CONFIRMED' check (canon_state in ('CONFIRMED','PROPOSED','RETIRED')),
  source_note text not null default '' check (char_length(source_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists oracle_story_lore_story_idx on public.oracle_story_lore(owner_id, story_id, canon_state, updated_at desc);
alter table public.oracle_story_lore enable row level security;
revoke all on public.oracle_story_lore from anon, authenticated;
grant select, insert, update, delete on public.oracle_story_lore to authenticated;
drop policy if exists oracle_story_lore_owner_all on public.oracle_story_lore;
create policy oracle_story_lore_owner_all on public.oracle_story_lore for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())));

create table if not exists public.oracle_story_timeline_events (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.oracle_stories(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  description text not null default '' check (char_length(description) <= 6000),
  occurred_at timestamptz,
  sort_order integer not null default 0,
  canon_state text not null default 'CONFIRMED' check (canon_state in ('CONFIRMED','PROPOSED','RETIRED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists oracle_story_timeline_story_idx on public.oracle_story_timeline_events(owner_id, story_id, occurred_at, sort_order);
alter table public.oracle_story_timeline_events enable row level security;
revoke all on public.oracle_story_timeline_events from anon, authenticated;
grant select, insert, update, delete on public.oracle_story_timeline_events to authenticated;
drop policy if exists oracle_story_timeline_owner_all on public.oracle_story_timeline_events;
create policy oracle_story_timeline_owner_all on public.oracle_story_timeline_events for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())));

create table if not exists public.oracle_story_relationships (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.oracle_stories(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  source_element_id uuid not null references public.oracle_story_elements(id) on delete cascade,
  target_element_id uuid not null references public.oracle_story_elements(id) on delete cascade,
  relationship_type text not null check (char_length(relationship_type) between 1 and 100),
  description text not null default '' check (char_length(description) <= 2000),
  created_at timestamptz not null default now(),
  check (source_element_id <> target_element_id),
  unique (story_id, source_element_id, target_element_id, relationship_type)
);
create index if not exists oracle_story_relationships_story_idx on public.oracle_story_relationships(owner_id, story_id);
alter table public.oracle_story_relationships enable row level security;
revoke all on public.oracle_story_relationships from anon, authenticated;
grant select, insert, update, delete on public.oracle_story_relationships to authenticated;
drop policy if exists oracle_story_relationships_owner_all on public.oracle_story_relationships;
create policy oracle_story_relationships_owner_all on public.oracle_story_relationships for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())) and exists(select 1 from public.oracle_story_elements e where e.id = source_element_id and e.story_id = story_id and e.owner_id = (select auth.uid())) and exists(select 1 from public.oracle_story_elements e where e.id = target_element_id and e.story_id = story_id and e.owner_id = (select auth.uid())));

create table if not exists public.archive_folders (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.archive_folders(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  folder_kind text not null default 'GENERAL' check (folder_kind in ('GENERAL','STORY','CHARACTER','CHAPTER','LOCATION','COMMUNITY')),
  visibility_state text not null default 'PRIVATE' check (visibility_state in ('PRIVATE','PENDING','PUBLISHED','ARCHIVED')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
create index if not exists archive_folders_parent_idx on public.archive_folders(owner_id, parent_id, sort_order, title);
alter table public.archive_folders enable row level security;
revoke all on public.archive_folders from anon, authenticated;
grant select, insert, update, delete on public.archive_folders to authenticated;
drop policy if exists archive_folders_owner_all on public.archive_folders;
create policy archive_folders_owner_all on public.archive_folders for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()))
  with check (owner_id = (select auth.uid()) and (select private.is_active_member()) and (parent_id is null or exists(select 1 from public.archive_folders p where p.id = parent_id and p.owner_id = (select auth.uid()))));

create table if not exists public.archive_asset_links (
  id uuid primary key default gen_random_uuid(),
  media_asset_id uuid not null references public.media_assets(id) on delete cascade,
  folder_id uuid references public.archive_folders(id) on delete set null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  story_id uuid references public.oracle_stories(id) on delete cascade,
  chapter_id uuid references public.oracle_story_chapters(id) on delete cascade,
  story_element_id uuid references public.oracle_story_elements(id) on delete set null,
  caption text not null default '' check (char_length(caption) <= 1200),
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  check (story_id is not null or folder_id is not null)
);
create index if not exists archive_asset_links_folder_idx on public.archive_asset_links(owner_id, folder_id, created_at desc);
create index if not exists archive_asset_links_story_idx on public.archive_asset_links(owner_id, story_id, chapter_id);
create index if not exists archive_asset_links_asset_idx on public.archive_asset_links(media_asset_id);
alter table public.archive_asset_links enable row level security;
revoke all on public.archive_asset_links from anon, authenticated;
grant select, insert, update, delete on public.archive_asset_links to authenticated;
drop policy if exists archive_asset_links_owner_all on public.archive_asset_links;
create policy archive_asset_links_owner_all on public.archive_asset_links for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()))
  with check (
    owner_id = (select auth.uid()) and (select private.is_active_member())
    and exists(select 1 from public.media_assets m where m.id = media_asset_id and m.owner_id = (select auth.uid()))
    and (folder_id is null or exists(select 1 from public.archive_folders f where f.id = folder_id and f.owner_id = (select auth.uid())))
    and (story_id is null or exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())))
    and (chapter_id is null or exists(select 1 from public.oracle_story_chapters c where c.id = chapter_id and c.owner_id = (select auth.uid())))
    and (story_element_id is null or exists(select 1 from public.oracle_story_elements e where e.id = story_element_id and e.owner_id = (select auth.uid())))
  );

create table if not exists public.archive_submissions (
  id uuid primary key default gen_random_uuid(),
  media_asset_id uuid not null unique references public.media_assets(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED','WITHDRAWN')),
  submitter_note text not null default '' check (char_length(submitter_note) <= 2000),
  moderator_note text not null default '' check (char_length(moderator_note) <= 2000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists archive_submissions_queue_idx on public.archive_submissions(status, created_at desc);
create index if not exists archive_submissions_member_idx on public.archive_submissions(submitted_by, created_at desc);
alter table public.archive_submissions enable row level security;
revoke all on public.archive_submissions from anon, authenticated;
grant select, insert, update on public.archive_submissions to authenticated;
drop policy if exists archive_submissions_member_select on public.archive_submissions;
create policy archive_submissions_member_select on public.archive_submissions for select to authenticated
  using (submitted_by = (select auth.uid()) and (select private.is_active_member()));
drop policy if exists archive_submissions_member_insert on public.archive_submissions;
create policy archive_submissions_member_insert on public.archive_submissions for insert to authenticated
  with check (submitted_by = (select auth.uid()) and (select private.is_active_member()) and status = 'PENDING' and reviewed_by is null and reviewed_at is null and exists(select 1 from public.media_assets m where m.id = media_asset_id and m.owner_id = (select auth.uid())));
drop policy if exists archive_submissions_member_withdraw on public.archive_submissions;
create policy archive_submissions_member_withdraw on public.archive_submissions for update to authenticated
  using (submitted_by = (select auth.uid()) and status = 'PENDING' and (select private.is_active_member()))
  with check (submitted_by = (select auth.uid()) and status = 'WITHDRAWN' and reviewed_by is null and reviewed_at is null);

commit;
