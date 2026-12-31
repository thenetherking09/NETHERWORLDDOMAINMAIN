"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";

interface SlideshowItem {
  id: string;
  type: "IMAGE" | "VIDEO";
  src: string;
  title: string;
}

export function GallerySlideshow({ items, initialIndex = 0, onClose }: {
  items: SlideshowItem[];
  initialIndex?: number;
  onClose: () => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isPlaying, setIsPlaying] = useState(false);
  const [interval, setIntervalTime] = useState(5000); // 5 seconds

  const currentItem = items[currentIndex];

  const next = useCallback(() => {
    setCurrentIndex((i) => (i + 1) % items.length);
  }, [items.length]);

  const previous = useCallback(() => {
    setCurrentIndex((i) => (i - 1 + items.length) % items.length);
  }, [items.length]);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") previous();
      if (e.key === " ") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [next, previous, onClose]);

  // Auto-play
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(next, interval);
    return () => window.clearInterval(timer);
  }, [isPlaying, interval, next]);

  // Prevent body scroll
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  if (!currentItem) return null;

  return (
    <div className="gallery-slideshow-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="gallery-slideshow-container">
        <div className="gallery-slideshow-info">
          <div>{currentItem.title}</div>
          <div style={{ marginTop: 4, opacity: 0.6, fontSize: 11 }}>
            {currentIndex + 1} / {items.length}
          </div>
        </div>

        <button
          className="gallery-slideshow-close"
          onClick={onClose}
          aria-label="Close slideshow"
        >
          ×
        </button>

        <div className="gallery-slideshow-media">
          {currentItem.type === "VIDEO" ? (
            <video src={currentItem.src} controls autoPlay playsInline />
          ) : (
            <Image src={currentItem.src} alt={currentItem.title} width={960} height={720} unoptimized style={{ width: '100%', height: 'auto', maxHeight: '80vh', objectFit: 'contain' }} />
          )}
        </div>

        <div className="gallery-slideshow-controls">
          <button onClick={previous} aria-label="Previous">← Previous</button>
          <button onClick={() => setIsPlaying(!isPlaying)}>
            {isPlaying ? "⏸ Pause" : "▶ Play"}
          </button>
          <button onClick={next} aria-label="Next">Next →</button>
          <select
            value={interval}
            onChange={(e) => setIntervalTime(Number(e.target.value))}
            style={{
              padding: "8px 12px",
              background: "rgba(40, 30, 25, 0.6)",
              border: "1px solid rgba(190, 160, 120, 0.3)",
              color: "#e9e2d5",
              fontSize: 11,
            }}
          >
            <option value={3000}>3s</option>
            <option value={5000}>5s</option>
            <option value={8000}>8s</option>
            <option value={10000}>10s</option>
          </select>
        </div>
      </div>
    </div>
  );
}
