import type { Metadata } from "next";
import Link from "next/link";
import { RepositoryGalleryViewer, type GalleryMediaItem } from "@/components/gallery/RepositoryGalleryViewer";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Saved Gallery Favorites | Netherworld Domain" };

const IMAGE_PATH = /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/(?:[1-9]|[1-9][0-9]{1,3}|1[0-3][0-9]{2}|1400)\.jpg$/;
const ASSET_PATH = /^asset:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;

function mediaUrl(path: string) {
  return "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/");
}
function titleFor(path: string) {
  return (path.split("/").pop() ?? path).replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
}

export default async function GalleryFavoritesPage({ searchParams }: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ supabase, profile, memberId }, query] = await Promise.all([requireActiveMember(), searchParams]);
  const { data: rows, error } = await supabase.from("gallery_favorites")
    .select("repository_path,media_kind,collection_code")
    .eq("member_id", memberId).order("created_at", { ascending: false });
  const favorites = rows ?? [];
  const assetIds = favorites.map((row) => ASSET_PATH.exec(row.repository_path)?.[1]).filter((id): id is string => Boolean(id));
  const [{ data: exhibits }, { data: assets }] = assetIds.length ? await Promise.all([
    supabase.from("gallery_items").select("media_asset_id,title,corridor_id").in("media_asset_id", assetIds).eq("visibility_state", "PUBLIC"),
    supabase.from("media_assets").select("id,storage_bucket,storage_path,media_type,visibility_state,processing_state,title").in("id", assetIds),
  ]) : [{ data: [] }, { data: [] }];
  const exhibitByAsset = new Map((exhibits ?? []).map((item) => [item.media_asset_id, item]));
  const assetById = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  const signedById = new Map<string, string>();
  await Promise.all((assets ?? []).filter((asset) => asset.visibility_state === "PUBLIC" && asset.processing_state === "READY")
    .map(async (asset) => {
      const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 3600);
      if (data?.signedUrl) signedById.set(asset.id, data.signedUrl);
    }));
  const items: GalleryMediaItem[] = favorites.flatMap((row) => {
    const path = row.repository_path;
    if (row.collection_code === "OTM" && (row.media_kind === "IMAGE" ? IMAGE_PATH.test(path) : OTM_VIDEO_PATHS.includes(path as typeof OTM_VIDEO_PATHS[number]))) {
      return [{ id: path, repositoryPath: path, src: mediaUrl(path), title: titleFor(path), type: row.media_kind as "IMAGE" | "VIDEO" }];
    }
    const assetId = ASSET_PATH.exec(path)?.[1];
    if (!assetId) return [];
    const asset = assetById.get(assetId);
    const exhibit = exhibitByAsset.get(assetId);
    const src = signedById.get(assetId);
    if (!asset || !exhibit || !src || asset.media_type !== row.media_kind) return [];
    return [{ id: path, repositoryPath: path, src, title: exhibit.title || asset.title || "Gallery exhibit", type: asset.media_type as "IMAGE" | "VIDEO" }];
  });
  const parsedPage = Number(query.page);
  const page = Number.isFinite(parsedPage) ? Math.max(1, Math.floor(parsedPage)) : 1;
  const { data: lastView } = await supabase.from("gallery_view_history").select("repository_path")
    .eq("member_id", memberId).eq("collection_code", "OTM").order("viewed_at", { ascending: false }).limit(1).maybeSingle();

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="gallery" />
      <div className="member-page-backlink"><Link className="text-link" href="/gallery">← All collections</Link></div>
      <div className="member-page-content">
        {error ? <p className="auth-error" role="alert">Your saved Gallery favorites could not be loaded.</p> : items.length ? (
          <section className="gallery-panel gallery-repository-panel" aria-labelledby="gallery-favorites-title">
            <div className="gallery-panel-heading">
              <div><p className="eyebrow">YOUR PERSONAL COLLECTION</p><h2 id="gallery-favorites-title">Saved favorites</h2><p>Images and films you have saved across the Gallery.</p></div>
              <span className="gallery-repository-count">{items.length.toLocaleString("en-IN")} SAVED</span>
            </div>
            <RepositoryGalleryViewer items={items} page={page} favoritePaths={items.map((item) => item.repositoryPath)} lastViewedPath={lastView?.repository_path ?? null} />
          </section>
        ) : (
          <section className="gallery-panel gallery-panel-unavailable">
            <p className="eyebrow">YOUR PERSONAL COLLECTION</p><h2>Saved favorites</h2>
            <p>You have not saved any Gallery images or films yet. Use the heart on an exhibit to save it here.</p>
            <Link className="text-link" href="/gallery">Explore Gallery →</Link>
          </section>
        )}
      </div>
    </main>
  );
}
