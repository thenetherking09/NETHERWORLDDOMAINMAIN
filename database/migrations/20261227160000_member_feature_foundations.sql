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