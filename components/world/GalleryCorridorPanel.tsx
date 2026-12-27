import type { CSSProperties } from "react";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { GalleryAssetPreview } from "@/components/gallery/GalleryAssetPreview";
import { GALLERY_CORRIDORS } from "@/lib/world/galleries";
import { listRepositoryGalleryAssets } from "@/lib/gallery/repository-archive";

export async function GalleryCorridorPanel({ locationId, page = 1, supabase }: { locationId: string; page?: number; supabase: SupabaseClient }) {
  const corridor = GALLERY_CORRIDORS.find((item) => item.id === locationId);
  if (!corridor) {
    return (
      <section className="gallery-panel gallery-panel-unavailable">
        <p className="eyebrow">GALLERY · COLLECTIONS</p>
        <h2>Collection unavailable</h2>
        <p>This is not one of the ten permanent Gallery Wing corridors.</p>
      </section>
    );
  }

  const assets = await listRepositoryGalleryAssets(locationId);
  const { data: curatedItems } = await supabase
    .from("gallery_items")
    .select("id, media_asset_id, title, description, visibility_state, display_order")
    .eq("corridor_id", locationId)
    .eq("visibility_state", "PUBLIC")
    .order("display_order", { ascending: true })
    .limit(100);
  const curatedAssetIds = (curatedItems ?? []).map((item) => item.media_asset_id);
  const { data: curatedAssets } = curatedAssetIds.length
    ? await supabase
        .from("media_assets")
        .select("id, storage_bucket, storage_path, media_type, processing_state")
        .in("id", curatedAssetIds)
    : { data: [] };
  const curatedById = new Map((curatedAssets ?? []).map((asset) => [asset.id, asset]));
  const curatedPreviews = await Promise.all((curatedItems ?? []).map(async (item) => {
    const asset = curatedById.get(item.media_asset_id);
    if (!asset || asset.processing_state !== "READY") return null;
    const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 3600);
    if (!data?.signedUrl) return null;
    return { ...item, src: data.signedUrl, mediaType: asset.media_type === "VIDEO" ? "VIDEO" as const : "IMAGE" as const };
  }));
  const visibleCurated = curatedPreviews.filter((item): item is NonNullable<typeof item> => Boolean(item));
  const pageSize = 48;
  const pageCount = Math.max(1, Math.ceil(assets.length / pageSize));
  const currentPage = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  const visibleAssets = assets.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const style = {
    "--gallery-primary": corridor.primaryAccent,
    "--gallery-secondary": corridor.secondaryAccent,
  } as CSSProperties;

  return (
    <section
      className={`gallery-panel ${corridor.prestige === "HIGHEST" ? "gallery-panel-prestige" : ""}`}
      style={style}
      aria-labelledby="gallery-corridor-title"
    >
      <div className="gallery-panel-heading">
        <div>
          <p className="eyebrow">SECOND FLOOR · GALLERY WING</p>
          <h2 id="gallery-corridor-title">{corridor.name}</h2>
          <p>
            {corridor.prestige === "HIGHEST"
              ? "The highest distinction in the Gallery. Honoured works are preserved in the Hall of Fame."
              : `A permanent collection in the ${corridor.name} corridor.`}
          </p>
        </div>
        {corridor.prestige === "HIGHEST" ? (
          <span className="gallery-prestige-seal">HALL OF FAME</span>
        ) : null}
      </div>

      {assets.length > 0 ? (
        <>
          <p className="gallery-archive-count">{assets.length.toLocaleString("en-US")} ARCHIVED WORKS · REPOSITORY COLLECTION</p>
          <div className="gallery-item-grid">
            {visibleAssets.map((asset, index) => (
              <article className="gallery-item-card" key={asset.id}>
                <div className="gallery-item-art">
                  <GalleryAssetPreview
                    src={asset.src}
                    alt={`${corridor.name} exhibit ${asset.title}`}
                    mediaType={asset.mediaType}
                  />
                </div>
                <div className="gallery-item-copy">
                  <span className="gallery-item-number">EXHIBIT {String((currentPage - 1) * pageSize + index + 1).padStart(4, "0")}</span>
                  <h3>{asset.title}</h3>
                </div>
              </article>
            ))}
          </div>
          {pageCount > 1 ? (
            <nav className="gallery-pagination" aria-label="Gallery pages">
              <span>PAGE {currentPage} OF {pageCount}</span>
              <div>
                {currentPage > 1 ? <Link href={`?page=${currentPage - 1}`}>← Previous</Link> : <span aria-disabled="true">← Previous</span>}
                {currentPage < pageCount ? <Link href={`?page=${currentPage + 1}`}>Next →</Link> : <span aria-disabled="true">Next →</span>}
              </div>
            </nav>
          ) : null}
        </>
      ) : assets.length === 0 && visibleCurated.length === 0 ? (
        <div className="gallery-empty-state">
          <span className="gallery-empty-mark" aria-hidden="true">✧</span>
          <h3>This corridor awaits its first exhibition.</h3>
          <p>No repository works are currently assigned to this corridor. Its collection remains empty until its own media is added.</p>
        </div>
      ) : null}
      {visibleCurated.length > 0 ? (
        <section className="gallery-curated-section" aria-label="Curated gallery additions">
          <div className="gallery-curated-heading">
            <p className="eyebrow">CURATED ADDITIONS</p>
            <h3>Selected Exhibits</h3>
            <p>Additional works registered by the authorized Gallery Office. The repository archive above remains the primary collection.</p>
          </div>
          <div className="gallery-item-grid">
            {visibleCurated.map((item, index) => (
              <article className="gallery-item-card" key={item.id}>
                <div className="gallery-item-art">
                  <GalleryAssetPreview src={item.src} alt={item.title} mediaType={item.mediaType} />
                </div>
                <div className="gallery-item-copy">
                  <span className="gallery-item-number">CURATED {String(index + 1).padStart(3, "0")}</span>
                  <h3>{item.title}</h3>
                  {item.description ? <p>{item.description}</p> : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
