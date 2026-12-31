"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/admin/access";

function value(formData: FormData, key: string) {
  const entry = formData.get(key);
  return typeof entry === "string" ? entry.trim() : "";
}

function isValidRepositoryPath(path: string): boolean {
  return /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/(?:[1-9]|[1-9][0-9]{1,3}|1[0-3][0-9]{2}|1400)\.jpg$/.test(path);
}

export async function saveHallOfFameQuadAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");

  // Collect 4 slots
  type Slot = { repositoryPath: string | null; videoPath: string };
  const slots: Slot[] = [];
  for (let i = 0; i < 4; i++) {
    const repoPath = value(formData, `slot_${i}_repositoryPath`);
    const videoPath = value(formData, `slot_${i}_videoPath`);
    const validPath = isValidRepositoryPath(repoPath) ? repoPath : null;
    slots.push({ repositoryPath: validPath, videoPath });
  }

  // Get existing HOF items
  const { data: existingItems } = await admin
    .from("gallery_items")
    .select("id, media_asset_id, display_order")
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
    .order("display_order", { ascending: true });

  type HofItem = { id: string; media_asset_id: string; display_order: number };
  const existingByOrder = new Map<number, HofItem>(
    (existingItems ?? []).map((item) => [item.display_order, item as HofItem])
  );

  // Get related videos mapping
  const { data: currentSetting } = await admin
    .from("site_content_settings")
    .select("setting_value")
    .eq("setting_key", "hall_of_fame_related_videos")
    .maybeSingle();

  const relatedVideos: Record<string, string> =
    currentSetting?.setting_value &&
    typeof currentSetting.setting_value === "object" &&
    !Array.isArray(currentSetting.setting_value)
      ? { ...(currentSetting.setting_value as Record<string, string>) }
      : {};

  const newSlotItemIds: string[] = [];

  for (let i = 0; i < 4; i++) {
    const slot = slots[i];
    const displayOrder = i + 1;
    const existingItem = existingByOrder.get(displayOrder);

    if (!slot.repositoryPath) {
      // Empty slot — remove existing item if any
      if (existingItem) {
        await admin.from("gallery_items").delete().eq("id", existingItem.id);
        delete relatedVideos[existingItem.id];
      }
      continue;
    }

    // Find or create media asset
    const { data: existingAsset } = await admin
      .from("media_assets")
      .select("id")
      .eq("storage_bucket", "repository")
      .eq("storage_path", slot.repositoryPath)
      .eq("media_type", "IMAGE")
      .maybeSingle();

    let mediaAssetId: string;
    if (existingAsset) {
      mediaAssetId = existingAsset.id;
    } else {
      const { data: newAsset, error: assetError } = await admin
        .from("media_assets")
        .insert({
          owner_id: memberId,
          storage_bucket: "repository",
          storage_path: slot.repositoryPath,
          media_type: "IMAGE",
          title: `OTM Image ${slot.repositoryPath.split("/").pop()?.replace(/\.jpg$/i, "")}`,
          visibility_state: "PUBLIC",
          processing_state: "READY",
          metadata: {},
        })
        .select("id")
        .single();

      if (assetError || !newAsset) redirect("/admin?error=hof-save-failed");
      mediaAssetId = newAsset.id;
    }

    const imageTitle = `OTM Image ${slot.repositoryPath.split("/").pop()?.replace(/\.jpg$/i, "")}`;

    if (existingItem) {
      // Update existing item
      const { error: updateError } = await admin
        .from("gallery_items")
        .update({
          media_asset_id: mediaAssetId,
          title: imageTitle,
          visibility_state: "PUBLIC",
          display_order: displayOrder,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingItem.id);

      if (updateError) redirect("/admin?error=hof-save-failed");
      newSlotItemIds.push(existingItem.id);
    } else {
      // Create new item
      const { data: newItem, error: insertError } = await admin
        .from("gallery_items")
        .insert({
          corridor_id: "SECOND_GALLERY_HALL_OF_FAME",
          media_asset_id: mediaAssetId,
          title: imageTitle,
          visibility_state: "PUBLIC",
          display_order: displayOrder,
          created_by: memberId,
        })
        .select("id")
        .single();

      if (insertError || !newItem) redirect("/admin?error=hof-save-failed");
      newSlotItemIds.push(newItem.id);
    }

    // Update related video
    const itemId = newSlotItemIds[newSlotItemIds.length - 1];
    if (slot.videoPath) {
      relatedVideos[itemId] = slot.videoPath;
    } else {
      delete relatedVideos[itemId];
    }
  }

  // Remove items beyond 4 slots or not in current selection
  for (const item of existingItems ?? []) {
    if (!newSlotItemIds.includes(item.id)) {
      await admin.from("gallery_items").delete().eq("id", item.id);
      delete relatedVideos[item.id];
    }
  }

  // Save related videos
  await admin
    .from("site_content_settings")
    .upsert(
      {
        setting_key: "hall_of_fame_related_videos",
        setting_value: relatedVideos,
        updated_by: memberId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" }
    );

  revalidatePath("/admin");
  revalidatePath("/gallery/hall-of-fame");
  redirect("/admin?saved=hof-quad-saved");
}

export async function addImageToHallOfFameAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");
  const repositoryPath = value(formData, "repositoryPath");
  const title = value(formData, "title");
  const description = value(formData, "description");
  
  const validRepositoryImage = /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/(?:[1-9]|[1-9][0-9]{1,3}|1[0-3][0-9]{2}|1400)\.jpg$/.test(repositoryPath);
  if (!validRepositoryImage) redirect("/admin?error=invalid-hof-image");
  
  // Check if this repository image already has a media_asset
  const { data: existingAsset } = await admin.from("media_assets")
    .select("id")
    .eq("storage_bucket", "repository")
    .eq("storage_path", repositoryPath)
    .eq("media_type", "IMAGE")
    .maybeSingle();
  
  let mediaAssetId: string;
  
  if (existingAsset) {
    mediaAssetId = existingAsset.id;
  } else {
    // Create a new media_asset for this repository image
    const { data: newAsset, error: assetError } = await admin.from("media_assets")
      .insert({
        owner_id: memberId,
        storage_bucket: "repository",
        storage_path: repositoryPath,
        media_type: "IMAGE",
        title: title || repositoryPath.split("/").pop()?.replace(/\.jpg$/i, "") || "Hall of Fame Image",
        visibility_state: "PUBLIC",
        processing_state: "READY",
        metadata: {},
      })
      .select("id")
      .single();
    
    if (assetError || !newAsset) redirect("/admin?error=hof-add-failed");
    mediaAssetId = newAsset.id;
  }
  
  // Check if this media_asset is already in Hall of Fame
  const { data: existingItem } = await admin.from("gallery_items")
    .select("id")
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
    .eq("media_asset_id", mediaAssetId)
    .maybeSingle();
  
  if (existingItem) redirect("/admin?error=hof-image-exists");
  
  // Get the next display_order
  const { data: maxOrder } = await admin.from("gallery_items")
    .select("display_order")
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
    .order("display_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  
  const nextOrder = (maxOrder?.display_order ?? 0) + 1;
  
  // Create the gallery_item
  const { error: itemError } = await admin.from("gallery_items")
    .insert({
      corridor_id: "SECOND_GALLERY_HALL_OF_FAME",
      media_asset_id: mediaAssetId,
      title: title || `OTM Image ${repositoryPath.split("/").pop()?.replace(/\.jpg$/i, "")}`,
      description: description || null,
      visibility_state: "PUBLIC",
      display_order: nextOrder,
      created_by: memberId,
    });
  
  if (itemError) redirect("/admin?error=hof-add-failed");
  
  revalidatePath("/admin");
  redirect("/admin?saved=hof-image-added");
}

export async function removeFromHallOfFameAction(formData: FormData) {
  const { admin } = await requireAdminPermission("ADMIN_GALLERY");
  const itemId = value(formData, "itemId");
  
  if (!itemId) redirect("/admin?error=invalid-hof-item");
  
  // Get the gallery_item to find its media_asset_id
  const { data: item, error: itemError } = await admin.from("gallery_items")
    .select("media_asset_id")
    .eq("id", itemId)
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
    .maybeSingle();
  
  if (itemError || !item) redirect("/admin?error=invalid-hof-item");
  
  // Delete the gallery_item
  const { error: deleteError } = await admin.from("gallery_items")
    .delete()
    .eq("id", itemId);
  
  if (deleteError) redirect("/admin?error=hof-remove-failed");
  
  // Check if the media_asset is used elsewhere
  const { data: otherUses } = await admin.from("gallery_items")
    .select("id")
    .eq("media_asset_id", item.media_asset_id)
    .limit(1)
    .maybeSingle();
  
  // If not used elsewhere, delete the media_asset too
  if (!otherUses) {
    await admin.from("media_assets")
      .delete()
      .eq("id", item.media_asset_id);
  }
  
  revalidatePath("/admin");
  redirect("/admin?saved=hof-image-removed");
}

// Checklist-style action: takes array of video paths, auto-derives image paths
export async function saveHallOfFameImagesAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");

  const { videoPathToImagePath } = await import("@/lib/gallery/repository-media");

  const selectedVideoPaths = [...new Set(formData.getAll("videoPath")
    .filter((v): v is string => typeof v === "string"))];

  // Auto-derive image paths from video paths, then deduplicate
  // (multiple videos can map to the same image, e.g. "1293-1296 X" and "1293-1296 Y" both → image 1293)
  const selectedPaths = [...new Set(
    selectedVideoPaths
      .map(videoPathToImagePath)
      .filter((p): p is string => p !== null && isValidRepositoryPath(p))
  )];

  // Get existing HOF items
  const { data: existingItems } = await admin
    .from("gallery_items")
    .select("id, media_asset_id, display_order")
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
    .order("display_order", { ascending: true });

  const existingByAsset = new Map<string, { id: string; display_order: number }>(
    (existingItems ?? []).map((item) => [item.media_asset_id, { id: item.id, display_order: item.display_order }])
  );

  const newIds: string[] = [];

  for (let i = 0; i < selectedPaths.length; i++) {
    const repoPath = selectedPaths[i];
    const displayOrder = i + 1;
    const imageTitle = `OTM Image ${repoPath.split("/").pop()?.replace(/\.jpg$/i, "")}`;

    // Find or create media asset
    const { data: existingAsset } = await admin
      .from("media_assets")
      .select("id")
      .eq("storage_bucket", "repository")
      .eq("storage_path", repoPath)
      .eq("media_type", "IMAGE")
      .maybeSingle();

    let mediaAssetId: string;
    if (existingAsset) {
      mediaAssetId = existingAsset.id;
    } else {
      const { data: newAsset, error: assetError } = await admin
        .from("media_assets")
        .insert({
          owner_id: memberId,
          storage_bucket: "repository",
          storage_path: repoPath,
          media_type: "IMAGE",
          title: imageTitle,
          visibility_state: "PUBLIC",
          processing_state: "READY",
          metadata: {},
        })
        .select("id")
        .single();

      if (assetError || !newAsset) redirect("/admin?error=hof-save-failed");
      mediaAssetId = newAsset.id;
    }

    const existingItem = existingByAsset.get(mediaAssetId);

    if (existingItem) {
      const { error: updateError } = await admin
        .from("gallery_items")
        .update({
          display_order: displayOrder,
          title: imageTitle,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingItem.id);

      if (updateError) redirect("/admin?error=hof-save-failed");
      newIds.push(existingItem.id);
    } else {
      const { data: newItem, error: insertError } = await admin
        .from("gallery_items")
        .insert({
          corridor_id: "SECOND_GALLERY_HALL_OF_FAME",
          media_asset_id: mediaAssetId,
          title: imageTitle,
          visibility_state: "PUBLIC",
          display_order: displayOrder,
          created_by: memberId,
        })
        .select("id")
        .single();

      if (insertError || !newItem) redirect("/admin?error=hof-save-failed");
      newIds.push(newItem.id);
    }
  }

  // Remove items not in selection
  for (const item of existingItems ?? []) {
    if (!newIds.includes(item.id)) {
      await admin.from("gallery_items").delete().eq("id", item.id);
    }
  }

  // Also clean up any duplicates that may have been created by the same media_asset_id
  const { data: allCurrentItems } = await admin
    .from("gallery_items")
    .select("id, media_asset_id, display_order")
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
    .order("display_order", { ascending: true });

  if (allCurrentItems) {
    const seenAssets = new Set<string>();
    for (const item of allCurrentItems) {
      if (seenAssets.has(item.media_asset_id)) {
        await admin.from("gallery_items").delete().eq("id", item.id);
      } else {
        seenAssets.add(item.media_asset_id);
      }
    }
  }

  revalidatePath("/admin");
  revalidatePath("/gallery/hall-of-fame");
  redirect("/admin?saved=hof-images-saved");
}

// Single-select featured image action
export async function saveFeaturedImageAction(formData: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_GALLERY");

  const repositoryPath = value(formData, "repositoryPath");
  const validPath = isValidRepositoryPath(repositoryPath);

  if (repositoryPath && !validPath) redirect("/admin?error=invalid-featured-image");

  const { error } = await admin
    .from("site_content_settings")
    .upsert(
      {
        setting_key: "hall_of_fame_featured_repository_path",
        setting_value: validPath ? repositoryPath : null,
        updated_by: memberId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" }
    );

  if (error) redirect("/admin?error=save-failed");

  revalidatePath("/admin");
  revalidatePath("/gallery");
  redirect("/admin?saved=featured-image-saved");
}

// Cleanup action: removes duplicate gallery_items that share the same media_asset_id
export async function cleanHallOfFameDuplicatesAction(formData: FormData) {
  const { admin } = await requireAdminPermission("ADMIN_GALLERY");

  const { data: allItems } = await admin
    .from("gallery_items")
    .select("id, media_asset_id, display_order")
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
    .order("display_order", { ascending: true });

  if (!allItems?.length) {
    revalidatePath("/admin");
    redirect("/admin?saved=hof-no-duplicates");
  }

  const seenAssets = new Set<string>();
  let removedCount = 0;

  for (const item of allItems) {
    if (seenAssets.has(item.media_asset_id)) {
      await admin.from("gallery_items").delete().eq("id", item.id);
      removedCount += 1;
    } else {
      seenAssets.add(item.media_asset_id);
    }
  }

  revalidatePath("/admin");
  revalidatePath("/gallery/hall-of-fame");
  redirect(`/admin?saved=${removedCount > 0 ? "hof-duplicates-cleaned" : "hof-no-duplicates"}`);
}
