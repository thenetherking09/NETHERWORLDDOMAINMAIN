"use client";

import { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { GalleryPortalCard } from "@/components/workspace/GalleryPortalCard";
import { FeaturedVideoPreview } from "@/components/workspace/FeaturedVideoPreview";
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

  const featuredVideos = featuredMedia.filter((item) => item.type === "VIDEO");
  const featuredImages = featuredMedia.filter((item) => item.type === "IMAGE");

  // Load priority: the featured video preloads and starts playing first.
  // The main Gallery portal only begins preloading its hover clip once the
  // featured preview is playing (or after a safety timeout, so a stalled
  // featured clip can never block the portal forever).
  const [featuredReady, setFeaturedReady] = useState(featuredVideos.length === 0);
  useEffect(() => {
    if (!featuredVideos.length || featuredReady) return;
    const timer = window.setTimeout(() => setFeaturedReady(true), 8000);
    return () => window.clearTimeout(timer);
  }, [featuredVideos.length, featuredReady]);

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
              <span>{featuredVideos.length ? "FEATURED VIDEO" : "FEATURED IMAGE"}</span>
              {featuredVideos.length > 1 ? <span>{featuredVideos.length} selected</span> : null}
            </div>
            {featuredVideos.length ? (
              <FeaturedVideoPreview videos={featuredVideos} onReady={() => setFeaturedReady(true)} />
            ) : null}
            {featuredImages.length ? (
              <div className="domain-featured-media-images" data-count={featuredImages.length}>
                {featuredImages.map((item) => (
                  <span className="domain-featured-media-art" key={item.src}>
                    <Image src={item.src} alt={item.title} fill sizes="(max-width: 700px) 100vw, 1200px" unoptimized />
                  </span>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        <div className="domain-portal-grid">
          <div className="domain-portal-gallery">
            <GalleryPortalCard previewSources={previewSources} className="landing-gallery-portal" preloadImmediately={featuredReady} />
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
