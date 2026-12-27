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
