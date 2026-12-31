import type { CSSProperties } from "react";
import Link from "next/link";
import Image from "next/image";
import { GalleryAssetPreview } from "@/components/gallery/GalleryAssetPreview";
import { toggleRepositoryGalleryFavoriteAction } from "@/app/gallery/actions";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function GalleryCollection({
  supabase,
  locationId,
  page,
}: {
  supabase: SupabaseClient;
  locationId: string;
  page: number;
}) {
  const PAGE_SIZE = 36;
  const currentPage = Math.max(1, page);
  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const { data: corridor, error: corridorError } = await supabase
    .from("gallery_corridors")
    .select("display_name, primary_accent, secondary_accent, prestige, display_order")
    .eq("location_id", locationId)
    .maybeSingle();

  if (corridorError || !corridor) {
    return (
      <section className="gallery-panel gallery-panel-unavailable">
        <p className="eyebrow">GALLERY · COLLECTIONS</p>
        <h2>Gallery record unavailable</h2>
        <p>This collection&apos;s display record could not be loaded.</p>
      </section>
    );
  }

  const [{ data: items, error: itemsError, count: itemCount }, { data: featureSetting }, { data: savedFavorites }] = await Promise.all([
    supabase.from("gallery_items")
      .select("id, media_asset_id, title, description, visibility_state, display_order, created_at", { count: "exact" })
      .eq("corridor_id", locationId).order("display_order", { ascending: true })
      .order("created_at", { ascending: false }).range(from, to),
    supabase.from("site_content_settings").select("setting_key,setting_value")
      .in("setting_key", ["hall_of_fame_featured_item_id", "hall_of_fame_featured_repository_path"]),
    supabase.from("gallery_favorites").select("repository_path").eq("collection_code", locationId),
  ]);
  const featureSettings = new Map((featureSetting ?? []).map((setting) => [setting.setting_key, setting.setting_value]));
  const favoritePaths = new Set((savedFavorites ?? []).map((favorite) => favorite.repository_path));
  const featuredItemId = locationId === "SECOND_GALLERY_HALL_OF_FAME" && typeof featureSettings.get("hall_of_fame_featured_item_id") === "string"
    ? featureSettings.get("hall_of_fame_featured_item_id") as string : null;
  const featuredRepositoryPath = locationId === "SECOND_GALLERY_HALL_OF_FAME" && typeof featureSettings.get("hall_of_fame_featured_repository_path") === "string"
    ? featureSettings.get("hall_of_fame_featured_repository_path") as string : null;
  const featuredRepositoryUrl = featuredRepositoryPath
    ? "/api/gallery/repository-media/" + featuredRepositoryPath.split("/").map(encodeURIComponent).join("/")
    : null;
  const { data: relatedVideoSetting } = locationId === "SECOND_GALLERY_HALL_OF_FAME"
    ? await supabase.from("site_content_settings").select("setting_value").eq("setting_key", "hall_of_fame_related_videos").maybeSingle()
    : { data: null };
  const relatedVideoMap = relatedVideoSetting?.setting_value && typeof relatedVideoSetting.setting_value === "object" && !Array.isArray(relatedVideoSetting.setting_value)
    ? relatedVideoSetting.setting_value as Record<string, string> : {};

  const assetIds = (items ?? []).map((item) => item.media_asset_id);
  const { data: assets, error: assetsError } = assetIds.length
    ? await supabase
        .from("media_assets")
        .select("id, storage_bucket, storage_path, media_type, processing_state")
        .in("id", assetIds)
    : { data: [], error: null };
  const assetById = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  const visibleItemIds = new Set((items ?? []).map((item) => item.id));
  const visibleRelatedVideoMap = Object.fromEntries(Object.entries(relatedVideoMap).filter(([itemId]) => visibleItemIds.has(itemId)));
  const relatedVideoIds = [...new Set(Object.values(visibleRelatedVideoMap))];
  const { data: relatedVideoAssets } = relatedVideoIds.length
    ? await supabase.from("media_assets").select("id, storage_bucket, storage_path")
        .in("id", relatedVideoIds).eq("media_type", "VIDEO").eq("visibility_state", "PUBLIC").eq("processing_state", "READY")
    : { data: [] };
  const relatedVideoUrlByItemId = new Map<string, string>();
  await Promise.all((relatedVideoAssets ?? []).map(async (asset) => {
    const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 3600);
    if (data?.signedUrl) {
      for (const [itemId, videoId] of Object.entries(visibleRelatedVideoMap)) {
        if (videoId === asset.id) relatedVideoUrlByItemId.set(itemId, data.signedUrl);
      }
    }
  }));
  const signedUrlById = new Map<string, string>();
  const signedUrlErrors = new Map<string, string>();
  await Promise.all(
    (assets ?? [])
      .filter((asset) => asset.processing_state === "READY")
      .map(async (asset) => {
        const { data, error } = await supabase.storage
          .from(asset.storage_bucket)
          .createSignedUrl(asset.storage_path, 3600);
        if (data?.signedUrl) signedUrlById.set(asset.id, data.signedUrl);
        if (error) signedUrlErrors.set(asset.id, error.message);
      }),
  );

  const totalPages = Math.max(1, Math.ceil((itemCount ?? 0) / PAGE_SIZE));
  const style = {
    "--gallery-primary": corridor.primary_accent,
    "--gallery-secondary": corridor.secondary_accent,
  } as CSSProperties;

  return (
    <section
      className={`gallery-panel ${corridor.prestige === "HIGHEST" ? "gallery-panel-prestige" : ""}`}
      style={style}
      aria-labelledby="gallery-corridor-title"
    >
      <div className="gallery-panel-heading">
        <div>
          <p className="eyebrow">GALLERY · PERMANENT COLLECTION</p>
          <h2 id="gallery-corridor-title">{corridor.display_name}</h2>
          <p>
            {corridor.prestige === "HIGHEST"
              ? "The highest distinction in the Gallery. Featured works are preserved in the Hall of Fame."
              : "A permanent collection in your Gallery."}
          </p>
        </div>
        {corridor.prestige === "HIGHEST" ? (
          <span className="gallery-prestige-seal">HALL OF FAME</span>
        ) : null}
      </div>

      {featuredRepositoryUrl ? (
        <article className="gallery-hof-repository-feature">
          <span className="gallery-item-number">FEATURED HALL OF FAME WORK</span>
          <div className="gallery-hof-repository-art">
            <Image src={featuredRepositoryUrl} alt="Featured Hall of Fame repository image" width={640} height={480} unoptimized style={{ width: '100%', height: 'auto' }} />
          </div>
          <h3>{featuredRepositoryPath?.split("/").pop()?.replace(/\.jpg$/i, "").replace(/-/g, " ") ?? "Featured work"}</h3>
        </article>
      ) : null}
      {itemsError ? (
        <p className="auth-error" role="alert">
          Gallery items could not be retrieved. Check the gallery_items read policy and database connection.
        </p>
      ) : assetsError ? (
        <p className="auth-error" role="alert">
          Gallery entries were found, but their media records could not be retrieved. Check the media_assets read policy.
        </p>
      ) : items && items.length > 0 ? (
        <div className="gallery-item-grid">
          {items.map((item, index) => (
            <article className={item.id === featuredItemId ? "gallery-item-card gallery-item-featured" : "gallery-item-card"} key={item.id}>
              <div className="gallery-item-art">
                {(() => {
                  const asset = assetById.get(item.media_asset_id);
                  const signedUrl = signedUrlById.get(item.media_asset_id);
                  if (!asset) {
                    return (
                      <div className="gallery-item-placeholder" role="img" aria-label="Media record unavailable">
                        <span>MEDIA RECORD MISSING</span>
                        <small>The exhibit points to a media asset that no longer exists.</small>
                      </div>
                    );
                  }
                  if (asset.processing_state !== "READY") {
                    return (
                      <div className="gallery-item-placeholder" role="status">
                        <span>MEDIA PROCESSING</span>
                        <small>This exhibit is not ready to preview yet.</small>
                      </div>
                    );
                  }
                  if (!signedUrl) {
                    return (
                      <div className="gallery-item-placeholder" role="img" aria-label="Media preview unavailable">
                        <span>PREVIEW UNAVAILABLE</span>
                        <small>{signedUrlErrors.has(asset.id)
                          ? "Storage could not create a preview link. Check the object path and Storage read policy."
                          : "No preview link was returned for this media file."}</small>
                      </div>
                    );
                  }
                  return (
                    <GalleryAssetPreview
                      src={signedUrl}
                      alt={item.title}
                      mediaType={asset.media_type === "VIDEO" ? "VIDEO" : "IMAGE"}
                    />
                  );
                })()}
              </div>
              {relatedVideoUrlByItemId.get(item.id) ? (
                <div className="gallery-related-video">
                  <span className="gallery-item-number">RELATED FILM</span>
                  <video src={relatedVideoUrlByItemId.get(item.id)} controls playsInline preload="metadata" aria-label={"Video related to " + item.title} />
                </div>
              ) : null}
              <div className="gallery-item-copy">
                <span className="gallery-item-number">{item.id === featuredItemId ? "HALL OF FAME FEATURE" : `EXHIBIT ${String(from + index + 1).padStart(2, "0")}`}</span>
                <h3>{item.title}</h3>
                {item.description ? <p>{item.description}</p> : null}
                {item.visibility_state !== "PUBLIC" ? (
                  <span className="gallery-item-status">{item.visibility_state}</span>
                ) : null}
              </div>
              {assetById.get(item.media_asset_id) ? <form action={toggleRepositoryGalleryFavoriteAction} className="gallery-favorite-form">
                <input type="hidden" name="repositoryPath" value={"asset:" + item.media_asset_id} />
                <input type="hidden" name="mediaKind" value={assetById.get(item.media_asset_id)?.media_type === "VIDEO" ? "VIDEO" : "IMAGE"} />
                <button type="submit" aria-label={favoritePaths.has("asset:" + item.media_asset_id) ? "Remove from favorites" : "Add to favorites"} aria-pressed={favoritePaths.has("asset:" + item.media_asset_id)}>
                  {favoritePaths.has("asset:" + item.media_asset_id) ? "♥" : "♡"}
                </button>
              </form> : null}
            </article>
          ))}
        </div>
      ) : featuredRepositoryUrl ? null : (
        <div className="gallery-empty-state">
          <span className="gallery-empty-mark" aria-hidden="true">✧</span>
          <h3>This collection awaits its first exhibition.</h3>
          <p>No works are currently displayed here. This collection is ready for its first works.</p>
        </div>
      )}
      {(itemCount ?? 0) > PAGE_SIZE ? (
        <nav className="gallery-repository-pagination" aria-label="Collection pages">
          <span>{(itemCount ?? 0).toLocaleString("en-IN")} EXHIBITS · PAGE {currentPage} OF {totalPages}</span>
          <div>
            {currentPage > 1 ? <Link href={`?page=${currentPage - 1}`}>← Previous</Link> : <span />}
            {currentPage < totalPages ? <Link href={`?page=${currentPage + 1}`}>Next →</Link> : <span />}
          </div>
        </nav>
      ) : null}
    </section>
  );
}
