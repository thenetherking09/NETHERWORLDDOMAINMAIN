import { RepositoryGalleryViewer, type GalleryMediaItem } from "@/components/gallery/RepositoryGalleryViewer";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

const IMAGE_COUNT = 1400;

function encodePath(path: string) {
  return path.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function repositoryMediaUrl(path: string) {
  return `/api/gallery/repository-media/${encodePath(path)}`;
}

function displayName(path: string) {
  const filename = path.split("/").pop() ?? path;
  return filename.replace(/\\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\\s+/g, " ").trim();
}

export async function RepositoryGalleryCollection({ page, supabase }: { page: number; supabase: import("@supabase/supabase-js").SupabaseClient }) {
  const imageItems: GalleryMediaItem[] = Array.from({ length: IMAGE_COUNT }, (_, index) => {
    const number = index + 1;
    const folder = number <= 1000 ? "Otm 1-1000" : "Otm 1001-2000";
    const path = `gallery/Images/${folder}/${number}.jpg`;
    return {
      id: `image-${number}`,
      repositoryPath: path,
      src: repositoryMediaUrl(path),
      title: `OTM Image ${String(number).padStart(4, "0")}`,
      type: "IMAGE" as const,
    };
  });
  const videoItems: GalleryMediaItem[] = OTM_VIDEO_PATHS.map((path, index) => ({
    id: `video-${index + 1}`,
    repositoryPath: path,
    src: repositoryMediaUrl(path),
    title: displayName(path),
    type: "VIDEO" as const,
  }));
  // Lead with one featured repository clip, then show the image exhibition.
  // Remaining films follow the images in the same continuous fullscreen viewer.
  const items: GalleryMediaItem[] = [
    ...(videoItems.length ? [videoItems[0]] : []),
    ...imageItems,
    ...videoItems.slice(1),
  ];

  const [{ data: favorites }, { data: claims }] = await Promise.all([
    supabase.from("gallery_favorites").select("repository_path").eq("collection_code", "OTM"),
    supabase.auth.getClaims(),
  ]);
  const favoritePaths = (favorites ?? []).map((favorite) => favorite.repository_path);
  const memberId = claims?.claims?.sub;
  const { data: lastView } = memberId
    ? await supabase.from("gallery_view_history").select("repository_path").eq("member_id", memberId).eq("collection_code", "OTM").order("viewed_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };

  return (
    <section className="gallery-panel gallery-repository-panel" aria-labelledby="gallery-corridor-title">
      <div className="gallery-panel-heading">
        <div>
          <p className="eyebrow">GALLERY · OTM COLLECTION</p>
          <h2 id="gallery-corridor-title">OTM</h2>
          <p>One continuous exhibition of every image and film, together in a single viewer.</p>
        </div>
        <span className="gallery-repository-count">{items.length.toLocaleString("en-IN")} ITEMS</span>
      </div>
      <RepositoryGalleryViewer items={items} page={page} favoritePaths={favoritePaths} lastViewedPath={lastView?.repository_path ?? null} />
    </section>
  );
}
