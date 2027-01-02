"use client";

import { useClipRotation } from "@/components/portal/useClipRotation";

/*
 * Landing Featured Video preview.
 *
 * One cinematic player fed by every admin-selected featured clip:
 *   - it autoplays (muted, looping) as soon as the Landing page loads;
 *   - hovering or focusing it swaps in the next buffered clip, so the
 *     video changes on hover — the same behaviour as the Gallery portals;
 *   - no title/caption is ever shown under the player.
 */

export function FeaturedVideoPreview({
  videos,
  onReady,
}: {
  videos: { src: string; title: string }[];
  /** Fired once playback starts, so the Gallery portal preload can wait its turn. */
  onReady?: () => void;
}) {
  const sources = videos.map((video) => video.src);
  const { videoA, videoB, onEnter, onLeave, hasVideo, multiple } = useClipRotation(sources, {
    preloadImmediately: true,
  });

  if (!hasVideo) return null;

  return (
    <div
      className="domain-featured-video-preview"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onFocus={onEnter}
      onBlur={onLeave}
      aria-label="Featured video preview"
    >
      <video
        ref={videoA}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
        style={{ visibility: "visible" }}
        onPlaying={() => onReady?.()}
      />
      {multiple ? (
        <video
          ref={videoB}
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          tabIndex={-1}
          style={{ visibility: "hidden" }}
          onPlaying={() => onReady?.()}
        />
      ) : null}
      {multiple ? (
        <span className="hover-preview-hint" aria-hidden="true">
          HOVER TO CHANGE VIDEO
        </span>
      ) : null}
    </div>
  );
}
