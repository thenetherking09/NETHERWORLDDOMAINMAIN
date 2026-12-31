"use client";

import { useState } from "react";
import { OracleGalleryCommand, type OracleGalleryItem } from "@/components/oracle/OracleGalleryCommand";
import { parseOracleInstruction } from "@/lib/oracle/intelligence";

import {
  deleteOracleEntryAction,
  restoreOracleRevisionAction,
  saveOracleReflectionAction,
  toggleOracleFavoriteAction,
  updateOracleReflectionAction,
} from "@/app/oracle/actions";

type OracleEntry = {
  id: string;
  title: string;
  content: { reflection?: string } | null;
  created_at: string;
  updated_at?: string;
  tags?: string[] | null;
  mood_code?: string | null;
  intention?: string | null;
  scheduled_for?: string | null;
  is_favorite?: boolean | null;
};
type OracleRevision = { id: string; entry_id: string; title: string; saved_at: string };

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
function utcInput(value: string | null | undefined) {
  return value ? new Date(value).toISOString().slice(0, 16) : "";
}

export function OraclePanel({ entries, revisions }: { entries: OracleEntry[]; revisions: OracleRevision[] }) {
  const latestEntry = entries.at(-1);
  const [attachedMedia, setAttachedMedia] = useState<OracleGalleryItem[]>([]);
  const [draft, setDraft] = useState("");
  const instruction = parseOracleInstruction(draft);
  const attachGalleryMedia = (item: OracleGalleryItem) => setAttachedMedia((current) => current.some((saved) => saved.id === item.id) ? current : [...current, item].slice(0, 8));

  return (
    <section className="oracle-single-chat" aria-label="Oracle writing space">
      <header className="oracle-chat-topline">
        <div className="oracle-chat-identity"><span className="oracle-chat-mark" aria-hidden="true">✧</span><div><strong>ORACLE</strong><small>Your private creative space</small></div></div>
        <div className="oracle-chat-export-links"><a href="/api/oracle/export?format=csv">Export CSV</a><a href="/api/oracle/export?format=ics">Calendar ICS</a></div><span className="oracle-chat-state">PRIVATE SESSION</span>
      </header>

      <div className="oracle-chat-history" aria-live="polite">
        <article className="oracle-welcome-message">
          <div className="oracle-chat-avatar" aria-hidden="true">✧</div>
          <div><span className="oracle-chat-author">THE ORACLE</span><p>Welcome. What are we creating today?</p><small>Begin with a premise, a scene, a character, or the first line. Your writing stays private.</small></div>
        </article>

        {entries.map((entry) => {
          const entryRevisions = revisions.filter((revision) => revision.entry_id === entry.id);
          const reflection = entry.content?.reflection || "";
          return (
            <article className="oracle-saved-message" key={entry.id}>
              <div className="oracle-chat-avatar oracle-user-avatar" aria-hidden="true">Y</div>
              <div className="oracle-message-body">
                <div className="oracle-saved-message-meta"><span>YOU</span><time>{dateLabel(entry.created_at)}</time></div>
                {entry.title && entry.title !== "Reflection" ? <h2>{entry.title}</h2> : null}
                <p>{reflection || "Saved writing."}</p>
                {entry.tags?.length ? <div className="oracle-entry-tags">{entry.tags.map((tag) => <span key={tag}>{tag}</span>)}</div> : null}
                {entry.intention ? <small className="oracle-entry-intention">Intention · {entry.intention}</small> : null}
                {entry.scheduled_for ? <small className="oracle-entry-intention">Reminder date · {dateLabel(entry.scheduled_for)} UTC</small> : null}
                <div className="oracle-entry-actions">
                  <form action={toggleOracleFavoriteAction}><input type="hidden" name="entryId" value={entry.id} /><button type="submit">{entry.is_favorite ? "★ Saved favorite" : "☆ Add favorite"}</button></form>
                  <details className="oracle-entry-tools">
                    <summary>Edit &amp; recover</summary>
                    <form action={updateOracleReflectionAction} className="oracle-entry-edit-form">
                      <input type="hidden" name="entryId" value={entry.id} />
                      <label>Title<input name="title" defaultValue={entry.title} maxLength={180} /></label>
                      <label>Writing<textarea name="reflection" defaultValue={reflection} rows={8} maxLength={8000} required /></label>
                      <label>Tags<input name="tags" defaultValue={(entry.tags ?? []).join(", ")} maxLength={400} placeholder="comma, separated, tags" /></label>
                      <label>Mood<select name="moodCode" defaultValue={entry.mood_code ?? ""}><option value="">Not set</option><option value="CALM">Calm</option><option value="HOPEFUL">Hopeful</option><option value="FOCUSED">Focused</option><option value="UNCERTAIN">Uncertain</option><option value="GRATEFUL">Grateful</option><option value="LOW">Low</option></select></label>
                      <label>Intention<input name="intention" defaultValue={entry.intention ?? ""} maxLength={300} /></label>
                      <label>Schedule (UTC)<input type="datetime-local" name="scheduledFor" defaultValue={utcInput(entry.scheduled_for)} /></label>
                      <button type="submit">Save changes &amp; snapshot</button>
                    </form>
                    {entryRevisions.length ? <div className="oracle-entry-revision-list"><strong>Revision recovery</strong>{entryRevisions.map((revision) => <form action={restoreOracleRevisionAction} key={revision.id}><input type="hidden" name="entryId" value={entry.id} /><input type="hidden" name="revisionId" value={revision.id} /><span>{revision.title || "Untitled"} · {dateLabel(revision.saved_at)}</span><button type="submit">Restore</button></form>)}</div> : <p className="oracle-entry-no-revisions">No saved revisions yet. Saving an edit creates a recovery point.</p>}
                    <form action={deleteOracleEntryAction} onSubmit={(event) => { if (!window.confirm("Permanently delete this Oracle entry and its saved revisions?")) event.preventDefault(); }}><input type="hidden" name="entryId" value={entry.id} /><button className="oracle-entry-delete" type="submit">Delete entry</button></form>
                  </details>
                </div>
              </div>
            </article>
          );
        })}

        {latestEntry ? (
          <article className="oracle-output-message" role="status" aria-live="polite">
            <div className="oracle-chat-avatar" aria-hidden="true">✧</div>
            <div className="oracle-output-copy">
              <span className="oracle-chat-author">ORACLE · PRIVATE ARCHIVE</span>
              <h2>Your writing is saved.</h2>
              <p>Continue with another thought or open Story Studio to develop a longer work. Your writing, Gallery references and revisions remain in your private workspace.</p>
              <span className="oracle-output-state"><span aria-hidden="true">✓</span> SAVED TO YOUR ORACLE</span>
            </div>
          </article>
        ) : (
          <div className="oracle-output-empty">
            <span aria-hidden="true">✧</span>
            <p>Your private writing history will appear here.</p>
          </div>
        )}
      </div>

      <div className="oracle-composer-wrap">
        <div className="oracle-composer-gallery">
          <div className="oracle-composer-gallery-heading"><span aria-hidden="true">＋</span><strong>FIND GALLERY MEDIA</strong><small>Search by OTM code, title or filename</small></div>
          <OracleGalleryCommand onAttach={attachGalleryMedia} />
        </div>
      <form className="oracle-single-composer" action={saveOracleReflectionAction}>
        <label className="sr-only" htmlFor="oracle-message">Write in Oracle</label>
        <textarea id="oracle-message" name="reflection" value={draft} onChange={(event) => setDraft(event.target.value)} rows={4} minLength={1} maxLength={8000} required placeholder="Begin anywhere… a premise, a rough idea, a scene, dialogue, or a fragment." />
        <div className="oracle-instruction-readout" aria-live="polite"><span>ORACLE UNDERSTANDS</span><strong>{instruction.label}</strong><small>{instruction.summary}</small></div>
        <input type="hidden" name="title" value="Reflection" />
        <input type="hidden" name="promptCode" value="" />
        {attachedMedia.map((item) => item.galleryItemId ? <input key={item.id} type="hidden" name="galleryMediaId" value={item.galleryItemId} /> : item.repositoryPath ? <input key={item.id} type="hidden" name="galleryRepositoryPath" value={item.repositoryPath} /> : null)}
        {attachedMedia.length ? <p className="oracle-chat-privacy">{attachedMedia.length} Gallery item(s) will be saved with this writing.</p> : null}
        <div className="oracle-composer-bottom"><span>Private · Saved when you send</span><button type="submit" aria-label="Save writing">↑</button></div>
      </form>
      </div>
      <p className="oracle-chat-privacy">Private writing, Gallery attachments, editing, favorites, scheduling and revision recovery.</p>
    </section>
  );
}
