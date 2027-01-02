"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FocusEvent } from "react";

/*
 * Hover-preview video, shared by every Video Showcase surface and by the
 * Hall of Fame paired films.
 *
 * Behaviour mirrors the Gallery portals (see useClipRotation):
 *   - a muted, looping preview plays automatically while the video is on
 *     screen and pauses when it scrolls away;
 *   - hovering or focusing the video restarts the preview from the beginning
 *     (after a short debounce, so quick mouse passes do not flicker);
 *   - moving away leaves the muted preview running while it stays on screen,
 *     just like a portal's idle clip.
 *
 * Native controls stay available. As soon as the member unmutes, playback is
 * handed over to them: looping stops and the automatic preview no longer
 * restarts or resumes the film.
 */

const HOVER_DEBOUNCE_MS = 120;

type Props = {
  src: string;
  label: string;
  className?: string;
  videoClassName?: string;
  videoStyle?: CSSProperties;
  controls?: boolean;
  showHint?: boolean;
};

export function HoverPreviewVideo({
  src,
  label,
  className = "",
  videoClassName,
  videoStyle,
  controls = true,
  showHint = true,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const visibleRef = useRef(false);
  const soundOnRef = useRef(false);
  const userPausedRef = useRef(false);
  const programmaticPauseRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(false);

  const reducedMotion = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const pausePreview = useCallback((video: HTMLVideoElement) => {
    if (video.paused) return;
    programmaticPauseRef.current = true;
    video.pause();
    // The pause event is queued ahead of this timer, so the flag is still
    // set when onPause runs and can tell our pause from a member's.
    window.setTimeout(() => {
      programmaticPauseRef.current = false;
    }, 0);
  }, []);

  const playPreview = useCallback(
    (restart = false) => {
      const video = videoRef.current;
      if (!video || reducedMotion()) return;
      // The member paused with sound on purpose; do not override them.
      if (soundOnRef.current && userPausedRef.current) return;
      // Set the muted property directly (React's muted prop alone does not
      // reliably do so, which makes browsers block muted autoplay).
      if (!soundOnRef.current) video.muted = true;
      if (restart && video.muted) {
        try {
          video.currentTime = 0;
        } catch {
          // Metadata has not loaded yet; playing from the start anyway.
        }
      }
      if (video.paused) void video.play().catch(() => {});
    },
    [],
  );

  // Autoplay the muted preview only while the video is on screen, like the portals.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (typeof IntersectionObserver === "undefined") {
      playPreview();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        visibleRef.current = entry.isIntersecting;
        if (entry.isIntersecting) playPreview();
        else pausePreview(video);
      },
      { rootMargin: "200px" },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [playPreview, pausePreview]);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const handleEnter = useCallback(() => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => playPreview(true), HOVER_DEBOUNCE_MS);
  }, [playPreview]);

  const handleLeave = useCallback(() => {
    clearTimeout(hoverTimer.current);
    const video = videoRef.current;
    if (!video) return;
    // With sound on, stop when the pointer moves away so audio never plays
    // unseen. A muted preview keeps running while on screen (portal-style).
    if (soundOnRef.current || !visibleRef.current) pausePreview(video);
  }, [pausePreview]);

  const handleBlur = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      if (event.currentTarget.contains(event.relatedTarget as Node)) return;
      handleLeave();
    },
    [handleLeave],
  );

  return (
    <div
      className={`hover-preview-video ${className}`}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onFocus={handleEnter}
      onBlur={handleBlur}
    >
      <video
        ref={videoRef}
        className={videoClassName}
        style={videoStyle}
        src={src}
        controls={controls}
        muted
        loop
        playsInline
        preload="metadata"
        aria-label={label}
        onPlay={() => {
          setIsPlaying(true);
          userPausedRef.current = false;
        }}
        onPause={() => {
          setIsPlaying(false);
          if (!programmaticPauseRef.current) userPausedRef.current = true;
        }}
        onVolumeChange={(event) => {
          const video = event.currentTarget;
          const memberEnabledSound = !video.muted && video.volume > 0;
          soundOnRef.current = memberEnabledSound;
          setSoundOn(memberEnabledSound);
          // The member is watching properly now: play once through instead of looping a preview.
          if (memberEnabledSound) video.loop = false;
        }}
      />
      {showHint && controls && !soundOn ? (
        <span className="hover-preview-hint" aria-hidden="true">
          {isPlaying ? "NOW PREVIEWING" : "HOVER TO PREVIEW"}
        </span>
      ) : null}
    </div>
  );
}
