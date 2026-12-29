-- Phase 2: atomically review and publish one member archive contribution.
begin;

create or replace function public.admin_review_archive_submission(
  p_submission_id uuid,
  p_reviewer_id uuid,
  p_decision text,
  p_moderator_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submission public.archive_submissions%rowtype;
  v_folder_id uuid;
begin
  if p_decision not in ('APPROVED', 'REJECTED') then
    raise exception 'Invalid archive decision';
  end if;
  if p_reviewer_id is null then
    raise exception 'Reviewer is required';
  end if;

  select * into v_submission
  from public.archive_submissions
  where id = p_submission_id
  for update;

  if not found or v_submission.status <> 'PENDING' then
    raise exception 'Submission is not pending';
  end if;

  if p_decision = 'APPROVED' then
    select folder_id into v_folder_id
    from public.archive_asset_links
    where media_asset_id = v_submission.media_asset_id
      and owner_id = v_submission.submitted_by
    for update;

    if not found then
      raise exception 'Archive folder link is missing';
    end if;

    update public.archive_asset_links
      set publication_state = 'PUBLISHED'
      where media_asset_id = v_submission.media_asset_id
        and owner_id = v_submission.submitted_by;

    update public.media_assets
      set visibility_state = 'PUBLIC', updated_at = pg_catalog.now()
      where id = v_submission.media_asset_id
        and owner_id = v_submission.submitted_by
        and processing_state = 'READY';

    if not found then
      raise exception 'Media asset is not ready for publication';
    end if;

    if v_folder_id is not null then
      update public.archive_folders
        set visibility_state = 'PUBLISHED', updated_at = pg_catalog.now()
        where id = v_folder_id and owner_id = v_submission.submitted_by;
    end if;
  end if;

  update public.archive_submissions
    set status = p_decision,
        reviewed_by = p_reviewer_id,
        reviewed_at = pg_catalog.now(),
        moderator_note = pg_catalog.left(pg_catalog.coalesce(p_moderator_note, ''), 2000),
        updated_at = pg_catalog.now()
    where id = p_submission_id;
end;
$$;

revoke all on function public.admin_review_archive_submission(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_review_archive_submission(uuid, uuid, text, text) to service_role;

commit;
