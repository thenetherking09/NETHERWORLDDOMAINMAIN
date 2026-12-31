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
  const { data: settings } = await supabase.from("site_content_settings")
    .select("setting_key, setting_value").in("setting_key", settingKeys);
  const settingByKey = new Map((settings ?? []).map((setting) => [setting.setting_key, setting.setting_value]));
  const pools = new Map<string, string[]>();
  const allAssetIds: string[] = [];
  for (const gallery of GALLERY_COLLECTIONS) {
    const slug = slugify(gallery.name).replace(/-/g, "_");
    const poolValue = settingByKey.get(`gallery_hover_video_${slug}_asset_ids`);
    const legacyValue = settingByKey.get(`gallery_hover_video_${slug}_asset_id`);
    const values = Array.isArray(poolValue)
      ? poolValue.filter((value): value is string => typeof value === "string")
      : typeof legacyValue === "string" && legacyValue ? [legacyValue] : [];
    const previewPool = randomSample(values, 20);
    pools.set(gallery.id, previewPool);
    if (gallery.id !== "SECOND_GALLERY_OTM") allAssetIds.push(...previewPool);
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
  for (const gallery of GALLERY_COLLECTIONS) {
    const values = pools.get(gallery.id) ?? [];
    const urls = gallery.id === "SECOND_GALLERY_OTM"
      ? values.filter((path) => OTM_VIDEO_PATHS.includes(path as typeof OTM_VIDEO_PATHS[number])).map(repositoryMediaUrl)
      : values.map((id) => signedById.get(id) ?? "").filter(Boolean);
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
        <a className="gallery-collection-portal" href="/gallery/video-showcase" style={{ borderColor: "#F59E0B", background: "linear-gradient(135deg, rgba(245,158,11,0.08), rgba(0,0,0,0.4))" }}>
          <div className="gallery-portal-accent" style={{ background: "#F59E0B" }} />
          <div className="gallery-portal-preview" aria-hidden="true">
            <div className="gallery-portal-preview-placeholder">VIDEO</div>
          </div>
          <div className="gallery-portal-copy">
            <span className="gallery-portal-name">VIDEO SHOWCASE</span>
            <span className="gallery-portal-tagline">Curated edits from the collections.</span>
          </div>
        </a>
      </section>
    </main>
  );
}
