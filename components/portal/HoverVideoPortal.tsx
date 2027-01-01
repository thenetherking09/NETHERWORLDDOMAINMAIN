"use client";
import Link from "next/link";
import { useRef } from "react";
type Props = { href: string; title: string; subtitle: string; mark: string; previewSources: string[] };
export function HoverVideoPortal({ href, title, subtitle, mark, previewSources }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sourceIndex = useRef(-1);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function startPreview() {
    const video = videoRef.current;
    if (!video || previewSources.length === 0) return;
    // Small delay to avoid false triggers from quick mouse passes
    hoverTimer.current = setTimeout(() => {
      let nextIndex = Math.floor(Math.random() * previewSources.length);
      if (previewSources.length > 1 && nextIndex === sourceIndex.current) nextIndex = (nextIndex + 1) % previewSources.length;
      sourceIndex.current = nextIndex;
      video.src = previewSources[nextIndex];
      video.preload = "auto";
      video.load();
      void video.play().catch(() => {});
    }, 150);
  }
  function stopPreview() {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.removeAttribute("src");
    video.preload = "metadata";
    video.load();
  }
  return (
    <Link className="og-portal og-portal-video" href={href} onMouseEnter={startPreview} onMouseLeave={stopPreview} onFocus={startPreview} onBlur={stopPreview}>
      {previewSources.length > 0 ? <video ref={videoRef} className="og-portal-preview" muted loop playsInline preload="metadata" aria-hidden="true" /> : null}
      <span className="og-portal-content">
        <span className="og-portal-mark" aria-hidden="true">{mark}</span>
        <span className="og-portal-title">{title}</span>
        <span className="og-portal-subtitle">{subtitle}</span>
      </span>
      <span className="og-portal-arrow" aria-hidden="true">↗</span>
    </Link>
  );
}
