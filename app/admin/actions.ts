"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ADMIN_PERMISSION_CODES, requireAdminPermission } from "@/lib/admin/access";
import { createClient } from "@/lib/supabase/server";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";

function value(formData: FormData, key: string) {
  const entry = formData.get(key);
  return typeof entry === "string" ? entry.trim() : "";
}

export async function saveLandingFeaturedCollectionAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const collectionId = value(formData, "collectionId");
  const collection = GALLERY_COLLECTIONS.find((item) => item.id === collectionId);
  if (!collection) redirect("/admin?error=invalid-featured-collection");
  const { error } = await admin.from("site_content_settings").upsert({
    setting_key: "landing_featured_collection_id",
    setting_value: collection.id,
    updated_by: memberId,
    updated_at: new Date().toISOString(),
  });
  if (error) redirect("/admin?error=save-failed");
  revalidatePath("/admin");
  revalidatePath("/workspace");
  redirect("/admin?saved=landing-featured");
}

export async function saveFeaturedHallOfFameAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const repositoryPath = value(formData, "repositoryPath");
  const itemId = value(formData, "itemId");
  const validRepositoryImage = /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/(?:[1-9]|[1-9][0-9]{1,3}|1[0-3][0-9]{2}|1400)\.jpg$/.test(repositoryPath);
  if (repositoryPath && !validRepositoryImage) redirect("/admin?error=invalid-featured-image");
  if (!repositoryPath && itemId) {
    const { data, error } = await admin.from("gallery_items").select("id,media_asset_id")
      .eq("id", itemId).eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
      .eq("visibility_state", "PUBLIC").maybeSingle();
    if (error || !data) redirect("/admin?error=invalid-featured-image");
    const { data: image, error: imageError } = await admin.from("media_assets").select("id")
      .eq("id", data.media_asset_id).eq("media_type", "IMAGE").eq("processing_state", "READY").maybeSingle();
    if (imageError || !image) redirect("/admin?error=invalid-featured-image");
  }
  const updates = [
    { setting_key: "hall_of_fame_featured_item_id", setting_value: repositoryPath ? null : (itemId || null), updated_by: memberId, updated_at: new Date().toISOString() },
    { setting_key: "hall_of_fame_featured_repository_path", setting_value: repositoryPath || null, updated_by: memberId, updated_at: new Date().toISOString() },
  ];
  const { error } = await admin.from("site_content_settings").upsert(updates, { onConflict: "setting_key" });
  if (error) redirect("/admin?error=save-failed");
  revalidatePath("/admin");
  revalidatePath("/gallery");
  revalidatePath("/gallery/hall-of-fame");
  redirect("/admin?saved=hall-of-fame");
}

export async function saveGalleryHoverVideoAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const selectedPaths = [...new Set(formData.getAll("assetIds")
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean))];
  const allowedPaths = new Set<string>(OTM_VIDEO_PATHS);

  if (selectedPaths.length < 1) redirect("/admin?error=invalid-hover-pool");
  if (selectedPaths.some((path) => !allowedPaths.has(path))) redirect("/admin?error=invalid-hover-video");

  const { error } = await admin.from("site_content_settings").upsert({
    setting_key: "gallery_hover_video_asset_ids",
    setting_value: selectedPaths,
    updated_by: memberId,
    updated_at: new Date().toISOString(),
  });
  if (error) redirect("/admin?error=save-failed");
  revalidatePath("/admin");
  revalidatePath("/workspace");
  redirect("/admin?saved=gallery-video");
}

export async function updateMemberAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_USERS");
  const targetId = value(formData, "memberId");
  const action = value(formData, "action");
  const displayName = value(formData, "displayName");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId) || targetId === memberId) {
    redirect("/admin?error=invalid-member");
  }

  const { data: target, error: lookupError } = await admin.from("profiles")
    .select("id")
    .eq("id", targetId)
    .maybeSingle();
  if (lookupError || !target) redirect("/admin?error=member-not-found");

  if (action === "profile") {
    if (displayName.length < 1 || displayName.length > 60) redirect("/admin?error=invalid-name");
    const { error } = await admin.from("profiles")
      .update({ display_name: displayName, updated_at: new Date().toISOString() })
      .eq("id", targetId);
    if (error) redirect("/admin?error=member-update-failed");
  } else if (["ACTIVE", "SUSPENDED", "BANNED"].includes(action)) {
    const { error } = await admin.from("profiles")
      .update({ account_status: action, updated_at: new Date().toISOString() })
      .eq("id", targetId);
    if (error) redirect("/admin?error=member-update-failed");
  } else {
    redirect("/admin?error=invalid-action");
  }

  await admin.from("admin_action_audit").insert({
    actor_id: memberId,
    action_code: action === "profile" ? "MEMBER_PROFILE_UPDATED" : `MEMBER_STATUS_${action}`,
    target_member_id: targetId,
    target_type: "MEMBER",
    target_id: targetId,
    details: { action },
  });
  revalidatePath("/admin");
  revalidatePath("/signet");
  redirect("/admin?saved=member");
}

export async function saveHallOfFameRelatedVideoAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const itemId = value(formData, "itemId");
  const assetId = value(formData, "assetId");
  const { data: item, error: itemError } = await admin.from("gallery_items").select("id").eq("id", itemId).eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME").eq("visibility_state", "PUBLIC").maybeSingle();
  if (!itemId || itemError || !item) redirect("/admin?error=invalid-featured-image");
  if (assetId) {
    const { data: video, error } = await admin.from("media_assets").select("id").eq("id", assetId).eq("media_type", "VIDEO").eq("visibility_state", "PUBLIC").eq("processing_state", "READY").maybeSingle();
    if (error || !video) redirect("/admin?error=invalid-hover-video");
  }
  const { data: current } = await admin.from("site_content_settings").select("setting_value").eq("setting_key", "hall_of_fame_related_videos").maybeSingle();
  const mapping = current?.setting_value && typeof current.setting_value === "object" && !Array.isArray(current.setting_value) ? { ...(current.setting_value as Record<string, string>) } : {};
  if (assetId) mapping[itemId] = assetId; else delete mapping[itemId];
  const { error } = await admin.from("site_content_settings").upsert({ setting_key: "hall_of_fame_related_videos", setting_value: mapping, updated_by: memberId, updated_at: new Date().toISOString() });
  if (error) redirect("/admin?error=save-failed");
  revalidatePath("/admin"); revalidatePath("/gallery/hall-of-fame");
  redirect("/admin?saved=hall-of-fame");
}
export async function saveGalleryCollectionHoverVideoAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const locationId = value(formData, "locationId");
  const selected = [...new Set(formData.getAll("assetIds")
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean))];
  const allowed = ["SECOND_GALLERY_OTM", "SECOND_GALLERY_OTN", "SECOND_GALLERY_CLEAVE", "SECOND_GALLERY_TAPE", "SECOND_GALLERY_STUFF", "SECOND_GALLERY_MIX", "SECOND_GALLERY_HANDGAG", "SECOND_GALLERY_BLINDFOLD", "SECOND_GALLERY_OTHER", "SECOND_GALLERY_HALL_OF_FAME"];
  if (!allowed.includes(locationId)) redirect("/admin?error=invalid-gallery-portal");
  if (selected.length < 1) redirect("/admin?error=invalid-hover-pool");

  if (locationId === "SECOND_GALLERY_OTM") {
    const allowedPaths = new Set<string>(OTM_VIDEO_PATHS);
    if (selected.some((path) => !allowedPaths.has(path))) redirect("/admin?error=invalid-hover-video");
  } else if (locationId === "SECOND_GALLERY_HALL_OF_FAME") {
    // Hall of Fame pool mixes repository clip paths (OTM films paired with
    // exhibits, auto-added on pairing) with uploaded video asset IDs.
    const allowedPaths = new Set<string>(OTM_VIDEO_PATHS);
    const assetIds = selected.filter((entry) => !allowedPaths.has(entry));
    if (assetIds.length) {
      const { data, error } = await admin.from("media_assets").select("id")
        .in("id", assetIds).eq("media_type", "VIDEO")
        .eq("visibility_state", "PUBLIC").eq("processing_state", "READY");
      if (error || (data ?? []).length !== assetIds.length) redirect("/admin?error=invalid-hover-video");
    }
  } else {
    const { data, error } = await admin.from("media_assets").select("id")
      .in("id", selected).eq("media_type", "VIDEO")
      .eq("visibility_state", "PUBLIC").eq("processing_state", "READY");
    if (error || (data ?? []).length !== selected.length) redirect("/admin?error=invalid-hover-video");
  }

  const slug = locationId.replace("SECOND_GALLERY_", "").toLowerCase();
  const { error } = await admin.from("site_content_settings").upsert({
    setting_key: `gallery_hover_video_${slug}_asset_ids`,
    setting_value: selected,
    updated_by: memberId,
    updated_at: new Date().toISOString(),
  });
  if (error) redirect("/admin?error=save-failed");
  revalidatePath("/admin");
  revalidatePath("/gallery");
  revalidatePath(`/gallery/${slug.replace(/_/g, "-")}`);
  redirect("/admin?saved=gallery-portal");
}


export async function setMemberPermissionAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_SYSTEM");
  const targetId = value(formData, "memberId");
  const permissionCode = value(formData, "permissionCode");
  const granted = value(formData, "granted") === "true";
  const reason = value(formData, "reason").slice(0, 500);
  const expiryInput = value(formData, "expiresAt");
  const expiry = expiryInput ? new Date(expiryInput + ":00Z") : null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId) || targetId === memberId) {
    redirect("/admin?error=invalid-member");
  }
  if (!ADMIN_PERMISSION_CODES.includes(permissionCode as (typeof ADMIN_PERMISSION_CODES)[number]) ||
      (expiryInput && (!expiry || Number.isNaN(expiry.getTime()) || expiry.getTime() <= Date.now()))) {
    redirect("/admin?error=invalid-permission");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_permission", {
    p_member_id: targetId,
    p_permission_code: permissionCode,
    p_granted: granted,
    p_reason: reason || null,
    p_expires_at: expiry?.toISOString() ?? null,
  });
  if (error) {
    console.error("Member permission delegation failed:", error);
    redirect("/admin?error=permission-update-failed");
  }

  await admin.from("admin_action_audit").insert({
    actor_id: memberId,
    action_code: granted ? "MEMBER_PERMISSION_GRANTED" : "MEMBER_PERMISSION_REVOKED",
    target_member_id: targetId,
    target_type: "MEMBER_PERMISSION",
    target_id: permissionCode,
    details: { permissionCode, expiresAt: expiry?.toISOString() ?? null, reason },
  });
  revalidatePath("/admin");
  redirect("/admin?saved=permission");
}

export async function saveLandingFeaturedMediaAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  // Unlimited selection: every submitted clip is kept, in order, deduplicated.
  const mediaPaths = [...new Set(formData.getAll("mediaPath")
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean))];
  const imagePattern = /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/(?:[1-9]|[1-9][0-9]{1,3}|1[0-3][0-9]{2}|1400)\.jpg$/;
  const isValidMediaPath = (path: string) =>
    imagePattern.test(path) || OTM_VIDEO_PATHS.includes(path as (typeof OTM_VIDEO_PATHS)[number]);
  if (mediaPaths.some((path) => !isValidMediaPath(path))) redirect("/admin?error=invalid-featured-media");

  const firstPath = mediaPaths[0] ?? "";
  // Auto-derive image path from the first video path if a video leads the list
  let imagePath: string | null = null;
  if (firstPath && imagePattern.test(firstPath)) {
    imagePath = firstPath;
  } else if (firstPath) {
    const { videoPathToImagePath } = await import("@/lib/gallery/repository-media");
    imagePath = videoPathToImagePath(firstPath);
  }

  const now = new Date().toISOString();
  const { error } = await admin.from("site_content_settings").upsert([
    // Legacy single setting kept pointing at the first selection for compatibility.
    { setting_key: "landing_featured_media_path", setting_value: firstPath || null, updated_by: memberId, updated_at: now },
    { setting_key: "landing_featured_media_paths", setting_value: mediaPaths, updated_by: memberId, updated_at: now },
    { setting_key: "landing_featured_image_path", setting_value: imagePath, updated_by: memberId, updated_at: now },
  ], { onConflict: "setting_key" });
  if (error) redirect("/admin?error=save-failed");
  revalidatePath("/admin");
  revalidatePath("/workspace");
  redirect("/admin?saved=landing-featured-media");
}


export async function saveVideoShowcaseAction(formData: FormData) {
  const { admin } = await requireAdminPermission("ADMIN_GALLERY");
  
  // Use Set to deduplicate
  const videoPaths = [...new Set(formData.getAll("videoPaths").filter((v): v is string => typeof v === "string"))];
  
  const { error } = await admin
    .from("site_content_settings")
    .upsert({
      setting_key: "video_showcase_curated",
      setting_value: videoPaths,
    }, { onConflict: "setting_key" });
  
  if (error) redirect("/admin?error=save-failed");
  revalidatePath("/admin");
  revalidatePath("/gallery/video-showcase");
  revalidatePath("/gallery");
  redirect("/admin?saved=video-showcase");
}

export async function saveLandingEditorialAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const eyebrow = value(formData, "eyebrow").slice(0, 80);
  const headline = value(formData, "headline").slice(0, 100);
  const intro = value(formData, "intro").slice(0, 300);
  if (!eyebrow || !headline || !intro) redirect("/admin?error=invalid-editorial");
  const now = new Date().toISOString();
  const updates = [
    { setting_key: "landing_eyebrow", setting_value: eyebrow, updated_by: memberId, updated_at: now },
    { setting_key: "landing_headline", setting_value: headline, updated_by: memberId, updated_at: now },
    { setting_key: "landing_intro", setting_value: intro, updated_by: memberId, updated_at: now },
  ];
  const { error } = await admin.from("site_content_settings").upsert(updates, { onConflict: "setting_key" });
  if (error) redirect("/admin?error=save-failed");
  revalidatePath("/admin");
  revalidatePath("/workspace");
  redirect("/admin?saved=landing-editorial");
}

export async function saveAnnouncementAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_BROADCAST");
  const title = value(formData, "title").slice(0, 120);
  const body = value(formData, "body").slice(0, 2000);
  const ctaLabel = value(formData, "ctaLabel").slice(0, 40);
  const ctaHref = value(formData, "ctaHref").slice(0, 300);
  const publishAtInput = value(formData, "publishAt");
  const expiresAtInput = value(formData, "expiresAt");
  const publishAt = publishAtInput ? new Date(publishAtInput) : new Date();
  const expiresAt = expiresAtInput ? new Date(expiresAtInput) : null;
  if (!title || !body || Number.isNaN(publishAt.getTime()) || (expiresAt && (Number.isNaN(expiresAt.getTime()) || expiresAt <= publishAt)) || Boolean(ctaLabel) !== Boolean(ctaHref) || (ctaHref && (!ctaHref.startsWith("/") || ctaHref.startsWith("//") || ctaHref.split("").some((character) => character.trim() === "")))) {
    redirect("/admin?error=invalid-announcement");
  }
  // Future-dated announcements are published records with a future publish_at; RLS hides them until their scheduled time.
  const status = "PUBLISHED";
  const { error } = await admin.from("site_announcements").insert({
    title, body, cta_label: ctaLabel, cta_href: ctaHref,
    status, publish_at: publishAt.toISOString(), expires_at: expiresAt?.toISOString() ?? null,
    created_by: memberId, updated_by: memberId,
  });
  if (error) redirect("/admin?error=announcement-save-failed");
  await admin.from("admin_action_audit").insert({
    actor_id: memberId, action_code: "LANDING_ANNOUNCEMENT_CREATED",
    target_type: "SITE_ANNOUNCEMENT", details: { title, status, publishAt: publishAt.toISOString() },
  });
  revalidatePath("/admin");
  revalidatePath("/workspace");
  redirect("/admin?saved=announcement");
}

export async function archiveAnnouncementAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_BROADCAST");
  const id = value(formData, "announcementId");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) redirect("/admin?error=invalid-announcement");
  const { error } = await admin.from("site_announcements").update({ status: "ARCHIVED", updated_by: memberId, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) redirect("/admin?error=announcement-save-failed");
  await admin.from("admin_action_audit").insert({
    actor_id: memberId, action_code: "LANDING_ANNOUNCEMENT_ARCHIVED",
    target_type: "SITE_ANNOUNCEMENT", target_id: id,
  });
  revalidatePath("/admin");
  revalidatePath("/workspace");
  redirect("/admin?saved=announcement");
}


export async function reviewStoryLibrarySubmissionAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_MODERATION");
  const submissionId = value(formData, "submissionId");
  const decision = value(formData, "decision");
  const moderatorNote = value(formData, "moderatorNote").slice(0, 2000);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId) ||
      !["APPROVED", "REJECTED"].includes(decision)) {
    redirect("/admin/story-library?error=invalid-review");
  }
  const { error } = await admin.rpc("admin_review_story_library_submission", {
    p_submission_id: submissionId,
    p_reviewer_id: memberId,
    p_decision: decision,
    p_moderator_note: moderatorNote,
  });
  if (error) {
    console.error("Story library review failed:", error);
    redirect("/admin/story-library?error=review-failed");
  }
  revalidatePath("/admin/story-library");
  revalidatePath("/archive/stories");
  revalidatePath("/oracle");
  redirect("/admin/story-library?saved=" + decision.toLowerCase());
}
