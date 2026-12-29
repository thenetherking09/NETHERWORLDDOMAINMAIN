-- Phase 2: allow member-owned archive uploads and approved shared media reads.
begin;
drop policy if exists archive_media_owner_or_public_read on storage.objects;
create policy archive_media_owner_or_public_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'contact-media'
    and exists (
      select 1 from public.media_assets ma
      where ma.storage_bucket = objects.bucket_id
        and ma.storage_path = objects.name
        and (ma.owner_id = (select auth.uid())
          or (ma.visibility_state = 'PUBLIC' and ma.processing_state = 'READY'))
    )
    and (select private.is_active_member())
  );
commit;
