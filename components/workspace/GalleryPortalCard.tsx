"use client";

import Link from "next/link";
import { useClipRotation } from "@/components/portal/useClipRotation";

export function GalleryPortalCard({
  previewSources,
  className = "",
  preloadImmediately = false,
}: {
  previewSources: string[];
  className?: string;
  /** Main Landing portal: start loading the first hover clip as soon as the page opens. */
  preloadImmediately?: boolean;
}) {
  const { videoA, videoB, onEnter, onLeave, hasVideo, multiple } = useClipRotation(previewSources, { preloadImmediately });

  return (
    <Link
      className={`workspace-feature-card gallery-portal-card ${className}`}
      href="/gallery"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onFocus={onEnter}
      onBlur={onLeave}
    >
      {hasVideo ? (
        <video
          ref={videoA}
          className="gallery-portal-video"
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          tabIndex={-1}
          style={{ visibility: "visible" }}
        />
      ) : (
        <span className="gallery-portal-art" aria-hidden="true" />
      )}
      {hasVideo && multiple ? (
        <video
          ref={videoB}
          className="gallery-portal-video"
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          tabIndex={-1}
          style={{ visibility: "hidden" }}
        />
      ) : null}
      <span className="eyebrow">COLLECTIONS</span>
      <h2>Gallery</h2>
      <p>Enter the collections and browse the images and films preserved in each.</p>
      <span className="workspace-card-link">Open Gallery ↗</span>
      {hasVideo ? <span className="gallery-portal-hint">HOVER TO PREVIEW</span> : null}
    </Link>
  );
}
