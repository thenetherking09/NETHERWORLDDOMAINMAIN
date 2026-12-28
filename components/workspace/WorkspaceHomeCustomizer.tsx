"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { GalleryPortalCard } from "@/components/workspace/GalleryPortalCard";
import { saveWorkspacePreferences } from "@/app/workspace/actions";

type Theme = "obsidian" | "ember" | "midnight" | "ivory";
const THEMES: { id: Theme; label: string }[] = [
  { id: "obsidian", label: "Obsidian" }, { id: "ember", label: "Ember" },
  { id: "midnight", label: "Midnight" }, { id: "ivory", label: "Ivory" },
];

export function WorkspaceHomeCustomizer({
  initialSections: _initialSections, initialTheme, previewSources, unreadMessages, pendingRequests,
  featuredName, featuredHref, featuredMediaSrc, featuredMediaType, featuredMediaTitle,
}: {
  initialSections: ("contacts" | "gallery" | "oracle")[]; initialTheme: Theme; previewSources: string[];
  unreadMessages: number; pendingRequests: number; featuredName: string; featuredHref: string;
  featuredMediaSrc?: string; featuredMediaType?: "IMAGE" | "VIDEO"; featuredMediaTitle?: string;
}) {
  const [theme,setTheme] = useState<Theme>(initialTheme);
  const [open,setOpen] = useState(false);
  const [status,setStatus] = useState("");
  const [pending,startTransition] = useTransition();
  function save() {
    startTransition(async () => {
      const result = await saveWorkspacePreferences({ sections: ["oracle","gallery","contacts"], theme });
      setStatus(result.ok ? "Preferences saved." : result.error ?? "Unable to save.");
      if (result.ok) setOpen(false);
    });
  }

  return (
    <div className="workspace-home-customizer" data-theme={theme}>
      <div className="workspace-home-tools">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>Customize appearance</button>
        <span>{unreadMessages ? `${unreadMessages} unread message${unreadMessages === 1 ? "" : "s"}` : "No unread messages"}</span>
        {pendingRequests > 0 ? <span>{pendingRequests} pending requests</span> : null}
      </div>
      {open ? (
        <section className="workspace-customize-panel" aria-label="Landing appearance">
          <div><p className="eyebrow">YOUR ARRANGEMENT</p><h2>Gallery stays in the centre of your experience</h2><p>The three portals keep their roles and positions; choose the visual theme here.</p></div>
          <div className="workspace-theme-options">{THEMES.map(item => (
            <button type="button" key={item.id} aria-pressed={theme===item.id} onClick={() => setTheme(item.id)}>{item.label}</button>
          ))}</div>
          <button type="button" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save appearance"}</button>
          <button type="button" className="workspace-customize-cancel" onClick={() => setOpen(false)}>Cancel</button>
        </section>
      ) : null}
      {status ? <p className="workspace-preference-status" role="status">{status}</p> : null}

      <section className="workspace-featured-collection" aria-label="Admin featured Gallery selection">
        <div className="workspace-featured-copy">
          <p className="eyebrow">CURATED BY THE DOMAIN · FEATURED COLLECTION</p>
          <h2>{featuredName}</h2>
          <p>Hand-picked for the front of your Gallery.</p>
          <Link href={featuredHref}>Explore featured collection ↗</Link>
        </div>
        {featuredMediaSrc ? (
          <Link className="workspace-featured-media" href={featuredHref} aria-label={"Open featured Gallery media: " + (featuredMediaTitle || featuredName)}>
            {featuredMediaType === "VIDEO"
              ? <video src={featuredMediaSrc} muted autoPlay loop playsInline preload="metadata" />
              : <img src={featuredMediaSrc} alt={featuredMediaTitle || featuredName} />}
            <span>{featuredMediaTitle || "Featured work"} ↗</span>
          </Link>
        ) : <Link className="workspace-featured-empty" href={featuredHref}>Explore {featuredName} ↗</Link>}
      </section>

      <section className="member-landing-grid landing-portal-layout" aria-label="Your portals">
        <Link className="workspace-feature-card landing-oracle-portal" href="/oracle">
          <span className="eyebrow">THE CREATIVE HEART</span><h2>Oracle</h2>
          <p>Write stories, build chapters and call images from every Gallery folder.</p>
          <span className="workspace-card-link">Enter Oracle ↗</span>
        </Link>
        <GalleryPortalCard previewSources={previewSources} className="landing-gallery-portal" />
        <Link className="workspace-feature-card landing-contacts-portal" href="/contacts">
          <span className="eyebrow">PRIVATE CONNECTION</span><h2>Contacts</h2>
          <p>Send a private message or voice note directly to the owner.</p>
          <span className="workspace-card-link">Open Contacts ↗</span>
          {unreadMessages > 0 ? <span className="workspace-count-pill">{unreadMessages} unread</span> : null}
        </Link>
      </section>
      <section className="workspace-recent-panel workspace-oracle-purpose">
        <p className="eyebrow">ORACLE · STORIES FIRST</p>
        <p>Oracle is your private writing room for stories, chapters and ideas. Gallery image discovery is built into its chat composer as a supporting tool.</p>
        <Link href="/oracle">Continue writing ↗</Link>
      </section>
    </div>
  );
}
