"use client";

import { useState } from "react";
import Image from "next/image";

type Item = { id: string; title: string; type: "IMAGE" | "VIDEO"; folder: string; src: string };

export function GalleryDiscovery() {
  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function discover() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/oracle/gallery-search?q=&folder=ALL", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.results) || !data.results.length) throw new Error(data.error || "No Gallery media is available to discover.");
      const random = data.results[Math.floor(Math.random() * data.results.length)] as Item;
      setItem(random);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gallery discovery is unavailable.");
    } finally { setLoading(false); }
  }
  return (
    <>
      <div className="gallery-discovery-bar">
        <div><p className="eyebrow">DISCOVER SOMETHING</p><p>Jump to a random image or film from across all Gallery folders.</p></div>
        <button type="button" onClick={discover} disabled={loading}>{loading ? "Finding media…" : "✧ Discover random media"}</button>
        {error ? <span role="alert">{error}</span> : null}
      </div>
      {item ? <div className="gallery-fullscreen-viewer" role="dialog" aria-modal="true" aria-label={item.title}>
        <div className="gallery-viewer-topbar"><div><span>{item.type} · {item.folder}</span><strong>{item.title}</strong></div><button type="button" className="gallery-viewer-close" onClick={() => setItem(null)} aria-label="Close">×</button></div>
        <div className="gallery-viewer-stage">{item.type === "VIDEO" ? <video src={item.src} controls autoPlay playsInline /> : <Image src={item.src} alt={item.title} width={960} height={720} unoptimized style={{ width: '100%', height: 'auto', maxHeight: '80vh', objectFit: 'contain' }} />}</div>
        <div className="gallery-viewer-bottom"><span>RANDOM GALLERY DISCOVERY</span><button type="button" onClick={discover}>Discover another ↗</button><span>ESCAPE TO CLOSE</span></div>
      </div> : null}
    </>
  );
}
