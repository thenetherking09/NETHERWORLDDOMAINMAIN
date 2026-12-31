-- Correct cross-owner and cross-story references in archive and Oracle policies.
-- Existing data was checked before applying: no invalid cross-owner/story rows were found.
begin;

-- Folder parents must belong to the same member. Qualify the outer parent_id
-- explicitly so PostgreSQL cannot bind it to the inner alias.
drop policy if exists archive_folders_owner_insert on public.archive_folders;
create policy archive_folders_owner_insert on public.archive_folders
for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and visibility_state = 'PRIVATE'
  and (select private.is_active_member())
  and (
    parent_id is null
    or (
      parent_id <> id
      and exists (
        select 1
        from public.archive_folders p
        where p.id = archive_folders.parent_id
          and p.owner_id = (select auth.uid())
      )
    )
  )
);

drop policy if exists archive_folders_owner_update on public.archive_folders;
create policy archive_folders_owner_update on public.archive_folders
for update to authenticated
using (
  owner_id = (select auth.uid())
  and (select private.is_active_member())
)
with check (
  owner_id = (select auth.uid())
  and visibility_state <> 'PUBLISHED'
  and (select private.is_active_member())
  and (
    parent_id is null
    or (
      parent_id <> id
      and exists (
        select 1
        from public.archive_folders p
        where p.id = archive_folders.parent_id
          and p.owner_id = (select auth.uid())
      )
    )
  )
);

-- An owned link can only reference media, folders, stories, chapters and
-- story elements that also belong to the same member and story.
do $archive_link_policy$
declare
  state_column text;
begin
  select column_name into state_column
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'archive_asset_links'
    and column_name in ('publication_state','visibility_state')
  order by case column_name when 'publication_state' then 1 else 2 end
  limit 1;
  if state_column is null then
    raise exception 'archive_asset_links requires publication_state or visibility_state';
  end if;
  execute 'drop policy if exists archive_asset_links_owner_update on public.archive_asset_links';
  execute format($policy$
    create policy archive_asset_links_owner_update on public.archive_asset_links
    for update to authenticated
    using (
      owner_id = (select auth.uid())
      and (select private.is_active_member())
    )
    with check (
      owner_id = (select auth.uid())
      and %I = 'PRIVATE'
      and (select private.is_active_member())
      and exists (
        select 1 from public.media_assets m
        where m.id = archive_asset_links.media_asset_id
          and m.owner_id = (select auth.uid())
      )
      and (
        folder_id is null or exists (
          select 1 from public.archive_folders f
          where f.id = archive_asset_links.folder_id
            and f.owner_id = (select auth.uid())
        )
      )
      and (
        story_id is null or exists (
          select 1 from public.oracle_stories s
          where s.id = archive_asset_links.story_id
            and s.owner_id = (select auth.uid())
        )
      )
      and (
        chapter_id is null or exists (
          select 1 from public.oracle_story_chapters c
          where c.id = archive_asset_links.chapter_id
            and c.owner_id = (select auth.uid())
            and c.story_id = archive_asset_links.story_id
        )
      )
      and (
        story_element_id is null or exists (
          select 1 from public.oracle_story_elements e
          where e.id = archive_asset_links.story_element_id
            and e.owner_id = (select auth.uid())
            and e.story_id = archive_asset_links.story_id
        )
      )
    )
  $policy$, state_column);
end
$archive_link_policy$;

drop policy if exists oracle_story_relationships_owner_all on public.oracle_story_relationships;
create policy oracle_story_relationships_owner_all on public.oracle_story_relationships
for all to authenticated
using (
  owner_id = (select auth.uid())
  and (select private.is_active_member())
  and exists (
    select 1 from public.oracle_stories s
    where s.id = oracle_story_relationships.story_id
      and s.owner_id = (select auth.uid())
  )
)
with check (
  owner_id = (select auth.uid())
  and (select private.is_active_member())
  and exists (
    select 1 from public.oracle_stories s
    where s.id = oracle_story_relationships.story_id
      and s.owner_id = (select auth.uid())
  )
  and exists (
    select 1 from public.oracle_story_elements e
    where e.id = oracle_story_relationships.source_element_id
      and e.story_id = oracle_story_relationships.story_id
      and e.owner_id = (select auth.uid())
  )
  and exists (
    select 1 from public.oracle_story_elements e
    where e.id = oracle_story_relationships.target_element_id
      and e.story_id = oracle_story_relationships.story_id
      and e.owner_id = (select auth.uid())
  )
);

-- A saved revision must reference a chapter in the same owned story.
drop policy if exists oracle_story_revisions_owner_all on public.oracle_story_revisions;
create policy oracle_story_revisions_owner_all on public.oracle_story_revisions
for all to authenticated
using (
  owner_id = (select auth.uid())
  and (select private.is_active_member())
  and exists (
    select 1 from public.oracle_stories s
    where s.id = oracle_story_revisions.story_id
      and s.owner_id = (select auth.uid())
  )
)
with check (
  owner_id = (select auth.uid())
  and (select private.is_active_member())
  and exists (
    select 1 from public.oracle_stories s
    where s.id = oracle_story_revisions.story_id
      and s.owner_id = (select auth.uid())
  )
  and exists (
    select 1 from public.oracle_story_chapters c
    where c.id = oracle_story_revisions.chapter_id
      and c.story_id = oracle_story_revisions.story_id
      and c.owner_id = (select auth.uid())
  )
);

commit;
