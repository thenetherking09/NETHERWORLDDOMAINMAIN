import Link from "next/link";
import Image from "next/image";
import { HoverPreviewVideo } from "@/components/gallery/HoverPreviewVideo";
import { createClient } from "@/lib/supabase/server";

function repositoryMediaUrl(path: string) {
  return "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/");
}

async function loadShowcaseVideos(): Promise<string[]> {
  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("site_content_settings")
    .select("setting_value")
    .eq("setting_key", "video_showcase_curated")
    .maybeSingle();

  if (settings?.setting_value && Array.isArray(settings.setting_value)) {
    return settings.setting_value as string[];
  }

  return [];
}

async function loadHallOfFameItems() {
  const supabase = await createClient();

  const { data: items } = await supabase
    .from("gallery_items")
    .select("id, title, media_asset_id, display_order")
    .eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME")
    .eq("visibility_state", "PUBLIC")
    .order("display_order", { ascending: true });

  if (!items?.length) return { items: [], urls: new Map<string, string>() };

  const assetIds = items.map((item) => item.media_asset_id);
  const { data: assets } = await supabase
    .from("media_assets")
    .select("id, storage_bucket, storage_path")
    .in("id", assetIds)
    .eq("media_type", "IMAGE")
    .eq("processing_state", "READY");

  const urls = new Map<string, string>();
  for (const asset of assets ?? []) {
    if (asset.storage_bucket === "repository") {
      urls.set(asset.id, repositoryMediaUrl(asset.storage_path));
    } else {
      const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 1800);
      if (data?.signedUrl) urls.set(asset.id, data.signedUrl);
    }
  }

  return { items, urls };
}

export async function ArchiveVisualDrawer() {
  const [videos, hofData] = await Promise.all([loadShowcaseVideos(), loadHallOfFameItems()]);

  return (
    <div className="oracle-archive-drawer">
      <section className="oracle-archive-section">
        <h3>Hall of Fame</h3>
        {hofData.items.length === 0 ? (
          <p>No items in the Hall of Fame yet.</p>
        ) : (
          <div className="oracle-hof-grid">
            {hofData.items.map((item) => {
              const url = hofData.urls.get(item.media_asset_id);
              return (
                <article key={item.id} className="oracle-hof-card">
                  {url ? (
                    <Image src={url} alt={item.title || "Hall of Fame"} loading="lazy" width={200} height={133} unoptimized />
                  ) : (
                    <div className="oracle-hof-placeholder">No preview</div>
                  )}
                  <span>{item.title || `Exhibit ${item.display_order}`}</span>
                </article>
              );
            })}
          </div>
        )}
        <Link href="/gallery/video-showcase" className="text-link">View Video Showcase →</Link>
      </section>

      <section className="oracle-archive-section">
        <h3>Video Showcase</h3>
        {videos.length === 0 ? (
          <p>No videos in the showcase yet.</p>
        ) : (
          <div className="oracle-video-grid">
            {videos.map((path) => (
              <article key={path} className="oracle-video-card">
                <HoverPreviewVideo
                  src={repositoryMediaUrl(path)}
                  label={path.split("/").pop()?.replace(/\.mp4$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim() ?? "Showcase video"}
                />
                <span>{path.split("/").pop()?.replace(/\.mp4$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim()}</span>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="oracle-archive-section">
        <h3>Collections</h3>
        <p>Browse all permanent collections in the Gallery.</p>
        <Link href="/gallery" className="text-link">Open Gallery →</Link>
      </section>
    </div>
  );
}
