"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

const PROMPTS: Record<string, string> = {
  CONSIDER_A_CHOICE: "What decision deserves patience rather than urgency?",
  REMEMBER_AIM: "What matters most in the long view?",
  RELEASE_NOISE: "What can be set aside without losing what is important?",
  DEFINE_BOUNDARY: "Which boundary would make your next step clearer?",
  PRESERVE_LESSON: "What lesson from recent events should be preserved?",
};

function read(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveOracleReflectionAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");

  const promptCode = read(formData, "promptCode");
  const reflection = read(formData, "reflection");
  const tags = [...new Set(read(formData, "tags").split(",").map((tag) => tag.trim().toLowerCase()).filter((tag) => /^[\\p{L}\\p{N} _-]{1,32}$/u.test(tag)))].slice(0, 12);
  const moodCode = read(formData, "moodCode");
  const intention = read(formData, "intention");
  const scheduledForInput = read(formData, "scheduledFor");
  const scheduledForDate = scheduledForInput ? new Date(scheduledForInput + ":00Z") : null;
  const allowedMoods = ["CALM", "HOPEFUL", "FOCUSED", "UNCERTAIN", "GRATEFUL", "LOW"];
  const prompt = promptCode ? PROMPTS[promptCode] : "Open reflection";
  const selectedIds = [...new Set(formData.getAll("galleryMediaId")
    .filter((value): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value)))].slice(0, 8);

  if ((promptCode && !prompt) || reflection.length < 1 || reflection.length > 8000 || (moodCode && !allowedMoods.includes(moodCode)) || intention.length > 300 || (scheduledForInput && (!scheduledForDate || Number.isNaN(scheduledForDate.getTime())))) {
    redirect("/oracle?error=invalid-reflection");
  }

  const repositoryPaths = [...new Set(formData.getAll("galleryRepositoryPath")
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim()))].slice(0, 8);
  const validRepositoryImage = /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/(?:[1-9]|[1-9][0-9]{1,3}|1[0-3][0-9]{2}|1400)\.jpg$/;
  if (repositoryPaths.some((path) => !validRepositoryImage.test(path) && !OTM_VIDEO_PATHS.includes(path as (typeof OTM_VIDEO_PATHS)[number]))) {
    redirect("/oracle?error=invalid-reflection");
  }

  const repositoryGalleryMedia: Array<{ item_id?: string; asset_id?: string; title: string; media_type: string; repository_path?: string }> = repositoryPaths.map((path) => ({
    repository_path: path,
    title: path.split("/").pop()?.replace(/\.[^.]+$/, "") ?? "Gallery media",
    media_type: path.toLowerCase().endsWith(".mp4") ? "VIDEO" : "IMAGE",
  }));
  let databaseGalleryMedia: Array<{ item_id: string; asset_id: string; title: string; media_type: string }> = [];
  if (selectedIds.length) {
    const { data: items } = await supabase.from("gallery_items")
      .select("id, media_asset_id, title, visibility_state")
      .in("id", selectedIds).eq("visibility_state", "PUBLIC");
    const assetIds = [...new Set((items ?? []).map((item) => item.media_asset_id))];
    const { data: assets } = assetIds.length
      ? await supabase.from("media_assets")
          .select("id, media_type, visibility_state, processing_state")
          .in("id", assetIds).eq("visibility_state", "PUBLIC").eq("processing_state", "READY")
      : { data: [] };
    const readyAssets = new Map((assets ?? []).map((asset) => [asset.id, asset]));
    databaseGalleryMedia = (items ?? []).flatMap((item) => {
      const asset = readyAssets.get(item.media_asset_id);
      return asset ? [{
        item_id: item.id,
        asset_id: item.media_asset_id,
        title: item.title,
        media_type: asset.media_type,
      }] : [];
    });
  }
  const galleryMedia = [...repositoryGalleryMedia, ...databaseGalleryMedia];
  const { error } = await supabase.from("oracle_entries").insert({
    owner_id: memberId,
    entry_type: "NOTE",
    title: read(formData, "title") || "Reflection",
    content: { prompt_code: promptCode || null, prompt, reflection, gallery_media: galleryMedia },
    tags,
    mood_code: moodCode || null,
    intention: intention || null,
    scheduled_for: scheduledForDate?.toISOString() ?? null,
  });

  if (error) redirect("/oracle?error=oracle-save-failed");
  redirect("/oracle?message=reflection-saved");
}


export async function updateOracleReflectionAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");

  const entryId = read(formData, "entryId");
  const reflection = read(formData, "reflection");
  const intention = read(formData, "intention");
  const title = read(formData, "title");
  const scheduledForInput = read(formData, "scheduledFor");
  const scheduledForDate = scheduledForInput ? new Date(scheduledForInput + ":00Z") : null;
  const tags = [...new Set(read(formData, "tags").split(",").map((tag) => tag.trim().toLowerCase()).filter((tag) => /^[\\p{L}\\p{N} _-]{1,32}$/u.test(tag)))].slice(0, 12);
  const moodCode = read(formData, "moodCode");
  const allowedMoods = ["CALM", "HOPEFUL", "FOCUSED", "UNCERTAIN", "GRATEFUL", "LOW"];
  if (!/^[0-9a-f-]{36}$/i.test(entryId) || reflection.length > 8000 || title.length > 180 ||
      intention.length > 300 || (moodCode && !allowedMoods.includes(moodCode)) ||
      (scheduledForInput && (!scheduledForDate || Number.isNaN(scheduledForDate.getTime())))) {
    redirect("/oracle?error=invalid-reflection");
  }

  const { data: current, error: currentError } = await supabase.from("oracle_entries")
    .select("id,title,content,tags,mood_code,intention,scheduled_for")
    .eq("id", entryId).eq("owner_id", memberId).maybeSingle();
  if (currentError || !current) redirect("/oracle?error=oracle-save-failed");

  const { error: revisionError } = await supabase.from("oracle_entry_revisions").insert({
    entry_id: entryId, owner_id: memberId, title: current.title, content: { _oracle_snapshot: true, entry_content: current.content, tags: current.tags ?? [], mood_code: current.mood_code, intention: current.intention, scheduled_for: current.scheduled_for },
  });
  if (revisionError) redirect("/oracle?error=oracle-save-failed");

  const existingContent = current.content && typeof current.content === "object" && !Array.isArray(current.content)
    ? current.content as Record<string, unknown> : {};
  const { error: updateError } = await supabase.from("oracle_entries").update({
    title: title || current.title,
    content: { ...existingContent, reflection },
    tags,
    mood_code: moodCode || null,
    intention: intention || null,
    scheduled_for: scheduledForDate?.toISOString() ?? null,
    updated_at: new Date().toISOString(),
  }).eq("id", entryId).eq("owner_id", memberId);
  if (updateError) redirect("/oracle?error=oracle-save-failed");
  revalidatePath("/oracle");
  redirect("/oracle?message=reflection-updated");
}

export async function restoreOracleRevisionAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");

  const revisionId = read(formData, "revisionId");
  const entryId = read(formData, "entryId");
  if (!/^[0-9a-f-]{36}$/i.test(revisionId) || !/^[0-9a-f-]{36}$/i.test(entryId)) {
    redirect("/oracle?error=oracle-save-failed");
  }
  const [{ data: revision }, { data: current }] = await Promise.all([
    supabase.from("oracle_entry_revisions").select("id,entry_id,title,content")
      .eq("id", revisionId).eq("entry_id", entryId).eq("owner_id", memberId).maybeSingle(),
    supabase.from("oracle_entries").select("id,title,content,tags,mood_code,intention,scheduled_for")
      .eq("id", entryId).eq("owner_id", memberId).maybeSingle(),
  ]);
  if (!revision || !current) redirect("/oracle?error=oracle-save-failed");

  const { error: snapshotError } = await supabase.from("oracle_entry_revisions").insert({
    entry_id: entryId, owner_id: memberId, title: current.title, content: { _oracle_snapshot: true, entry_content: current.content, tags: current.tags ?? [], mood_code: current.mood_code, intention: current.intention, scheduled_for: current.scheduled_for },
  });
  if (snapshotError) redirect("/oracle?error=oracle-save-failed");
  const saved = revision.content && typeof revision.content === "object" && !Array.isArray(revision.content)
    ? revision.content as Record<string, unknown> : {};
  const isSnapshot = saved._oracle_snapshot === true;
  const { error: restoreError } = await supabase.from("oracle_entries").update({
    title: revision.title,
    content: isSnapshot ? saved.entry_content : revision.content,
    ...(isSnapshot ? { tags: saved.tags, mood_code: saved.mood_code, intention: saved.intention, scheduled_for: saved.scheduled_for } : {}),
    updated_at: new Date().toISOString(),
  }).eq("id", entryId).eq("owner_id", memberId);
  if (restoreError) redirect("/oracle?error=oracle-save-failed");
  revalidatePath("/oracle");
  redirect("/oracle?message=revision-restored");
}

 
export async function toggleOracleFavoriteAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");
  const entryId = read(formData, "entryId");
  if (!/^[0-9a-f-]{36}$/i.test(entryId)) redirect("/oracle?error=oracle-save-failed");
  const { data: entry } = await supabase.from("oracle_entries").select("is_favorite")
    .eq("id", entryId).eq("owner_id", memberId).maybeSingle();
  if (!entry) redirect("/oracle?error=oracle-save-failed");
  const { error } = await supabase.from("oracle_entries").update({ is_favorite: !entry.is_favorite, updated_at: new Date().toISOString() })
    .eq("id", entryId).eq("owner_id", memberId);
  if (error) redirect("/oracle?error=oracle-save-failed");
  revalidatePath("/oracle");
  redirect("/oracle");
}

export async function deleteOracleEntryAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");
  const entryId = read(formData, "entryId");
  if (!/^[0-9a-f-]{36}$/i.test(entryId)) redirect("/oracle?error=oracle-save-failed");
  const { error } = await supabase.from("oracle_entries").delete().eq("id", entryId).eq("owner_id", memberId);
  if (error) redirect("/oracle?error=oracle-save-failed");
  revalidatePath("/oracle");
  redirect("/oracle?message=entry-deleted");
}
