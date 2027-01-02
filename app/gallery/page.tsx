import type { Metadata } from "next";
import Link from "next/link";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { GalleryCollectionPortal } from "@/components/gallery/GalleryCollectionPortal";
import { GalleryDiscovery } from "@/components/gallery/GalleryDiscovery";
import { GalleryInteractiveHeader } from "@/components/gallery/GalleryInteractiveHeader";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gallery | Netherworld Domain" };

function slugify(value: string) {
  return value.toLowerCase().replace(/\s+/g, "-");
}
function repositoryMediaUrl(path: string) {
  return "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/");
}
function extractVideoTitle(path: string): string {
  return path.split("/").pop()?.replace(/\.mp4$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim() ?? "Untitled";
}

function randomSample<T>(values: T[], count: number): T[] {
  if (values.length <= count) return values;
  const pool = [...values];
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [pool[index], pool[swapIndex]] = [pool[swapIndex], pool[index]];
  }
  return pool.slice(0, count);
}

export default async function GalleryPage() {
  const { profile, supabase } = await requireActiveMember();

  // Load showcase videos for the double-tap toggle
  const { data: showcaseSetting } = await supabase
    .from("site_content_settings")
    .select("setting_value")
    .eq("setting_key", "video_showcase_curated")
    .maybeSingle();
  const showcasePaths: string[] =
    showcaseSetting?.setting_value && Array.isArray(showcaseSetting.setting_value)
      ? (showcaseSetting.setting_value as string[])
      : [];
  const showcaseVideos = showcasePaths.map((path) => ({
    path: repositoryMediaUrl(path),
    title: extractVideoTitle(path),
  }));

  const settingKeys = GALLERY_COLLECTIONS.flatMap((gallery) => {
    const slug = slugify(gallery.name).replace(/-/g, "_");
      return [`gallery_hover_video_${slug}_asset_ids`, `gallery_hover_video_${slug}_asset_id`];
  });
  settingKeys.push("hall_of_fame_related_videos");
  const { data: settings } = await supabase.from("site_content_settings")
    .select("setting_key, setting_value").in("setting_key", settingKeys);
  const settingByKey = new Map((settings ?? []).map((setting) => [setting.setting_key, setting.setting_value]));
  // Films already paired with Hall of Fame exhibits join the portal preview
  // pool even if they were paired before the pool auto-sync existed.
  const hofRelatedSetting = settingByKey.get("hall_of_fame_related_videos");
  const hofPairedPaths = hofRelatedSetting && typeof hofRelatedSetting === "object" && !Array.isArray(hofRelatedSetting)
    ? [...new Set(Object.values(hofRelatedSetting as Record<string, unknown>).filter(
      (entry): entry is string => typeof entry === "string" && (OTM_VIDEO_PATHS as readonly string[]).includes(entry),
    ))]
    : [];
  const pools = new Map<string, string[]>();
  const allAssetIds: string[] = [];
  for (const gallery of GALLERY_COLLECTIONS) {
    const slug = slugify(gallery.name).replace(/-/g, "_");
    const poolValue = settingByKey.get(`gallery_hover_video_${slug}_asset_ids`);
    const legacyValue = settingByKey.get(`gallery_hover_video_${slug}_asset_id`);
    const poolValues = Array.isArray(poolValue)
      ? poolValue.filter((value): value is string => typeof value === "string")
      : typeof legacyValue === "string" && legacyValue ? [legacyValue] : [];
    const values = gallery.id === "SECOND_GALLERY_HALL_OF_FAME"
      ? [...new Set([...hofPairedPaths, ...poolValues])]
      : poolValues;
    const previewPool = randomSample(values, 20);
    pools.set(gallery.id, previewPool);
    // Repository clip paths (OTM, and Hall of Fame pairings) are served
    // directly; only asset IDs need signed URLs below.
    allAssetIds.push(...previewPool.filter((entry) => !(OTM_VIDEO_PATHS as readonly string[]).includes(entry)));
  }

  const uniqueAssetIds = [...new Set(allAssetIds)];
  const { data: assets } = uniqueAssetIds.length
    ? await supabase.from("media_assets").select("id, storage_bucket, storage_path")
        .in("id", uniqueAssetIds).eq("media_type", "VIDEO")
        .eq("visibility_state", "PUBLIC").eq("processing_state", "READY")
    : { data: [] };
  const signedById = new Map<string, string>();
  await Promise.all((assets ?? []).map(async (asset) => {
    const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 3600);
    if (data?.signedUrl) signedById.set(asset.id, data.signedUrl);
  }));

  const previewSources = new Map<string, string[]>();
  const otmPathSet = new Set<string>(OTM_VIDEO_PATHS);
  for (const gallery of GALLERY_COLLECTIONS) {
    const values = pools.get(gallery.id) ?? [];
    // Mixed pools (OTM repository paths, Hall of Fame paths + asset IDs,
    // plain asset IDs elsewhere) resolve entry by entry.
    const urls = values
      .map((entry) => (otmPathSet.has(entry) ? repositoryMediaUrl(entry) : signedById.get(entry) ?? ""))
      .filter(Boolean);
    previewSources.set(gallery.id, urls);
  }

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="gallery" />
      <GalleryInteractiveHeader showcaseVideos={showcaseVideos} />
      <div className="gallery-favorites-entry"><Link href="/gallery/favorites">♡ View your saved favorites →</Link></div>
      <GalleryDiscovery />
      <section className="member-gallery-grid" aria-label="Gallery collections">
        {GALLERY_COLLECTIONS.map((gallery) => {
          const slug = slugify(gallery.name);
          return (
            <GalleryCollectionPortal
              key={gallery.id}
              href={`/gallery/${slug}`}
              name={gallery.name}
              prestige={gallery.prestige === "HIGHEST"}
              accent={gallery.primaryAccent}
              highlight={gallery.secondaryAccent}
              previewSources={previewSources.get(gallery.id) ?? []}
            />
          );
        })}
        <GalleryCollectionPortal
          href="/gallery/video-showcase"
          name="Video Showcase"
          prestige={false}
          accent="#F59E0B"
          highlight="#FDE047"
          previewSources={showcaseVideos.map((v) => v.path)}
        />
      </section>
    </main>
  );
}
