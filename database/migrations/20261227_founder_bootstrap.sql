-- One-time, server-only founder bootstrap for the permanent Emperor.
-- The application verifies NETHER_EMPEROR_BOOTSTRAP_KEY before calling this RPC.
-- This function is the atomic database claim: only one active sovereign can exist.

begin;

create or replace function public.bootstrap_netherworld_emperor(p_member_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $bootstrap$
declare
  v_member_status text;
begin
  if current_setting('request.jwt.claim.role', true) <> 'service_role' then
    raise exception using errcode = '42501', message = 'Founder bootstrap is server-only.';
  end if;

  -- Serialize competing first-founder requests before checking the unique claim.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('netherworld-founder-bootstrap', 0)
  );

  select p.account_status
    into v_member_status
  from public.profiles p
  where p.id = p_member_id
  for update;

  if not found or v_member_status <> 'ACTIVE' then
    raise exception using errcode = 'P0001', message = 'Founder profile is missing or inactive.';
  end if;

  if exists (
    select 1 from public.authority_assignments
    where authority_code = 'SOVEREIGN' and revoked_at is null
  ) or exists (
    select 1 from public.member_titles
    where rank_code = 'emperor' and title_code = 'emperor' and is_current = true
  ) then
    raise exception using errcode = 'P0001', message = 'The one-time founder position has already been established.';
  end if;

  if not exists (
    select 1 from public.nobility_titles
    where title_code = 'emperor' and rank_code = 'emperor'
      and title_gender = 'male' and enabled = true
  ) then
    raise exception using errcode = 'P0001', message = 'The Emperor title seed is missing.';
  end if;

  -- Retire the default Commoner title created by the auth.users trigger.
  update public.member_titles
  set is_current = false
  where member_id = p_member_id and is_current = true;

  insert into public.member_titles
    (member_id, rank_code, title_code, title_gender, is_current, granted_by, reason)
  values
    (p_member_id, 'emperor', 'emperor', 'male', true, null, 'One-time verified founder bootstrap');

  insert into public.authority_assignments
    (member_id, authority_code, granted_by, reason)
  values
    (p_member_id, 'SOVEREIGN', null, 'Permanent founder sovereign authority');

  insert into public.member_permissions
    (member_id, permission_code, granted, granted_by, reason)
  select p_member_id, pc.permission_code, true, null,
         'Founder bootstrap: full domain administration'
  from public.permission_catalog pc
  where pc.is_admin_permission = true
  on conflict (member_id, permission_code, granted_at) do nothing;

  insert into public.member_chambers
    (owner_id, theme_tier, visibility_state, access_policy, invitation_policy, status)
  values
    (p_member_id, 'IMPERIAL', 'DISCOVERABLE_LOCKED', 'OWNER_ONLY', 'CLOSED', 'ACTIVE')
  on conflict (owner_id) do update
    set theme_tier = 'IMPERIAL', updated_at = pg_catalog.now();

  insert into public.audit_logs
    (actor_id, target_member_id, action_code, target_table, target_record_id, new_values, source)
  values
    (p_member_id, p_member_id, 'FOUNDER_BOOTSTRAP_CLAIMED',
     'authority_assignments', p_member_id::text,
     '{"rank":"emperor","authority":"SOVEREIGN","permissions":"ALL_ADMIN"}'::jsonb,
     'FOUNDER_BOOTSTRAP');

  return true;
end;
$bootstrap$;

revoke all on function public.bootstrap_netherworld_emperor(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_netherworld_emperor(uuid) to service_role;

commit;
