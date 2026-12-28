import {
  deleteOracleEntryAction,
  restoreOracleRevisionAction,
  saveOracleReflectionAction,
  toggleOracleFavoriteAction,
  updateOracleReflectionAction,
} from "@/app/oracle/actions";
import { OracleGalleryCommand } from "@/components/oracle/OracleGalleryCommand";

type OracleContent = {
  reflection?: string;
  prompt?: string;
  prompt_code?: string;
  gallery_media?: Array<{ title: string; media_type: string }>;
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
type OracleRevision = {
  id: string;
  entry_id: string;
  title: string;
  saved_at: string;
};

const PROMPTS = [
  ["CONSIDER_A_CHOICE", "Consider a choice"],
  ["REMEMBER_AIM", "Remember your aim"],
  ["RELEASE_NOISE", "Release the noise"],
  ["DEFINE_BOUNDARY", "Define a boundary"],
  ["PRESERVE_LESSON", "Preserve a lesson"],
] as const;

const MOODS = ["", "CALM", "HOPEFUL", "FOCUSED", "UNCERTAIN", "GRATEFUL", "LOW"];

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function OraclePanel({ entries, revisions, notice, error }: {
  entries: OracleEntry[];
  revisions: OracleRevision[];
  notice?: string;
  error?: string;
}) {
  const scheduled = entries.filter((entry) => entry.scheduled_for)
    .sort((a, b) => String(a.scheduled_for).localeCompare(String(b.scheduled_for)));
  const favoriteEntries = entries.filter((entry) => entry.is_favorite);

  return (
    <div className="oracle-workspace">
      {notice ? <p className="oracle-feedback" role="status">{notice}</p> : null}
      {error ? <p className="oracle-feedback oracle-feedback-error" role="alert">{error}</p> : null}

      <section className="oracle-chat-shell" aria-labelledby="oracle-chat-title">
        <header className="oracle-chat-header">
          <div className="oracle-avatar" aria-hidden="true">✧</div>
          <div><p className="eyebrow">PRIVATE REFLECTION SPACE</p><h2 id="oracle-chat-title">Oracle</h2><p>Your thoughts, intentions and reminders in one private place.</p></div>
          <span className="oracle-status"><span /> PRIVATE · AI NOT CONNECTED</span>
        </header>
        <div className="oracle-chat-transcript">
          <div className="oracle-welcome-mark" aria-hidden="true">✧</div>
          <h3>What would you like to reflect on?</h3>
          <p>Choose a prompt or write freely. Entries are saved to your private Oracle journal. AI responses are not enabled.</p>
        </div>
        <form className="oracle-chat-composer oracle-reflection-composer" action={saveOracleReflectionAction}>
          <label htmlFor="oracle-prompt">Reflection prompt</label>
          <select id="oracle-prompt" name="promptCode" defaultValue="CONSIDER_A_CHOICE">
            {PROMPTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <textarea name="reflection" rows={4} minLength={1} maxLength={8000} required placeholder="Write your thoughts here…" />
          <div className="oracle-entry-fields">
            <label>Mood<select name="moodCode" defaultValue=""><option value="">Not set</option>{MOODS.filter(Boolean).map((mood) => <option key={mood} value={mood}>{mood.toLowerCase()}</option>)}</select></label>
            <label>Tags<input name="tags" maxLength={400} placeholder="work, ideas, personal" /></label>
            <label>Intention<input name="intention" maxLength={300} placeholder="What do you want to focus on?" /></label>
            <label>Reminder date<input name="scheduledFor" type="datetime-local" /></label>
          </div>
          <button type="submit">Save reflection <span aria-hidden="true">↑</span></button>
        </form>
        <p className="oracle-chat-footnote">Private to your signed-in account. Your entries are saved; no AI service or API credentials are connected.</p>
      </section>

      <OracleGalleryCommand />

      <section className="oracle-feature-section">
        <div className="oracle-section-heading"><div><p className="eyebrow">YOUR LIBRARY</p><h3>Saved reflections</h3></div><span>{entries.length} ENTRIES</span></div>
        {entries.length ? entries.map((entry) => {
          const content = entry.content ?? {};
          const entryRevisions = revisions.filter((revision) => revision.entry_id === entry.id);
          return (
            <article className="oracle-entry-card" key={entry.id}>
              <div className="oracle-entry-meta"><span>{entry.mood_code ?? "REFLECTION"}</span><time>{dateLabel(entry.created_at)}</time></div>
              <h4>{entry.title}</h4>
              {content.reflection ? <p className="oracle-entry-text">{content.reflection}</p> : null}
              {entry.tags?.length ? <div className="oracle-tag-list">{entry.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div> : null}
              {entry.intention ? <p className="oracle-intention"><strong>Intention:</strong> {entry.intention}</p> : null}
              {entry.scheduled_for ? <p className="oracle-scheduled-label">REMINDER · {dateLabel(entry.scheduled_for)}</p> : null}
              {content.gallery_media?.length ? <p className="oracle-gallery-attachments">Gallery references: {content.gallery_media.map((media) => media.title).join(", ")}</p> : null}
              <details className="oracle-entry-edit">
                <summary>Edit reflection</summary>
                <form action={updateOracleReflectionAction}>
                  <input type="hidden" name="entryId" value={entry.id} />
                  <label>Title<input name="title" defaultValue={entry.title} maxLength={180} /></label>
                  <label>Reflection<textarea name="reflection" defaultValue={content.reflection ?? ""} rows={4} maxLength={8000} /></label>
                  <label>Tags<input name="tags" defaultValue={(entry.tags ?? []).join(", ")} /></label>
                  <label>Mood<select name="moodCode" defaultValue={entry.mood_code ?? ""}><option value="">Not set</option>{MOODS.filter(Boolean).map((mood) => <option key={mood} value={mood}>{mood.toLowerCase()}</option>)}</select></label>
                  <label>Intention<input name="intention" defaultValue={entry.intention ?? ""} maxLength={300} /></label>
                  <label>Reminder<input name="scheduledFor" type="datetime-local" defaultValue={entry.scheduled_for ? new Date(entry.scheduled_for).toISOString().slice(0,16) : ""} /></label>
                  <button type="submit">Save changes</button>
                </form>
              </details>
              <div className="oracle-entry-actions">
                <form action={toggleOracleFavoriteAction}><input type="hidden" name="entryId" value={entry.id} /><button type="submit">{entry.is_favorite ? "★ Favorited" : "☆ Favorite"}</button></form>
                {entryRevisions.length ? <details className="oracle-revision-list"><summary>Revision history · {entryRevisions.length}</summary>{entryRevisions.map((revision) => <form action={restoreOracleRevisionAction} key={revision.id}><input type="hidden" name="entryId" value={entry.id} /><input type="hidden" name="revisionId" value={revision.id} /><span>{dateLabel(revision.saved_at)}</span><button type="submit">Restore</button></form>)}</details> : null}
                <form action={deleteOracleEntryAction}><input type="hidden" name="entryId" value={entry.id} /><button type="submit">Delete</button></form>
              </div>
            </article>
          );
        }) : <p className="oracle-empty-state">No saved reflections yet. Your first entry will appear here.</p>}
      </section>

      <section className="oracle-feature-section">
        <div className="oracle-section-heading"><div><p className="eyebrow">BOOKMARKED</p><h3>Favorites</h3></div><span>{favoriteEntries.length} SAVED</span></div>
        {favoriteEntries.length ? <ul className="oracle-favorite-list">{favoriteEntries.map((entry) => <li key={entry.id}>{entry.title}</li>)}</ul> : <p className="oracle-empty-state">Favorite a reflection to keep it close.</p>}
      </section>

      <section className="oracle-feature-section">
        <div className="oracle-section-heading"><div><p className="eyebrow">YOUR CALENDAR</p><h3>Upcoming reminders</h3></div><span>{scheduled.length} SCHEDULED</span></div>
        {scheduled.length ? <div className="oracle-calendar-list">{scheduled.map((entry) => <article key={entry.id}><time>{dateLabel(entry.scheduled_for!)}</time><strong>{entry.title}</strong><p>{entry.intention || entry.content?.reflection?.slice(0,180)}</p></article>)}</div> : <p className="oracle-empty-state">No reminders scheduled. Add a reminder date to any reflection.</p>}
      </section>

      <section className="oracle-export-panel">
        <div><p className="eyebrow">TAKE YOUR DATA WITH YOU</p><h3>Export Oracle</h3><p>Download your private reflections as a spreadsheet or calendar file.</p></div>
        <a href="/api/oracle/export?format=csv">Export CSV</a><a href="/api/oracle/export?format=ics">Export calendar (.ics)</a>
      </section>
    </div>
  );
}
