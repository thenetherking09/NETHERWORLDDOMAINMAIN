import Link from "next/link";
import { GalleryAssetPreview } from "@/components/gallery/GalleryAssetPreview";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

const REPOSITORY = "thenetherking09/NETHERWORLDDOMAINMAIN";
const BRANCH = "main";
const IMAGE_COUNT = 1400;
const IMAGE_PAGE_SIZE = 48;
const VIDEO_PAGE_SIZE = 12;

type View = "images" | "videos";

function encodePath(path: string) {
  return path.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function imagePath(number: number) {
  const folder = number <= 1000 ? "Otm 1-1000" : "Otm 1001-2000";
  return `gallery/Images/${folder}/${number}.jpg`;
}

function repositoryMediaUrl(path: string, lfs = false) {
  const encoded = encodePath(path);
  return lfs
    ? `https://media.githubusercontent.com/media/${REPOSITORY}/${BRANCH}/${encoded}`
    : `https://raw.githubusercontent.com/${REPOSITORY}/${BRANCH}/${encoded}`;
}

function displayName(path: string) {
  const filename = path.split("/").pop() ?? path;
  return filename.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
}

export function RepositoryGalleryCollection({ view, page }: { view: View; page: number }) {
  const pageSize = view === "images" ? IMAGE_PAGE_SIZE : VIDEO_PAGE_SIZE;
  const total = view === "images" ? IMAGE_COUNT : OTM_VIDEO_PATHS.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  const start = (currentPage - 1) * pageSize;
  const images = view === "images"
    ? Array.from({ length: Math.max(0, Math.min(pageSize, IMAGE_COUNT - start)) }, (_, index) => start + index + 1)
    : [];
  const videos = view === "videos" ? OTM_VIDEO_PATHS.slice(start, start + pageSize) : [];

  return (
    <section className="gallery-panel gallery-repository-panel" aria-labelledby="gallery-corridor-title">
      <div className="gallery-panel-heading">
        <div>
          <p className="eyebrow">GALLERY · EXISTING REPOSITORY MEDIA</p>
          <h2 id="gallery-corridor-title">OTM</h2>
          <p>Browse the image archive and video clips already stored with the application.</p>
        </div>
        <span className="gallery-repository-count">{total.toLocaleString("en-IN")} {view === "images" ? "IMAGES" : "VIDEOS"}</span>
      </div>

      <nav className="gallery-repository-tabs" aria-label="Media type">
        <Link href="/gallery/otm?view=images&page=1" aria-current={view === "images" ? "page" : undefined} className={view === "images" ? "is-active" : ""}>Images · {IMAGE_COUNT.toLocaleString("en-IN")}</Link>
        <Link href="/gallery/otm?view=videos&page=1" aria-current={view === "videos" ? "page" : undefined} className={view === "videos" ? "is-active" : ""}>Videos · {OTM_VIDEO_PATHS.length.toLocaleString("en-IN")}</Link>
      </nav>

      {view === "images" ? (
        <div className="gallery-repository-grid">
          {images.map((number) => {
            const path = imagePath(number);
            return (
              <article className="gallery-repository-card" key={number}>
                <div className="gallery-repository-media">
                  <GalleryAssetPreview src={repositoryMediaUrl(path)} alt={`OTM image ${number}`} mediaType="IMAGE" />
                </div>
                <div className="gallery-repository-caption"><span>IMAGE {String(number).padStart(4, "0")}</span></div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="gallery-repository-grid gallery-repository-video-grid">
          {videos.map((path) => {
            const filename = path.split("/").pop() ?? path;
            return (
              <article className="gallery-repository-card" key={path}>
                <div className="gallery-repository-media gallery-repository-video">
                  <GalleryAssetPreview src={repositoryMediaUrl(path, true)} alt={displayName(path)} mediaType="VIDEO" />
                </div>
                <div className="gallery-repository-caption"><span>{displayName(path)}</span></div>
              </article>
            );
          })}
        </div>
      )}

      <div className="gallery-repository-pagination">
        <span>Page {currentPage} of {pageCount}</span>
        <div>
          {currentPage > 1 ? <Link href={`/gallery/otm?view=${view}&page=${currentPage - 1}`}>← Previous</Link> : <span />}
          {currentPage < pageCount ? <Link href={`/gallery/otm?view=${view}&page=${currentPage + 1}`}>Next →</Link> : <span />}
        </div>
      </div>
    </section>
  );
}
