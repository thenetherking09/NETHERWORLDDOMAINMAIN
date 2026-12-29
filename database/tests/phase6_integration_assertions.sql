-- Phase 6 integration assertions for the additive Oracle, Archive and Landing foundations.
-- Run after the consolidated domain schema and the Phase 1 / Phase 5 migrations.

do $phase6$
declare
  table_name text;
begin
  foreach table_name in array array[
    'oracle_story_lore',
    'oracle_story_timeline_events',
    'oracle_story_relationships',
    'archive_folders',
    'archive_asset_links',
    'archive_submissions',
    'site_announcements'
  ] loop
    if to_regclass('public.' || table_name) is null then
      raise exception 'Phase 6 integration table public.% is missing.', table_name;
    end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.' || table_name)) then
      raise exception 'RLS is not enabled on public.% .', table_name;
    end if;
  end loop;

  if has_table_privilege('anon', 'public.site_announcements', 'SELECT')
     or has_table_privilege('anon', 'public.site_announcements', 'INSERT')
     or has_table_privilege('authenticated', 'public.site_announcements', 'INSERT')
     or has_table_privilege('authenticated', 'public.site_announcements', 'UPDATE')
     or has_table_privilege('authenticated', 'public.site_announcements', 'DELETE') then
    raise exception 'Landing announcements must be read-only to authenticated members and inaccessible to anon.';
  end if;

  if not has_table_privilege('authenticated', 'public.site_announcements', 'SELECT') then
    raise exception 'Authenticated members must be able to read published Landing announcements.';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'site_announcements'
      and policyname = 'site_announcements_member_read'
      and cmd = 'SELECT'
      and qual like '%PUBLISHED%'
      and qual like '%publish_at%'
      and qual like '%expires_at%'
  ) then
    raise exception 'Landing announcement publication-window RLS policy is missing or incomplete.';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'archive_submissions'
      and policyname = 'archive_submissions_member_insert'
      and cmd = 'INSERT'
  ) then
    raise exception 'Member Archive submission policy is missing.';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'oracle_story_lore'
      and policyname = 'oracle_story_lore_owner_all'
      and cmd = 'ALL'
  ) then
    raise exception 'Oracle lore ownership policy is missing.';
  end if;
end;
$phase6$;

select 'Phase 6 integration schema and RLS assertions passed.' as result;
