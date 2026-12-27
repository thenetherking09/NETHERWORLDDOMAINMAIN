import { readdir } from "node:fs/promises";
import path from "node:path";

export type RepositoryGalleryAsset = {
  id: string;
  title: string;
  src: string;
  mediaType: "IMAGE" | "VIDEO";
};

const ARCHIVE_ROOT = path.join(process.cwd(), "gallery");
const PUBLIC_PREFIX = "/gallery-archive";

function titleFromFilename(filename: string) {
  return filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
}

function publicAssetPath(relativePath: string) {
  return relativePath.split(path.sep).map(encodeURIComponent).join("/");
}

/**
 * The committed repository archive currently contains OTM exhibits only.
 * Other permanent corridors intentionally return an empty collection until
 * their own source material is added; no OTM media is copied into other halls.
 */
export async function listRepositoryGalleryAssets(
  corridorId: string,
): Promise<RepositoryGalleryAsset[]> {
  if (corridorId !== "SECOND_GALLERY_OTM") return [];

  const roots = [
    { directory: path.join(ARCHIVE_ROOT, "Images", "Otm 1-1000"), relative: "Images/Otm 1-1000", type: "IMAGE" as const },
    { directory: path.join(ARCHIVE_ROOT, "Images", "Otm 1001-2000"), relative: "Images/Otm 1001-2000", type: "IMAGE" as const },
    { directory: path.join(ARCHIVE_ROOT, "Clips", "Otm Clips"), relative: "Clips/Otm Clips", type: "VIDEO" as const },
  ];

  const groups = await Promise.all(roots.map(async (root) => {
    let entries;
    try {
      entries = await readdir(root.directory, { withFileTypes: true });
    } catch {
      return [] as RepositoryGalleryAsset[];
    }

    return entries
      .filter((entry) => entry.isFile())
      .filter((entry) => root.type === "IMAGE" ? /\.jpe?g$/i.test(entry.name) : /\.mp4$/i.test(entry.name))
      .map((entry) => {
        const relativePath = path.join(root.relative, entry.name);
        return {
          id: relativePath,
          title: titleFromFilename(entry.name),
          src: `${PUBLIC_PREFIX}/${publicAssetPath(relativePath)}`,
          mediaType: root.type,
        };
      });
  }));

  return groups.flat().sort((a, b) => {
    const aNumber = Number(a.title.match(/\d+/)?.[0] ?? 0);
    const bNumber = Number(b.title.match(/\d+/)?.[0] ?? 0);
    return aNumber - bNumber || a.title.localeCompare(b.title);
  });
}
