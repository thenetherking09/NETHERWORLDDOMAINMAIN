import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GalleryCollection } from "@/components/gallery/GalleryCollection";
import { RepositoryGalleryCollection } from "@/components/gallery/RepositoryGalleryCollection";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

function repositoryMediaUrl(path: string) {
  return "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/");
}

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ page?: string }>;
};

function slugify(value: string) {
  return value.toLowerCase().replace(/\s+/g, "-");
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category } = await params;
  const gallery = GALLERY_COLLECTIONS.find((item) => slugify(item.name) === category);
  return { title: gallery ? `${gallery.name} | Gallery | Netherworld Domain` : "Gallery | Netherworld Domain" };
}

export default async function GalleryCollectionPage({ params }: PageProps) {
  const [{ category }] = await Promise.all([params]);
  const gallery = GALLERY_COLLECTIONS.find((item) => slugify(item.name) === category);
  if (!gallery) notFound();

  const { supabase, profile } = await requireActiveMember();

  // Auto-clean duplicates for Hall of Fame collection
  if (gallery.id === "SECOND_GALLERY_HALL_OF_FAME") {
    const { data: hofItems } = await supabase
      .from("gallery_items")
      .select("id, media_asset_id, display_order")
      .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
      .eq("visibility_state", "PUBLIC")
      .order("display_order", { ascending: true });

    if (hofItems) {
      const seenAssets = new Set<string>();
      const duplicatesToRemove: string[] = [];
      for (const item of hofItems) {
        if (seenAssets.has(item.media_asset_id)) {
          duplicatesToRemove.push(item.id);
        } else {
          seenAssets.add(item.media_asset_id);
        }
      }

      if (duplicatesToRemove.length > 0) {
        await supabase.from("gallery_items").delete().in("id", duplicatesToRemove);

        // Renumber display_order sequentially
        const { data: remaining } = await supabase
          .from("gallery_items")
          .select("id, display_order")
          .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
          .order("display_order", { ascending: true });

        if (remaining) {
          const updates = remaining.map((item, idx) => ({ id: item.id, display_order: idx + 1 }));
          for (const u of updates) {
            await supabase.from("gallery_items").update({ display_order: u.display_order }).eq("id", u.id);
          }
        }
      }
    }
  }

  // Hall of Fame: resolve each admin-paired film into a playable URL, keyed by gallery item id.
  const relatedVideoSrcByItem: Record<string, string> = {};
  if (gallery.id === "SECOND_GALLERY_HALL_OF_FAME") {
    const { data: relatedSetting } = await supabase
      .from("site_content_settings")
      .select("setting_value")
      .eq("setting_key", "hall_of_fame_related_videos")
      .maybeSingle();
    const mapping = relatedSetting?.setting_value && typeof relatedSetting.setting_value === "object" && !Array.isArray(relatedSetting.setting_value)
      ? (relatedSetting.setting_value as Record<string, unknown>)
      : {};
    const otmSet = new Set<string>(OTM_VIDEO_PATHS);
    const pairs = Object.entries(mapping).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length > 0);
    const nonRepositoryPaths = [...new Set(pairs.map(([, path]) => path).filter((path) => !otmSet.has(path)))];
    const assetByPath = new Map<string, { storage_bucket: string; storage_path: string }>();
    if (nonRepositoryPaths.length) {
      const { data: assets } = await supabase
        .from("media_assets")
        .select("storage_bucket, storage_path")
        .in("storage_path", nonRepositoryPaths)
        .eq("media_type", "VIDEO")
        .eq("visibility_state", "PUBLIC")
        .eq("processing_state", "READY");
      for (const asset of assets ?? []) assetByPath.set(asset.storage_path, asset);
    }
    const srcByPath = new Map<string, string>();
    for (const [, path] of pairs) {
      if (srcByPath.has(path)) continue;
      if (otmSet.has(path)) {
        srcByPath.set(path, repositoryMediaUrl(path));
        continue;
      }
      const asset = assetByPath.get(path);
      if (!asset) continue;
      if (asset.storage_bucket === "repository") {
        srcByPath.set(path, repositoryMediaUrl(path));
      } else {
        const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(path, 3600);
        if (data?.signedUrl) srcByPath.set(path, data.signedUrl);
      }
    }
    for (const [itemId, path] of pairs) {
      const src = srcByPath.get(path);
      if (src) relatedVideoSrcByItem[itemId] = src;
    }
  }

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="gallery" />
      <div className="member-page-backlink">
        <Link className="text-link" href="/gallery">← All collections</Link>
      </div>
      <div className="member-page-content">
        {gallery.id === "SECOND_GALLERY_OTM" ? (
          <RepositoryGalleryCollection supabase={supabase} />
        ) : (
          <GalleryCollection locationId={gallery.id} relatedVideoSrcByItem={relatedVideoSrcByItem} />
        )}
      </div>
    </main>
  );
}
