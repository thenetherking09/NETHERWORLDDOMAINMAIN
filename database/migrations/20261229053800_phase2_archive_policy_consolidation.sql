-- Phase 2: consolidate published/private archive read policies.
begin;
drop policy if exists archive_asset_links_owner_select on public.archive_asset_links;
drop policy if exists archive_asset_links_published_read on public.archive_asset_links;
create policy archive_asset_links_visible_select on public.archive_asset_links
  for select to authenticated
  using ((select private.is_active_member()) and (owner_id = (select auth.uid()) or publication_state = 'PUBLISHED'));
drop policy if exists archive_folders_owner_select on public.archive_folders;
drop policy if exists archive_folders_published_read on public.archive_folders;
create policy archive_folders_visible_select on public.archive_folders
  for select to authenticated
  using ((select private.is_active_member()) and (owner_id = (select auth.uid()) or visibility_state = 'PUBLISHED'));
commit;
