-- Phase 5: scheduled landing announcements and editorial copy.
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

create index if not exists site_announcements_publication_idx
  on public.site_announcements(status, publish_at desc, expires_at);

alter table public.site_announcements enable row level security;
revoke all on public.site_announcements from public, anon, authenticated;
grant select on public.site_announcements to authenticated;

drop policy if exists site_announcements_member_read on public.site_announcements;
create policy site_announcements_member_read on public.site_announcements
  for select to authenticated
  using (
    status = 'PUBLISHED'
    and publish_at <= now()
    and (expires_at is null or expires_at > now())
  );

comment on table public.site_announcements is
  'Admin-managed landing announcements. Members can read only currently published, in-window announcements; writes use the server-side admin client.';

commit;
