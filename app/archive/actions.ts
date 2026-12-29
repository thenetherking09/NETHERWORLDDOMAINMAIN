"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}
async function member() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const ownerId = data?.claims?.sub;
  if (!ownerId) redirect("/signet");
  return { supabase, ownerId };
}
function uuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value); }

export async function saveStoryLoreAction(form: FormData) {
  const { supabase, ownerId } = await member();
  const storyId = field(form, "storyId");
  const title = field(form, "title");
  const content = field(form, "content");
  const canonState = field(form, "canonState") || "PROPOSED";
  const sourceNote = field(form, "sourceNote");
  if (!uuid(storyId) || !title || title.length > 180 || !content || content.length > 20000 || sourceNote.length > 2000 || !["CONFIRMED","PROPOSED","RETIRED"].includes(canonState)) redirect("/oracle?error=story-invalid");
  const { data: story } = await supabase.from("oracle_stories").select("id").eq("id", storyId).eq("owner_id", ownerId).maybeSingle();
  if (!story) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("oracle_story_lore").insert({ story_id: storyId, owner_id: ownerId, title, content, canon_state: canonState, source_note: sourceNote });
  if (error) redirect("/oracle?error=story-save-failed");
  revalidatePath("/oracle"); redirect("/oracle?message=lore-saved");
}

export async function saveStoryTimelineAction(form: FormData) {
  const { supabase, ownerId } = await member();
  const storyId = field(form, "storyId");
  const title = field(form, "title");
  const description = field(form, "description");
  const occurredAt = field(form, "occurredAt");
  const canonState = field(form, "canonState") || "PROPOSED";
  if (!uuid(storyId) || !title || title.length > 180 || description.length > 6000 || (occurredAt && Number.isNaN(new Date(occurredAt).getTime())) || !["CONFIRMED","PROPOSED","RETIRED"].includes(canonState)) redirect("/oracle?error=story-invalid");
  const { data: story } = await supabase.from("oracle_stories").select("id").eq("id", storyId).eq("owner_id", ownerId).maybeSingle();
  if (!story) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("oracle_story_timeline_events").insert({ story_id: storyId, owner_id: ownerId, title, description, occurred_at: occurredAt ? new Date(occurredAt).toISOString() : null, canon_state: canonState });
  if (error) redirect("/oracle?error=story-save-failed");
  revalidatePath("/oracle"); redirect("/oracle?message=timeline-saved");
}

export async function createArchiveFolderAction(form: FormData) {
  const { supabase, ownerId } = await member();
  const title = field(form, "title");
  const description = field(form, "description");
  const folderKind = field(form, "folderKind") || "GENERAL";
  if (!title || title.length > 120 || description.length > 1000 || !["GENERAL","STORY","CHARACTER","CHAPTER","LOCATION","COMMUNITY"].includes(folderKind)) redirect("/archive?error=invalid-folder");
  const { error } = await supabase.from("archive_folders").insert({ owner_id: ownerId, title, description, folder_kind: folderKind });
  if (error) redirect("/archive?error=archive-save-failed");
  revalidatePath("/archive"); redirect("/archive?message=folder-created");
}

export async function submitArchiveAssetAction(form: FormData) {
  const { supabase, ownerId } = await member();
  const assetId = field(form, "assetId");
  const folderId = field(form, "folderId");
  const note = field(form, "note");
  if (!uuid(assetId) || !uuid(folderId) || note.length > 2000) redirect("/archive?error=invalid-submission");
  const { data: asset } = await supabase.from("media_assets").select("id,processing_state").eq("id", assetId).eq("owner_id", ownerId).maybeSingle();
  if (!asset || asset.processing_state !== "READY") redirect("/archive?error=asset-not-ready");
  const { data: folder } = await supabase.from("archive_folders").select("id").eq("id", folderId).eq("owner_id", ownerId).maybeSingle();
  if (!folder) redirect("/archive?error=invalid-submission");
  const { data: link, error: linkError } = await supabase.from("archive_asset_links")
    .insert({ media_asset_id: assetId, folder_id: folderId, owner_id: ownerId, caption: note })
    .select("id").single();
  if (linkError || !link) redirect("/archive?error=archive-save-failed");
  const { error } = await supabase.from("archive_submissions").insert({ media_asset_id: assetId, submitted_by: ownerId, submitter_note: note });
  if (error) {
    await supabase.from("archive_asset_links").delete().eq("id", link.id).eq("owner_id", ownerId);
    redirect("/archive?error=archive-save-failed");
  }
  revalidatePath("/archive"); revalidatePath("/admin/archive"); redirect("/archive?message=submitted");
}
