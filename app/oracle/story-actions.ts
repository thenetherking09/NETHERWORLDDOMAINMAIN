"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}
async function owner() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const ownerId = data?.claims?.sub;
  if (!ownerId) redirect("/signet");
  return { supabase, ownerId };
}

export async function createOracleStoryAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const title = field(form, "title");
  const synopsis = field(form, "synopsis");
  const genre = field(form, "genre");
  if (!title || title.length > 180 || synopsis.length > 1200 || genre.length > 80) redirect("/oracle?error=story-invalid");
  const { data, error } = await supabase.from("oracle_stories").insert({ owner_id: ownerId, title, synopsis, genre }).select("id").single();
  if (error || !data) redirect("/oracle?error=story-save-failed");
  const { error: chapterError } = await supabase.from("oracle_story_chapters").insert({ story_id: data.id, owner_id: ownerId, title: "Chapter One", body: "", chapter_order: 1 });
  if (chapterError) redirect("/oracle?error=story-save-failed");
  revalidatePath("/oracle");
  redirect("/oracle?message=story-created");
}

export async function addOracleChapterAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const storyId = field(form, "storyId");
  const title = field(form, "title");
  const body = field(form, "body");
  if (!/^[0-9a-f-]{36}$/i.test(storyId) || !title || title.length > 180 || body.length > 50000) redirect("/oracle?error=story-invalid");
  const { data: story } = await supabase.from("oracle_stories").select("id").eq("id", storyId).eq("owner_id", ownerId).maybeSingle();
  if (!story) redirect("/oracle?error=story-save-failed");
  const { data: last } = await supabase.from("oracle_story_chapters").select("chapter_order").eq("story_id", storyId).order("chapter_order", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("oracle_story_chapters").insert({ story_id: storyId, owner_id: ownerId, title, body, chapter_order: (last?.chapter_order ?? 0) + 1 });
  if (error) redirect("/oracle?error=story-save-failed");
  await supabase.from("oracle_stories").update({ updated_at: new Date().toISOString(), status: "IN_PROGRESS" }).eq("id", storyId).eq("owner_id", ownerId);
  revalidatePath("/oracle");
  redirect("/oracle?message=chapter-created");
}

export async function updateOracleChapterAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const chapterId = field(form, "chapterId");
  const title = field(form, "title");
  const body = field(form, "body");
  if (!/^[0-9a-f-]{36}$/i.test(chapterId) || !title || title.length > 180 || body.length > 50000) redirect("/oracle?error=story-invalid");
  const { data: current } = await supabase.from("oracle_story_chapters").select("id,story_id,title,body").eq("id", chapterId).eq("owner_id", ownerId).maybeSingle();
  if (!current) redirect("/oracle?error=story-save-failed");
  const { error: revisionError } = await supabase.from("oracle_story_revisions").insert({ chapter_id: chapterId, story_id: current.story_id, owner_id: ownerId, title: current.title, body: current.body });
  if (revisionError) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("oracle_story_chapters").update({ title, body, updated_at: new Date().toISOString() }).eq("id", chapterId).eq("owner_id", ownerId);
  if (error) redirect("/oracle?error=story-save-failed");
  await supabase.from("oracle_stories").update({ updated_at: new Date().toISOString() }).eq("id", current.story_id).eq("owner_id", ownerId);
  revalidatePath("/oracle");
  redirect("/oracle?message=chapter-updated");
}

export async function deleteOracleStoryAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const storyId = field(form, "storyId");
  if (!/^[0-9a-f-]{36}$/i.test(storyId)) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("oracle_stories").delete().eq("id", storyId).eq("owner_id", ownerId);
  if (error) redirect("/oracle?error=story-save-failed");
  revalidatePath("/oracle");
  redirect("/oracle?message=story-deleted");
}

export async function restoreOracleStoryRevisionAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const revisionId = field(form, "revisionId");
  const chapterId = field(form, "chapterId");
  if (!/^[0-9a-f-]{36}$/i.test(revisionId) || !/^[0-9a-f-]{36}$/i.test(chapterId)) redirect("/oracle?error=story-save-failed");
  const { data: revision } = await supabase.from("oracle_story_revisions").select("id,story_id,title,body")
    .eq("id", revisionId).eq("chapter_id", chapterId).eq("owner_id", ownerId).maybeSingle();
  const { data: current } = await supabase.from("oracle_story_chapters").select("id,story_id,title,body")
    .eq("id", chapterId).eq("owner_id", ownerId).maybeSingle();
  if (!revision || !current) redirect("/oracle?error=story-save-failed");
  const { error: snapshotError } = await supabase.from("oracle_story_revisions").insert({
    chapter_id: chapterId, story_id: current.story_id, owner_id: ownerId, title: current.title, body: current.body,
  });
  if (snapshotError) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("oracle_story_chapters").update({
    title: revision.title, body: revision.body, updated_at: new Date().toISOString(),
  }).eq("id", chapterId).eq("owner_id", ownerId);
  if (error) redirect("/oracle?error=story-save-failed");
  await supabase.from("oracle_stories").update({ updated_at: new Date().toISOString() }).eq("id", current.story_id).eq("owner_id", ownerId);
  revalidatePath("/oracle");
  redirect("/oracle?message=story-revision-restored");
}

export async function createOracleStoryElementAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const storyId = field(form, "storyId");
  const elementType = field(form, "elementType");
  const name = field(form, "name");
  const description = field(form, "description");
  if (!/^[0-9a-f-]{36}$/i.test(storyId) || !["CHARACTER", "PLACE"].includes(elementType) || !name || name.length > 120 || description.length > 4000) redirect("/oracle?error=story-invalid");
  const { data: story } = await supabase.from("oracle_stories").select("id").eq("id", storyId).eq("owner_id", ownerId).maybeSingle();
  if (!story) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("oracle_story_elements").insert({ story_id: storyId, owner_id: ownerId, element_type: elementType, name, description });
  if (error) redirect("/oracle?error=story-save-failed");
  revalidatePath("/oracle");
  redirect("/oracle?message=story-element-created");
}

export async function deleteOracleStoryElementAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const elementId = field(form, "elementId");
  if (!/^[0-9a-f-]{36}$/i.test(elementId)) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("oracle_story_elements").delete().eq("id", elementId).eq("owner_id", ownerId);
  if (error) redirect("/oracle?error=story-save-failed");
  revalidatePath("/oracle");
  redirect("/oracle?message=story-element-deleted");
}

export async function saveStoryLoreAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const storyId = field(form, "storyId");
  const title = field(form, "title");
  const content = field(form, "content");
  const canonState = field(form, "canonState") || "PROPOSED";
  const sourceNote = field(form, "sourceNote");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storyId) || !title || title.length > 180 || !content || content.length > 20000 || sourceNote.length > 2000 || !["CONFIRMED", "PROPOSED", "RETIRED"].includes(canonState)) redirect("/oracle?error=story-invalid");
  const { data: story } = await supabase.from("oracle_stories").select("id").eq("id", storyId).eq("owner_id", ownerId).maybeSingle();
  if (!story) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("oracle_story_lore").insert({ story_id: storyId, owner_id: ownerId, title, content, canon_state: canonState, source_note: sourceNote });
  if (error) redirect("/oracle?error=story-save-failed");
  revalidatePath("/oracle"); redirect("/oracle?message=lore-saved");
}

export async function saveStoryTimelineAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const storyId = field(form, "storyId");
  const title = field(form, "title");
  const description = field(form, "description");
  const occurredAt = field(form, "occurredAt");
  const canonState = field(form, "canonState") || "PROPOSED";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storyId) || !title || title.length > 180 || description.length > 6000 || (occurredAt && Number.isNaN(new Date(occurredAt).getTime())) || !["CONFIRMED", "PROPOSED", "RETIRED"].includes(canonState)) redirect("/oracle?error=story-invalid");
  const { data: story } = await supabase.from("oracle_stories").select("id").eq("id", storyId).eq("owner_id", ownerId).maybeSingle();
  if (!story) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("oracle_story_timeline_events").insert({ story_id: storyId, owner_id: ownerId, title, description, occurred_at: occurredAt ? new Date(occurredAt).toISOString() : null, canon_state: canonState });
  if (error) redirect("/oracle?error=story-save-failed");
  revalidatePath("/oracle"); redirect("/oracle?message=timeline-saved");
}

export async function createOracleRelationshipAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const storyId = field(form, "storyId");
  const sourceElementId = field(form, "sourceElementId");
  const targetElementId = field(form, "targetElementId");
  const relationshipType = field(form, "relationshipType");
  const description = field(form, "description");
  const validId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  if (!validId(storyId) || !validId(sourceElementId) || !validId(targetElementId) || sourceElementId === targetElementId || !relationshipType || relationshipType.length > 100 || description.length > 2000) redirect("/oracle?error=story-invalid");
  const { data: story } = await supabase.from("oracle_stories").select("id").eq("id", storyId).eq("owner_id", ownerId).maybeSingle();
  if (!story) redirect("/oracle?error=story-save-failed");
  const { data: elements } = await supabase.from("oracle_story_elements").select("id").eq("story_id", storyId).eq("owner_id", ownerId).in("id", [sourceElementId, targetElementId]);
  if ((elements ?? []).length !== 2) redirect("/oracle?error=story-invalid");
  const { error } = await supabase.from("oracle_story_relationships").insert({
    story_id: storyId, owner_id: ownerId, source_element_id: sourceElementId,
    target_element_id: targetElementId, relationship_type: relationshipType, description,
  });
  if (error) redirect("/oracle?error=story-save-failed");
  revalidatePath("/oracle"); redirect("/oracle?message=relationship-saved");
}


export async function submitStoryToLibraryAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const storyId = field(form, "storyId");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storyId)) {
    redirect("/oracle?error=story-invalid");
  }
  const { data: story } = await supabase.from("oracle_stories")
    .select("id").eq("id", storyId).eq("owner_id", ownerId).maybeSingle();
  if (!story) redirect("/oracle?error=story-save-failed");
  const { error } = await supabase.from("story_library_submissions").insert({
    story_id: storyId,
    submitted_by: ownerId,
    status: "PENDING",
  });
  if (error) redirect("/oracle?error=story-library-submission-exists");
  revalidatePath("/oracle");
  revalidatePath("/admin/story-library");
  redirect("/oracle?message=story-submitted-for-review");
}

export async function withdrawStoryLibrarySubmissionAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const submissionId = field(form, "submissionId");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId)) {
    redirect("/oracle?error=story-invalid");
  }
  const { data, error } = await supabase.from("story_library_submissions")
    .update({ status: "WITHDRAWN", updated_at: new Date().toISOString() })
    .eq("id", submissionId).eq("submitted_by", ownerId).eq("status", "PENDING")
    .select("id").maybeSingle();
  if (error || !data) redirect("/oracle?error=story-library-withdraw-failed");
  revalidatePath("/oracle");
  revalidatePath("/admin/story-library");
  redirect("/oracle?message=story-submission-withdrawn");
}


export async function addOracleVisualReferenceAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const storyId = field(form, "storyId");
  const galleryItemId = field(form, "galleryItemId");
  const repositoryPath = field(form, "repositoryPath");
  const suppliedTitle = field(form, "title").slice(0, 180);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storyId)) {
    redirect("/oracle?error=visual-reference-invalid");
  }
  const { data: story } = await supabase.from("oracle_stories")
    .select("id").eq("id", storyId).eq("owner_id", ownerId).maybeSingle();
  if (!story) redirect("/oracle?error=visual-reference-invalid");

  if (repositoryPath) {
    const imageMatch = repositoryPath.match(/^gallery\/Images\/Otm (1-1000|1001-2000)\/(\d{1,4})\.jpg$/i);
    const imageNumber = imageMatch ? Number(imageMatch[2]) : 0;
    const validImage = Boolean(imageMatch) && (imageMatch?.[1] === "1-1000" ? imageNumber >= 1 && imageNumber <= 1000 : imageNumber >= 1001 && imageNumber <= 1400);
    const validVideo = OTM_VIDEO_PATHS.some((path) => path === repositoryPath);
    if (!validImage && !validVideo) redirect("/oracle?error=visual-reference-invalid");
    const { error } = await supabase.from("oracle_story_visual_references").insert({
      owner_id: ownerId,
      story_id: storyId,
      source_type: "REPOSITORY",
      repository_path: repositoryPath,
      media_type: validVideo ? "VIDEO" : "IMAGE",
      title: suppliedTitle || repositoryPath.split("/").pop() || "Gallery reference",
    });
    if (error && error.code !== "23505") redirect("/oracle?error=visual-reference-save-failed");
  } else if (galleryItemId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(galleryItemId)) {
    const { data: item } = await supabase.from("gallery_items")
      .select("id,title,media_asset_id,visibility_state")
      .eq("id", galleryItemId).eq("visibility_state", "PUBLIC").maybeSingle();
    if (!item) redirect("/oracle?error=visual-reference-invalid");
    const { data: asset } = await supabase.from("media_assets")
      .select("media_type,visibility_state,processing_state")
      .eq("id", item.media_asset_id).eq("visibility_state", "PUBLIC").eq("processing_state", "READY").maybeSingle();
    if (!asset) redirect("/oracle?error=visual-reference-invalid");
    const { error } = await supabase.from("oracle_story_visual_references").insert({
      owner_id: ownerId,
      story_id: storyId,
      source_type: "GALLERY",
      gallery_item_id: galleryItemId,
      media_type: asset.media_type === "VIDEO" ? "VIDEO" : "IMAGE",
      title: suppliedTitle || item.title || "Gallery reference",
    });
    if (error && error.code !== "23505") redirect("/oracle?error=visual-reference-save-failed");
  } else {
    redirect("/oracle?error=visual-reference-invalid");
  }
  revalidatePath("/oracle");
  redirect("/oracle?message=visual-reference-added");
}

export async function deleteOracleVisualReferenceAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const referenceId = field(form, "referenceId");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(referenceId)) {
    redirect("/oracle?error=visual-reference-invalid");
  }
  const { data, error } = await supabase.from("oracle_story_visual_references")
    .delete().eq("id", referenceId).eq("owner_id", ownerId).select("id").maybeSingle();
  if (error || !data) redirect("/oracle?error=visual-reference-delete-failed");
  revalidatePath("/oracle");
  redirect("/oracle?message=visual-reference-removed");
}
