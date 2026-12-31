-- Private, owner-scoped visual references connecting Gallery media to Oracle stories.
begin;
create table if not exists public.oracle_story_visual_references (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  story_id uuid not null references public.oracle_stories(id) on delete cascade,
  source_type text not null check (source_type in ('REPOSITORY','GALLERY')),
  repository_path text,
  gallery_item_id uuid references public.gallery_items(id) on delete cascade,
  media_type text not null check (media_type in ('IMAGE','VIDEO')),
  title text not null default '',
  created_at timestamptz not null default now(),
  constraint oracle_story_visual_reference_source_check check (
    (source_type = 'REPOSITORY' and repository_path is not null and gallery_item_id is null)
    or (source_type = 'GALLERY' and gallery_item_id is not null and repository_path is null)
  )
);
create unique index if not exists oracle_story_visual_repository_unique
  on public.oracle_story_visual_references(owner_id, story_id, repository_path)
  where repository_path is not null;
create unique index if not exists oracle_story_visual_gallery_unique
  on public.oracle_story_visual_references(owner_id, story_id, gallery_item_id)
  where gallery_item_id is not null;
create index if not exists oracle_story_visual_story_idx
  on public.oracle_story_visual_references(owner_id, story_id, created_at desc);
alter table public.oracle_story_visual_references enable row level security;
revoke all on table public.oracle_story_visual_references from public, anon, authenticated;
grant select, insert, delete on public.oracle_story_visual_references to authenticated;
grant all on public.oracle_story_visual_references to service_role;

drop policy if exists oracle_story_visual_references_owner_select on public.oracle_story_visual_references;
create policy oracle_story_visual_references_owner_select on public.oracle_story_visual_references
for select to authenticated
using (owner_id = (select auth.uid()) and (select private.is_active_member()));
drop policy if exists oracle_story_visual_references_owner_insert on public.oracle_story_visual_references;
create policy oracle_story_visual_references_owner_insert on public.oracle_story_visual_references
for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and (select private.is_active_member())
  and exists (
    select 1 from public.oracle_stories s
    where s.id = oracle_story_visual_references.story_id
      and s.owner_id = (select auth.uid())
  )
  and (
    (source_type = 'REPOSITORY' and repository_path is not null and gallery_item_id is null)
    or (
      source_type = 'GALLERY'
      and gallery_item_id is not null
      and repository_path is null
      and exists (
        select 1 from public.gallery_items gi
        join public.media_assets ma on ma.id = gi.media_asset_id
        where gi.id = oracle_story_visual_references.gallery_item_id
          and gi.visibility_state = 'PUBLIC'
          and ma.visibility_state = 'PUBLIC'
          and ma.processing_state = 'READY'
      )
    )
  )
);
drop policy if exists oracle_story_visual_references_owner_delete on public.oracle_story_visual_references;
create policy oracle_story_visual_references_owner_delete on public.oracle_story_visual_references
for delete to authenticated
using (owner_id = (select auth.uid()) and (select private.is_active_member()));
comment on table public.oracle_story_visual_references is
  'Private links from a member story to approved Gallery items or OTM repository media paths.';
commit;