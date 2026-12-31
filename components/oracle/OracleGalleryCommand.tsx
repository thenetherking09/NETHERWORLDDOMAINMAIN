"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";

export type OracleGalleryItem = {
  id: string; type: "IMAGE" | "VIDEO"; title: string; folder: string; src: string;
  repositoryPath?: string; galleryItemId?: string;
};

export function OracleGalleryCommand({ onAttach }: { onAttach?: (item: OracleGalleryItem) => void }) {
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("ALL");
  const [items, setItems] = useState<OracleGalleryItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [attachedIds, setAttachedIds] = useState<string[]>([]);
  const activeItem = items[activeIndex] ?? null;

  const closeViewer = useCallback(() => setActiveIndex(-1), []);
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
    setActiveIndex(-1);
    try {
      const response = await fetch(`/api/oracle/gallery-search?q=${encodeURIComponent(query)}&folder=${encodeURIComponent(folder)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Gallery search could not be completed.");
      setItems(Array.isArray(result.results) ? result.results : []);
      if (!result.results?.length) setError("No media matched that search. Try another folder or a shorter title.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The Oracle could not reach the Gallery.");
    } finally {
      setLoading(false);
    }
  }

  function attach(item: OracleGalleryItem) {
    onAttach?.(item);
    setAttachedIds((current) => current.includes(item.id) ? current : [...current, item.id]);
  }

  return (
    <section className="oracle-gallery-command" aria-labelledby="oracle-gallery-command-title">
      <div className="oracle-gallery-command-heading">
        <div><p className="eyebrow">BUILT INTO THE CHAT</p><h3 id="oracle-gallery-command-title">Call images &amp; films from Gallery</h3><p>Search every Gallery subfolder, attach media to your next Oracle message, or open it in the fullscreen viewer. Try an OTM code such as <strong>OTM 1289</strong>.</p></div>
      </div>
      <form className="oracle-gallery-command-form" onSubmit={submit}>
        <label htmlFor="oracle-gallery-folder">Gallery folder</label>
        <select id="oracle-gallery-folder" value={folder} onChange={(event) => setFolder(event.target.value)}>
          <option value="ALL">All Gallery folders</option>
          {GALLERY_COLLECTIONS.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
        </select>
        <label htmlFor="oracle-gallery-query">Search by title, filename or OTM number</label>
        <input id="oracle-gallery-query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="OTM 1289, a title, or leave blank to browse" maxLength={100} autoComplete="off" />
        <button className="auth-button" type="submit" disabled={loading}>{loading ? "Searching Gallery…" : "Search Gallery"}</button>
      </form>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      {items.length ? <p className="oracle-gallery-command-result" role="status">{items.length} results · {attachedIds.length} attached during this session</p> : null}
      {items.length ? <div className="oracle-gallery-results">{items.map((item,index) => (
        <article key={item.id} className="oracle-gallery-result-card">
          <button type="button" className="oracle-gallery-result-preview" onClick={() => setActiveIndex(index)} aria-label={"Open " + item.title + " in fullscreen"}>
            {item.type === "VIDEO" ? <video src={item.src} muted playsInline preload="metadata" /> : <Image src={item.src} alt={item.title} width={320} height={240} unoptimized style={{ width: '100%', height: 'auto' }} />}
            <span>{item.type === "VIDEO" ? "FILM" : "IMAGE"}</span>
          </button>
          <div><small>{item.folder} · {item.type}</small><strong>{item.title}</strong></div>
          <button type="button" className="oracle-gallery-attach" onClick={() => attach(item)} disabled={attachedIds.includes(item.id)}>{attachedIds.includes(item.id) ? "Attached ✓" : "＋ Attach"}</button>
        </article>
      ))}</div> : null}

      {activeItem ? (
        <div className="gallery-fullscreen-viewer" role="dialog" aria-modal="true" aria-label={`${activeItem.title} Gallery viewer`} onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeViewer();
        }}>
          <div className="gallery-viewer-topbar">
            <div><span>{activeItem.type === "VIDEO" ? "FILM" : "IMAGE"}</span><strong>{activeItem.title}</strong></div>
            <span>{activeItem.folder} · {activeIndex + 1} / {items.length}</span>
            <button type="button" onClick={closeViewer} aria-label="Close fullscreen viewer">×</button>
          </div>
          <button className="gallery-viewer-arrow gallery-viewer-previous" type="button" onClick={previous} aria-label="Previous item">‹</button>
          <div className="gallery-viewer-stage" key={activeItem.id}>
            {activeItem.type === "VIDEO" ? <video src={activeItem.src} controls playsInline preload="auto" /> : <Image src={activeItem.src} alt={activeItem.title} width={960} height={720} unoptimized style={{ width: '100%', height: 'auto', maxHeight: '80vh', objectFit: 'contain' }} />}
          </div>
          <button className="gallery-viewer-arrow gallery-viewer-next" type="button" onClick={next} aria-label="Next item">›</button>
          <div className="gallery-viewer-bottom"><span>← → TO NAVIGATE</span><button type="button" onClick={() => attach(activeItem)} disabled={attachedIds.includes(activeItem.id)}>{attachedIds.includes(activeItem.id) ? "Attached to message" : "＋ Attach to Oracle message"}</button><span>ESC TO CLOSE</span></div>
        </div>
      ) : null}
    </section>
  );
}
