"use server";

import { revalidatePath } from "next/cache";
import { requireActiveMember } from "@/lib/workspace/member";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

const IMAGE_PATH = /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/(?:[1-9]|[1-9][0-9]{1,3}|1[0-3][0-9]{2}|1400)\.jpg$/;

export async function toggleRepositoryGalleryFavoriteAction(formData: FormData) {
  const { supabase, memberId } = await requireActiveMember();
  const path = String(formData.get("repositoryPath") ?? "");
  const kind = String(formData.get("mediaKind") ?? "");
  const validImage = kind === "IMAGE" && IMAGE_PATH.test(path);
  const validVideo = kind === "VIDEO" && OTM_VIDEO_PATHS.includes(path as typeof OTM_VIDEO_PATHS[number]);
  const assetMatch = /^asset:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(path);
  let collectionCode = "OTM";
  if (assetMatch && (kind === "IMAGE" || kind === "VIDEO")) {
    const { data: exhibit } = await supabase.from("gallery_items").select("corridor_id").eq("media_asset_id", assetMatch[1]).eq("visibility_state", "PUBLIC").limit(1).maybeSingle();
    const { data: asset } = await supabase.from("media_assets").select("id,media_type,visibility_state,processing_state").eq("id", assetMatch[1]).maybeSingle();
    if (!exhibit || !asset || asset.media_type !== kind || asset.visibility_state !== "PUBLIC" || asset.processing_state !== "READY") return;
    collectionCode = exhibit.corridor_id;
  } else if (!validImage && !validVideo) return;

  const { data: existing, error: lookupError } = await supabase.from("gallery_favorites")
    .select("repository_path").eq("member_id", memberId).eq("repository_path", path).maybeSingle();
  if (lookupError) throw new Error("Could not read Gallery favorites.");

  if (existing) {
    const { error } = await supabase.from("gallery_favorites")
      .delete().eq("member_id", memberId).eq("repository_path", path);
    if (error) throw new Error("Could not remove Gallery favorite.");
  } else {
    const { error } = await supabase.from("gallery_favorites").insert({
      member_id: memberId,
      repository_path: path,
      collection_code: collectionCode,
      media_kind: kind,
    });
    if (error) throw new Error("Could not save Gallery favorite.");
  }
  revalidatePath("/gallery/otm");
  revalidatePath("/gallery/favorites");
}
