"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { toggleRepositoryGalleryFavoriteAction } from "@/app/gallery/actions";

export type GalleryMediaItem = {
  id: string;
  src: string;
  title: string;
  type: "IMAGE" | "VIDEO";
  repositoryPath: string;
};

const INITIAL_LOAD = 50;
const LOAD_MORE = 50;

export function RepositoryGalleryViewer({
  items,
  favoritePaths,
  lastViewedPath,
}: {
  items: GalleryMediaItem[];
  favoritePaths: string[];
  lastViewedPath?: string | null;
}) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_LOAD);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [isSlideshow, setIsSlideshow] = useState(false);
  const viewerRef = useRef<HTMLDivElement>(null);
  const activeItem = activeIndex === null ? null : items[activeIndex];
  const favorites = new Set(favoritePaths);
  const resumeIndex = lastViewedPath ? items.findIndex((item) => item.repositoryPath === lastViewedPath) : -1;
  const hasMore = visibleCount < items.length;
  const visibleItems = items.slice(0, visibleCount);

  function openItem(index: number) {
    const item = items[index];
    if (!item) return;
    setActiveIndex(index);
    void fetch("/api/gallery/history", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ repositoryPath: item.repositoryPath, mediaKind: item.type }) }).catch(() => {});
  }

  const closeViewer = useCallback(() => {
    if (typeof document !== "undefined" && document.fullscreenElement === viewerRef.current) {
      void document.exitFullscreen().catch(() => {});
    }
    setIsSlideshow(false);
    setActiveIndex(null);
  }, []);

  const showPrevious = useCallback(() => {
    setActiveIndex((index) => index === null || items.length === 0 ? null : (index - 1 + items.length) % items.length);
  }, [items.length]);
  const showNext = useCallback(() => {
    setActiveIndex((index) => index === null || items.length === 0 ? null : (index + 1) % items.length);
  }, [items.length]);

  function enterFullscreen() {
    const viewer = viewerRef.current;
    if (viewer?.requestFullscreen) void viewer.requestFullscreen().catch(() => {});
  }

  useEffect(() => {
    if (!isSlideshow || activeIndex === null || items.length < 2) return;
    const timer = window.setInterval(() => {
      setActiveIndex((index) => index === null ? null : (index + 1) % items.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [isSlideshow, activeIndex, items.length]);

  useEffect(() => {
    if (activeIndex === null) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeViewer();
      if (event.key === "ArrowLeft") showPrevious();
      if (event.key === "ArrowRight") showNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, closeViewer, showNext, showPrevious]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + LOAD_MORE, items.length));
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, items.length]);

  const viewer = activeItem ? createPortal(
    <div
      ref={viewerRef}
      className="gallery-fullscreen-viewer"
      role="dialog"
      aria-modal="true"
      aria-label="Gallery media viewer"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeViewer();
      }}
    >
      <div className="gallery-viewer-topbar">
        <div><span>{activeItem.type === "VIDEO" ? "FILM" : "IMAGE"}</span><strong>{activeItem.title}</strong></div>
        <form action={toggleRepositoryGalleryFavoriteAction} className="gallery-viewer-favorite">
          <input type="hidden" name="repositoryPath" value={activeItem.repositoryPath} />
          <input type="hidden" name="mediaKind" value={activeItem.type} />
          <button type="submit" aria-pressed={favorites.has(activeItem.repositoryPath)}>
            {favorites.has(activeItem.repositoryPath) ? "♥ Saved" : "♡ Save"}
          </button>
        </form>
        <button type="button" className="gallery-viewer-control" onClick={() => setIsSlideshow((value) => !value)} aria-pressed={isSlideshow}>{isSlideshow ? "Pause" : "Slideshow"}</button>
        <button type="button" className="gallery-viewer-control" onClick={enterFullscreen}>⛶ Fullscreen</button>
        <span className="gallery-viewer-count">{(activeIndex! + 1).toLocaleString("en-IN")} / {items.length.toLocaleString("en-IN")}</span>
        <button type="button" className="gallery-viewer-close" onClick={closeViewer} aria-label="Close fullscreen viewer">×</button>
      </div>
      <button className="gallery-viewer-arrow gallery-viewer-previous" type="button" onClick={showPrevious} aria-label="Previous item">‹</button>
      <div className="gallery-viewer-stage" key={activeItem.id}>
        {activeItem.type === "VIDEO" ? (
          <video src={activeItem.src} controls autoPlay playsInline preload="auto" />
        ) : (
          <Image src={activeItem.src} alt={activeItem.title} fill priority sizes="100vw" />
        )}
      </div>
      <button className="gallery-viewer-arrow gallery-viewer-next" type="button" onClick={showNext} aria-label="Next item">›</button>
      <div className="gallery-viewer-bottom"><span>← → TO NAVIGATE</span><span>ESC TO CLOSE</span></div>
    </div>,
    document.body,
  ) : null;

  return (
    <>
      {resumeIndex >= 0 ? <div className="gallery-resume-bar"><span>CONTINUE WHERE YOU LEFT OFF · {items[resumeIndex].title}</span><button type="button" onClick={() => openItem(resumeIndex)}>Resume viewing ↗</button></div> : null}
      <div className="gallery-unified-grid" aria-label="All OTM gallery media">
        {visibleItems.map((item, pageIndex) => {
          const index = pageIndex;
          const isFavorite = favorites.has(item.repositoryPath);
          return (
            <div className={`gallery-unified-item ${pageIndex === 0 && item.type === "VIDEO" ? "gallery-unified-item-lead-film" : ""}`} key={item.id}>
              <button
                className="gallery-unified-card"
                type="button"
                onClick={() => openItem(index)}
                aria-label={`Open ${item.type.toLowerCase()}: ${item.title}`}
              >
                <span className="gallery-unified-thumb">
                  {item.type === "VIDEO" ? (
                    <>
                      <video src={item.src} muted playsInline loop={pageIndex === 0} autoPlay={pageIndex === 0} preload={pageIndex === 0 ? "metadata" : "none"} aria-hidden="true" />
                      <span className="gallery-video-mark" aria-hidden="true">▶</span>
                    </>
                  ) : (
                    <Image src={item.src} alt="" fill sizes="(max-width: 620px) 50vw, (max-width: 1000px) 33vw, 25vw" />
                  )}
                </span>
                <span className="gallery-unified-caption">
                  <span>{item.type === "VIDEO" ? "FILM" : "IMAGE"}</span>
                  <strong>{item.title}</strong>
                </span>
              </button>
              <form action={toggleRepositoryGalleryFavoriteAction} className="gallery-favorite-form">
                <input type="hidden" name="repositoryPath" value={item.repositoryPath} />
                <input type="hidden" name="mediaKind" value={item.type} />
                <button type="submit" aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"} aria-pressed={isFavorite}>
                  {isFavorite ? "♥" : "♡"}
                </button>
              </form>
            </div>
          );
        })}
      </div>

      <div className="gallery-infinite-scroll">
        {hasMore ? (
          <div ref={sentinelRef} className="gallery-load-more-sentinel">
            <span className="gallery-loading-indicator">Loading more items…</span>
          </div>
        ) : (
          <div className="gallery-all-loaded">
            All {items.length.toLocaleString("en-IN")} items loaded
          </div>
        )}
      </div>
      {viewer}
    </>
  );
}
