-- Phase 6: remove overlapping permissive policies without widening access.
begin;

drop policy if exists contact_presence_owner_write on public.contact_presence;
drop policy if exists contact_presence_owner_insert on public.contact_presence;
drop policy if exists contact_presence_owner_update on public.contact_presence;
drop policy if exists contact_presence_owner_delete on public.contact_presence;

create policy contact_presence_owner_insert
  on public.contact_presence for insert to authenticated
  with check (member_id = (select auth.uid()) and (select private.is_active_member()));

create policy contact_presence_owner_update
  on public.contact_presence for update to authenticated
  using (member_id = (select auth.uid()) and (select private.is_active_member()))
  with check (member_id = (select auth.uid()) and (select private.is_active_member()));

create policy contact_presence_owner_delete
  on public.contact_presence for delete to authenticated
  using (member_id = (select auth.uid()) and (select private.is_active_member()));

drop policy if exists member_preferences_insert_own on public.member_preferences;
drop policy if exists member_preferences_select_own on public.member_preferences;
drop policy if exists member_preferences_update_own on public.member_preferences;

commit;
