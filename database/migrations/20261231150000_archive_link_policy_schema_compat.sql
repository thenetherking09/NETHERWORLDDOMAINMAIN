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