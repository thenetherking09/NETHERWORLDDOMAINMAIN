-- Phase 5: scheduled landing announcements and editorial copy.
-- Supports both fresh installs and upgrades from the legacy site_announcements
-- table created by database/netherworld_domain_update.sql.
begin;

create table if not exists public.site_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  cta_label text not null default '' check (char_length(cta_label) <= 40),
  cta_href text not null default '' check (char_length(cta_href) <= 300),
  status text not null default 'DRAFT' check (status in ('DRAFT','PUBLISHED','ARCHIVED')),
  publish_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or expires_at > publish_at),
  check (cta_href = '' or (left(cta_href, 1) = '/' and left(cta_href, 2) <> '//' and cta_href !~ '[[:space:]]'))
);

-- The consolidated legacy schema already creates this table with published,
-- starts_at and ends_at. Add the new columns without dropping existing data.
alter table public.site_announcements
  add column if not exists cta_label text not null default '',
  add column if not exists cta_href text not null default '',
  add column if not exists status text not null default 'DRAFT',
  add column if not exists publish_at timestamptz not null default now(),
  add column if not exists expires_at timestamptz,
  add column if not exists updated_by uuid references auth.users(id) on delete set null;

-- Migrate the legacy publication window into the new representation where
-- those legacy columns exist. Dynamic SQL keeps fresh-install schemas valid.
do $migration$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'site_announcements'
      and column_name = 'published'
  ) then
    execute $sql$
      update public.site_announcements
      set status = case when published then 'PUBLISHED' else 'DRAFT' end
      where status = 'DRAFT'
    $sql$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'site_announcements'
      and column_name = 'starts_at'
  ) then
    execute $sql$
      update public.site_announcements
      set publish_at = coalesce(starts_at, created_at, publish_at)
    $sql$;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'site_announcements'
      and column_name = 'ends_at'
  ) then
    execute $sql$
      update public.site_announcements
      set expires_at = ends_at
    $sql$;
  end if;
end;
$migration$;

create index if not exists site_announcements_publication_idx
  on public.site_announcements(status, publish_at desc, expires_at);

alter table public.site_announcements enable row level security;
revoke all on public.site_announcements from public, anon, authenticated;
grant select on public.site_announcements to authenticated;

-- Remove the legacy permissive policy. PostgreSQL combines permissive policies
-- with OR, so leaving it would allow legacy publication fields to bypass the
-- new status/publish_at/expires_at window.
drop policy if exists site_announcements_active_read on public.site_announcements;
drop policy if exists site_announcements_member_read on public.site_announcements;
create policy site_announcements_member_read on public.site_announcements
  for select to authenticated
  using (
    (select private.is_active_member())
    and status = 'PUBLISHED'
    and publish_at <= now()
    and (expires_at is null or expires_at > now())
  );

comment on table public.site_announcements is
  'Admin-managed landing announcements. Members can read only currently published, in-window announcements; writes use the server-side admin client.';

commit;
