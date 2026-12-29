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
function uuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }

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
