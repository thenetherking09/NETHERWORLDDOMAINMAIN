"use client";

import Link from "next/link";
import { useRef, type CSSProperties } from "react";

export function GalleryCollectionPortal({
  href,
  name,
  prestige,
  accent,
  highlight,
  previewSrc,
}: {
  href: string;
  name: string;
  prestige: boolean;
  accent: string;
  highlight: string;
  previewSrc: string | null;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  function play() {
    if (!previewSrc || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    void videoRef.current?.play().catch(() => {});
  }
  function stop() {
    const video = videoRef.current;
    if (video) { video.pause(); video.currentTime = 0; }
  }
  return (
    <Link
      className="workspace-gallery-card gallery-collection-portal"
      href={href}
      style={{ "--gallery-accent": accent, "--gallery-highlight": highlight } as CSSProperties}
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
    >
      {previewSrc ? <video ref={videoRef} className="gallery-collection-portal-video" src={previewSrc} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} /> : <span className="gallery-collection-portal-art" aria-hidden="true" />}
      <span className="workspace-card-kicker">{prestige ? "PRESTIGE COLLECTION" : "COLLECTION"}</span>
      <strong>{name}</strong>
      <span className="workspace-card-link">Enter collection ↗</span>
      {previewSrc ? <span className="gallery-portal-hint">HOVER TO PREVIEW</span> : null}
    </Link>
  );
}
