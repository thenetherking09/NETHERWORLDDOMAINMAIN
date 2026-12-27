-- Netherworld Domain: consolidated Supabase update SQL
-- Apply after the core schema in database/netherworld_castle_completion.sql is installed.
-- This file includes every additive Signet, Telegram, Contact, Gallery, Oracle,
-- MFA, device-session, and admin migration in dependency order.
-- Take a Supabase backup before applying. Existing migrations are retained separately
-- under database/migrations/ for audit and incremental deployment.


-- ============================================================================
-- database/migrations/20261220_unique_signet_names.sql
-- ============================================================================

-- Enforce one unique Signet name per member identity, case-insensitively.
-- Existing duplicates must be resolved before applying this migration.

begin;
create unique index if not exists profiles_signet_lower_uidx
  on public.profiles (lower(signet))
  where signet is not null;
commit;

-- ============================================================================
-- database/migrations/20261220_telegram_signet_auth.sql
-- ============================================================================

-- Telegram Signet identities and private bot operations audit.
-- Apply once after the matching application code is deployed.

begin;

create table if not exists public.telegram_identity_links (
  telegram_user_id bigint primary key check (telegram_user_id > 0),
  member_id uuid not null unique references auth.users(id) on delete cascade,
  username text,
  first_name text,
  last_name text,
  photo_url text,
  linked_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table public.telegram_identity_links enable row level security;
revoke all on table public.telegram_identity_links from public, anon, authenticated;
grant all on table public.telegram_identity_links to service_role;

create table if not exists public.telegram_operations_events (
  id bigint generated always as identity primary key,
  update_id bigint not null unique,
  chat_id bigint not null,
  chat_type text not null check (chat_type in ('private','group','supergroup','channel')),
  chat_title text,
  actor_user_id bigint,
  actor_name text,
  actor_username text,
  message_id bigint not null,
  event_type text not null check (event_type in ('direct_message','contact','purchase_submission','group_mention','channel_submission')),
  media_type text,
  telegram_file_id text,
  file_name text,
  message_text text,
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default now()
);

create index if not exists telegram_operations_events_occurred_at_idx
  on public.telegram_operations_events (occurred_at desc);
create index if not exists telegram_operations_events_chat_id_idx
  on public.telegram_operations_events (chat_id, occurred_at desc);

alter table public.telegram_operations_events enable row level security;
revoke all on table public.telegram_operations_events from public, anon, authenticated;
grant all on table public.telegram_operations_events to service_role;

comment on table public.telegram_identity_links is
  'Private server-managed mapping from verified Telegram identities to Supabase Auth members. No client roles have access.';
comment on table public.telegram_operations_events is
  'Private metadata audit of messages relevant to the owner in bot DMs and explicitly allowlisted Telegram chats. Media bytes are not copied or downloaded.';

commit;

-- ============================================================================
-- database/migrations/20261221_contact_messaging.sql
-- ============================================================================

-- Private one-to-one messaging for accepted Contacts connections.
-- Apply after the initial Netherworld schema. No existing relationship data is changed.

begin;

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  message_type text not null default 'TEXT'
    check (message_type in ('TEXT','IMAGE','VIDEO','VOICE','FILE')),
  body text,
  attachment_path text,
  attachment_name text,
  attachment_mime_type text,
  attachment_size_bytes bigint,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id),
  check (body is null or char_length(body) <= 4000),
  check (
    (message_type = 'TEXT' and body is not null and char_length(btrim(body)) between 1 and 4000
      and attachment_path is null and attachment_mime_type is null and attachment_size_bytes is null)
    or
    (message_type <> 'TEXT' and attachment_path is not null
      and attachment_mime_type is not null
      and attachment_size_bytes is not null
      and attachment_size_bytes between 1 and 20971520
      and (
        (message_type = 'IMAGE' and attachment_mime_type in ('image/jpeg','image/png','image/webp','image/gif'))
        or (message_type = 'VIDEO' and attachment_mime_type in ('video/mp4','video/webm'))
        or (message_type = 'VOICE' and attachment_mime_type in ('audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav'))
        or (message_type = 'FILE' and attachment_mime_type in ('application/pdf','text/plain'))
      ))
  ),
  check (attachment_path is null or char_length(attachment_path) <= 512),
  check (attachment_name is null or char_length(attachment_name) <= 255)
);

create index if not exists contact_messages_pair_created_idx
  on public.contact_messages (sender_id, recipient_id, created_at desc);
create index if not exists contact_messages_recipient_created_idx
  on public.contact_messages (recipient_id, created_at desc);
create index if not exists contact_messages_unread_idx
  on public.contact_messages (recipient_id, read_at, created_at desc)
  where read_at is null;

alter table public.contact_messages enable row level security;

drop policy if exists contact_messages_participant_read on public.contact_messages;
create policy contact_messages_participant_read on public.contact_messages
for select to authenticated
using (
  (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  and (select private.is_active_member())
  and exists (
    select 1 from public.family_connections fc
    where fc.status = 'ACCEPTED'
      and (
        (fc.requester_id = contact_messages.sender_id and fc.target_member_id = contact_messages.recipient_id)
        or
        (fc.requester_id = contact_messages.recipient_id and fc.target_member_id = contact_messages.sender_id)
      )
  )
);

drop policy if exists contact_messages_participant_insert on public.contact_messages;
create policy contact_messages_participant_insert on public.contact_messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and sender_id <> recipient_id
  and (attachment_path is null or (storage.foldername(attachment_path))[1] = (select auth.uid()::text))
  and (select private.is_active_member())
  and exists (
    select 1 from public.family_connections fc
    where fc.status = 'ACCEPTED'
      and (
        (fc.requester_id = sender_id and fc.target_member_id = recipient_id)
        or
        (fc.requester_id = recipient_id and fc.target_member_id = sender_id)
      )
  )
);

drop policy if exists contact_messages_recipient_mark_read on public.contact_messages;
create policy contact_messages_recipient_mark_read on public.contact_messages
for update to authenticated
using (
  recipient_id = (select auth.uid())
  and (select private.is_active_member())
  and exists (
    select 1 from public.family_connections fc
    where fc.status = 'ACCEPTED'
      and (
        (fc.requester_id = contact_messages.sender_id and fc.target_member_id = contact_messages.recipient_id)
        or
        (fc.requester_id = contact_messages.recipient_id and fc.target_member_id = contact_messages.sender_id)
      )
  )
)
with check (
  recipient_id = (select auth.uid())
  and (select private.is_active_member())
  and exists (
    select 1 from public.family_connections fc
    where fc.status = 'ACCEPTED'
      and (
        (fc.requester_id = contact_messages.sender_id and fc.target_member_id = contact_messages.recipient_id)
        or
        (fc.requester_id = contact_messages.recipient_id and fc.target_member_id = contact_messages.sender_id)
      )
  )
);

grant select, insert on public.contact_messages to authenticated;
grant update (read_at) on public.contact_messages to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'contact-media',
  'contact-media',
  false,
  20971520,
  array[
    'image/jpeg','image/png','image/webp','image/gif',
    'video/mp4','video/webm',
    'audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav',
    'application/pdf','text/plain'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists contact_media_member_upload on storage.objects;
create policy contact_media_member_upload on storage.objects
for insert to authenticated
with check (
  bucket_id = 'contact-media'
  and owner_id = (select auth.uid()::text)
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and (select private.is_active_member())
);

drop policy if exists contact_media_cleanup_unlinked_upload on storage.objects;
create policy contact_media_cleanup_unlinked_upload on storage.objects
for delete to authenticated
using (
  bucket_id = 'contact-media'
  and owner_id = (select auth.uid()::text)
  and (storage.foldername(name))[1] = (select auth.uid()::text)
  and (select private.is_active_member())
  and not exists (
    select 1 from public.contact_messages cm
    where cm.attachment_path = storage.objects.name
  )
);

drop policy if exists contact_media_participant_read on storage.objects;
create policy contact_media_participant_read on storage.objects
for select to authenticated
using (
  bucket_id = 'contact-media'
  and (select private.is_active_member())
  and exists (
    select 1 from public.contact_messages cm
    join public.family_connections fc
      on fc.status = 'ACCEPTED'
      and (
        (fc.requester_id = cm.sender_id and fc.target_member_id = cm.recipient_id)
        or
        (fc.requester_id = cm.recipient_id and fc.target_member_id = cm.sender_id)
      )
    where cm.attachment_path = storage.objects.name
      and (cm.sender_id = (select auth.uid()) or cm.recipient_id = (select auth.uid()))
  )
);

do $publication$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'contact_messages'
     ) then
    alter publication supabase_realtime add table public.contact_messages;
  end if;
end;
$publication$;

commit;

-- ============================================================================
-- database/migrations/20261221_signet_recovery_keys.sql
-- ============================================================================

-- Signet recovery-key storage and privilege hardening.
-- Safe to run on an existing installation; does not modify member records.

begin;

alter table public.profiles
  add column if not exists recovery_key_hash text;

comment on column public.profiles.recovery_key_hash is
  'Server-only SHA-256 digest of the member recovery key. Never expose to anon or authenticated clients.';

-- A table-level SELECT grant overrides a column-level revoke. Remove it,
-- then grant only the profile fields required by the public/member UI.
revoke select on table public.profiles from anon, authenticated;

grant select (
  id,
  display_name,
  signet,
  bio,
  avatar_asset_id,
  visibility_state,
  account_status,
  joined_at,
  updated_at
) on table public.profiles to anon, authenticated;

commit;

-- ============================================================================
-- database/migrations/20261227_founder_bootstrap.sql
-- ============================================================================

-- One-time server-verified founder account bootstrap.
-- No member rank, title, chamber, or world state is assigned here.
-- The application validates NETHER_EMPEROR_BOOTSTRAP_KEY before calling this RPC.

begin;

create table if not exists public.founder_admin_claims (
  singleton boolean primary key default true check (singleton = true),
  member_id uuid not null unique references auth.users(id) on delete restrict,
  claimed_at timestamptz not null default now()
);

alter table public.founder_admin_claims enable row level security;
revoke all on table public.founder_admin_claims from public, anon, authenticated, service_role;

create or replace function public.bootstrap_netherworld_admin(p_member_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $bootstrap$
declare
  v_account_status text;
  v_claimed_rows integer;
begin
  if coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    ''
  ) <> 'service_role' then
    raise exception using errcode = '42501', message = 'Founder bootstrap is server-only.';
  end if;

  if p_member_id is null then
    raise exception using errcode = '22004', message = 'A member ID is required.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('netherworld-founder-admin-bootstrap', 0)
  );

  select p.account_status
    into v_account_status
  from public.profiles p
  where p.id = p_member_id
    and pg_catalog.lower(pg_catalog.btrim(p.signet)) = 'netherworld domain'
  for update;

  if not found or v_account_status <> 'ACTIVE' then
    raise exception using errcode = 'P0001', message = 'The verified founder account is missing or inactive.';
  end if;

  insert into public.founder_admin_claims(singleton, member_id)
  values (true, p_member_id)
  on conflict (singleton) do nothing;

  get diagnostics v_claimed_rows = row_count;
  if v_claimed_rows <> 1 then
    raise exception using errcode = 'P0001', message = 'The one-time founder account has already been created.';
  end if;

  insert into public.member_permissions
    (member_id, permission_code, granted, granted_by, reason)
  select p_member_id, pc.permission_code, true, null,
         'One-time founder bootstrap: full administrator access'
  from public.permission_catalog pc
  where pc.is_admin_permission = true
    and pc.permission_code like 'ADMIN\_%' escape '\'
    and not exists (
      select 1
      from public.member_permissions existing
      where existing.member_id = p_member_id
        and existing.permission_code = pc.permission_code
        and existing.granted = true
        and existing.revoked_at is null
        and (existing.expires_at is null or existing.expires_at > pg_catalog.now())
    );

  insert into public.audit_logs
    (actor_id, target_member_id, action_code, target_table, target_record_id, new_values, source)
  values
    (p_member_id, p_member_id, 'FOUNDER_ADMIN_BOOTSTRAP_CLAIMED',
     'member_permissions', p_member_id::text,
     '{"administrator_access":"all_configured_admin_permissions"}'::jsonb,
     'FOUNDER_BOOTSTRAP');

  return true;
end;
$bootstrap$;

revoke all on function public.bootstrap_netherworld_admin(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_netherworld_admin(uuid) to service_role;

commit;

-- ============================================================================
-- database/migrations/20261227_member_home_layout_and_themes.sql
-- ============================================================================

alter table public.member_preferences
  add column if not exists home_sections jsonb not null default '["contacts","gallery","oracle"]'::jsonb,
  add column if not exists theme_code text not null default 'obsidian'
    check (theme_code in ('obsidian','ember','midnight','ivory'));

alter table public.member_preferences enable row level security;
drop policy if exists member_preferences_select_own on public.member_preferences;
create policy member_preferences_select_own on public.member_preferences
  for select to authenticated using ((select auth.uid()) = member_id);
drop policy if exists member_preferences_insert_own on public.member_preferences;
create policy member_preferences_insert_own on public.member_preferences
  for insert to authenticated with check ((select auth.uid()) = member_id);
drop policy if exists member_preferences_update_own on public.member_preferences;
create policy member_preferences_update_own on public.member_preferences
  for update to authenticated using ((select auth.uid()) = member_id)
  with check ((select auth.uid()) = member_id);

-- ============================================================================
-- database/migrations/20261227_admin_content_settings.sql
-- ============================================================================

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

-- ============================================================================
-- database/migrations/20261227160000_member_feature_foundations.sql
-- ============================================================================

begin;
create table if not exists public.member_notifications (id uuid primary key default gen_random_uuid(), member_id uuid not null references auth.users(id) on delete cascade, notification_type text not null check(notification_type in ('MESSAGE','CONNECTION_REQUEST','SECURITY','ANNOUNCEMENT','SYSTEM')), title text not null check(char_length(title) between 1 and 180), body text check(body is null or char_length(body)<=1200), target_path text, read_at timestamptz, created_at timestamptz not null default now());
create index if not exists member_notifications_inbox_idx on public.member_notifications(member_id,created_at desc);
alter table public.member_notifications enable row level security;
revoke all on public.member_notifications from anon,authenticated;
grant select,update on public.member_notifications to authenticated;
create policy member_notifications_owner_read on public.member_notifications for select to authenticated using(member_id=(select auth.uid()) and (select private.is_active_member()));
create policy member_notifications_owner_mark_read on public.member_notifications for update to authenticated using(member_id=(select auth.uid()) and (select private.is_active_member())) with check(member_id=(select auth.uid()) and (select private.is_active_member()));

create table if not exists public.gallery_favorites (member_id uuid not null references auth.users(id) on delete cascade, repository_path text not null check(char_length(repository_path) between 1 and 700), collection_code text not null check(char_length(collection_code) between 1 and 100), media_kind text not null check(media_kind in ('IMAGE','VIDEO')), created_at timestamptz not null default now(), primary key(member_id,repository_path));
create index if not exists gallery_favorites_member_idx on public.gallery_favorites(member_id,created_at desc);
alter table public.gallery_favorites enable row level security;
revoke all on public.gallery_favorites from anon,authenticated;
grant select,insert,delete on public.gallery_favorites to authenticated;
create policy gallery_favorites_owner_all on public.gallery_favorites for all to authenticated using(member_id=(select auth.uid()) and (select private.is_active_member())) with check(member_id=(select auth.uid()) and (select private.is_active_member()));

create table if not exists public.gallery_view_history (id bigint generated always as identity primary key, member_id uuid not null references auth.users(id) on delete cascade, repository_path text not null check(char_length(repository_path) between 1 and 700), collection_code text not null check(char_length(collection_code) between 1 and 100), media_kind text not null check(media_kind in ('IMAGE','VIDEO')), viewed_at timestamptz not null default now());
create index if not exists gallery_view_history_member_idx on public.gallery_view_history(member_id,viewed_at desc);
alter table public.gallery_view_history enable row level security;
revoke all on public.gallery_view_history from anon,authenticated;
grant select,insert,delete on public.gallery_view_history to authenticated;
create policy gallery_view_history_owner_all on public.gallery_view_history for all to authenticated using(member_id=(select auth.uid()) and (select private.is_active_member())) with check(member_id=(select auth.uid()) and (select private.is_active_member()));

create table if not exists public.gallery_media_reports (id uuid primary key default gen_random_uuid(), reporter_id uuid not null references auth.users(id) on delete cascade, repository_path text not null check(char_length(repository_path) between 1 and 700), collection_code text not null check(char_length(collection_code) between 1 and 100), reason_code text not null check(reason_code in ('BROKEN','WRONG_COLLECTION','DUPLICATE','OTHER')), details text check(details is null or char_length(details)<=1500), status text not null default 'OPEN' check(status in ('OPEN','REVIEWING','RESOLVED','REJECTED')), created_at timestamptz not null default now());
create index if not exists gallery_media_reports_status_idx on public.gallery_media_reports(status,created_at desc);
alter table public.gallery_media_reports enable row level security;
revoke all on public.gallery_media_reports from anon,authenticated;
grant select,insert on public.gallery_media_reports to authenticated;
create policy gallery_media_reports_member_read on public.gallery_media_reports for select to authenticated using(reporter_id=(select auth.uid()) and (select private.is_active_member()));
create policy gallery_media_reports_member_insert on public.gallery_media_reports for insert to authenticated with check(reporter_id=(select auth.uid()) and (select private.is_active_member()));

alter table public.contact_messages add column if not exists edited_at timestamptz, add column if not exists deleted_for_sender_at timestamptz, add column if not exists deleted_for_recipient_at timestamptz, add column if not exists pinned_at timestamptz, add column if not exists reply_to_id uuid references public.contact_messages(id) on delete set null, add column if not exists expires_at timestamptz;
create index if not exists contact_messages_expiry_idx on public.contact_messages(expires_at) where expires_at is not null;
create table if not exists public.contact_message_reactions (message_id uuid not null references public.contact_messages(id) on delete cascade, member_id uuid not null references auth.users(id) on delete cascade, reaction text not null check(reaction in ('LIKE','LOVE','LAUGH','WOW','SAD','THANKS')), created_at timestamptz not null default now(), primary key(message_id,member_id,reaction));
alter table public.contact_message_reactions enable row level security;
revoke all on public.contact_message_reactions from anon,authenticated;
grant select,insert,delete on public.contact_message_reactions to authenticated;
create policy contact_message_reactions_participant on public.contact_message_reactions for all to authenticated using(member_id=(select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.contact_messages m where m.id=message_id and (m.sender_id=(select auth.uid()) or m.recipient_id=(select auth.uid())))) with check(member_id=(select auth.uid()) and (select private.is_active_member()) and exists(select 1 from public.contact_messages m where m.id=message_id and (m.sender_id=(select auth.uid()) or m.recipient_id=(select auth.uid()))));

create table if not exists public.contact_blocks (blocker_id uuid not null references auth.users(id) on delete cascade, blocked_member_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(), primary key(blocker_id,blocked_member_id), check(blocker_id<>blocked_member_id));
alter table public.contact_blocks enable row level security;
revoke all on public.contact_blocks from anon,authenticated;
grant select,insert,delete on public.contact_blocks to authenticated;
create policy contact_blocks_owner_all on public.contact_blocks for all to authenticated using(blocker_id=(select auth.uid()) and (select private.is_active_member())) with check(blocker_id=(select auth.uid()) and (select private.is_active_member()));

create table if not exists public.contact_labels (id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, contact_member_id uuid not null references auth.users(id) on delete cascade, label text not null check(char_length(label) between 1 and 48), created_at timestamptz not null default now(), unique(owner_id,contact_member_id), check(owner_id<>contact_member_id));
alter table public.contact_labels enable row level security;
revoke all on public.contact_labels from anon,authenticated;
grant select,insert,update,delete on public.contact_labels to authenticated;
create policy contact_labels_owner_all on public.contact_labels for all to authenticated using(owner_id=(select auth.uid()) and (select private.is_active_member())) with check(owner_id=(select auth.uid()) and (select private.is_active_member()));

create table if not exists public.contact_presence (member_id uuid primary key references auth.users(id) on delete cascade, is_online boolean not null default false, is_typing_to uuid references auth.users(id) on delete set null, last_seen_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.contact_presence enable row level security;
revoke all on public.contact_presence from anon,authenticated;
grant select,insert,update on public.contact_presence to authenticated;
create policy contact_presence_connected_read on public.contact_presence for select to authenticated using((member_id=(select auth.uid()) or exists(select 1 from public.family_connections fc where fc.status='ACCEPTED' and ((fc.requester_id=(select auth.uid()) and fc.target_member_id=member_id) or (fc.target_member_id=(select auth.uid()) and fc.requester_id=member_id)))) and (select private.is_active_member()));
create policy contact_presence_owner_write on public.contact_presence for all to authenticated using(member_id=(select auth.uid()) and (select private.is_active_member())) with check(member_id=(select auth.uid()) and (select private.is_active_member()));

alter table public.oracle_entries add column if not exists tags text[] not null default '{}', add column if not exists mood_code text, add column if not exists is_favorite boolean not null default false, add column if not exists intention text;
create index if not exists oracle_entries_favorites_idx on public.oracle_entries(owner_id,updated_at desc) where is_favorite;
create index if not exists oracle_entries_tags_idx on public.oracle_entries using gin(tags);
create table if not exists public.oracle_entry_revisions (id uuid primary key default gen_random_uuid(), entry_id uuid not null references public.oracle_entries(id) on delete cascade, owner_id uuid not null references auth.users(id) on delete cascade, title text, content jsonb not null, saved_at timestamptz not null default now());
create index if not exists oracle_entry_revisions_owner_idx on public.oracle_entry_revisions(owner_id,entry_id,saved_at desc);
alter table public.oracle_entry_revisions enable row level security;
revoke all on public.oracle_entry_revisions from anon,authenticated;
grant select,insert,delete on public.oracle_entry_revisions to authenticated;
create policy oracle_entry_revisions_owner_all on public.oracle_entry_revisions for all to authenticated using(owner_id=(select auth.uid()) and (select private.is_active_member())) with check(owner_id=(select auth.uid()) and (select private.is_active_member()));
create table if not exists public.oracle_otm_history (id bigint generated always as identity primary key, owner_id uuid not null references auth.users(id) on delete cascade, lookup_code text not null check(char_length(lookup_code) between 1 and 80), created_at timestamptz not null default now());
create index if not exists oracle_otm_history_owner_idx on public.oracle_otm_history(owner_id,created_at desc);
alter table public.oracle_otm_history enable row level security;
revoke all on public.oracle_otm_history from anon,authenticated;
grant select,insert,delete on public.oracle_otm_history to authenticated;
create policy oracle_otm_history_owner_all on public.oracle_otm_history for all to authenticated using(owner_id=(select auth.uid()) and (select private.is_active_member())) with check(owner_id=(select auth.uid()) and (select private.is_active_member()));

create table if not exists public.member_security_events (id uuid primary key default gen_random_uuid(), member_id uuid not null references auth.users(id) on delete cascade, event_code text not null check(char_length(event_code) between 1 and 80), details jsonb not null default '{}', created_at timestamptz not null default now());
create index if not exists member_security_events_owner_idx on public.member_security_events(member_id,created_at desc);
alter table public.member_security_events enable row level security;
revoke all on public.member_security_events from anon,authenticated;
grant select on public.member_security_events to authenticated;
create policy member_security_events_owner_read on public.member_security_events for select to authenticated using(member_id=(select auth.uid()) and (select private.is_active_member()));

create table if not exists public.admin_action_audit (id bigint generated always as identity primary key, actor_id uuid references auth.users(id) on delete set null, action_code text not null check(char_length(action_code) between 1 and 100), target_member_id uuid references auth.users(id) on delete set null, target_type text, target_id text, details jsonb not null default '{}', created_at timestamptz not null default now());
create index if not exists admin_action_audit_created_idx on public.admin_action_audit(created_at desc);
create index if not exists admin_action_audit_actor_idx on public.admin_action_audit(actor_id,created_at desc);
alter table public.admin_action_audit enable row level security;
revoke all on public.admin_action_audit from anon,authenticated;
grant select on public.admin_action_audit to authenticated;
create policy admin_action_audit_admin_read on public.admin_action_audit for select to authenticated using((select private.has_permission('ADMIN_AUDIT_VIEW')) and (select private.is_active_member()));

create table if not exists public.site_announcements (id uuid primary key default gen_random_uuid(), title text not null check(char_length(title) between 1 and 180), body text not null check(char_length(body) between 1 and 5000), published boolean not null default false, starts_at timestamptz, ends_at timestamptz, created_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists site_announcements_live_idx on public.site_announcements(starts_at,ends_at) where published;
alter table public.site_announcements enable row level security;
revoke all on public.site_announcements from anon,authenticated;
grant select on public.site_announcements to authenticated;
create policy site_announcements_active_read on public.site_announcements for select to authenticated using(published=true and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()) and (select private.is_active_member()));
commit;

-- ============================================================================
-- database/migrations/20261227170000_contact_message_controls.sql
-- ============================================================================

-- Contact message controls: sender-only editing and pinning, plus optional expiry.
-- Additive migration. Existing messages and attachment objects are preserved.

begin;

alter table public.contact_messages
  add column if not exists edited_at timestamptz,
  add column if not exists pinned_at timestamptz,
  add column if not exists expires_at timestamptz;

create index if not exists contact_messages_pinned_pair_idx
  on public.contact_messages (sender_id, recipient_id, pinned_at desc)
  where pinned_at is not null;

create index if not exists contact_messages_live_pair_idx
  on public.contact_messages (sender_id, recipient_id, created_at desc)
  where expires_at is null;

drop policy if exists contact_messages_sender_manage on public.contact_messages;
create policy contact_messages_sender_manage
  on public.contact_messages
  for update
  to authenticated
  using (
    sender_id = (select auth.uid())
    and (select private.is_active_member())
    and exists (
      select 1 from public.family_connections fc
      where fc.status = 'ACCEPTED'
        and (
          (fc.requester_id = contact_messages.sender_id and fc.target_member_id = contact_messages.recipient_id)
          or
          (fc.requester_id = contact_messages.recipient_id and fc.target_member_id = contact_messages.sender_id)
        )
    )
  )
  with check (
    sender_id = (select auth.uid())
    and (select private.is_active_member())
    and exists (
      select 1 from public.family_connections fc
      where fc.status = 'ACCEPTED'
        and (
          (fc.requester_id = contact_messages.sender_id and fc.target_member_id = contact_messages.recipient_id)
          or
          (fc.requester_id = contact_messages.recipient_id and fc.target_member_id = contact_messages.sender_id)
        )
    )
  );

grant update (body, edited_at, pinned_at, expires_at)
  on public.contact_messages to authenticated;

comment on column public.contact_messages.edited_at is
  'Timestamp of the sender''s most recent text edit.';
comment on column public.contact_messages.pinned_at is
  'Sender-controlled pin timestamp for this conversation message.';
comment on column public.contact_messages.expires_at is
  'Optional timestamp after which the message is hidden from the conversation.';

commit;

-- ============================================================================
-- database/migrations/20261227180000_oracle_calendar_and_revisions.sql
-- ============================================================================

-- Oracle calendar scheduling and revision recovery.
-- Additive only: existing reflections remain unchanged.

begin;

alter table public.oracle_entries
  add column if not exists scheduled_for timestamptz;

create index if not exists oracle_entries_calendar_owner_idx
  on public.oracle_entries (owner_id, scheduled_for)
  where scheduled_for is not null;

create index if not exists oracle_entry_revisions_entry_saved_idx
  on public.oracle_entry_revisions (owner_id, entry_id, saved_at desc);

comment on column public.oracle_entries.scheduled_for is
  'Optional calendar reminder time for a private Oracle reflection.';

commit;

-- ============================================================================
-- database/migrations/20261227190000_enforce_mfa_for_members.sql
-- ============================================================================

-- Enforce Supabase MFA assurance for members who have a verified factor.
-- Accounts without an enrolled verified factor retain the existing access flow.

begin;

create or replace function private.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $fn$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.account_status = 'ACTIVE'
      and (
        coalesce(
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal',
          'aal1'
        ) = 'aal2'
        or not exists (
          select 1
          from auth.mfa_factors f
          where f.user_id = (select auth.uid())
            and f.status = 'verified'
        )
      )
  );
$fn$;

comment on function private.is_active_member() is
  'Active member gate. Accounts with a verified Supabase MFA factor require AAL2 for protected RLS operations.';

commit;

-- ============================================================================
-- database/migrations/20261227200000_device_session_management.sql
-- ============================================================================

-- Secure per-device session inventory and revocation.
-- Session identifiers are read from the signed Supabase JWT; refresh/session
-- records remain in the protected auth schema and are never exposed directly.

begin;

create or replace function private.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $fn$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.account_status = 'ACTIVE'
      and exists (
        select 1
        from auth.sessions s
        where s.id = nullif(
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id',
          ''
        )::uuid
          and s.user_id = (select auth.uid())
      )
      and (
        coalesce(
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal',
          'aal1'
        ) = 'aal2'
        or not exists (
          select 1
          from auth.mfa_factors f
          where f.user_id = (select auth.uid())
            and f.status = 'verified'
        )
      )
  );
$fn$;

create or replace function private.is_sovereign()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $fn$
  select (select private.is_active_member())
    and exists (
      select 1
      from public.authority_assignments aa
      where aa.member_id = (select auth.uid())
        and aa.authority_code = 'SOVEREIGN'
        and aa.revoked_at is null
    );
$fn$;

create or replace function private.list_member_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  user_agent text,
  ip_address text,
  assurance_level text,
  is_current boolean
)
language sql
stable
security definer
set search_path = pg_catalog
as $fn$
  select
    s.id,
    s.created_at,
    s.updated_at,
    s.user_agent,
    s.ip::text,
    s.aal,
    s.id = nullif(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id',
      ''
    )::uuid
  from auth.sessions s
  where s.user_id = (select auth.uid())
  order by s.updated_at desc nulls last, s.created_at desc;
$fn$;

create or replace function private.revoke_member_session(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $fn$
declare
  v_current_session_id uuid;
  v_deleted_count bigint := 0;
begin
  if auth.uid() is null or p_session_id is null then
    raise exception using errcode = '42501', message = 'An authenticated session is required.';
  end if;

  v_current_session_id := nullif(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id',
    ''
  )::uuid;

  if v_current_session_id is null then
    raise exception using errcode = '42501', message = 'The current session could not be verified.';
  end if;
  if p_session_id = v_current_session_id then
    raise exception using errcode = '22023', message = 'Use Sign out to end the current session.';
  end if;

  delete from auth.sessions
  where id = p_session_id
    and user_id = auth.uid();

  get diagnostics v_deleted_count = row_count;
  return v_deleted_count > 0;
end;
$fn$;

create or replace function public.list_my_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  user_agent text,
  ip_address text,
  assurance_level text,
  is_current boolean
)
language sql
stable
security invoker
set search_path = pg_catalog
as $fn$
  select * from private.list_member_sessions();
$fn$;

create or replace function public.revoke_my_session(p_session_id uuid)
returns boolean
language sql
security invoker
set search_path = pg_catalog
as $fn$
  select private.revoke_member_session(p_session_id);
$fn$;

revoke all on function private.list_member_sessions() from public, anon;
revoke all on function private.revoke_member_session(uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.list_member_sessions() to authenticated;
grant execute on function private.revoke_member_session(uuid) to authenticated;
revoke all on function public.list_my_sessions() from public, anon;
revoke all on function public.revoke_my_session(uuid) from public, anon;
grant execute on function public.list_my_sessions() to authenticated;
grant execute on function public.revoke_my_session(uuid) to authenticated;

comment on function private.is_active_member() is
  'Active member gate requiring a live auth.sessions row and AAL2 for accounts with a verified MFA factor.';

commit;

-- ============================================================================
-- database/migrations/20261227210000_recovery_mfa_reset.sql
-- ============================================================================

-- A valid one-time Signet recovery key also resets lost authenticator factors.
-- This is callable only by the trusted server after it has verified and claimed
-- the recovery key. It never exposes Auth factor secrets to the application.

begin;

create or replace function public.reset_member_mfa_factors(p_member_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_role text;
  v_deleted_count integer := 0;
begin
  v_role := coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    ''
  );
  if v_role <> 'service_role' then
    raise exception using errcode = '42501', message = 'MFA recovery is server-only.';
  end if;
  if p_member_id is null or not exists (select 1 from auth.users u where u.id = p_member_id) then
    raise exception using errcode = '22004', message = 'A valid member is required.';
  end if;

  delete from auth.mfa_factors where user_id = p_member_id;
  get diagnostics v_deleted_count = row_count;

  insert into public.audit_logs
    (actor_id, target_member_id, action_code, target_table, target_record_id, new_values, source)
  values
    (p_member_id, p_member_id, 'SIGNET_MFA_FACTORS_RESET',
     'auth.mfa_factors', p_member_id::text,
     pg_catalog.jsonb_build_object('removed_factors', v_deleted_count),
     'SIGNET_RECOVERY');

  return v_deleted_count;
end;
$fn$;

revoke all on function public.reset_member_mfa_factors(uuid) from public, anon, authenticated;
grant execute on function public.reset_member_mfa_factors(uuid) to service_role;

commit;

-- ============================================================================
-- database/migrations/20261227220000_contact_message_rpc_controls.sql
-- ============================================================================

-- Keep recipient read receipts separate from sender-only message controls.
-- Column grants alone cannot distinguish the sender and recipient under an
-- UPDATE policy, so editing/pinning are performed by tightly scoped RPCs.

begin;

revoke update on table public.contact_messages from authenticated;
revoke update (body, edited_at, pinned_at, expires_at, read_at)
  on public.contact_messages from authenticated;
grant update (read_at) on public.contact_messages to authenticated;

create or replace function private.edit_own_contact_message(
  p_message_id uuid,
  p_body text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $fn$
declare
  v_updated_count integer := 0;
begin
  if auth.uid() is null or not (select private.is_active_member()) then
    raise exception using errcode = '42501', message = 'An active authenticated session is required.';
  end if;
  if p_body is null or char_length(pg_catalog.btrim(p_body)) not between 1 and 4000 then
    raise exception using errcode = '22023', message = 'Message text must contain 1 to 4000 characters.';
  end if;

  update public.contact_messages cm
  set body = pg_catalog.btrim(p_body),
      edited_at = pg_catalog.now()
  where cm.id = p_message_id
    and cm.sender_id = (select auth.uid())
    and cm.message_type = 'TEXT'
    and (cm.expires_at is null or cm.expires_at > pg_catalog.now())
    and exists (
      select 1
      from public.family_connections fc
      where fc.status = 'ACCEPTED'
        and (
          (fc.requester_id = cm.sender_id and fc.target_member_id = cm.recipient_id)
          or
          (fc.requester_id = cm.recipient_id and fc.target_member_id = cm.sender_id)
        )
    );

  get diagnostics v_updated_count = row_count;
  return v_updated_count > 0;
end;
$fn$;

create or replace function private.set_own_contact_message_pin(
  p_message_id uuid,
  p_pinned boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $fn$
declare
  v_updated_count integer := 0;
begin
  if auth.uid() is null or not (select private.is_active_member()) then
    raise exception using errcode = '42501', message = 'An active authenticated session is required.';
  end if;

  update public.contact_messages cm
  set pinned_at = case when p_pinned then pg_catalog.now() else null end
  where cm.id = p_message_id
    and cm.sender_id = (select auth.uid())
    and (cm.expires_at is null or cm.expires_at > pg_catalog.now())
    and exists (
      select 1
      from public.family_connections fc
      where fc.status = 'ACCEPTED'
        and (
          (fc.requester_id = cm.sender_id and fc.target_member_id = cm.recipient_id)
          or
          (fc.requester_id = cm.recipient_id and fc.target_member_id = cm.sender_id)
        )
    );

  get diagnostics v_updated_count = row_count;
  return v_updated_count > 0;
end;
$fn$;

create or replace function public.edit_contact_message(p_message_id uuid, p_body text)
returns boolean
language sql
security invoker
set search_path = pg_catalog
as $fn$
  select private.edit_own_contact_message(p_message_id, p_body);
$fn$;

create or replace function public.set_contact_message_pin(p_message_id uuid, p_pinned boolean)
returns boolean
language sql
security invoker
set search_path = pg_catalog
as $fn$
  select private.set_own_contact_message_pin(p_message_id, p_pinned);
$fn$;

revoke all on function private.edit_own_contact_message(uuid,text) from public, anon;
revoke all on function private.set_own_contact_message_pin(uuid,boolean) from public, anon;
grant execute on function private.edit_own_contact_message(uuid,text) to authenticated;
grant execute on function private.set_own_contact_message_pin(uuid,boolean) to authenticated;
revoke all on function public.edit_contact_message(uuid,text) from public, anon;
revoke all on function public.set_contact_message_pin(uuid,boolean) from public, anon;
grant execute on function public.edit_contact_message(uuid,text) to authenticated;
grant execute on function public.set_contact_message_pin(uuid,boolean) to authenticated;

commit;

-- ============================================================================
-- database/migrations/20261227230000_contact_per_member_pins.sql
-- ============================================================================

-- Per-member Contact pins: either participant can pin any message in
-- their accepted conversation without changing the other member's view.

begin;

create table if not exists public.contact_message_pins (
  message_id uuid not null references public.contact_messages(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  pinned_at timestamptz not null default now(),
  primary key (message_id, member_id)
);

create index if not exists contact_message_pins_member_recent_idx
  on public.contact_message_pins (member_id, pinned_at desc);

insert into public.contact_message_pins(message_id, member_id, pinned_at)
select id, sender_id, pinned_at
from public.contact_messages
where pinned_at is not null
on conflict (message_id, member_id) do nothing;

update public.contact_messages
set pinned_at = null
where pinned_at is not null;

do $publication$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'contact_message_pins'
    ) then
    execute 'alter publication supabase_realtime add table public.contact_message_pins';
  end if;
end;
$publication$;

alter table public.contact_message_pins enable row level security;
revoke all on table public.contact_message_pins from public, anon;
grant select, insert, delete on public.contact_message_pins to authenticated;

drop policy if exists contact_message_pins_select_own on public.contact_message_pins;
create policy contact_message_pins_select_own
  on public.contact_message_pins for select to authenticated
  using (
    member_id = (select auth.uid())
    and (select private.is_active_member())
    and exists (
      select 1
      from public.contact_messages cm
      join public.family_connections fc
        on fc.status = 'ACCEPTED'
       and (
         (fc.requester_id = cm.sender_id and fc.target_member_id = cm.recipient_id)
         or
         (fc.requester_id = cm.recipient_id and fc.target_member_id = cm.sender_id)
       )
      where cm.id = contact_message_pins.message_id
        and (cm.sender_id = (select auth.uid()) or cm.recipient_id = (select auth.uid()))
    )
  );

drop policy if exists contact_message_pins_insert_own on public.contact_message_pins;
create policy contact_message_pins_insert_own
  on public.contact_message_pins for insert to authenticated
  with check (
    member_id = (select auth.uid())
    and (select private.is_active_member())
    and exists (
      select 1
      from public.contact_messages cm
      join public.family_connections fc
        on fc.status = 'ACCEPTED'
       and (
         (fc.requester_id = cm.sender_id and fc.target_member_id = cm.recipient_id)
         or
         (fc.requester_id = cm.recipient_id and fc.target_member_id = cm.sender_id)
       )
      where cm.id = contact_message_pins.message_id
        and (cm.sender_id = (select auth.uid()) or cm.recipient_id = (select auth.uid()))
    )
  );

drop policy if exists contact_message_pins_delete_own on public.contact_message_pins;
create policy contact_message_pins_delete_own
  on public.contact_message_pins for delete to authenticated
  using (
    member_id = (select auth.uid())
    and (select private.is_active_member())
    and exists (
      select 1
      from public.contact_messages cm
      join public.family_connections fc
        on fc.status = 'ACCEPTED'
       and (
         (fc.requester_id = cm.sender_id and fc.target_member_id = cm.recipient_id)
         or
         (fc.requester_id = cm.recipient_id and fc.target_member_id = cm.sender_id)
       )
      where cm.id = contact_message_pins.message_id
        and (cm.sender_id = (select auth.uid()) or cm.recipient_id = (select auth.uid()))
    )
  );

create or replace function private.set_own_contact_message_pin(
  p_message_id uuid,
  p_pinned boolean
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $fn$
declare
  v_message_exists boolean := false;
begin
  if auth.uid() is null or not (select private.is_active_member()) then
    raise exception using errcode = '42501', message = 'An active authenticated session is required.';
  end if;

  select exists (
    select 1
    from public.contact_messages cm
    join public.family_connections fc
      on fc.status = 'ACCEPTED'
     and (
       (fc.requester_id = cm.sender_id and fc.target_member_id = cm.recipient_id)
       or
       (fc.requester_id = cm.recipient_id and fc.target_member_id = cm.sender_id)
     )
    where cm.id = p_message_id
      and (cm.sender_id = (select auth.uid()) or cm.recipient_id = (select auth.uid()))
      and (cm.expires_at is null or cm.expires_at > pg_catalog.now())
  ) into v_message_exists;

  if not v_message_exists then
    return false;
  end if;

  if p_pinned then
    insert into public.contact_message_pins(message_id, member_id, pinned_at)
    values (p_message_id, (select auth.uid()), pg_catalog.now())
    on conflict (message_id, member_id)
    do update set pinned_at = excluded.pinned_at;
  else
    delete from public.contact_message_pins
    where message_id = p_message_id
      and member_id = (select auth.uid());
  end if;

  return true;
end;
$fn$;

revoke all on function private.set_own_contact_message_pin(uuid,boolean) from public, anon;
grant execute on function private.set_own_contact_message_pin(uuid,boolean) to authenticated;

commit;

-- ============================================================================
-- database/migrations/20261227240000_contact_oracle_policy_cleanup.sql
-- ============================================================================

-- Remove obsolete direct-update policy after Contact message edits/pins moved to scoped RPCs.
-- Keep recipient read-receipt access through its dedicated policy and read_at column grant.
-- Retain the existing equivalent Oracle revision index and remove the duplicate.
begin;
drop policy if exists contact_messages_sender_manage on public.contact_messages;
drop index if exists public.oracle_entry_revisions_entry_saved_idx;
commit;
