import type { Metadata } from "next";
import { OraclePanel } from "@/components/oracle/OraclePanel";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Oracle | Netherworld Domain" };

type PageProps = { searchParams: Promise<{ message?: string; error?: string }> };

const notices: Record<string, string> = {
  "reflection-saved": "Your reflection has been saved.",
  "reflection-updated": "Your reflection has been updated. The previous version is available in revision history.",
  "revision-restored": "The selected revision has been restored.",
  "entry-deleted": "The reflection was deleted.",
  "story-created": "Your story and first chapter are ready.",
  "chapter-created": "Your chapter has been added.",
  "chapter-updated": "Chapter saved. Its previous version is preserved.",
  "story-deleted": "The story and its chapters were deleted.",
  "story-revision-restored": "The selected chapter version has been restored. The replaced version remains in history.",
  "story-element-created": "Your character or place has been added to the story world.",
  "story-element-deleted": "The story world note was removed.",
  "lore-saved": "The lore entry has been saved.",
  "timeline-saved": "The timeline event has been added.",
  "relationship-saved": "The story relationship has been saved.",
};
const errors: Record<string, string> = {
  "invalid-reflection": "Check the reflection fields and try again.",
  "oracle-save-failed": "Oracle could not save that change. Please try again.",
  "story-invalid": "Check the story or chapter fields and try again.",
  "story-save-failed": "The story library could not save that change. Apply the Oracle story migration and try again.",
};

export default async function OraclePage({ searchParams }: PageProps) {
  const [{ profile, supabase, memberId }, query] = await Promise.all([requireActiveMember(), searchParams]);
  const [{ data: entries, error: entriesError }, { data: revisions, error: revisionsError }, { data: stories, error: storiesError }] = await Promise.all([
    supabase.from("oracle_entries")
      .select("id,title,content,tags,mood_code,intention,scheduled_for,created_at,updated_at,is_favorite")
      .eq("owner_id", memberId).order("updated_at", { ascending: false }).limit(200),
    supabase.from("oracle_entry_revisions")
      .select("id,entry_id,title,saved_at").eq("owner_id", memberId)
      .order("saved_at", { ascending: false }).limit(500),
    supabase.from("oracle_stories").select("id,title,synopsis,genre,status,updated_at")
      .eq("owner_id", memberId).order("updated_at", { ascending: false }).limit(100),
  ]);
  const storyIds = (stories ?? []).map((story) => story.id);
  const [{ data: chapters, error: chaptersError }, { data: storyRevisions, error: storyRevisionsError }, { data: elements, error: elementsError }, { data: lore, error: loreError }, { data: timeline, error: timelineError }, { data: relationships, error: relationshipsError }] = await Promise.all([
    storyIds.length
      ? supabase.from("oracle_story_chapters").select("id,story_id,title,body,chapter_order,updated_at").in("story_id", storyIds).order("chapter_order", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    storyIds.length
      ? supabase.from("oracle_story_revisions").select("id,chapter_id,title,saved_at").in("story_id", storyIds).order("saved_at", { ascending: false }).limit(500)
      : Promise.resolve({ data: [], error: null }),
    storyIds.length
      ? supabase.from("oracle_story_elements").select("id,story_id,element_type,name,description").in("story_id", storyIds).order("name", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    storyIds.length
      ? supabase.from("oracle_story_lore").select("id,story_id,title,content,canon_state,source_note").in("story_id", storyIds).order("updated_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    storyIds.length
      ? supabase.from("oracle_story_timeline_events").select("id,story_id,title,description,occurred_at,canon_state").in("story_id", storyIds).order("occurred_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    storyIds.length
      ? supabase.from("oracle_story_relationships").select("id,story_id,source_element_id,target_element_id,relationship_type,description").in("story_id", storyIds).order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="oracle" />
      <section className="member-page-intro oracle-page-intro">
        <p className="eyebrow">YOUR PRIVATE WRITING ROOM</p>
        <h1>The Oracle.</h1>
        <p>Stories first. Chapters, drafts and revisions, with image discovery from every Gallery folder built into the chat.</p>
      </section>
      <div className="member-page-content">
        {entriesError || revisionsError ? <p className="auth-error" role="alert">Oracle journal records could not be loaded. Check the Oracle calendar and revision migrations.</p> : null}
        {storiesError || chaptersError || storyRevisionsError || elementsError || loreError || timelineError || relationshipsError ? <p className="auth-error" role="alert">The story library needs the Oracle story migration before it can be used.</p> : null}
        <OraclePanel
          entries={(entries ?? []) as never[]}
          revisions={(revisions ?? []) as never[]}
          stories={(stories ?? []) as never[]}
          chapters={(chapters ?? []) as never[]}
          storyRevisions={(storyRevisions ?? []) as never[]}
          elements={(elements ?? []) as never[]}
          lore={(lore ?? []) as never[]}
          timeline={(timeline ?? []) as never[]}
          relationships={(relationships ?? []) as never[]}
          notice={query.message ? notices[query.message] : undefined}
          error={query.error ? errors[query.error] : undefined}
        />
      </div>
    </main>
  );
}
