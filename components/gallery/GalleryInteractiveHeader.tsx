"use client";

import { useCallback, useRef, useState } from "react";
import { HoverPreviewVideo } from "@/components/gallery/HoverPreviewVideo";

type ShowcaseVideo = { path: string; title: string };

export function GalleryInteractiveHeader({
  showcaseVideos,
}: {
  showcaseVideos: ShowcaseVideo[];
}) {
  const [mode, setMode] = useState<"gallery" | "showcase">("gallery");
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapCountRef = useRef(0);

  const handleTap = useCallback(() => {
    tapCountRef.current += 1;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    if (tapCountRef.current >= 2) {
      tapCountRef.current = 0;
      setMode((m) => (m === "gallery" ? "showcase" : "gallery"));
      return;
    }
    tapTimer.current = setTimeout(() => {
      tapCountRef.current = 0;
    }, 400);
  }, []);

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
                    <HoverPreviewVideo
                      src={video.path}
                      label={video.title}
                      videoStyle={{ width: "100%", maxHeight: 200, objectFit: "cover", borderRadius: "0.25rem" }}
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
