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
