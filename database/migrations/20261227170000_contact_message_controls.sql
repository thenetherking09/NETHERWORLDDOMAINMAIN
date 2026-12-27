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
