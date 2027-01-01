"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

export function GalleryPortalCard({ previewSources, className = "" }: { previewSources: string[]; className?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastIndexRef = useRef<number>(-1);

  // Eagerly preload the first source so the first hover plays instantly
  useEffect(() => {
    if (!previewSources.length) return;
    const video = videoRef.current;
    if (!video) return;
    video.src = previewSources[0];
    video.load();
  }, [previewSources]);

  function playPreview() {
    if (!previewSources.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const video = videoRef.current;
    if (!video) return;

    let nextIndex = Math.floor(Math.random() * previewSources.length);
    if (previewSources.length > 1 && nextIndex === lastIndexRef.current) {
      nextIndex = (nextIndex + 1 + Math.floor(Math.random() * (previewSources.length - 1))) % previewSources.length;
    }
    lastIndexRef.current = nextIndex;
    video.pause();
    video.src = previewSources[nextIndex];
    video.load();
    void video.play().catch(() => {
      // The still Gallery artwork remains visible if playback is unavailable.
    });
  }

  function stopPreview() {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  return (
    <Link
      className={`workspace-feature-card gallery-portal-card ${className}`}
      href="/gallery"
      onMouseEnter={playPreview}
      onMouseLeave={stopPreview}
      onFocus={playPreview}
      onBlur={stopPreview}
    >
      {previewSources.length ? (
        <video
          ref={videoRef}
          className="gallery-portal-video"
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
          tabIndex={-1}
        />
      ) : (
        <span className="gallery-portal-art" aria-hidden="true" />
      )}
      <span className="eyebrow">COLLECTIONS</span>
      <h2>Gallery</h2>
      <p>Enter the collections and browse the images and films preserved in each.</p>
      <span className="workspace-card-link">Open Gallery ↗</span>
      {previewSources.length ? <span className="gallery-portal-hint">HOVER TO PREVIEW</span> : null}
    </Link>
  );
}
