"use client";

import { useCallback, useEffect, useRef } from "react";

/*
 * Clip rotation for Gallery portals.
 *
 * Two <video> elements are kept per portal:
 *   - the ACTIVE one is visible and plays a clip automatically (muted, looping)
 *     while the portal is on screen;
 *   - the BUFFER one is hidden but already preloading the next admin-selected clip.
 *
 * On hover the buffer is revealed and played immediately (it is already loaded),
 * and the previous active element is reloaded with a fresh clip to become the
 * next buffer. Nothing is fetched on hover, so the change is instant.
 *
 * Clips only start loading once the portal scrolls into view, which keeps
 * bandwidth down on pages with many portals — unless `preloadImmediately`
 * is set (used by the main Gallery portal on the Landing page), in which
 * case the first clip starts loading as soon as the page opens so the
 * hover preview is ready instantly.
 */

const HOVER_DEBOUNCE_MS = 80;

export function useClipRotation(sources: string[], options?: { preloadImmediately?: boolean }) {
  const preloadImmediately = options?.preloadImmediately ?? false;
  const videoA = useRef<HTMLVideoElement>(null);
  const videoB = useRef<HTMLVideoElement>(null);
  const activeSlot = useRef<"a" | "b">("a");
  const activeIndex = useRef(-1);
  const bufferIndex = useRef(-1);
  const started = useRef(false);
  const visible = useRef(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sourcesRef = useRef(sources);
  useEffect(() => {
    sourcesRef.current = sources;
  });

  const count = sources.length;
  const reducedMotion = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const elementFor = useCallback((slot: "a" | "b") => (slot === "a" ? videoA.current : videoB.current), []);

  const pick = useCallback((exclude: number[]) => {
    const total = sourcesRef.current.length;
    const candidates: number[] = [];
    for (let index = 0; index < total; index += 1) if (!exclude.includes(index)) candidates.push(index);
    const pool = candidates.length ? candidates : Array.from({ length: total }, (_, index) => index);
    return pool[Math.floor(Math.random() * pool.length)];
  }, []);

  const load = useCallback((video: HTMLVideoElement | null, index: number) => {
    if (!video) return;
    const src = sourcesRef.current[index];
    if (!src) return;
    // React's muted prop does not reliably set the muted property, and
    // browsers refuse to autoplay an actually-unmuted video — set it directly.
    video.muted = true;
    video.src = src;
    video.preload = "auto";
    video.load();
  }, []);

  const start = useCallback(() => {
    if (started.current || count === 0) return;
    started.current = true;
    const a = videoA.current;
    const b = videoB.current;
    const first = pick([]);
    activeIndex.current = first;
    activeSlot.current = "a";
    load(a, first);
    if (a) {
      a.style.visibility = "visible";
      if (!reducedMotion()) void a.play().catch(() => {});
    }
    if (count > 1) {
      const second = pick([first]);
      bufferIndex.current = second;
      load(b, second);
      if (b) b.style.visibility = "hidden";
    }
  }, [count, load, pick]);

  // Swap the revealed buffer into view and queue a fresh clip behind it.
  const swapToBuffer = useCallback(() => {
    if (count === 0 || reducedMotion()) return;
    if (!started.current) start();
    if (count === 1) {
      const only = elementFor("a");
      if (only) {
        only.currentTime = 0;
        void only.play().catch(() => {});
      }
      return;
    }
    const incomingSlot = activeSlot.current === "a" ? "b" : "a";
    const incoming = elementFor(incomingSlot);
    const outgoing = elementFor(activeSlot.current);
    if (!incoming || !outgoing) return;

    incoming.currentTime = 0;
    incoming.style.visibility = "visible";
    void incoming.play().catch(() => {});

    outgoing.pause();
    outgoing.style.visibility = "hidden";

    activeSlot.current = incomingSlot;
    activeIndex.current = bufferIndex.current;
    bufferIndex.current = pick([activeIndex.current]);
    load(outgoing, bufferIndex.current);
  }, [count, elementFor, load, pick, start]);

  // Autoplay the idle clip only while the portal is on screen.
  useEffect(() => {
    const target = videoA.current;
    if (!target || count === 0 || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);
        visible.current = isVisible;
        if (isVisible) {
          if (!started.current) start();
          else if (!reducedMotion()) {
            const active = elementFor(activeSlot.current);
            if (active?.paused) void active.play().catch(() => {});
          }
        } else {
          videoA.current?.pause();
          videoB.current?.pause();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [count, elementFor, start]);

  // Reset when the admin-selected pool changes.
  const sourceKey = sources.join("|");
  useEffect(() => {
    started.current = false;
    activeIndex.current = -1;
    bufferIndex.current = -1;
    if (videoA.current) videoA.current.removeAttribute("src");
    if (videoB.current) videoB.current.removeAttribute("src");
    if (visible.current) start();
  }, [sourceKey, start]);

  // Preload immediately (main Gallery portal): the first clip — and the
  // buffered second clip, when the pool has one — starts loading as soon
  // as the page opens instead of waiting for scroll or hover.
  useEffect(() => {
    if (preloadImmediately) start();
  }, [preloadImmediately, sourceKey, start]);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const onEnter = useCallback(() => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(swapToBuffer, HOVER_DEBOUNCE_MS);
  }, [swapToBuffer]);

  const onLeave = useCallback(() => {
    clearTimeout(hoverTimer.current);
  }, []);

  return { videoA, videoB, onEnter, onLeave, hasVideo: count > 0, multiple: count > 1 };
}
