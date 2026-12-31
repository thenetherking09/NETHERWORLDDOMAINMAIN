"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { addOracleVisualReferenceAction, deleteOracleVisualReferenceAction } from "@/app/oracle/story-actions";

type SearchResult = {
  id: string;
  title: string;
  type: "IMAGE" | "VIDEO";
  folder: string;
  src: string;
  repositoryPath?: string;
  galleryItemId?: string;
};
type VisualReference = {
  id: string;
  title: string;
  media_type: "IMAGE" | "VIDEO";
  source_type: "REPOSITORY" | "GALLERY";
  repository_path: string | null;
  gallery_item_id: string | null;
};

function repositoryUrl(path: string) {
  return "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/");
}

export function StoryVisualStudio({ storyId, references }: { storyId: string; references: VisualReference[] }) {
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("ALL");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function search(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ q: query, folder });
      const response = await fetch("/api/oracle/gallery-search?" + params.toString(), { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Gallery search failed.");
      setResults(Array.isArray(payload.results) ? payload.results : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gallery search failed.");
      setResults([]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="oracle-visual-studio">
      <summary>Visual Studio · Gallery gateway <span aria-hidden="true">＋</span></summary>
      <p>Find images and films from the main Gallery, then save references privately with this story.</p>
      <form className="oracle-visual-search" onSubmit={search}>
        <label className="sr-only" htmlFor={"visual-search-" + storyId}>Search Gallery inspiration</label>
        <input id={"visual-search-" + storyId} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search images, films or OTM numbers…" maxLength={100} />
        <select value={folder} onChange={(event) => setFolder(event.target.value)} aria-label="Gallery folder">
          <option value="ALL">All Gallery folders</option>
          {GALLERY_COLLECTIONS.map((collection) => <option key={collection.id} value={collection.id}>{collection.name}</option>)}
        </select>
        <button type="submit" disabled={busy}>{busy ? "Searching…" : "Search Gallery"}</button>
      </form>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      <div className="oracle-visual-results" aria-live="polite">
        {results.map((result) => <article key={result.id}>
          {result.type === "VIDEO" ? <video src={result.src} controls muted preload="metadata" /> : <Image src={result.src} alt={result.title} width={320} height={240} unoptimized style={{ width: '100%', height: 'auto' }} />}
          <div><strong>{result.title}</strong><small>{result.folder} · {result.type}</small></div>
          <form action={addOracleVisualReferenceAction}>
            <input type="hidden" name="storyId" value={storyId} />
            <input type="hidden" name="repositoryPath" value={result.repositoryPath ?? ""} />
            <input type="hidden" name="galleryItemId" value={result.galleryItemId ?? ""} />
            <input type="hidden" name="title" value={result.title} />
            <button type="submit">Add to story</button>
          </form>
        </article>)}
      </div>
      {results.length === 0 && !busy ? <p className="oracle-visual-empty">Search the Gallery to find visual inspiration for this story.</p> : null}
      <div className="oracle-visual-saved">
        <h4>Saved visual references · {references.length}</h4>
        {references.length ? references.map((reference) => <article key={reference.id}>
          <div><strong>{reference.title}</strong><small>{reference.source_type} · {reference.media_type}</small></div>
          {reference.repository_path ? <Link href={repositoryUrl(reference.repository_path)} target="_blank">Open media</Link> : <Link href="/gallery">Open Gallery</Link>}
          <form action={deleteOracleVisualReferenceAction}><input type="hidden" name="referenceId" value={reference.id} /><button type="submit" aria-label={"Remove " + reference.title}>Remove</button></form>
        </article>) : <p>No visual references saved yet.</p>}
      </div>
    </details>
  );
}
