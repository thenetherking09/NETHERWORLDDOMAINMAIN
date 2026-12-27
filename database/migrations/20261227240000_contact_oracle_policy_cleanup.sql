-- Remove obsolete direct-update policy after Contact message edits/pins moved to scoped RPCs.
-- Keep recipient read-receipt access through its dedicated policy and read_at column grant.
-- Retain the existing equivalent Oracle revision index and remove the duplicate.
begin;
drop policy if exists contact_messages_sender_manage on public.contact_messages;
drop index if exists public.oracle_entry_revisions_entry_saved_idx;
commit;
