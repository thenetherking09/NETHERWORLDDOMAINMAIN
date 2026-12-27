-- Secure per-device session inventory and revocation.
-- Session identifiers are read from the signed Supabase JWT; refresh/session
-- records remain in the protected auth schema and are never exposed directly.

begin;

create or replace function private.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $fn$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.account_status = 'ACTIVE'
      and exists (
        select 1
        from auth.sessions s
        where s.id = nullif(
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id',
          ''
        )::uuid
          and s.user_id = (select auth.uid())
      )
      and (
        coalesce(
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal',
          'aal1'
        ) = 'aal2'
        or not exists (
          select 1
          from auth.mfa_factors f
          where f.user_id = (select auth.uid())
            and f.status = 'verified'
        )
      )
  );
$fn$;

create or replace function private.is_sovereign()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog
as $fn$
  select (select private.is_active_member())
    and exists (
      select 1
      from public.authority_assignments aa
      where aa.member_id = (select auth.uid())
        and aa.authority_code = 'SOVEREIGN'
        and aa.revoked_at is null
    );
$fn$;

create or replace function private.list_member_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  user_agent text,
  ip_address text,
  assurance_level text,
  is_current boolean
)
language sql
stable
security definer
set search_path = pg_catalog
as $fn$
  select
    s.id,
    s.created_at,
    s.updated_at,
    s.user_agent,
    s.ip::text,
    s.aal,
    s.id = nullif(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id',
      ''
    )::uuid
  from auth.sessions s
  where s.user_id = (select auth.uid())
  order by s.updated_at desc nulls last, s.created_at desc;
$fn$;

create or replace function private.revoke_member_session(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $fn$
declare
  v_current_session_id uuid;
  v_deleted_count bigint := 0;
begin
  if auth.uid() is null or p_session_id is null then
    raise exception using errcode = '42501', message = 'An authenticated session is required.';
  end if;

  v_current_session_id := nullif(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id',
    ''
  )::uuid;

  if v_current_session_id is null then
    raise exception using errcode = '42501', message = 'The current session could not be verified.';
  end if;
  if p_session_id = v_current_session_id then
    raise exception using errcode = '22023', message = 'Use Sign out to end the current session.';
  end if;

  delete from auth.sessions
  where id = p_session_id
    and user_id = auth.uid();

  get diagnostics v_deleted_count = row_count;
  return v_deleted_count > 0;
end;
$fn$;

create or replace function public.list_my_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  user_agent text,
  ip_address text,
  assurance_level text,
  is_current boolean
)
language sql
stable
security invoker
set search_path = pg_catalog
as $fn$
  select * from private.list_member_sessions();
$fn$;

create or replace function public.revoke_my_session(p_session_id uuid)
returns boolean
language sql
security invoker
set search_path = pg_catalog
as $fn$
  select private.revoke_member_session(p_session_id);
$fn$;

revoke all on function private.list_member_sessions() from public, anon;
revoke all on function private.revoke_member_session(uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.list_member_sessions() to authenticated;
grant execute on function private.revoke_member_session(uuid) to authenticated;
revoke all on function public.list_my_sessions() from public, anon;
revoke all on function public.revoke_my_session(uuid) from public, anon;
grant execute on function public.list_my_sessions() to authenticated;
grant execute on function public.revoke_my_session(uuid) to authenticated;

comment on function private.is_active_member() is
  'Active member gate requiring a live auth.sessions row and AAL2 for accounts with a verified MFA factor.';

commit;
