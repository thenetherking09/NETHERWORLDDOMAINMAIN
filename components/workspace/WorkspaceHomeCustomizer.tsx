"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { GalleryPortalCard } from "@/components/workspace/GalleryPortalCard";
import { HoverPreviewVideo } from "@/components/gallery/HoverPreviewVideo";
import { saveWorkspacePreferences } from "@/app/workspace/actions";

type Theme = "obsidian" | "ember" | "midnight" | "ivory";
const THEMES: { id: Theme; label: string }[] = [
  { id: "obsidian", label: "Obsidian" }, { id: "ember", label: "Ember" },
  { id: "midnight", label: "Midnight" }, { id: "ivory", label: "Ivory" },
];

export type FeaturedMediaItem = { src: string; title: string; type: "IMAGE" | "VIDEO" };

export function WorkspaceHomeCustomizer({
  initialTheme, previewSources, unreadMessages, pendingRequests,
  featuredName, featuredHref, featuredMedia = [],
}: {
  initialSections: ("contacts" | "gallery" | "oracle")[]; initialTheme: Theme; previewSources: string[];
  unreadMessages: number; pendingRequests: number; featuredName: string; featuredHref: string;
  featuredMedia?: FeaturedMediaItem[];
}) {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await saveWorkspacePreferences({ sections: ["oracle", "gallery", "contacts"], theme });
      setStatus(result.ok ? "Preferences saved." : result.error ?? "Unable to save.");
      if (result.ok) setOpen(false);
    });
  }

  return (
    <div className="workspace-home-customizer domain-portal-home" data-theme={theme}>
      <div className="workspace-home-tools domain-portal-tools">
        <span>THE DOMAIN · PRIVATE MEMBER PORTAL</span>
        <div>
          <span>{unreadMessages ? `${unreadMessages} unread message${unreadMessages === 1 ? "" : "s"}` : "YOUR SPACE IS CLEAR"}</span>
          {pendingRequests > 0 ? <span>{pendingRequests} pending requests</span> : null}
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>Appearance</button>
        </div>
      </div>
      {open ? (
        <section className="workspace-customize-panel" aria-label="Portal appearance">
          <div><p className="eyebrow">YOUR ARRANGEMENT</p><h2>Choose your Domain atmosphere</h2></div>
          <div className="workspace-theme-options">{THEMES.map(item => (
            <button type="button" key={item.id} aria-pressed={theme === item.id} onClick={() => setTheme(item.id)}>{item.label}</button>
          ))}</div>
          <button type="button" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save appearance"}</button>
          <button type="button" className="workspace-customize-cancel" onClick={() => setOpen(false)}>Close</button>
        </section>
      ) : null}
      {status ? <p className="workspace-preference-status" role="status">{status}</p> : null}

      <section className="domain-portal-stage" aria-label="Domain portals">
        <header className="domain-portal-heading">
          <p className="eyebrow">ENTER YOUR WORLD</p>
          <h1>The Domain<span>.</span></h1>
          <p>One private space for your stories, your archive and your people.</p>
        </header>

        <Link className="domain-featured-strip" href={featuredHref} aria-label={`Explore featured collection: ${featuredName}`}>
          <span>FEATURED COLLECTION</span>
          <strong>{featuredName}</strong>
          <span className="domain-featured-arrow" aria-hidden="true">↗</span>
        </Link>

        {featuredMedia.length ? (
          <section className="domain-featured-media" aria-label="Featured video">
            <div className="domain-featured-media-heading">
              <span>{featuredMedia.some((item) => item.type === "VIDEO") ? "FEATURED VIDEO" : "FEATURED IMAGE"}</span>
              {featuredMedia.length > 1 ? <span>{featuredMedia.length} selected</span> : null}
            </div>
            <div className="domain-featured-media-grid" data-count={featuredMedia.length}>
              {featuredMedia.map((item) => (
                <figure className="domain-featured-media-item" key={item.src}>
                  {item.type === "VIDEO" ? (
                    <HoverPreviewVideo
                      src={item.src}
                      label={item.title}
                      className="domain-featured-media-preview"
                    />
                  ) : (
                    <span className="domain-featured-media-art">
                      <Image src={item.src} alt={item.title} fill sizes="(max-width: 700px) 100vw, 1200px" unoptimized />
                    </span>
                  )}
                  <figcaption>{item.title}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        ) : null}

        <div className="domain-portal-grid">
          <div className="domain-portal-gallery">
            <GalleryPortalCard previewSources={previewSources} className="landing-gallery-portal" preloadImmediately />
          </div>
          <Link className="domain-portal-card domain-portal-oracle" href="/oracle">
            <span className="domain-portal-index">01 / CREATE</span>
            <span className="domain-portal-symbol" aria-hidden="true">✧</span>
            <span className="domain-portal-name">Oracle</span>
            <span className="domain-portal-description">A single conversation for ideas, stories and everything you create.</span>
            <span className="domain-portal-enter">ENTER ORACLE ↗</span>
          </Link>
          <Link className="domain-portal-card domain-portal-contacts" href="/contacts">
            <span className="domain-portal-index">02 / CONNECT</span>
            <span className="domain-portal-symbol" aria-hidden="true">⌁</span>
            <span className="domain-portal-name">Contacts</span>
            <span className="domain-portal-description">Private messages and voice notes, kept within the Domain.</span>
            <span className="domain-portal-enter">OPEN CONTACTS ↗</span>
            {unreadMessages > 0 ? <span className="workspace-count-pill">{unreadMessages} unread</span> : null}
          </Link>
        </div>
        <footer className="domain-portal-foot"><span>PRIVATE BY DESIGN</span><span>YOUR DOMAIN · YOUR WORLD</span></footer>
      </section>
    </div>
  );
}
