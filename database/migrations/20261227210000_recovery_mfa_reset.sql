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
