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
