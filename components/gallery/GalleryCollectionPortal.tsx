"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { useClipRotation } from "@/components/portal/useClipRotation";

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
  const { videoA, videoB, onEnter, onLeave, hasVideo, multiple } = useClipRotation(previewSources);
  const [hovered, setHovered] = useState(false);
  const enter = () => { setHovered(true); onEnter(); };
  const leave = () => { setHovered(false); onLeave(); };

  return (
    <Link
      className="workspace-gallery-card gallery-collection-portal"
      href={href}
      style={{ "--gallery-accent": accent, "--gallery-highlight": highlight } as CSSProperties}
      onMouseEnter={enter}
      onMouseLeave={leave}
      onFocus={enter}
      onBlur={leave}
    >
      {hasVideo ? (
        <video ref={videoA} className="gallery-collection-portal-video" muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} style={{ visibility: "visible" }} />
      ) : (
        <span className="gallery-collection-portal-art" aria-hidden="true" />
      )}
      {hasVideo && multiple ? (
        <video ref={videoB} className="gallery-collection-portal-video" muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} style={{ visibility: "hidden" }} />
      ) : null}
      <span className="workspace-card-kicker">{prestige ? "PRESTIGE COLLECTION" : "COLLECTION"}</span>
      <strong>{name}</strong>
      <span className="workspace-card-link">Enter collection ↗</span>
      {hasVideo ? <span className="gallery-portal-hint">{hovered ? "NOW PREVIEWING" : "HOVER TO PREVIEW"}</span> : null}
    </Link>
  );
}
