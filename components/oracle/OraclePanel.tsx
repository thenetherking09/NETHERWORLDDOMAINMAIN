import type { SupabaseClient } from "@supabase/supabase-js";
import Link from "next/link";
import { saveOracleReflectionAction, updateOracleReflectionAction, restoreOracleRevisionAction } from "@/app/oracle/actions";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { OracleGalleryCommand } from "@/components/oracle/OracleGalleryCommand";

const PROMPTS = [
  ["CONSIDER_A_CHOICE", "A question of patience", "What decision deserves patience rather than urgency?"],
  ["REMEMBER_AIM", "The longer view", "What matters most in the long view?"],
  ["RELEASE_NOISE", "What may be set aside", "What can be set aside without losing what is important?"],
  ["DEFINE_BOUNDARY", "A clearer boundary", "Which boundary would make your next step clearer?"],
  ["PRESERVE_LESSON", "A lesson to preserve", "What lesson from recent events should be preserved?"],
] as const;

function slugify(value: string) {
  return value.toLowerCase().replace(/\\s+/g, "-");
}

export async function OraclePanel({
  supabase,
  memberId,
  message,
  error,
}: {
  supabase: SupabaseClient;
  memberId: string;
  message?: string;
  error?: string;
}) {
  const [{ data: configuration }, { data: entries, error: entriesError }, { data: galleryItems, error: galleryError }] = await Promise.all([
    supabase.from("oracle_configuration").select("enabled, configuration").eq("singleton", true).maybeSingle(),
    supabase.from("oracle_entries").select("id, entry_type, title, content, created_at, updated_at, tags, mood_code, is_favorite, intention, scheduled_for")
      .eq("owner_id", memberId).order("created_at", { ascending: false }).limit(30),
    supabase.from("gallery_items")
      .select("id, media_asset_id, title, description, corridor_id")
      .eq("visibility_state", "PUBLIC").order("created_at", { ascending: false }).limit(48),
  ]);

  if (!configuration?.enabled) {
    return (
      <section className="oracle-panel">
        <p className="eyebrow">ORACLE · REFLECTION AND RECORD</p>
        <h2>The Oracle is resting.</h2>
        <p>The Oracle is currently unavailable.</p>
      </section>
    );
  }

  const entryIds = (entries ?? []).map((entry) => entry.id);
  const { data: revisions } = entryIds.length ? await supabase.from("oracle_entry_revisions")
    .select("id,entry_id,saved_at").eq("owner_id", memberId).in("entry_id", entryIds)
    .order("saved_at", { ascending: false }).limit(120) : { data: [] };
  const revisionsByEntry = new Map<string, typeof revisions>();
  for (const revision of revisions ?? []) revisionsByEntry.set(revision.entry_id, [...(revisionsByEntry.get(revision.entry_id) ?? []), revision]);
  const scheduledEntries = [...(entries ?? [])].filter((entry) => Boolean(entry.scheduled_for))
    .sort((left, right) => new Date(left.scheduled_for!).getTime() - new Date(right.scheduled_for!).getTime());
  const calendarNow = new Date();
  const calendarYear = calendarNow.getUTCFullYear();
  const calendarMonth = calendarNow.getUTCMonth();
  const calendarMonthStart = new Date(Date.UTC(calendarYear, calendarMonth, 1));
  const calendarDaysInMonth = new Date(Date.UTC(calendarYear, calendarMonth + 1, 0)).getUTCDate();
  const calendarOffset = calendarMonthStart.getUTCDay();
  const calendarCells = Array.from({ length: Math.ceil((calendarOffset + calendarDaysInMonth) / 7) * 7 }, (_, index) => {
    const day = index - calendarOffset + 1;
    return day > 0 && day <= calendarDaysInMonth ? day : null;
  });
  const calendarEventsByDate = new Map<string, typeof scheduledEntries>();
  for (const entry of scheduledEntries) {
    const dateKey = new Date(entry.scheduled_for!).toISOString().slice(0, 10);
    calendarEventsByDate.set(dateKey, [...(calendarEventsByDate.get(dateKey) ?? []), entry]);
  }

  const assetIds = [...new Set((galleryItems ?? []).map((item) => item.media_asset_id))];
  const { data: assets } = assetIds.length
    ? await supabase.from("media_assets")
        .select("id, storage_bucket, storage_path, media_type, processing_state, visibility_state")
        .in("id", assetIds).eq("visibility_state", "PUBLIC").eq("processing_state", "READY")
    : { data: [] };
  const assetById = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  const signedUrlById = new Map<string, string>();
  await Promise.all((assets ?? []).map(async (asset) => {
    const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 3600);
    if (data?.signedUrl) signedUrlById.set(asset.id, data.signedUrl);
  }));

  const galleryMedia = (galleryItems ?? []).flatMap((item) => {
    const asset = assetById.get(item.media_asset_id);
    const src = signedUrlById.get(item.media_asset_id);
    if (!asset || !src || !["IMAGE", "VIDEO"].includes(asset.media_type)) return [];
    const corridor = GALLERY_COLLECTIONS.find((collection) => collection.id === item.corridor_id);
    return [{ ...item, media_type: asset.media_type, src, corridorName: corridor?.name ?? "Gallery" }];
  });
  const archivedAssetIds = [...new Set((entries ?? []).flatMap((entry) => {
    const content = entry.content && typeof entry.content === "object" && !Array.isArray(entry.content)
      ? entry.content as Record<string, unknown> : {};
    const media = Array.isArray(content.gallery_media) ? content.gallery_media : [];
    return media.flatMap((item) => item && typeof item === "object" && "asset_id" in item && typeof item.asset_id === "string" ? [item.asset_id] : []);
  }))];
  const { data: archivedAssets } = archivedAssetIds.length
    ? await supabase.from("media_assets").select("id, storage_bucket, storage_path, media_type, visibility_state, processing_state")
        .in("id", archivedAssetIds).eq("visibility_state", "PUBLIC").eq("processing_state", "READY")
    : { data: [] };
  const archivedUrlById = new Map<string, string>();
  await Promise.all((archivedAssets ?? []).map(async (asset) => {
    const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 3600);
    if (data?.signedUrl) archivedUrlById.set(asset.id, data.signedUrl);
  }));

  return (
    <section className="oracle-panel" aria-labelledby="oracle-title">
      <div className="castle-section-heading">
        <div>
          <p className="eyebrow">ORACLE · REFLECTION AND RECORD</p>
          <h2 id="oracle-title">The Oracle</h2>
        </div>
        <span className="directory-count">PRIVATE REFLECTIONS</span>
      </div>
      <p className="oracle-introduction">
        Reflect, preserve your thoughts, and draw directly from public works in the Gallery.
        Selected Gallery images and videos are saved as references with your private Oracle entry.
      </p>
      {message === "reflection-saved" ? <p className="auth-message" role="status">Your reflection and selected Gallery references have been preserved in your private archive.</p> : null}
      {error === "invalid-reflection" ? <p className="auth-error" role="alert">Choose a prompt and write a reflection of no more than 8,000 characters.</p> : null}
      {error === "oracle-save-failed" ? <p className="auth-error" role="alert">The reflection could not be preserved. Confirm the database installation.</p> : null}
      {message === "reflection-updated" ? <p className="auth-message" role="status">Your reflection was updated and its previous version was archived.</p> : null}
      {message === "revision-restored" ? <p className="auth-message" role="status">The selected revision was restored. The version it replaced was also archived.</p> : null}
      <div className="oracle-export-links"><Link href="/api/oracle/export?format=csv">Export reflections (CSV)</Link><Link href="/api/oracle/export?format=ics">Export calendar (iCalendar)</Link></div>
      <section className="oracle-calendar" aria-label="Oracle calendar">
        <div className="oracle-calendar-heading"><h3>{calendarMonthStart.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</h3><span>{scheduledEntries.length} scheduled · UTC</span></div>
        <div className="oracle-calendar-grid">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <strong key={day}>{day}</strong>)}
          {calendarCells.map((day, index) => {
            const key = day ? new Date(Date.UTC(calendarYear, calendarMonth, day)).toISOString().slice(0, 10) : "";
            const dayEvents = key ? calendarEventsByDate.get(key) ?? [] : [];
            return <div className={day ? "oracle-calendar-day" : "oracle-calendar-day is-empty"} key={index}>
              {day ? <span>{day}</span> : null}
              {dayEvents.slice(0, 2).map((event) => <small key={event.id}>{event.title || "Oracle reminder"}</small>)}
              {dayEvents.length > 2 ? <small>+{dayEvents.length - 2} more</small> : null}
            </div>;
          })}
        </div>
        {scheduledEntries.length ? <div className="oracle-calendar-upcoming">
          {scheduledEntries.slice(0, 12).map((entry) => <div key={entry.id}>
            <time dateTime={entry.scheduled_for!}>{new Date(entry.scheduled_for!).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC</time>
            <strong>{entry.title || "Oracle reminder"}</strong>
          </div>)}
        </div> : <p className="oracle-entry-empty">No reminders scheduled. Add a UTC calendar reminder while writing a reflection.</p>}
      </section>

      <OracleGalleryCommand />

      <div className="oracle-writing-desk">
        <p className="eyebrow">A QUESTION FOR CONSIDERATION</p>
        <form action={saveOracleReflectionAction}>
          <label className="oracle-prompt-field">
            <span>Select a reflection prompt</span>
            <select name="promptCode" defaultValue="CONSIDER_A_CHOICE">
              {PROMPTS.map(([code, label]) => <option value={code} key={code}>{label}</option>)}
            </select>
          </label>
          <label className="oracle-reflection-field">
            <span>Your reflection</span>
            <textarea name="reflection" rows={5} maxLength={8000} required placeholder="Write privately. This entry belongs to your signet alone." />
          </label>
          <div className="oracle-entry-options">
            <label><span>Calendar reminder (UTC)</span><input type="datetime-local" name="scheduledFor" /></label>
            <label><span>Tags (comma separated)</span><input name="tags" maxLength={300} placeholder="ideas, memories, decisions" /></label>
            <label><span>Mood</span><select name="moodCode" defaultValue=""><option value="">No mood label</option><option value="CALM">Calm</option><option value="HOPEFUL">Hopeful</option><option value="FOCUSED">Focused</option><option value="UNCERTAIN">Uncertain</option><option value="GRATEFUL">Grateful</option><option value="LOW">Low</option></select></label>
            <label><span>Private intention (optional)</span><input name="intention" maxLength={300} placeholder="Something I want to keep in mind…" /></label>
          </div>

          <div className="oracle-gallery-picker">
            <div className="oracle-gallery-picker-heading">
              <div><p className="eyebrow">DRAW FROM THE GALLERY</p><h3>Gallery references</h3></div>
              <span>{galleryMedia.length} AVAILABLE</span>
            </div>
            <p className="oracle-gallery-note">Choose up to eight public Gallery works to attach to this reflection. Images and videos remain in their original Gallery collection; the Oracle stores private references, not duplicate files.</p>
            {galleryError ? <p className="auth-error" role="alert">Gallery references could not be loaded.</p> : galleryMedia.length ? (
              <div className="oracle-gallery-grid">
                {galleryMedia.map((item) => (
                  <label className="oracle-gallery-choice" key={item.id}>
                    <input type="checkbox" name="galleryMediaId" value={item.id} />
                    <span className="oracle-gallery-thumb">
                      {item.media_type === "VIDEO"
                        ? <video src={item.src} muted playsInline preload="metadata" />
                        : <img src={item.src} alt="" loading="lazy" />}
                      <span className="oracle-gallery-kind">{item.media_type}</span>
                    </span>
                    <span className="oracle-gallery-choice-copy"><strong>{item.title}</strong><small>{item.corridorName}</small></span>
                  </label>
                ))}
              </div>
            ) : <p className="oracle-entry-empty">No public, ready Gallery works are available to reference yet.</p>}
          </div>
          <button className="auth-button" type="submit">Preserve Reflection</button>
        </form>
      </div>

      <div className="oracle-archive-list">
        <div className="oracle-archive-heading">
          <h3>Your Recent Reflections</h3><span>{entries?.length ?? 0} RECORDS</span>
        </div>
        {entriesError ? <p className="auth-error" role="alert">Your Oracle archive could not be loaded.</p> :
          entries && entries.length ? entries.map((entry) => {
            const content = entry.content && typeof entry.content === "object" && !Array.isArray(entry.content)
              ? entry.content as Record<string, unknown> : {};
            const reflection = typeof content.reflection === "string" ? content.reflection : "";
            const media = Array.isArray(content.gallery_media) ? content.gallery_media : [];
            return (
              <article className="oracle-entry" key={entry.id}>
                <div><span className="oracle-entry-type">{entry.entry_type} · {new Date(entry.created_at).toLocaleDateString()}{entry.mood_code ? ` · ${entry.mood_code}` : ""}{entry.scheduled_for ? ` · Scheduled ${new Date(entry.scheduled_for).toLocaleString()}` : ""}</span><h4>{entry.title ?? "Preserved Reflection"}</h4></div>
                <div className="oracle-entry-body">
                  {reflection ? <p>{reflection}</p> : <p className="oracle-entry-empty">This entry has no reflection text.</p>}{entry.tags?.length ? <p className="oracle-entry-tags">{entry.tags.join(" · ")}</p> : null}{entry.intention ? <p className="oracle-entry-intention">Intention: {entry.intention}</p> : null}
                  {media.length ? <div className="oracle-entry-media">{media.map((item, index) => {
                    if (!item || typeof item !== "object") return null;
                    const record = item as Record<string, unknown>;
                    const assetId = typeof record.asset_id === "string" ? record.asset_id : "";
                    const src = archivedUrlById.get(assetId);
                    if (!src) return null;
                    return <div className="oracle-entry-media-item" key={assetId || index}>
                      {record.media_type === "VIDEO" ? <video src={src} controls playsInline preload="metadata" /> : <img src={src} alt={typeof record.title === "string" ? record.title : "Gallery reference"} loading="lazy" />}
                      <span>{typeof record.title === "string" ? record.title : "Gallery reference"}</span>
                    </div>;
                  })}</div> : null}
                  {entry.entry_type === "NOTE" ? <details className="oracle-entry-edit"><summary>Edit or recover this reflection</summary>
                    <form action={updateOracleReflectionAction}>
                      <input type="hidden" name="entryId" value={entry.id} />
                      <label>Title<input name="title" defaultValue={entry.title ?? ""} maxLength={180} /></label>
                      <label>Reflection<textarea name="reflection" defaultValue={reflection} maxLength={8000} rows={4} /></label>
                      <label>Tags<input name="tags" defaultValue={(entry.tags ?? []).join(", ")} maxLength={300} /></label>
                      <label>Mood<select name="moodCode" defaultValue={entry.mood_code ?? ""}><option value="">No mood label</option><option value="CALM">Calm</option><option value="HOPEFUL">Hopeful</option><option value="FOCUSED">Focused</option><option value="UNCERTAIN">Uncertain</option><option value="GRATEFUL">Grateful</option><option value="LOW">Low</option></select></label>
                      <label>Intention<input name="intention" defaultValue={entry.intention ?? ""} maxLength={300} /></label>
                      <label>Calendar reminder (UTC)<input type="datetime-local" name="scheduledFor" defaultValue={entry.scheduled_for ? new Date(entry.scheduled_for).toISOString().slice(0, 16) : ""} /></label>
                      <button type="submit">Save changes</button>
                    </form>
                    {(revisionsByEntry.get(entry.id) ?? []).length ? <div className="oracle-revision-list"><strong>Saved versions</strong>{(revisionsByEntry.get(entry.id) ?? []).map((revision) => <form action={restoreOracleRevisionAction} key={revision.id}>
                      <input type="hidden" name="entryId" value={entry.id} /><input type="hidden" name="revisionId" value={revision.id} />
                      <span>{new Date(revision.saved_at).toLocaleString()}</span><button type="submit">Restore</button>
                    </form>)}</div> : <p className="oracle-entry-empty">No earlier versions saved yet. Editing this entry will create one.</p>}
                  </details> : null}
                </div>
              </article>
            );
          }) : <div className="oracle-empty-state"><span aria-hidden="true">✧</span><p>No reflections have yet been preserved here.</p></div>}
      </div>
    </section>
  );
}
