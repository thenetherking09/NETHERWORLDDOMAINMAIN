"use client";

import { addOracleChapterAction, createOracleStoryAction, createOracleStoryElementAction, deleteOracleStoryAction, deleteOracleStoryElementAction, restoreOracleStoryRevisionAction, updateOracleChapterAction, saveStoryLoreAction, saveStoryTimelineAction, createOracleRelationshipAction, submitStoryToLibraryAction, withdrawStoryLibrarySubmissionAction } from "@/app/oracle/story-actions";
import { StoryVisualStudio } from "@/components/oracle/StoryVisualStudio";

type Story = { id: string; title: string; synopsis: string; genre: string; status: string; updated_at: string };
type Chapter = { id: string; story_id: string; title: string; body: string; chapter_order: number; updated_at: string };
type Revision = { id: string; chapter_id: string; title: string; saved_at: string };
type StoryElement = { id: string; story_id: string; element_type: "CHARACTER" | "PLACE"; name: string; description: string };
type Lore = { id: string; story_id: string; title: string; content: string; canon_state: string; source_note: string };
type TimelineEvent = { id: string; story_id: string; title: string; description: string; occurred_at: string | null; canon_state: string };
type StoryRelationship = { id: string; story_id: string; source_element_id: string; target_element_id: string; relationship_type: string; description: string };
type StorySubmission = { id: string; story_id: string; status: string; created_at: string; moderator_note: string };
type VisualReference = { id: string; story_id: string; title: string; media_type: "IMAGE" | "VIDEO"; source_type: "REPOSITORY" | "GALLERY"; repository_path: string | null; gallery_item_id: string | null };

export function OracleStoryWorkspace({ stories, chapters, revisions, elements, lore, timeline, relationships, submissions, visualReferences }: { stories: Story[]; chapters: Chapter[]; revisions: Revision[]; elements: StoryElement[]; lore: Lore[]; timeline: TimelineEvent[]; relationships: StoryRelationship[]; submissions: StorySubmission[]; visualReferences: VisualReference[] }) {
  return (
    <section className="oracle-stories" aria-labelledby="oracle-stories-title">
      <header className="oracle-stories-heading">
        <div><p className="eyebrow">THE PRIMARY ORACLE</p><h2 id="oracle-stories-title">Stories &amp; chapters</h2><p>Build longer works here. Keep drafts, chapters and revisions together, and use Visual Studio to attach Gallery images and films as private story references.</p></div>
        <span>{stories.length} {stories.length === 1 ? "STORY" : "STORIES"}</span>
      </header>
      <form action={createOracleStoryAction} className="oracle-story-create">
        <label>New story title<input name="title" maxLength={180} required placeholder="Give your story a name" /></label>
        <label>Genre or world<input name="genre" maxLength={80} placeholder="Fantasy, memoir, mystery…" /></label>
        <label>Short synopsis<textarea name="synopsis" rows={2} maxLength={1200} placeholder="What is this story about?" /></label>
        <button type="submit">Create story + first chapter</button>
      </form>
      {stories.length ? <div className="oracle-story-list">{stories.map((story) => {
        const storyChapters = chapters.filter((chapter) => chapter.story_id === story.id).sort((a,b) => a.chapter_order-b.chapter_order);
        const submission = submissions.find((item) => item.story_id === story.id);
        const storyVisualReferences = visualReferences.filter((item) => item.story_id === story.id);
        return (
          <article className="oracle-story-card" key={story.id}>
            <header><div><span className="oracle-story-status">{story.status.replace("_"," ")}</span><h3>{story.title}</h3><p>{story.synopsis || "No synopsis yet."}</p></div><form action={deleteOracleStoryAction}><input type="hidden" name="storyId" value={story.id} /><button type="submit" aria-label={"Delete story " + story.title}>Delete story</button></form></header>
            {story.genre ? <span className="oracle-story-genre">{story.genre}</span> : null}
            <div className="oracle-story-publication-controls">
              {submission ? <><span>Library review · {submission.status}</span>{submission.status === "PENDING" ? <form action={withdrawStoryLibrarySubmissionAction}><input type="hidden" name="submissionId" value={submission.id} /><button type="submit">Withdraw submission</button></form> : submission.moderator_note ? <small>{submission.moderator_note}</small> : null}</> : <form action={submitStoryToLibraryAction}><input type="hidden" name="storyId" value={story.id} /><button type="submit">Submit to Story Library for review</button></form>}
            </div>
            <StoryVisualStudio storyId={story.id} references={storyVisualReferences} />
            <div className="oracle-story-tools-row">
              <a href={"/api/oracle/story-export?storyId=" + story.id}>Export story · Markdown ↓</a>
              <span>{storyChapters.length} chapters · {elements.filter((element) => element.story_id === story.id).length} world notes</span>
            </div>
            <details className="oracle-story-worldbuilding">
              <summary>Characters &amp; places · {elements.filter((element) => element.story_id === story.id).length}</summary>
              <div className="oracle-story-elements">{elements.filter((element) => element.story_id === story.id).map((element) => <article key={element.id}><span>{element.element_type}</span><strong>{element.name}</strong><p>{element.description}</p><form action={deleteOracleStoryElementAction}><input type="hidden" name="elementId" value={element.id} /><button type="submit">Remove</button></form></article>)}</div>
              <form action={createOracleStoryElementAction} className="oracle-story-element-form">
                <input type="hidden" name="storyId" value={story.id} />
                <label>Type<select name="elementType" defaultValue="CHARACTER"><option value="CHARACTER">Character</option><option value="PLACE">Place</option></select></label>
                <label>Name<input name="name" maxLength={120} required placeholder="Name" /></label>
                <label>Notes<textarea name="description" rows={2} maxLength={4000} placeholder="Describe this character or place…" /></label>
                <button type="submit">Add to story world</button>
              </form>
              <div className="oracle-story-elements">{relationships.filter((item) => item.story_id === story.id).map((item) => <article key={item.id}><span>RELATIONSHIP</span><strong>{elements.find(element => element.id === item.source_element_id)?.name || "Unknown"} → {elements.find(element => element.id === item.target_element_id)?.name || "Unknown"}</strong><p>{item.relationship_type}{item.description ? " · " + item.description : ""}</p></article>)}</div>
              {elements.filter(element => element.story_id === story.id).length > 1 ? <form action={createOracleRelationshipAction} className="oracle-story-element-form"><input type="hidden" name="storyId" value={story.id} />
                <label>From<select name="sourceElementId" required>{elements.filter(element => element.story_id === story.id).map(element => <option key={element.id} value={element.id}>{element.name}</option>)}</select></label>
                <label>To<select name="targetElementId" required>{elements.filter(element => element.story_id === story.id).map(element => <option key={element.id} value={element.id}>{element.name}</option>)}</select></label>
                <label>Relationship<input name="relationshipType" maxLength={100} required placeholder="Allies, family, located in…" /></label>
                <label>Description<textarea name="description" rows={2} maxLength={2000} /></label><button type="submit">Add relationship</button>
              </form> : <p>Add at least two characters or places to connect them.</p>}
            </details>
            <details className="oracle-story-worldbuilding"><summary>Canon &amp; lore · {lore.filter((item) => item.story_id === story.id).length}</summary>
              <div className="oracle-story-elements">{lore.filter((item) => item.story_id === story.id).map((item) => <article key={item.id}><span>{item.canon_state}</span><strong>{item.title}</strong><p>{item.content}</p>{item.source_note ? <small>{item.source_note}</small> : null}</article>)}</div>
              <form action={saveStoryLoreAction} className="oracle-story-element-form"><input type="hidden" name="storyId" value={story.id} />
                <label>Entry title<input name="title" maxLength={180} required /></label><label>Canon state<select name="canonState" defaultValue="PROPOSED"><option value="PROPOSED">Proposed</option><option value="CONFIRMED">Confirmed</option><option value="RETIRED">Retired</option></select></label>
                <label>World lore<textarea name="content" rows={4} maxLength={20000} required /></label><label>Source note<input name="sourceNote" maxLength={2000} /></label><button type="submit">Save lore entry</button>
              </form>
            </details>
            <details className="oracle-story-worldbuilding"><summary>Timeline · {timeline.filter((item) => item.story_id === story.id).length} events</summary>
              <div className="oracle-story-elements">{timeline.filter((item) => item.story_id === story.id).map((item) => <article key={item.id}><span>{item.canon_state}</span><strong>{item.title}</strong><p>{item.description}</p><small>{item.occurred_at ? new Date(item.occurred_at).toLocaleString() : "Date not set"}</small></article>)}</div>
              <form action={saveStoryTimelineAction} className="oracle-story-element-form"><input type="hidden" name="storyId" value={story.id} />
                <label>Event title<input name="title" maxLength={180} required /></label><label>Canon state<select name="canonState" defaultValue="PROPOSED"><option value="PROPOSED">Proposed</option><option value="CONFIRMED">Confirmed</option><option value="RETIRED">Retired</option></select></label>
                <label>When (optional)<input name="occurredAt" type="datetime-local" /></label><label>Description<textarea name="description" rows={3} maxLength={6000} /></label><button type="submit">Add timeline event</button>
              </form>
            </details>
            <div className="oracle-chapter-list">{storyChapters.map((chapter) => {
              const count = revisions.filter((revision) => revision.chapter_id === chapter.id).length;
              return <details className="oracle-chapter" key={chapter.id}>
                <summary><span>CHAPTER {chapter.chapter_order}</span><strong>{chapter.title}</strong><small>{count} saved {count === 1 ? "revision" : "revisions"}</small></summary>
                <form action={updateOracleChapterAction}>
                  <input type="hidden" name="chapterId" value={chapter.id} />
                  <label>Chapter title<input name="title" defaultValue={chapter.title} maxLength={180} required /></label>
                  <label>Chapter manuscript<textarea name="body" defaultValue={chapter.body} rows={12} maxLength={50000} placeholder="Write your chapter…" /></label>
                  <div className="oracle-chapter-footer"><span>{chapter.body.length.toLocaleString("en-IN")} / 50,000 characters</span><button type="submit">Save chapter &amp; revision</button></div>
                </form>
                {count ? <details className="oracle-story-revisions"><summary>Revision recovery · {count}</summary>{revisions.filter((revision) => revision.chapter_id === chapter.id).map((revision) => <form action={restoreOracleStoryRevisionAction} key={revision.id}><input type="hidden" name="chapterId" value={chapter.id} /><input type="hidden" name="revisionId" value={revision.id} /><span>{revision.title} · {new Date(revision.saved_at).toLocaleString()}</span><button type="submit">Restore version</button></form>)}</details> : null}
              </details>;
            })}</div>
            <details className="oracle-add-chapter"><summary>＋ Add another chapter</summary><form action={addOracleChapterAction}><input type="hidden" name="storyId" value={story.id} /><label>Chapter title<input name="title" maxLength={180} required placeholder="Chapter Two" /></label><label>Start writing<textarea name="body" rows={5} maxLength={50000} placeholder="Begin the next chapter…" /></label><button type="submit">Add chapter</button></form></details>
          </article>
        );
      })}</div> : <p className="oracle-stories-empty">Your story library is empty. Create your first story above when you are ready.</p>}
    </section>
  );
}
