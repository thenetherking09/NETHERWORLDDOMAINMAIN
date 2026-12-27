-- Enforce Supabase MFA assurance for members who have a verified factor.
-- Accounts without an enrolled verified factor retain the existing access flow.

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

comment on function private.is_active_member() is
  'Active member gate. Accounts with a verified Supabase MFA factor require AAL2 for protected RLS operations.';

commit;
