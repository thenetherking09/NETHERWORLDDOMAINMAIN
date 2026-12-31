-- Moderated publication snapshots for the member Story Library.
begin;

create table if not exists public.story_library_submissions (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null unique references public.oracle_stories(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'PENDING'
    check (status in ('PENDING','APPROVED','REJECTED','WITHDRAWN')),
  moderator_note text not null default '',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(moderator_note) <= 2000)
);
create index if not exists story_library_submissions_queue_idx
  on public.story_library_submissions(status, created_at desc);
create index if not exists story_library_submissions_member_idx
  on public.story_library_submissions(submitted_by, created_at desc);
alter table public.story_library_submissions enable row level security;
revoke all on table public.story_library_submissions from public, anon, authenticated;
grant select, insert on public.story_library_submissions to authenticated;
grant update (status, updated_at) on public.story_library_submissions to authenticated;
grant all on table public.story_library_submissions to service_role;

drop policy if exists story_library_submissions_member_select on public.story_library_submissions;
create policy story_library_submissions_member_select on public.story_library_submissions
for select to authenticated
using (
  submitted_by = (select auth.uid())
  or (select private.has_permission('ADMIN_MODERATION'))
  or (select private.is_sovereign())
);
drop policy if exists story_library_submissions_member_insert on public.story_library_submissions;
create policy story_library_submissions_member_insert on public.story_library_submissions
for insert to authenticated
with check (
  submitted_by = (select auth.uid())
  and status = 'PENDING'
  and reviewed_by is null
  and reviewed_at is null
  and (select private.is_active_member())
  and exists (
    select 1 from public.oracle_stories s
    where s.id = story_library_submissions.story_id
      and s.owner_id = (select auth.uid())
  )
);
drop policy if exists story_library_submissions_member_withdraw on public.story_library_submissions;
create policy story_library_submissions_member_withdraw on public.story_library_submissions
for update to authenticated
using (
  submitted_by = (select auth.uid())
  and status = 'PENDING'
  and (select private.is_active_member())
)
with check (
  submitted_by = (select auth.uid())
  and status = 'WITHDRAWN'
  and reviewed_by is null
  and reviewed_at is null
  and (select private.is_active_member())
);

create table if not exists public.story_library_publications (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.story_library_submissions(id) on delete cascade,
  story_id uuid not null unique references public.oracle_stories(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  author_display_name text not null,
  title text not null,
  synopsis text not null default '',
  genre text not null default '',
  story_snapshot jsonb not null,
  status text not null default 'PUBLISHED' check (status in ('PUBLISHED','WITHDRAWN')),
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists story_library_publications_live_idx
  on public.story_library_publications(published_at desc)
  where status = 'PUBLISHED';
create index if not exists story_library_publications_owner_idx
  on public.story_library_publications(owner_id, published_at desc);
alter table public.story_library_publications enable row level security;
revoke all on table public.story_library_publications from public, anon, authenticated;
grant select on table public.story_library_publications to authenticated;
grant all on table public.story_library_publications to service_role;

drop policy if exists story_library_publications_visible_read on public.story_library_publications;
create policy story_library_publications_visible_read on public.story_library_publications
for select to authenticated
using (
  (select private.is_active_member())
  and (
    status = 'PUBLISHED'
    or owner_id = (select auth.uid())
    or (select private.has_permission('ADMIN_MODERATION'))
    or (select private.is_sovereign())
  )
);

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
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'title', c.title, 'body', c.body, 'chapter_order', c.chapter_order
        ) order by c.chapter_order)
        from public.oracle_story_chapters c
        where c.story_id = v_story.id and c.owner_id = v_submission.submitted_by
      ), '[]'::jsonb),
      'elements', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'element_type', e.element_type, 'name', e.name,
          'description', e.description, 'notes', e.notes
        ) order by e.element_type, e.name)
        from public.oracle_story_elements e
        where e.story_id = v_story.id and e.owner_id = v_submission.submitted_by
      ), '[]'::jsonb),
      'lore', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'title', l.title, 'content', l.content,
          'canon_state', l.canon_state, 'source_note', l.source_note
        ) order by l.created_at)
        from public.oracle_story_lore l
        where l.story_id = v_story.id and l.owner_id = v_submission.submitted_by
      ), '[]'::jsonb),
      'timeline', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'title', t.title, 'description', t.description,
          'occurred_at', t.occurred_at, 'canon_state', t.canon_state
        ) order by t.sort_order)
        from public.oracle_story_timeline_events t
        where t.story_id = v_story.id and t.owner_id = v_submission.submitted_by
      ), '[]'::jsonb),
      'relationships', coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'source_element_id', r.source_element_id,
          'target_element_id', r.target_element_id,
          'relationship_type', r.relationship_type,
          'description', r.description
        ) order by r.created_at)
        from public.oracle_story_relationships r
        where r.story_id = v_story.id and r.owner_id = v_submission.submitted_by
      ), '[]'::jsonb)
    ) into v_snapshot;

    insert into public.story_library_publications(
      submission_id, story_id, owner_id, author_display_name,
      title, synopsis, genre, story_snapshot, status, published_at, updated_at
    )
    values (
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
      moderator_note = pg_catalog.left(pg_catalog.coalesce(p_moderator_note, ''), 2000),
      reviewed_by = p_reviewer_id,
      reviewed_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  where id = v_submission.id;
end;
$function$;

revoke all on function public.admin_review_story_library_submission(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.admin_review_story_library_submission(uuid,uuid,text,text) to service_role;

comment on table public.story_library_submissions is
  'Member story publication requests. Drafts remain private until approved by an administrator.';
comment on table public.story_library_publications is
  'Moderated public story snapshots. Published snapshots are independent of subsequent private draft edits.';
commit;