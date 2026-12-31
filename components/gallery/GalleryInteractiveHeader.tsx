"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type ShowcaseVideo = { path: string; title: string };

export function GalleryInteractiveHeader({
  showcaseVideos,
}: {
  showcaseVideos: ShowcaseVideo[];
}) {
  const [mode, setMode] = useState<"gallery" | "showcase">("gallery");
  const [tapCount, setTapCount] = useState(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTap = useCallback(() => {
    setTapCount((c) => c + 1);
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => {
      setTapCount(0);
    }, 400);
  }, []);

  useEffect(() => {
    if (tapCount >= 2) {
      setTapCount(0);
      setMode((m) => (m === "gallery" ? "showcase" : "gallery"));
    }
  }, [tapCount]);

  return (
    <section className="member-page-intro">
      <p className="eyebrow" style={{ cursor: "pointer", userSelect: "none" }} onClick={handleTap}>
        {mode === "gallery" ? "THE COLLECTIONS" : "CURATED VIDEO COLLECTION"}
      </p>
      <h1
        style={{ cursor: "pointer", userSelect: "none" }}
        onClick={handleTap}
        title="Double-tap to toggle view"
      >
        {mode === "gallery" ? "Gallery." : "Video Showcase."}
      </h1>
      {mode === "gallery" ? (
        <p>Explore the ten permanent collections. Choose a collection to enter its exhibition.</p>
      ) : (
        <>
          <p className="gallery-soul-hint">Netherworld Domain Emperor has a Soul here</p>
          <p>A handpicked selection of video edits, curated from across the collections.</p>
        </>
      )}
      {mode === "showcase" ? (
        <div className="gallery-showcase-toggle">
          {showcaseVideos.length === 0 ? (
            <p style={{ color: "#888", fontStyle: "italic" }}>No videos curated yet. Check back soon.</p>
          ) : (
            <div className="gallery-showcase-grid">
              {showcaseVideos.map((video) => (
                <article key={video.path} className="gallery-showcase-card">
                  <div className="gallery-showcase-media">
                    <video
                      src={video.path}
                      controls
                      preload="metadata"
                      playsInline
                      style={{ width: "100%", maxHeight: 200, objectFit: "cover", borderRadius: "0.25rem" }}
                    />
                  </div>
                  <span className="gallery-showcase-title">{video.title}</span>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
