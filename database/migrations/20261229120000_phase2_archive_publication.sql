-- Phase 2: publish only individually approved archive submissions.
begin;

alter table public.archive_asset_links
  add column if not exists publication_state text not null default 'PRIVATE'
  check (publication_state in ('PRIVATE','PUBLISHED'));

-- Replace the broad owner policy so a member cannot publish their own media.
drop policy if exists archive_asset_links_owner_all on public.archive_asset_links;
create policy archive_asset_links_owner_select on public.archive_asset_links
  for select to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()));
create policy archive_asset_links_owner_insert on public.archive_asset_links
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and publication_state = 'PRIVATE' and (select private.is_active_member())
    and exists(select 1 from public.media_assets m where m.id = media_asset_id and m.owner_id = (select auth.uid()))
    and (folder_id is null or exists(select 1 from public.archive_folders f where f.id = folder_id and f.owner_id = (select auth.uid())))
    and (story_id is null or exists(select 1 from public.oracle_stories s where s.id = story_id and s.owner_id = (select auth.uid())))
    and (chapter_id is null or exists(select 1 from public.oracle_story_chapters c where c.id = chapter_id and c.owner_id = (select auth.uid())))
    and (story_element_id is null or exists(select 1 from public.oracle_story_elements e where e.id = story_element_id and e.owner_id = (select auth.uid()))));
create policy archive_asset_links_owner_update on public.archive_asset_links
  for update to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()))
  with check (owner_id = (select auth.uid()) and publication_state = 'PRIVATE' and (select private.is_active_member()));
create policy archive_asset_links_owner_delete on public.archive_asset_links
  for delete to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()));
create policy archive_asset_links_published_read on public.archive_asset_links
  for select to authenticated
  using (publication_state = 'PUBLISHED' and (select private.is_active_member()));

-- Folder publication is admin-controlled; members can create and maintain only non-published folders.
drop policy if exists archive_folders_owner_all on public.archive_folders;
create policy archive_folders_owner_select on public.archive_folders
  for select to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()));
create policy archive_folders_owner_insert on public.archive_folders
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and visibility_state = 'PRIVATE' and (select private.is_active_member())
    and (parent_id is null or exists(select 1 from public.archive_folders p where p.id = parent_id and p.owner_id = (select auth.uid()))));
create policy archive_folders_owner_update on public.archive_folders
  for update to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()))
  with check (owner_id = (select auth.uid()) and visibility_state <> 'PUBLISHED' and (select private.is_active_member()));
create policy archive_folders_owner_delete on public.archive_folders
  for delete to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_member()));
create policy archive_folders_published_read on public.archive_folders
  for select to authenticated
  using (visibility_state = 'PUBLISHED' and (select private.is_active_member()));

commit;
