"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/admin/access";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

function value(formData: FormData, key: string) {
  const entry = formData.get(key);
  return typeof entry === "string" ? entry.trim() : "";
}

function isValidRepositoryPath(path: string): boolean {
  return /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/(?:[1-9]|[1-9][0-9]{1,3}|1[0-3][0-9]{2}|1400)\.jpg$/.test(path);
}

// Add single image to Hall of Fame (with duplicate prevention)
export async function addImageToHallOfFameAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const repositoryPath = value(formData, "repositoryPath");

  if (!repositoryPath || !isValidRepositoryPath(repositoryPath)) {
    redirect("/admin?error=invalid-hof-image");
  }

  // Check if image already exists in HOF
  const { data: existingItems } = await admin
    .from("gallery_items")
    .select("id, media_asset_id")
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME");

  // Get or create media_asset
  const { data: existingAsset } = await admin
    .from("media_assets")
    .select("id")
    .eq("storage_bucket", "repository")
    .eq("storage_path", repositoryPath)
    .eq("media_type", "IMAGE")
    .maybeSingle();

  let mediaAssetId: string;
  if (existingAsset) {
    mediaAssetId = existingAsset.id;
    // Check if this asset is already in HOF
    if (existingItems?.some(item => item.media_asset_id === mediaAssetId)) {
      redirect("/admin?error=hof-image-exists");
    }
  } else {
    const { data: newAsset, error: assetError } = await admin
      .from("media_assets")
      .insert({
        owner_id: memberId,
        storage_bucket: "repository",
        storage_path: repositoryPath,
        media_type: "IMAGE",
        title: `OTM Image ${repositoryPath.split("/").pop()?.replace(/\.jpg$/i, "")}`,
        visibility_state: "PUBLIC",
        processing_state: "READY",
        metadata: {},
      })
      .select("id")
      .single();

    if (assetError || !newAsset) {
      redirect("/admin?error=hof-add-failed");
    }
    mediaAssetId = newAsset.id;
  }

  // Get next display_order
  const { data: maxOrder } = await admin
    .from("gallery_items")
    .select("display_order")
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
    .order("display_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextOrder = (maxOrder?.display_order ?? 0) + 1;

  // Insert new gallery_item
  const { error: insertError } = await admin
    .from("gallery_items")
    .insert({
      corridor_id: "SECOND_GALLERY_HALL_OF_FAME",
      media_asset_id: mediaAssetId,
      title: `OTM Image ${repositoryPath.split("/").pop()?.replace(/\.jpg$/i, "")}`,
      visibility_state: "PUBLIC",
      display_order: nextOrder,
      created_by: memberId,
    });

  if (insertError) {
    redirect("/admin?error=hof-add-failed");
  }

  revalidatePath("/admin");
  revalidatePath("/gallery/hall-of-fame");
  redirect("/admin?saved=hof-image-added");
}

// Remove image from Hall of Fame
export async function removeFromHallOfFameAction(formData: FormData) {
  const { admin } = await requireAdminPermission("ADMIN_GALLERY");
  const itemId = value(formData, "itemId");

  if (!itemId) {
    redirect("/admin?error=invalid-hof-item");
  }

  const { error } = await admin
    .from("gallery_items")
    .delete()
    .eq("id", itemId)
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME");

  if (error) {
    redirect("/admin?error=hof-remove-failed");
  }

  revalidatePath("/admin");
  revalidatePath("/gallery/hall-of-fame");
  redirect("/admin?saved=hof-image-removed");
}

// Save related video for a Hall of Fame item
export async function saveHallOfFameVideoAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const itemId = value(formData, "itemId");
  const videoPath = value(formData, "videoPath");

  if (!itemId) {
    redirect("/admin?error=invalid-hof-item");
  }

  if (videoPath && !OTM_VIDEO_PATHS.includes(videoPath as (typeof OTM_VIDEO_PATHS)[number])) {
    const { data: video } = await admin
      .from("media_assets")
      .select("id")
      .eq("storage_path", videoPath)
      .eq("media_type", "VIDEO")
      .eq("visibility_state", "PUBLIC")
      .eq("processing_state", "READY")
      .maybeSingle();
    if (!video) redirect("/admin?error=invalid-hover-video");
  }

  // Get current video mappings
  const { data: currentSetting } = await admin
    .from("site_content_settings")
    .select("setting_value")
    .eq("setting_key", "hall_of_fame_related_videos")
    .maybeSingle();

  const videoMap: Record<string, string> =
    currentSetting?.setting_value && typeof currentSetting.setting_value === "object"
      ? { ...(currentSetting.setting_value as Record<string, string>) }
      : {};

  if (videoPath) {
    videoMap[itemId] = videoPath;
  } else {
    delete videoMap[itemId];
  }

  const { error } = await admin
    .from("site_content_settings")
    .upsert({
      setting_key: "hall_of_fame_related_videos",
      setting_value: videoMap,
      updated_by: memberId,
      updated_at: new Date().toISOString(),
    });

  if (error) {
    redirect("/admin?error=save-failed");
  }

  // Keep the Hall of Fame portal hover pool in sync: a repository clip
  // paired with an exhibit is added to the pool automatically, so the
  // portal editor and the /gallery portal preview update as clips are added.
  if (videoPath && OTM_VIDEO_PATHS.includes(videoPath as (typeof OTM_VIDEO_PATHS)[number])) {
    const { data: poolSetting } = await admin
      .from("site_content_settings")
      .select("setting_value")
      .eq("setting_key", "gallery_hover_video_hall_of_fame_asset_ids")
      .maybeSingle();
    const pool = Array.isArray(poolSetting?.setting_value)
      ? poolSetting.setting_value.filter((entry): entry is string => typeof entry === "string")
      : [];
    if (!pool.includes(videoPath)) {
      pool.push(videoPath);
      await admin.from("site_content_settings").upsert({
        setting_key: "gallery_hover_video_hall_of_fame_asset_ids",
        setting_value: pool,
        updated_by: memberId,
        updated_at: new Date().toISOString(),
      });
    }
  }

  revalidatePath("/admin");
  revalidatePath("/gallery");
  revalidatePath("/gallery/hall-of-fame");
  redirect("/admin?saved=hof-video-saved");
}

// Set featured Hall of Fame image
export async function saveFeaturedHallOfFameAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const repositoryPath = value(formData, "repositoryPath");

  const validPath = isValidRepositoryPath(repositoryPath);
  if (repositoryPath && !validPath) {
    redirect("/admin?error=invalid-featured-image");
  }

  const { error } = await admin
    .from("site_content_settings")
    .upsert({
      setting_key: "hall_of_fame_featured_repository_path",
      setting_value: validPath ? repositoryPath : null,
      updated_by: memberId,
      updated_at: new Date().toISOString(),
    });

  if (error) {
    redirect("/admin?error=save-failed");
  }

  revalidatePath("/admin");
  revalidatePath("/gallery");
  redirect("/admin?saved=hall-of-fame");
}
