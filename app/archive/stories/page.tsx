import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Story Library | Netherworld Domain" };

type Chapter = { title?: string; body?: string; chapter_order?: number };
type VisualReference = { title?: string; media_type?: "IMAGE" | "VIDEO"; source_type?: "REPOSITORY" | "GALLERY"; repository_path?: string | null; gallery_item_id?: string | null };
type Snapshot = { chapters?: Chapter[]; elements?: { element_type?: string; name?: string; description?: string }[]; lore?: { title?: string; content?: string; canon_state?: string }[]; visual_references?: VisualReference[] };

export default async function PublicStoryLibraryPage() {
  const { profile, supabase } = await requireActiveMember();
  const { data: publications, error } = await supabase.from("story_library_publications")
    .select("id,author_display_name,title,synopsis,genre,story_snapshot,published_at")
    .eq("status", "PUBLISHED").order("published_at", { ascending: false }).limit(100);

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="archive" />
      <div className="member-page-backlink"><Link className="text-link" href="/archive">← Visual Archive</Link></div>
      <section className="member-page-intro">
        <p className="eyebrow">MEMBER WRITING · MODERATED PUBLICATIONS</p>
        <h1>Story Library.</h1>
        <p>Stories approved by Netherworld Domain moderators. Published versions are preserved as snapshots; authors keep control of their private drafts.</p>
      </section>
      <div className="member-page-content">
        {error ? <p className="auth-error" role="alert">The Story Library could not be loaded.</p> : publications?.length ? (
          <div className="story-library-grid">
            {publications.map((publication) => {
              const snapshot = (publication.story_snapshot ?? {}) as Snapshot;
              const chapters = Array.isArray(snapshot.chapters) ? snapshot.chapters : [];
              const elements = Array.isArray(snapshot.elements) ? snapshot.elements : [];
              const lore = Array.isArray(snapshot.lore) ? snapshot.lore : [];
              const visualReferences = Array.isArray(snapshot.visual_references) ? snapshot.visual_references : [];
              return <article className="story-library-card" key={publication.id}>
                <header><span className="eyebrow">{publication.genre || "STORY"}</span><h2>{publication.title}</h2><p>By {publication.author_display_name}</p></header>
                {publication.synopsis ? <p className="story-library-synopsis">{publication.synopsis}</p> : null}
                <div className="story-library-meta"><span>{chapters.length} chapters</span><span>{elements.length} characters &amp; places</span><span>Published {new Date(publication.published_at).toLocaleDateString("en-IN")}</span></div>
                {visualReferences.length ? <section className="story-library-visuals"><h3>Visual references</h3><div>{visualReferences.map((reference,index) => { const src = reference.repository_path ? "/api/gallery/repository-media/" + reference.repository_path.split("/").map(encodeURIComponent).join("/") : null; return <article key={index}>{src && reference.media_type === "VIDEO" ? <video src={src} controls preload="metadata" /> : src ? <a href={src} target="_blank" rel="noreferrer"><Image src={src} alt={reference.title || "Story visual reference"} width={640} height={480} unoptimized /></a> : <Link href="/gallery">Open Gallery · {reference.title || "Visual reference"}</Link>}<span>{reference.title || "Visual reference"}</span></article>; })}</div></section> : null}
                <details className="story-library-read">
                  <summary>Read published story</summary>
                  {elements.length ? <section><h3>Characters &amp; places</h3>{elements.map((element,index) => <article key={index}><strong>{element.name}</strong><span>{element.element_type}</span>{element.description ? <p>{element.description}</p> : null}</article>)}</section> : null}
                  {lore.length ? <section><h3>World lore</h3>{lore.map((entry,index) => <article key={index}><strong>{entry.title}</strong><span>{entry.canon_state}</span><p>{entry.content}</p></article>)}</section> : null}
                  <section className="story-library-chapters"><h3>Chapters</h3>{chapters.map((chapter,index) => <article key={index}><h4>{chapter.chapter_order ? "Chapter " + chapter.chapter_order + " · " : ""}{chapter.title || "Untitled"}</h4><p>{chapter.body || ""}</p></article>)}</section>
                </details>
              </article>;
            })}
          </div>
        ) : <section className="gallery-panel gallery-panel-unavailable"><h2>No published stories yet</h2><p>Members can submit completed or in-progress stories from Oracle Story Studio. Approved work will appear here.</p><Link className="text-link" href="/oracle">Open Oracle →</Link></section>}
      </div>
    </main>
  );
}
