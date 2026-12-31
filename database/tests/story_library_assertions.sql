do $$
declare
  v_submissions_rls boolean;
  v_publications_rls boolean;
  v_policy_count integer;
  v_function_oid oid;
  v_archive_policy_check text;
begin
  select relrowsecurity into v_submissions_rls
  from pg_class where oid = 'public.story_library_submissions'::regclass;
  select relrowsecurity into v_publications_rls
  from pg_class where oid = 'public.story_library_publications'::regclass;
  if v_submissions_rls is distinct from true or v_publications_rls is distinct from true then
    raise exception 'Story Library tables must have RLS enabled';
  end if;

  select count(*) into v_policy_count
  from pg_policies
  where schemaname = 'public'
    and tablename in ('story_library_submissions','story_library_publications');
  if v_policy_count < 4 then
    raise exception 'Story Library RLS policies are incomplete';
  end if;

  if has_table_privilege('anon','public.story_library_submissions','select')
     or has_table_privilege('anon','public.story_library_submissions','insert')
     or has_table_privilege('anon','public.story_library_publications','select')
     or has_table_privilege('authenticated','public.story_library_publications','insert') then
    raise exception 'Story Library table grants are too broad';
  end if;

  if not has_table_privilege('authenticated','public.story_library_submissions','insert')
     or not has_table_privilege('authenticated','public.story_library_publications','select') then
    raise exception 'Story Library member grants are missing';
  end if;

  v_function_oid := 'public.admin_review_story_library_submission(uuid,uuid,text,text)'::regprocedure;
  if not (select prosecdef from pg_proc where oid = v_function_oid) then
    raise exception 'Story moderation RPC must be SECURITY DEFINER';
  end if;
  if has_function_privilege('anon',v_function_oid,'EXECUTE')
     or has_function_privilege('authenticated',v_function_oid,'EXECUTE')
     or not has_function_privilege('service_role',v_function_oid,'EXECUTE') then
    raise exception 'Story moderation RPC grants are unsafe';
  end if;
  if position('admin_action_audit' in pg_get_functiondef(v_function_oid)) = 0 then
    raise exception 'Story moderation decisions must be audited';
  end if;
  if position('visual_references' in pg_get_functiondef(v_function_oid)) = 0 then
    raise exception 'Published story snapshots must include visual references';
  end if;

  select with_check into v_archive_policy_check from pg_policies
  where schemaname = 'public' and tablename = 'archive_asset_links'
    and policyname = 'archive_asset_links_owner_update';
  if v_archive_policy_check is null
     or (position('visibility_state' in v_archive_policy_check) = 0 and position('publication_state' in v_archive_policy_check) = 0) then
    raise exception 'Archive asset link update policy must check its state column';
  end if;

  if not (select relrowsecurity from pg_class where oid = 'public.oracle_story_visual_references'::regclass) then
    raise exception 'Oracle visual reference table must have RLS enabled';
  end if;
  if has_table_privilege('anon','public.oracle_story_visual_references','select')
     or has_table_privilege('anon','public.oracle_story_visual_references','insert')
     or has_table_privilege('authenticated','public.oracle_story_visual_references','update') then
    raise exception 'Oracle visual reference grants are too broad';
  end if;
  if not has_table_privilege('authenticated','public.oracle_story_visual_references','select')
     or not has_table_privilege('authenticated','public.oracle_story_visual_references','insert')
     or not has_table_privilege('authenticated','public.oracle_story_visual_references','delete') then
    raise exception 'Oracle visual reference member grants are missing';
  end if;

end
$$;
