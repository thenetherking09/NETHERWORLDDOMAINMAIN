"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { GalleryPortalCard } from "@/components/workspace/GalleryPortalCard";
import { saveWorkspacePreferences } from "@/app/workspace/actions";

type Section = "contacts" | "gallery" | "oracle";
type Theme = "obsidian" | "ember" | "midnight" | "ivory";
const LABELS: Record<Section,string> = { contacts: "Contacts", gallery: "Gallery", oracle: "Oracle" };
const THEMES: { id: Theme; label: string }[] = [
  { id: "obsidian", label: "Obsidian" }, { id: "ember", label: "Ember" },
  { id: "midnight", label: "Midnight" }, { id: "ivory", label: "Ivory" },
];

export function WorkspaceHomeCustomizer({
  initialSections, initialTheme, previewSources, unreadMessages, pendingRequests,
  featuredName, featuredHref, recentEntries,
}: {
  initialSections: Section[]; initialTheme: Theme; previewSources: string[];
  unreadMessages: number; pendingRequests: number;
  featuredName: string; featuredHref: string;
  recentEntries: { id: string; title: string; updatedAt: string }[];
}) {
  const [sections,setSections] = useState<Section[]>(initialSections);
  const [theme,setTheme] = useState<Theme>(initialTheme);
  const [open,setOpen] = useState(false);
  const [status,setStatus] = useState("");
  const [pending,startTransition] = useTransition();

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    [next[index],next[target]] = [next[target],next[index]];
    setSections(next);
  }
  function save() {
    startTransition(async () => {
      const result = await saveWorkspacePreferences({ sections, theme });
      setStatus(result.ok ? "Preferences saved." : result.error ?? "Unable to save.");
      if (result.ok) setOpen(false);
    });
  }

  return (
    <div className="workspace-home-customizer" data-theme={theme}>
      <div className="workspace-home-tools">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>Customize landing</button>
        <span>{unreadMessages ? `${unreadMessages} unread message${unreadMessages === 1 ? "" : "s"}` : "No unread messages"}</span>
        <span>{pendingRequests ? `${pendingRequests} pending request${pendingRequests === 1 ? "" : "s"}` : "No pending requests"}</span>
      </div>
      {open ? (
        <section className="workspace-customize-panel" aria-label="Landing preferences">
          <div><p className="eyebrow">YOUR ARRANGEMENT</p><h2>Arrange your sections</h2></div>
          <ol>{sections.map((section,index) => (
            <li key={section}><span>{LABELS[section]}</span>
              <button type="button" disabled={index===0} onClick={() => move(index,-1)} aria-label={`Move ${LABELS[section]} up`}>↑</button>
              <button type="button" disabled={index===sections.length-1} onClick={() => move(index,1)} aria-label={`Move ${LABELS[section]} down`}>↓</button>
            </li>
          ))}</ol>
          <div><p className="eyebrow">APPROVED THEMES</p>
            <div className="workspace-theme-options">{THEMES.map(item => (
              <button type="button" key={item.id} aria-pressed={theme===item.id} onClick={() => setTheme(item.id)}>{item.label}</button>
            ))}</div>
          </div>
          <button type="button" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save preferences"}</button>
          <button type="button" className="workspace-customize-cancel" onClick={() => { setSections(initialSections); setTheme(initialTheme); setOpen(false); }}>Cancel</button>
        </section>
      ) : null}
      {status ? <p className="workspace-preference-status" role="status">{status}</p> : null}

      <section className="workspace-featured-collection">
        <p className="eyebrow">TODAY&apos;S FEATURED COLLECTION</p>
        <Link href={featuredHref}>{featuredName} <span>Explore collection ↗</span></Link>
      </section>

      <section className="member-landing-grid" aria-label="Your sections">
        {sections.map(section => section === "gallery" ? (
          <GalleryPortalCard key={section} previewSources={previewSources} />
        ) : section === "contacts" ? (
          <Link className="workspace-feature-card" href="/contacts" key={section}>
            <span className="eyebrow">PEOPLE</span><h2>Contacts</h2>
            <p>Find members, manage requests and maintain your connections.</p>
            <span className="workspace-card-link">Open Contacts ↗</span>
            {pendingRequests > 0 ? <span className="workspace-count-pill">{pendingRequests} requests</span> : null}
            {unreadMessages > 0 ? <span className="workspace-count-pill">{unreadMessages} unread</span> : null}
          </Link>
        ) : (
          <Link className="workspace-feature-card" href="/oracle" key={section}>
            <span className="eyebrow">REFLECTIONS</span><h2>Oracle</h2>
            <p>Write private reflections and revisit your preserved entries.</p>
            <span className="workspace-card-link">Open Oracle ↗</span>
          </Link>
        ))}
      </section>

      <section className="workspace-recent-panel">
        <p className="eyebrow">RECENT ORACLE ENTRIES</p>
        {recentEntries.length ? recentEntries.map(entry => (
          <Link href="/oracle" key={entry.id}><span>{entry.title || "Untitled reflection"}</span><time>{new Date(entry.updatedAt).toLocaleDateString()}</time></Link>
        )) : <p>Your recent reflections will appear here.</p>}
      </section>
    </div>
  );
}
