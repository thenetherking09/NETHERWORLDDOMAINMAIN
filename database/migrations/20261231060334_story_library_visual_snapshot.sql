-- Include approved private visual references in the moderated publication snapshot.
create or replace function public.admin_review_story_library_submission(
  p_submission_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_moderator_note text default ''
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_submission public.story_library_submissions%rowtype;
  v_story public.oracle_stories%rowtype;
  v_author_name text;
  v_snapshot jsonb;
begin
  if coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
    ''
  ) <> 'service_role' then
    raise exception using errcode = '42501', message = 'Story moderation is server-only.';
  end if;
  if p_decision is null or p_decision not in ('APPROVED','REJECTED') or p_reviewer_id is null then
    raise exception using errcode = '22023', message = 'A valid review decision and reviewer are required.';
  end if;

  select * into v_submission
  from public.story_library_submissions
  where id = p_submission_id
  for update;
  if not found or v_submission.status <> 'PENDING' then
    raise exception using errcode = 'P0001', message = 'Story submission is not pending.';
  end if;

  if p_decision = 'APPROVED' then
    select s.* into v_story
    from public.oracle_stories s
    where s.id = v_submission.story_id
      and s.owner_id = v_submission.submitted_by;
    if not found then
      raise exception using errcode = 'P0002', message = 'The submitted story is no longer available.';
    end if;
    select coalesce(p.display_name, p.signet, 'Netherworld Member')
      into v_author_name
    from public.profiles p
    where p.id = v_submission.submitted_by;

    select pg_catalog.jsonb_build_object(
      'chapters', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('title', c.title, 'body', c.body, 'chapter_order', c.chapter_order) order by c.chapter_order)
        from public.oracle_story_chapters c where c.story_id = v_story.id and c.owner_id = v_submission.submitted_by
      ), '[]'::jsonb),
      'elements', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('element_type', e.element_type, 'name', e.name, 'description', e.description, 'notes', e.notes) order by e.element_type, e.name)
        from public.oracle_story_elements e where e.story_id = v_story.id and e.owner_id = v_submission.submitted_by
      ), '[]'::jsonb),
      'lore', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('title', l.title, 'content', l.content, 'canon_state', l.canon_state, 'source_note', l.source_note) order by l.created_at)
        from public.oracle_story_lore l where l.story_id = v_story.id and l.owner_id = v_submission.submitted_by
      ), '[]'::jsonb),
      'timeline', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('title', t.title, 'description', t.description, 'occurred_at', t.occurred_at, 'canon_state', t.canon_state) order by t.sort_order)
        from public.oracle_story_timeline_events t where t.story_id = v_story.id and t.owner_id = v_submission.submitted_by
      ), '[]'::jsonb),
      'relationships', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('source_element_id', r.source_element_id, 'target_element_id', r.target_element_id, 'relationship_type', r.relationship_type, 'description', r.description) order by r.created_at)
        from public.oracle_story_relationships r where r.story_id = v_story.id and r.owner_id = v_submission.submitted_by
      ), '[]'::jsonb),
      'visual_references', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'title', v.title, 'media_type', v.media_type, 'source_type', v.source_type,
          'repository_path', v.repository_path, 'gallery_item_id', v.gallery_item_id
        ) order by v.created_at)
        from public.oracle_story_visual_references v
        where v.story_id = v_story.id and v.owner_id = v_submission.submitted_by
      ), '[]'::jsonb)
    ) into v_snapshot;

    insert into public.story_library_publications(
      submission_id, story_id, owner_id, author_display_name, title, synopsis,
      genre, story_snapshot, status, published_at, updated_at
    ) values (
      v_submission.id, v_story.id, v_submission.submitted_by, v_author_name,
      v_story.title, coalesce(v_story.synopsis, ''), coalesce(v_story.genre, ''),
      v_snapshot, 'PUBLISHED', pg_catalog.now(), pg_catalog.now()
    )
    on conflict (submission_id) do update set
      title = excluded.title,
      synopsis = excluded.synopsis,
      genre = excluded.genre,
      story_snapshot = excluded.story_snapshot,
      author_display_name = excluded.author_display_name,
      status = 'PUBLISHED',
      published_at = pg_catalog.now(),
      updated_at = pg_catalog.now();
  end if;

  update public.story_library_submissions
  set status = p_decision,
      moderator_note = pg_catalog.left(coalesce(p_moderator_note, ''), 2000),
      reviewed_by = p_reviewer_id,
      reviewed_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  where id = v_submission.id;

  insert into public.admin_action_audit(
    actor_id, action_code, target_member_id, target_type, target_id, details
  ) values (
    p_reviewer_id,
    'STORY_LIBRARY_' || p_decision,
    v_submission.submitted_by,
    'STORY_LIBRARY_SUBMISSION',
    p_submission_id::text,
    pg_catalog.jsonb_build_object('decision', p_decision, 'moderator_note', pg_catalog.left(coalesce(p_moderator_note, ''), 2000))
  );
end;
$function$;
