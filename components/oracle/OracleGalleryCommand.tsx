"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type GalleryItem = { id: string; type: "IMAGE" | "VIDEO"; title: string; src: string };

export function OracleGalleryCommand() {
  const [code, setCode] = useState("");
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [resolvedCode, setResolvedCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const activeItem = items[activeIndex] ?? null;

  const closeViewer = useCallback(() => setItems([]), []);
  const previous = useCallback(() => setActiveIndex((index) => (index - 1 + items.length) % items.length), [items.length]);
  const next = useCallback(() => setActiveIndex((index) => (index + 1) % items.length), [items.length]);

  useEffect(() => {
    if (!activeItem) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeViewer();
      if (event.key === "ArrowLeft") previous();
      if (event.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeItem, closeViewer, next, previous]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setItems([]);
    try {
      const response = await fetch(`/api/oracle/gallery-code?code=${encodeURIComponent(code)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "That Gallery code could not be found.");
      setItems(Array.isArray(result.items) ? result.items : []);
      setResolvedCode(typeof result.code === "string" ? result.code : code.trim().toUpperCase());
      setActiveIndex(0);
      if (!result.items?.length) setError("No Gallery media is linked to that code.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The Oracle could not reach the Gallery.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="oracle-gallery-command" aria-labelledby="oracle-gallery-command-title">
      <div>
        <p className="eyebrow">GALLERY CODE RETRIEVAL</p>
        <h3 id="oracle-gallery-command-title">Call a Gallery collection</h3>
        <p>Enter a code in your message, for example <strong>OTM 1289</strong>. The matching Gallery image and video open together in the fullscreen viewer.</p>
      </div>
      <form className="oracle-gallery-command-form" onSubmit={submit}>
        <label htmlFor="oracle-gallery-code">Gallery code</label>
        <input id="oracle-gallery-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="OTM 1289" maxLength={24} autoComplete="off" />
        <button className="auth-button" type="submit" disabled={loading || !code.trim()}>{loading ? "Searching…" : "Open in Viewer"}</button>
      </form>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      {resolvedCode && items.length ? <p className="oracle-gallery-command-result" role="status">{resolvedCode} · {items.length} matching media items found.</p> : null}

      {activeItem ? (
        <div className="gallery-fullscreen-viewer" role="dialog" aria-modal="true" aria-label={`${resolvedCode} Gallery viewer`} onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeViewer();
        }}>
          <div className="gallery-viewer-topbar">
            <div><span>{activeItem.type === "VIDEO" ? "FILM" : "IMAGE"}</span><strong>{activeItem.title}</strong></div>
            <span>{resolvedCode} · {activeIndex + 1} / {items.length}</span>
            <button type="button" onClick={closeViewer} aria-label="Close fullscreen viewer">×</button>
          </div>
          <button className="gallery-viewer-arrow gallery-viewer-previous" type="button" onClick={previous} aria-label="Previous item">‹</button>
          <div className="gallery-viewer-stage" key={activeItem.id}>
            {activeItem.type === "VIDEO"
              ? <video src={activeItem.src} controls playsInline preload="auto" />
              : <img src={activeItem.src} alt={activeItem.title} />}
          </div>
          <button className="gallery-viewer-arrow gallery-viewer-next" type="button" onClick={next} aria-label="Next item">›</button>
          <div className="gallery-viewer-bottom"><span>← → TO NAVIGATE</span><span>ESC TO CLOSE</span></div>
        </div>
      ) : null}
    </section>
  );
}
