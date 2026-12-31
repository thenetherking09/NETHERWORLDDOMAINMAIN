"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/admin/access";

function value(formData: FormData, key: string) {
  const entry = formData.get(key);
  return typeof entry === "string" ? entry.trim() : "";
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
