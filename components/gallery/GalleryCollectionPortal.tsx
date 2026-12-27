"use client";

import Link from "next/link";
import { useRef, useState, type CSSProperties } from "react";

export function GalleryCollectionPortal({
  href,
  name,
  prestige,
  accent,
  highlight,
  previewSources,
}: {
  href: string;
  name: string;
  prestige: boolean;
  accent: string;
  highlight: string;
  previewSources: string[];
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastIndexRef = useRef(-1);
  const [activePreview, setActivePreview] = useState("");
  function play() {
    if (!previewSources.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let next = Math.floor(Math.random() * previewSources.length);
    if (previewSources.length > 1 && next === lastIndexRef.current) {
      next = (next + 1 + Math.floor(Math.random() * (previewSources.length - 1))) % previewSources.length;
    }
    lastIndexRef.current = next;
    setActivePreview(previewSources[next]);
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.src = previewSources[next];
    video.load();
    void video.play().catch(() => {});
  }
  function stop() {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    setActivePreview("");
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
      {previewSources.length ? <video ref={videoRef} className="gallery-collection-portal-video" muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} /> : <span className="gallery-collection-portal-art" aria-hidden="true" />}
      <span className="workspace-card-kicker">{prestige ? "PRESTIGE COLLECTION" : "COLLECTION"}</span>
      <strong>{name}</strong>
      <span className="workspace-card-link">Enter collection ↗</span>
      {previewSources.length ? <span className="gallery-portal-hint">{activePreview ? "NOW PREVIEWING" : "HOVER TO PREVIEW"}</span> : null}
    </Link>
  );
}
