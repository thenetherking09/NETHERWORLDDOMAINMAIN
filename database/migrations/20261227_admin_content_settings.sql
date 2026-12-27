-- Private admin-managed presentation settings for Netherworld Domain.
-- Run once in the Supabase SQL editor before using /admin.

begin;

create table if not exists public.site_content_settings (
  setting_key text primary key check (char_length(setting_key) between 1 and 100),
  setting_value jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.site_content_settings enable row level security;
revoke all on table public.site_content_settings from public, anon, authenticated;
grant select on table public.site_content_settings to authenticated;
grant all on table public.site_content_settings to service_role;

drop policy if exists site_content_settings_member_read on public.site_content_settings;
create policy site_content_settings_member_read
  on public.site_content_settings
  for select
  to authenticated
  using (true);

comment on table public.site_content_settings is
  'Presentation choices are readable by authenticated members; writes are restricted to the server-side service role and allowlisted admins.';

commit;
