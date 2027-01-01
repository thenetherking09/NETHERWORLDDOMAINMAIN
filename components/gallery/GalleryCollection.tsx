"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { GalleryAssetPreview } from "@/components/gallery/GalleryAssetPreview";
import { toggleRepositoryGalleryFavoriteAction } from "@/app/gallery/actions";
import { createClient } from "@/lib/supabase/client";

interface MediaAsset {
  id: string;
  storage_path: string;
  storage_bucket: string;
  media_type: string;
  processing_state: string;
}

function encodePath(path: string) {
  return path.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function getMediaSrc(asset: MediaAsset): string | undefined {
  if (asset.storage_bucket === "repository") {
    return `/api/gallery/repository-media/${encodePath(asset.storage_path)}`;
  }
  return undefined; // Will use signed URL for Supabase storage assets
}

interface GalleryItem {
  id: string;
  media_asset_id: string;
  title: string;
  description: string | null;
  visibility_state: string;
  display_order: number;
  created_at: string;
}

const INITIAL_LOAD = 50;
const LOAD_MORE = 50;

export function GalleryCollection({
  locationId,
  relatedVideoSrcByItem = {},
}: {
  locationId: string;
  relatedVideoSrcByItem?: Record<string, string>;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [signedUrls, setSignedUrls] = useState<Map<string, string>>(new Map());
  const sentinelRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);

  const loadItems = useCallback(async (offset: number, limit: number) => {
    try {
      const { data, error } = await supabase
        .from("gallery_items")
        .select("*")
        .eq("corridor_id", locationId)
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        console.error("Error loading gallery items:", error);
        return [];
      }

      return data || [];
    } catch (err) {
      console.error("Error loading gallery items:", err);
      return [];
    }
  }, [supabase, locationId]);

  const loadAssets = useCallback(async (assetIds: string[]) => {
    if (assetIds.length === 0) return [];
    try {
      const { data, error } = await supabase
        .from("media_assets")
        .select("*")
        .in("id", assetIds);

      if (error) {
        console.error("Error loading assets:", error);
        return [];
      }

      return data || [];
    } catch (err) {
      console.error("Error loading assets:", err);
      return [];
    }
  }, [supabase]);

  const generateSignedUrls = useCallback(async (assetList: MediaAsset[]) => {
    const newUrls = new Map<string, string>();
    await Promise.all(
      assetList
        .filter((asset) => asset.processing_state === "READY" && asset.storage_bucket !== "repository")
        .map(async (asset) => {
          try {
            const { data } = await supabase.storage
              .from(asset.storage_bucket)
              .createSignedUrl(asset.storage_path, 3600);
            if (data?.signedUrl) {
              newUrls.set(asset.id, data.signedUrl);
            }
          } catch (err) {
            console.error("Error generating signed URL:", err);
          }
        })
    );
    setSignedUrls((prev) => new Map([...prev, ...newUrls]));
  }, [supabase]);

  useEffect(() => {
    const initialLoad = async () => {
      setLoading(true);
      const initialItems = await loadItems(0, INITIAL_LOAD);
      setItems(initialItems);
      offsetRef.current = initialItems.length;
      setHasMore(initialItems.length >= INITIAL_LOAD);

      const assetIds = initialItems.map((item) => item.media_asset_id);
      const assetList = await loadAssets(assetIds);
      setAssets(assetList);
      await generateSignedUrls(assetList);

      setLoading(false);
    };

    initialLoad();
  }, [loadItems, loadAssets, generateSignedUrls]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      async (entries) => {
        if (entries[0].isIntersecting) {
          const moreItems = await loadItems(offsetRef.current, LOAD_MORE);
          if (moreItems.length > 0) {
            setItems((prev) => [...prev, ...moreItems]);
            offsetRef.current += moreItems.length;
            setHasMore(moreItems.length >= LOAD_MORE);

            const newAssetIds = moreItems.map((item) => item.media_asset_id);
            const newAssets = await loadAssets(newAssetIds);
            setAssets((prev) => [...prev, ...newAssets]);
            await generateSignedUrls(newAssets);
          } else {
            setHasMore(false);
          }
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadItems, loadAssets, generateSignedUrls]);

  const assetById = new Map(assets.map((asset) => [asset.id, asset]));

  return (
    <section className="gallery-panel">
      <div className="gallery-panel-heading">
        <div>
          <h2>Collection</h2>
          <p>{items.length} items loaded</p>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="gallery-item-grid">
          {items.map((item, index) => {
            const asset = assetById.get(item.media_asset_id);
            const repositorySrc = asset ? getMediaSrc(asset) : undefined;
            const signedUrl = asset ? signedUrls.get(asset.id) : undefined;
            const src = repositorySrc || signedUrl;

            return (
              <article className="gallery-item-card" key={item.id}>
                <div className="gallery-item-art">
                  {!asset ? (
                    <div className="gallery-item-placeholder">
                      <span>MEDIA RECORD MISSING</span>
                    </div>
                  ) : asset.processing_state !== "READY" ? (
                    <div className="gallery-item-placeholder">
                      <span>MEDIA PROCESSING</span>
                    </div>
                  ) : !src ? (
                    <div className="gallery-item-placeholder">
                      <span>PREVIEW UNAVAILABLE</span>
                    </div>
                  ) : (
                    <GalleryAssetPreview
                      src={src}
                      alt={item.title}
                      mediaType={asset.media_type === "VIDEO" ? "VIDEO" : "IMAGE"}
                    />
                  )}
                </div>
                {relatedVideoSrcByItem[item.id] ? (
                  <div className="gallery-item-paired-film">
                    <span className="gallery-item-number">PAIRED FILM</span>
                    <video src={relatedVideoSrcByItem[item.id]} controls playsInline preload="metadata" aria-label={`Film paired with ${item.title}`} />
                  </div>
                ) : null}
                <div className="gallery-item-copy">
                  <span className="gallery-item-number">
                    EXHIBIT {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3>{item.title}</h3>
                  {item.description ? <p>{item.description}</p> : null}
                </div>
                {asset ? (
                  <form action={toggleRepositoryGalleryFavoriteAction} className="gallery-favorite-form">
                    <input type="hidden" name="repositoryPath" value={"asset:" + item.media_asset_id} />
                    <input type="hidden" name="mediaKind" value={asset.media_type === "VIDEO" ? "VIDEO" : "IMAGE"} />
                    <button type="submit" aria-label="Add to favorites">♡</button>
                  </form>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : !loading ? (
        <div className="gallery-empty-state">
          <h3>No items in this collection yet.</h3>
        </div>
      ) : null}

      <div className="gallery-infinite-scroll">
        {hasMore ? (
          <div ref={sentinelRef} className="gallery-load-more-sentinel">
            <span className="gallery-loading-indicator">Loading more items…</span>
          </div>
        ) : (
          <div className="gallery-all-loaded">
            All {items.length} items loaded
          </div>
        )}
      </div>
    </section>
  );
}
