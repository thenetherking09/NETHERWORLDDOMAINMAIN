"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";
import {
  generateId,
  createStory,
  loadStoryFull,
  saveStoryFull,
  deleteStory,
  listStories,
  type StoryData,
  type ChapterData,
  type ChapterRevision,
} from "@/lib/oracle/file-storage";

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
  const { ownerId } = await owner();
  const title = field(form, "title");
  const synopsis = field(form, "synopsis");
  const genre = field(form, "genre");
  if (!title || title.length > 180 || synopsis.length > 1200 || genre.length > 80) redirect("/oracle?error=story-invalid");

  await createStory(ownerId, title, synopsis, genre);

  revalidatePath("/oracle");
  redirect("/oracle?message=story-created");
}

export async function addOracleChapterAction(form: FormData) {
  const { ownerId } = await owner();
  const storyId = field(form, "storyId");
  const title = field(form, "title");
  const body = field(form, "body");
  if (!/^[0-9a-f-]{36}$/i.test(storyId) || !title || title.length > 180 || body.length > 50000) redirect("/oracle?error=story-invalid");

  const story = await loadStoryFull(ownerId, storyId);
  if (!story) redirect("/oracle?error=story-save-failed");

  const lastOrder = story.chapters.length > 0
    ? Math.max(...story.chapters.map(c => c.chapter_order))
    : 0;

  const newChapter: ChapterData = {
    id: generateId(),
    title,
    body,
    chapter_order: lastOrder + 1,
    updated_at: new Date().toISOString(),
  };

  story.chapters.push(newChapter);
  story.meta.status = "IN_PROGRESS";
  story.meta.updated_at = new Date().toISOString();

  await saveStoryFull(ownerId, storyId, story);

  revalidatePath("/oracle");
  redirect("/oracle?message=chapter-created");
}

export async function updateOracleChapterAction(form: FormData) {
  const { ownerId } = await owner();
  const chapterId = field(form, "chapterId");
  const title = field(form, "title");
  const body = field(form, "body");
  if (!/^[0-9a-f-]{36}$/i.test(chapterId) || !title || title.length > 180 || body.length > 50000) redirect("/oracle?error=story-invalid");

  // Find the story containing this chapter
  const stories = await listStories(ownerId);
  let targetStory: StoryData | null = null;
  let targetStoryId: string | null = null;

  for (const meta of stories) {
    const story = await loadStoryFull(ownerId, meta.id);
    if (story && story.chapters.some(c => c.id === chapterId)) {
      targetStory = story;
      targetStoryId = meta.id;
      break;
    }
  }

  if (!targetStory || !targetStoryId) redirect("/oracle?error=story-save-failed");

  const chapter = targetStory.chapters.find(c => c.id === chapterId);
  if (!chapter) redirect("/oracle?error=story-save-failed");

  // Save revision
  const revision: ChapterRevision = {
    id: generateId(),
    chapter_id: chapterId,
    title: chapter.title,
    body: chapter.body,
    saved_at: new Date().toISOString(),
  };
  targetStory.chapter_revisions.unshift(revision);

  // Update chapter
  chapter.title = title;
  chapter.body = body;
  chapter.updated_at = new Date().toISOString();

  targetStory.meta.updated_at = new Date().toISOString();

  await saveStoryFull(ownerId, targetStoryId, targetStory);

  revalidatePath("/oracle");
  redirect("/oracle?message=chapter-updated");
}

export async function deleteOracleStoryAction(form: FormData) {
  const { ownerId } = await owner();
  const storyId = field(form, "storyId");
  if (!/^[0-9a-f-]{36}$/i.test(storyId)) redirect("/oracle?error=story-save-failed");

  const story = await loadStoryFull(ownerId, storyId);
  if (!story) redirect("/oracle?error=story-save-failed");

  await deleteStory(ownerId, storyId);

  revalidatePath("/oracle");
  redirect("/oracle?message=story-deleted");
}

export async function restoreOracleStoryRevisionAction(form: FormData) {
  const { ownerId } = await owner();
  const revisionId = field(form, "revisionId");
  const chapterId = field(form, "chapterId");
  if (!/^[0-9a-f-]{36}$/i.test(revisionId) || !/^[0-9a-f-]{36}$/i.test(chapterId)) redirect("/oracle?error=story-save-failed");

  // Find the story containing this chapter
  const stories = await listStories(ownerId);
  let targetStory: StoryData | null = null;
  let targetStoryId: string | null = null;

  for (const meta of stories) {
    const story = await loadStoryFull(ownerId, meta.id);
    if (story && story.chapters.some(c => c.id === chapterId)) {
      targetStory = story;
      targetStoryId = meta.id;
      break;
    }
  }

  if (!targetStory || !targetStoryId) redirect("/oracle?error=story-save-failed");

  const revision = targetStory.chapter_revisions.find(r => r.id === revisionId);
  if (!revision) redirect("/oracle?error=story-save-failed");

  const chapter = targetStory.chapters.find(c => c.id === chapterId);
  if (!chapter) redirect("/oracle?error=story-save-failed");

  // Save current state as a new revision
  const snapshot: ChapterRevision = {
    id: generateId(),
    chapter_id: chapterId,
    title: chapter.title,
    body: chapter.body,
    saved_at: new Date().toISOString(),
  };
  targetStory.chapter_revisions.unshift(snapshot);

  // Restore from revision
  chapter.title = revision.title;
  chapter.body = revision.body;
  chapter.updated_at = new Date().toISOString();

  targetStory.meta.updated_at = new Date().toISOString();

  await saveStoryFull(ownerId, targetStoryId, targetStory);

  revalidatePath("/oracle");
  redirect("/oracle?message=story-revision-restored");
}

export async function createOracleStoryElementAction(form: FormData) {
  const { ownerId } = await owner();
  const storyId = field(form, "storyId");
  const elementType = field(form, "elementType");
  const name = field(form, "name");
  const description = field(form, "description");
  if (!/^[0-9a-f-]{36}$/i.test(storyId) || !["CHARACTER", "PLACE"].includes(elementType) || !name || name.length > 120 || description.length > 4000) redirect("/oracle?error=story-invalid");

  const story = await loadStoryFull(ownerId, storyId);
  if (!story) redirect("/oracle?error=story-save-failed");

  story.elements.push({
    id: generateId(),
    element_type: elementType as "CHARACTER" | "PLACE",
    name,
    description,
  });

  story.meta.updated_at = new Date().toISOString();
  await saveStoryFull(ownerId, storyId, story);

  revalidatePath("/oracle");
  redirect("/oracle?message=story-element-created");
}

export async function deleteOracleStoryElementAction(form: FormData) {
  const { ownerId } = await owner();
  const elementId = field(form, "elementId");
  if (!/^[0-9a-f-]{36}$/i.test(elementId)) redirect("/oracle?error=story-save-failed");

  // Find the story containing this element
  const stories = await listStories(ownerId);
  for (const meta of stories) {
    const story = await loadStoryFull(ownerId, meta.id);
    if (!story) continue;

    const elementIndex = story.elements.findIndex(e => e.id === elementId);
    if (elementIndex >= 0) {
      story.elements.splice(elementIndex, 1);
      story.meta.updated_at = new Date().toISOString();
      await saveStoryFull(ownerId, meta.id, story);
      break;
    }
  }

  revalidatePath("/oracle");
  redirect("/oracle?message=story-element-deleted");
}

export async function saveStoryLoreAction(form: FormData) {
  const { ownerId } = await owner();
  const storyId = field(form, "storyId");
  const title = field(form, "title");
  const content = field(form, "content");
  const canonState = field(form, "canonState") || "PROPOSED";
  const sourceNote = field(form, "sourceNote");
  if (!/^[0-9a-f-]{36}$/i.test(storyId) || !title || title.length > 180 || !content || content.length > 20000 || sourceNote.length > 2000 || !["CONFIRMED", "PROPOSED", "RETIRED"].includes(canonState)) redirect("/oracle?error=story-invalid");

  const story = await loadStoryFull(ownerId, storyId);
  if (!story) redirect("/oracle?error=story-save-failed");

  story.lore.push({
    id: generateId(),
    title,
    content,
    canon_state: canonState,
    source_note: sourceNote,
  });

  story.meta.updated_at = new Date().toISOString();
  await saveStoryFull(ownerId, storyId, story);

  revalidatePath("/oracle");
  redirect("/oracle?message=lore-saved");
}

export async function saveStoryTimelineAction(form: FormData) {
  const { ownerId } = await owner();
  const storyId = field(form, "storyId");
  const title = field(form, "title");
  const description = field(form, "description");
  const occurredAt = field(form, "occurredAt");
  const canonState = field(form, "canonState") || "PROPOSED";
  if (!/^[0-9a-f-]{36}$/i.test(storyId) || !title || title.length > 180 || description.length > 6000 || (occurredAt && Number.isNaN(new Date(occurredAt).getTime())) || !["CONFIRMED", "PROPOSED", "RETIRED"].includes(canonState)) redirect("/oracle?error=story-invalid");

  const story = await loadStoryFull(ownerId, storyId);
  if (!story) redirect("/oracle?error=story-save-failed");

  const sortOrder = story.timeline.length > 0
    ? Math.max(...story.timeline.map(t => t.sort_order)) + 1
    : 1;

  story.timeline.push({
    id: generateId(),
    title,
    description,
    occurred_at: occurredAt ? new Date(occurredAt).toISOString() : null,
    canon_state: canonState,
    sort_order: sortOrder,
  });

  story.meta.updated_at = new Date().toISOString();
  await saveStoryFull(ownerId, storyId, story);

  revalidatePath("/oracle");
  redirect("/oracle?message=timeline-saved");
}

export async function createOracleRelationshipAction(form: FormData) {
  const { ownerId } = await owner();
  const storyId = field(form, "storyId");
  const sourceElementId = field(form, "sourceElementId");
  const targetElementId = field(form, "targetElementId");
  const relationshipType = field(form, "relationshipType");
  const description = field(form, "description");
  const validId = (value: string) => /^[0-9a-f-]{36}$/i.test(value);
  if (!validId(storyId) || !validId(sourceElementId) || !validId(targetElementId) || sourceElementId === targetElementId || !relationshipType || relationshipType.length > 100 || description.length > 2000) redirect("/oracle?error=story-invalid");

  const story = await loadStoryFull(ownerId, storyId);
  if (!story) redirect("/oracle?error=story-save-failed");

  // Verify both elements exist
  const sourceExists = story.elements.some(e => e.id === sourceElementId);
  const targetExists = story.elements.some(e => e.id === targetElementId);
  if (!sourceExists || !targetExists) redirect("/oracle?error=story-invalid");

  story.relationships.push({
    id: generateId(),
    source_element_id: sourceElementId,
    target_element_id: targetElementId,
    relationship_type: relationshipType,
    description,
  });

  story.meta.updated_at = new Date().toISOString();
  await saveStoryFull(ownerId, storyId, story);

  revalidatePath("/oracle");
  redirect("/oracle?message=relationship-saved");
}

export async function submitStoryToLibraryAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const storyId = field(form, "storyId");
  if (!/^[0-9a-f-]{36}$/i.test(storyId)) {
    redirect("/oracle?error=story-invalid");
  }

  const story = await loadStoryFull(ownerId, storyId);
  if (!story) redirect("/oracle?error=story-save-failed");

  // Story library submissions still go through Supabase (public showcase)
  const { error } = await supabase.from("story_library_submissions").insert({
    story_id: storyId,
    submitted_by: ownerId,
    status: "PENDING",
  });
  if (error) redirect("/oracle?error=story-library-submission-exists");

  // Update local story metadata
  story.submission = {
    id: generateId(),
    story_id: storyId,
    status: "PENDING",
    created_at: new Date().toISOString(),
    moderator_note: "",
  };
  await saveStoryFull(ownerId, storyId, story);

  revalidatePath("/oracle");
  revalidatePath("/admin/story-library");
  redirect("/oracle?message=story-submitted-for-review");
}

export async function withdrawStoryLibrarySubmissionAction(form: FormData) {
  const { supabase, ownerId } = await owner();
  const submissionId = field(form, "submissionId");
  if (!/^[0-9a-f-]{36}$/i.test(submissionId)) {
    redirect("/oracle?error=story-invalid");
  }

  const { data, error } = await supabase.from("story_library_submissions")
    .update({ status: "WITHDRAWN", updated_at: new Date().toISOString() })
    .eq("id", submissionId).eq("submitted_by", ownerId).eq("status", "PENDING")
    .select("id, story_id").maybeSingle();
  if (error || !data) redirect("/oracle?error=story-library-withdraw-failed");

  // Update local story submission status
  const stories = await listStories(ownerId);
  for (const meta of stories) {
    if (meta.id === data.story_id) {
      const story = await loadStoryFull(ownerId, meta.id);
      if (story && story.submission) {
        story.submission.status = "WITHDRAWN";
        await saveStoryFull(ownerId, meta.id, story);
      }
      break;
    }
  }

  revalidatePath("/oracle");
  revalidatePath("/admin/story-library");
  redirect("/oracle?message=story-submission-withdrawn");
}

export async function addOracleVisualReferenceAction(form: FormData) {
  const { ownerId } = await owner();
  const storyId = field(form, "storyId");
  const galleryItemId = field(form, "galleryItemId");
  const repositoryPath = field(form, "repositoryPath");
  const suppliedTitle = field(form, "title").slice(0, 180);
  if (!/^[0-9a-f-]{36}$/i.test(storyId)) {
    redirect("/oracle?error=visual-reference-invalid");
  }

  const story = await loadStoryFull(ownerId, storyId);
  if (!story) redirect("/oracle?error=visual-reference-invalid");

  if (repositoryPath) {
    const imageMatch = repositoryPath.match(/^gallery\/Images\/Otm (1-1000|1001-2000)\/(\d{1,4})\.jpg$/i);
    const imageNumber = imageMatch ? Number(imageMatch[2]) : 0;
    const validImage = Boolean(imageMatch) && (imageMatch?.[1] === "1-1000" ? imageNumber >= 1 && imageNumber <= 1000 : imageNumber >= 1001 && imageNumber <= 1400);
    const validVideo = OTM_VIDEO_PATHS.some((path) => path === repositoryPath);
    if (!validImage && !validVideo) redirect("/oracle?error=visual-reference-invalid");

    // Check for duplicate
    const exists = story.visual_references.some(v => v.repository_path === repositoryPath);
    if (exists) {
      revalidatePath("/oracle");
      redirect("/oracle?message=visual-reference-added");
    }

    story.visual_references.push({
      id: generateId(),
      title: suppliedTitle || repositoryPath.split("/").pop() || "Gallery reference",
      media_type: validVideo ? "VIDEO" : "IMAGE",
      source_type: "REPOSITORY",
      repository_path: repositoryPath,
      gallery_item_id: null,
    });
  } else if (galleryItemId && /^[0-9a-f-]{36}$/i.test(galleryItemId)) {
    // For gallery items, we still need Supabase to validate
    const { supabase } = await owner();
    const { data: item } = await supabase.from("gallery_items")
      .select("id,title,media_asset_id,visibility_state")
      .eq("id", galleryItemId).eq("visibility_state", "PUBLIC").maybeSingle();
    if (!item) redirect("/oracle?error=visual-reference-invalid");

    const { data: asset } = await supabase.from("media_assets")
      .select("media_type,visibility_state,processing_state")
      .eq("id", item.media_asset_id).eq("visibility_state", "PUBLIC").eq("processing_state", "READY").maybeSingle();
    if (!asset) redirect("/oracle?error=visual-reference-invalid");

    // Check for duplicate
    const exists = story.visual_references.some(v => v.gallery_item_id === galleryItemId);
    if (exists) {
      revalidatePath("/oracle");
      redirect("/oracle?message=visual-reference-added");
    }

    story.visual_references.push({
      id: generateId(),
      title: suppliedTitle || item.title || "Gallery reference",
      media_type: asset.media_type === "VIDEO" ? "VIDEO" : "IMAGE",
      source_type: "GALLERY",
      repository_path: null,
      gallery_item_id: galleryItemId,
    });
  } else {
    redirect("/oracle?error=visual-reference-invalid");
  }

  story.meta.updated_at = new Date().toISOString();
  await saveStoryFull(ownerId, storyId, story);

  revalidatePath("/oracle");
  redirect("/oracle?message=visual-reference-added");
}

export async function deleteOracleVisualReferenceAction(form: FormData) {
  const { ownerId } = await owner();
  const referenceId = field(form, "referenceId");
  if (!/^[0-9a-f-]{36}$/i.test(referenceId)) {
    redirect("/oracle?error=visual-reference-invalid");
  }

  // Find the story containing this visual reference
  const stories = await listStories(ownerId);
  for (const meta of stories) {
    const story = await loadStoryFull(ownerId, meta.id);
    if (!story) continue;

    const refIndex = story.visual_references.findIndex(v => v.id === referenceId);
    if (refIndex >= 0) {
      story.visual_references.splice(refIndex, 1);
      story.meta.updated_at = new Date().toISOString();
      await saveStoryFull(ownerId, meta.id, story);
      break;
    }
  }

  revalidatePath("/oracle");
  redirect("/oracle?message=visual-reference-removed");
}
