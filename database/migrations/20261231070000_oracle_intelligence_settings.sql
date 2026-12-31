-- Oracle intelligence engine: product-specific settings and preferences.
-- Two tables: oracle_admin_settings (singleton, admin-managed defaults)
-- and oracle_member_settings (per-member overrides).

begin;

-- Admin-managed defaults for the Oracle intelligence engine.
create table if not exists public.oracle_admin_settings (
  singleton bool primary key default true check (singleton),
  default_writing_style text not null default 'cinematic'
    check (default_writing_style in ('cinematic','literary','minimalist','poetic','journalistic','screenplay')),
  default_creativity_level text not null default 'balanced'
    check (default_creativity_level in ('restrained','balanced','expressive','maximal')),
  default_scene_length text not null default 'medium'
    check (default_scene_length in ('short','medium','long')),
  default_detail_level text not null default 'moderate'
    check (default_detail_level in ('sparse','moderate','rich','dense')),
  default_content_boundary text not null default 'standard'
    check (default_content_boundary in ('restrained','standard','permissive')),
  continuity_enforcement text not null default 'moderate'
    check (continuity_enforcement in ('off','moderate','strict')),
  character_consistency text not null default 'moderate'
    check (character_consistency in ('loose','moderate','strict')),
  gallery_match_priority text not null default 'balanced'
    check (gallery_match_priority in ('title','code','visual','balanced')),
  default_tone_profile text not null default 'dark_fantasy'
    check (default_tone_profile in ('dark_fantasy','dark','fantasy','mysterious','horror','romantic','comedic','epic','realistic','cinematic')),
  max_scene_paragraphs integer not null default 12 check (max_scene_paragraphs between 3 and 30),
  enable_draft_footer bool not null default true,
  enable_instruction_readout bool not null default true,
  auto_attach_gallery bool not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.oracle_admin_settings enable row level security;

drop policy if exists oracle_admin_settings_select_authenticated on public.oracle_admin_settings;
create policy oracle_admin_settings_select_authenticated on public.oracle_admin_settings
  for select to authenticated using (true);

drop policy if exists oracle_admin_settings_update_admin on public.oracle_admin_settings;
create policy oracle_admin_settings_update_admin on public.oracle_admin_settings
  for update to authenticated
  using (
    exists (
      select 1 from public.member_permissions mp
      join public.members m on m.id = mp.member_id
      where m.user_id = (select auth.uid())
        and mp.permission_code = 'ADMIN_BROADCAST'
        and mp.status = 'ACTIVE'
    )
  )
  with check (
    exists (
      select 1 from public.member_permissions mp
      join public.members m on m.id = mp.member_id
      where m.user_id = (select auth.uid())
        and mp.permission_code = 'ADMIN_BROADCAST'
        and mp.status = 'ACTIVE'
    )
  );

insert into public.oracle_admin_settings (singleton)
values (default)
on conflict (singleton) do nothing;

-- Per-member Oracle intelligence preferences (override admin defaults).
create table if not exists public.oracle_member_settings (
  member_id uuid primary key references auth.users(id) on delete cascade,
  writing_style text
    check (writing_style is null or writing_style in ('cinematic','literary','minimalist','poetic','journalistic','screenplay')),
  creativity_level text
    check (creativity_level is null or creativity_level in ('restrained','balanced','expressive','maximal')),
  scene_length text
    check (scene_length is null or scene_length in ('short','medium','long')),
  detail_level text
    check (detail_level is null or detail_level in ('sparse','moderate','rich','dense')),
  content_boundary text
    check (content_boundary is null or content_boundary in ('restrained','standard','permissive')),
  continuity_enforcement text
    check (continuity_enforcement is null or continuity_enforcement in ('off','moderate','strict')),
  character_consistency text
    check (character_consistency is null or character_consistency in ('loose','moderate','strict')),
  gallery_match_priority text
    check (gallery_match_priority is null or gallery_match_priority in ('title','code','visual','balanced')),
  preferred_tone text
    check (preferred_tone is null or preferred_tone in ('dark_fantasy','dark','fantasy','mysterious','horror','romantic','comedic','epic','realistic','cinematic')),
  enable_draft_footer bool,
  enable_instruction_readout bool,
  auto_attach_gallery bool,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.oracle_member_settings enable row level security;

drop policy if exists oracle_member_settings_select_own on public.oracle_member_settings;
create policy oracle_member_settings_select_own on public.oracle_member_settings
  for select to authenticated
  using (member_id = (select auth.uid()));

drop policy if exists oracle_member_settings_insert_own on public.oracle_member_settings;
create policy oracle_member_settings_insert_own on public.oracle_member_settings
  for insert to authenticated
  with check (member_id = (select auth.uid()));

drop policy if exists oracle_member_settings_update_own on public.oracle_member_settings;
create policy oracle_member_settings_update_own on public.oracle_member_settings
  for update to authenticated
  using (member_id = (select auth.uid()))
  with check (member_id = (select auth.uid()));

comment on table public.oracle_admin_settings is
  'Singleton row: admin-managed defaults for the Oracle intelligence engine.';
comment on table public.oracle_member_settings is
  'Per-member overrides for Oracle intelligence preferences. NULL values inherit from admin defaults.';

commit;
