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
