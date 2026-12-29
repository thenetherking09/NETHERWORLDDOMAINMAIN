"use client";

import {
  deleteOracleEntryAction,
  restoreOracleRevisionAction,
  saveOracleReflectionAction,
  toggleOracleFavoriteAction,
  updateOracleReflectionAction,
} from "@/app/oracle/actions";
import { OracleGalleryCommand, type OracleGalleryItem } from "@/components/oracle/OracleGalleryCommand";
import { OracleStoryWorkspace } from "@/components/oracle/OracleStoryWorkspace";
import { useState } from "react";

type OracleContent = {
  reflection?: string;
  prompt?: string;
  prompt_code?: string;
  gallery_media?: Array<{ title: string; media_type: string; repository_path?: string; item_id?: string }>;
};
type OracleEntry = {
  id: string;
  title: string;
  content: OracleContent | null;
  tags: string[] | null;
  mood_code: string | null;
  intention: string | null;
  scheduled_for: string | null;
  created_at: string;
  updated_at: string;
  is_favorite: boolean | null;
};
type OracleRevision = { id: string; entry_id: string; title: string; saved_at: string };
type OracleLore = { id: string; story_id: string; title: string; content: string; canon_state: string; source_note: string };
type OracleTimeline = { id: string; story_id: string; title: string; description: string; occurred_at: string | null; canon_state: string };
type OracleRelationship = { id: string; story_id: string; source_element_id: string; target_element_id: string; relationship_type: string; description: string };

const PROMPTS = [
  ["CONSIDER_A_CHOICE", "Consider a choice"],
  ["REMEMBER_AIM", "Remember your aim"],
  ["RELEASE_NOISE", "Release the noise"],
  ["DEFINE_BOUNDARY", "Define a boundary"],
  ["PRESERVE_LESSON", "Preserve a lesson"],
] as const;
const MOODS = ["CALM", "HOPEFUL", "FOCUSED", "UNCERTAIN", "GRATEFUL", "LOW"];

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function OraclePanel({ entries, revisions, stories, chapters, storyRevisions, elements, lore, timeline, relationships, notice, error }: {
  entries: OracleEntry[];
  revisions: OracleRevision[];
  stories: { id: string; title: string; synopsis: string; genre: string; status: string; updated_at: string }[];
  chapters: { id: string; story_id: string; title: string; body: string; chapter_order: number; updated_at: string }[];
  storyRevisions: { id: string; chapter_id: string; title: string; saved_at: string }[];
  elements: { id: string; story_id: string; element_type: "CHARACTER" | "PLACE"; name: string; description: string }[];
  lore: OracleLore[];
  timeline: OracleTimeline[];
  relationships: OracleRelationship[];
  notice?: string;
  error?: string;
}) {
  const scheduled = entries.filter((entry) => entry.scheduled_for)
    .sort((a, b) => String(a.scheduled_for).localeCompare(String(b.scheduled_for)));
  const favorites = entries.filter((entry) => entry.is_favorite);
  const [attachedMedia, setAttachedMedia] = useState<OracleGalleryItem[]>([]);
  function attachMedia(item: OracleGalleryItem) { setAttachedMedia((current) => current.some((entry) => entry.id === item.id) ? current : [...current, item].slice(0, 8)); }
  function removeMedia(id: string) { setAttachedMedia((current) => current.filter((item) => item.id !== id)); }

  return (
    <section className="oracle-chat-shell" aria-labelledby="oracle-chat-title">
      <OracleStoryWorkspace stories={stories} chapters={chapters} revisions={storyRevisions} elements={elements} lore={lore} timeline={timeline} relationships={relationships} />
      <header className="oracle-chat-header">
        <div className="oracle-avatar" aria-hidden="true">✧</div>
        <div className="oracle-chat-brand">
          <p className="eyebrow">YOUR PRIVATE SPACE</p>
          <h2 id="oracle-chat-title">The Oracle</h2>
          <p>A private conversation with your thoughts, memories and intentions.</p>
        </div>
        <span className="oracle-status"><span /> PRIVATE JOURNAL</span>
      </header>

      {notice ? <p className="oracle-feedback" role="status">{notice}</p> : null}
      {error ? <p className="oracle-feedback oracle-feedback-error" role="alert">{error}</p> : null}

      <div className="oracle-chat-transcript" aria-live="polite">
        <article className="oracle-assistant-message">
          <div className="oracle-message-avatar">✧</div>
          <div className="oracle-message-content">
            <span className="oracle-message-author">ORACLE</span>
            <p>Welcome. This is your private space to think, write, plan and revisit what matters. Choose a prompt or simply write your message below. Your entries are saved here. AI replies are not connected yet.</p>
          </div>
        </article>

        {entries.length ? entries.slice().reverse().map((entry) => {
          const content = entry.content ?? {};
          const history = revisions.filter((revision) => revision.entry_id === entry.id);
          return (
            <article className="oracle-user-message" key={entry.id}>
              <div className="oracle-user-message-meta">
                <span>{entry.mood_code ?? "YOUR REFLECTION"}</span>
                <time>{dateLabel(entry.created_at)}</time>
              </div>
              <h3>{entry.title}</h3>
              {content.reflection ? <p className="oracle-entry-text">{content.reflection}</p> : null}
              {entry.tags?.length ? <div className="oracle-tag-list">{entry.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div> : null}
              {entry.intention ? <p className="oracle-intention"><strong>Intention:</strong> {entry.intention}</p> : null}
              {entry.scheduled_for ? <p className="oracle-scheduled-label">REMINDER · {dateLabel(entry.scheduled_for)}</p> : null}
              {content.gallery_media?.length ? <div className="oracle-message-gallery-attachments"><span>GALLERY REFERENCES</span><div>{content.gallery_media.map((media, index) => {
                const src = media.repository_path ? "/api/gallery/repository-media/" + media.repository_path.split("/").map(encodeURIComponent).join("/") : "";
                return src ? <a href={src} target="_blank" rel="noreferrer" key={media.repository_path}>{media.media_type === "VIDEO" ? <video src={src} muted playsInline preload="metadata" /> : <img src={src} alt={media.title} loading="lazy" />}<strong>{media.title}</strong></a> : <span key={media.item_id ?? index}>{media.title}</span>;
              })}</div></div> : null}
              <div className="oracle-entry-actions">
                <form action={toggleOracleFavoriteAction}>
                  <input type="hidden" name="entryId" value={entry.id} />
                  <button type="submit">{entry.is_favorite ? "★ Saved to favorites" : "☆ Add favorite"}</button>
                </form>
                <details className="oracle-entry-edit">
                  <summary>Edit message</summary>
                  <form action={updateOracleReflectionAction}>
                    <input type="hidden" name="entryId" value={entry.id} />
                    <label>Title<input name="title" defaultValue={entry.title} maxLength={180} /></label>
                    <label>Message<textarea name="reflection" defaultValue={content.reflection ?? ""} rows={4} maxLength={8000} /></label>
                    <label>Tags<input name="tags" defaultValue={(entry.tags ?? []).join(", ")} /></label>
                    <label>Mood<select name="moodCode" defaultValue={entry.mood_code ?? ""}><option value="">Not set</option>{MOODS.map((mood) => <option key={mood} value={mood}>{mood.toLowerCase()}</option>)}</select></label>
                    <label>Intention<input name="intention" defaultValue={entry.intention ?? ""} maxLength={300} /></label>
                    <label>Reminder<input name="scheduledFor" type="datetime-local" defaultValue={entry.scheduled_for ? new Date(entry.scheduled_for).toISOString().slice(0, 16) : ""} /></label>
                    <button type="submit">Save changes</button>
                  </form>
                </details>
                {history.length ? (
                  <details className="oracle-revision-list">
                    <summary>History · {history.length}</summary>
                    {history.map((revision) => (
                      <form action={restoreOracleRevisionAction} key={revision.id}>
                        <input type="hidden" name="entryId" value={entry.id} />
                        <input type="hidden" name="revisionId" value={revision.id} />
                        <span>{dateLabel(revision.saved_at)}</span><button type="submit">Restore</button>
                      </form>
                    ))}
                  </details>
                ) : null}
                <form action={deleteOracleEntryAction}>
                  <input type="hidden" name="entryId" value={entry.id} />
                  <button type="submit">Delete</button>
                </form>
              </div>
            </article>
          );
        }) : (
          <p className="oracle-empty-state">Your conversation begins here. Send your first reflection below.</p>
        )}
      </div>

      <div className="oracle-composer-suite">
      <OracleGalleryCommand onAttach={attachMedia} />
      <form className="oracle-chat-composer oracle-reflection-composer" action={saveOracleReflectionAction}>
        {attachedMedia.map((item) => item.repositoryPath ? <input key={item.id} type="hidden" name="galleryRepositoryPath" value={item.repositoryPath} /> : item.galleryItemId ? <input key={item.id} type="hidden" name="galleryMediaId" value={item.galleryItemId} /> : null)}
        {attachedMedia.length ? <div className="oracle-attached-media"><span>ATTACHED TO THIS MESSAGE</span>{attachedMedia.map((item) => <button type="button" key={item.id} onClick={() => removeMedia(item.id)}>{item.folder} · {item.title} ×</button>)}</div> : null}
        <label htmlFor="oracle-prompt">Choose a reflection prompt</label>
        <select id="oracle-prompt" name="promptCode" defaultValue="CONSIDER_A_CHOICE">
          {PROMPTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <label className="sr-only" htmlFor="oracle-message">Write to the Oracle</label>
        <textarea id="oracle-message" name="reflection" rows={3} minLength={1} maxLength={8000} required placeholder="Message the Oracle… write freely here." />
        <details className="oracle-composer-tools">
          <summary>＋ Add mood, tags, intention or reminder</summary>
          <div className="oracle-entry-fields">
            <label>Mood<select name="moodCode" defaultValue=""><option value="">Not set</option>{MOODS.map((mood) => <option key={mood} value={mood}>{mood.toLowerCase()}</option>)}</select></label>
            <label>Tags<input name="tags" maxLength={400} placeholder="work, ideas, personal" /></label>
            <label>Intention<input name="intention" maxLength={300} placeholder="What do you want to focus on?" /></label>
            <label>Reminder date<input name="scheduledFor" type="datetime-local" /></label>
          </div>
        </details>
        <div className="oracle-composer-footer">
          <span>Private · Saved to your Oracle</span>
          <button type="submit">Send reflection ↑</button>
        </div>
      </form>

      </div>
      <div className="oracle-integrated-tools">
        <details className="oracle-tool-drawer">
          <summary>★ Favorites · {favorites.length}</summary>
          {favorites.length ? <ul>{favorites.map((entry) => <li key={entry.id}>{entry.title}<span>{dateLabel(entry.created_at)}</span></li>)}</ul> : <p>No favorites yet. Save a reflection with the star control.</p>}
        </details>
        <details className="oracle-tool-drawer">
          <summary>◷ Reminder calendar · {scheduled.length}</summary>
          {scheduled.length ? <div className="oracle-calendar-list">{scheduled.map((entry) => <article key={entry.id}><time>{dateLabel(entry.scheduled_for!)}</time><strong>{entry.title}</strong><p>{entry.intention || entry.content?.reflection?.slice(0, 180)}</p></article>)}</div> : <p>No reminders yet. Add a reminder to any reflection.</p>}
        </details>
        <details className="oracle-tool-drawer">
          <summary>↧ Export and backup</summary>
          <p>Keep a copy of your Oracle entries and calendar.</p>
          <div className="oracle-export-links"><a href="/api/oracle/export?format=csv">Export all reflections · CSV</a><a href="/api/oracle/export?format=ics">Export reminders · Calendar</a></div>
        </details>
      </div>
      <p className="oracle-chat-footnote">Your entries are private to your signed-in account. Story drafts, chapters, revision-ready writing, journal tools and Gallery search are available here. AI responses will be added separately.</p>
    </section>
  );
}
