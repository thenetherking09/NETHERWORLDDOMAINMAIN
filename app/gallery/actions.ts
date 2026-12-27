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
  if (!validImage && !validVideo) return;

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
      collection_code: "OTM",
      media_kind: kind,
    });
    if (error) throw new Error("Could not save Gallery favorite.");
  }
  revalidatePath("/gallery/otm");
  revalidatePath("/gallery/favorites");
}
