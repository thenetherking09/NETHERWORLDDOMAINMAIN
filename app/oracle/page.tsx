import type { Metadata } from "next";
import { OraclePanel } from "@/components/oracle/OraclePanel";
import { OracleStoryWorkspace } from "@/components/oracle/OracleStoryWorkspace";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Oracle | Netherworld Domain" };

type OraclePageProps = { searchParams: Promise<{ message?: string; error?: string }> };

export default async function OraclePage({ searchParams }: OraclePageProps) {
  const query = await searchParams;
  const { profile, supabase, memberId } = await requireActiveMember();
  const [{ data: entries, error }, { data: stories, error: storiesError }] = await Promise.all([
    supabase.from("oracle_entries")
      .select("id,title,content,created_at,updated_at,tags,mood_code,intention,scheduled_for,is_favorite").eq("owner_id", memberId)
      .order("created_at", { ascending: true }).limit(200),
    supabase.from("oracle_stories")
      .select("id,title,synopsis,genre,status,updated_at").eq("owner_id", memberId)
      .order("updated_at", { ascending: false }).limit(100),
  ]);

  const entryIds = (entries ?? []).map((entry) => entry.id);
  const { data: entryRevisions, error: entryRevisionsError } = entryIds.length
    ? await supabase.from("oracle_entry_revisions").select("id,entry_id,title,saved_at")
        .eq("owner_id", memberId).in("entry_id", entryIds)
        .order("saved_at", { ascending: false }).limit(500)
    : { data: [], error: null };

  const storyIds = (stories ?? []).map((story) => story.id);
  const { data: storySubmissions, error: storySubmissionsError } = await supabase.from("story_library_submissions")
    .select("id,story_id,status,created_at,moderator_note")
    .eq("submitted_by", memberId).order("created_at", { ascending: false }).limit(100);
  const { data: visualReferences, error: visualReferencesError } = storyIds.length
    ? await supabase.from("oracle_story_visual_references")
        .select("id,story_id,title,media_type,source_type,repository_path,gallery_item_id")
        .eq("owner_id", memberId).in("story_id", storyIds).order("created_at", { ascending: false }).limit(500)
    : { data: [], error: null };
  const [chaptersResult, revisionsResult, elementsResult, loreResult, timelineResult, relationshipsResult] = storyIds.length
    ? await Promise.all([
        supabase.from("oracle_story_chapters")
          .select("id,story_id,title,body,chapter_order,updated_at")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("chapter_order", { ascending: true }).limit(500),
        supabase.from("oracle_story_revisions")
          .select("id,chapter_id,title,saved_at")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("saved_at", { ascending: false }).limit(500),
        supabase.from("oracle_story_elements")
          .select("id,story_id,element_type,name,description")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("created_at", { ascending: true }).limit(500),
        supabase.from("oracle_story_lore")
          .select("id,story_id,title,content,canon_state,source_note")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("created_at", { ascending: true }).limit(500),
        supabase.from("oracle_story_timeline_events")
          .select("id,story_id,title,description,occurred_at,canon_state")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("sort_order", { ascending: true }).limit(500),
        supabase.from("oracle_story_relationships")
          .select("id,story_id,source_element_id,target_element_id,relationship_type,description")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("created_at", { ascending: true }).limit(500),
      ])
    : [
        { data: [], error: null }, { data: [], error: null }, { data: [], error: null },
        { data: [], error: null }, { data: [], error: null }, { data: [], error: null },
      ];

  const storyWorkspaceError = storiesError || storySubmissionsError || visualReferencesError || chaptersResult.error || revisionsResult.error ||
    elementsResult.error || loreResult.error || timelineResult.error || relationshipsResult.error;

  return (
    <main className="workspace-page member-area-page oracle-chat-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="oracle" />
      <div className="oracle-chat-shell">
        {error ? <p className="auth-error" role="alert">Your Oracle conversation could not be loaded. Please refresh and try again.</p> : null}
        {entryRevisionsError ? <p className="auth-error" role="alert">Oracle revision history could not be loaded.</p> : null}
        <OraclePanel entries={(entries ?? []) as never[]} revisions={(entryRevisions ?? []) as never[]} />
        <details className="oracle-story-studio-drawer">
          <summary>Story Studio <span aria-hidden="true">＋</span></summary>
          {storyWorkspaceError ? (
            <p className="auth-error" role="alert">Story Studio could not load all of its saved material. Your existing stories have not been changed. Please refresh and try again.</p>
          ) : (
            <OracleStoryWorkspace
              stories={(stories ?? []) as never[]}
              chapters={(chaptersResult.data ?? []) as never[]}
              revisions={(revisionsResult.data ?? []) as never[]}
              elements={(elementsResult.data ?? []) as never[]}
              lore={(loreResult.data ?? []) as never[]}
              timeline={(timelineResult.data ?? []) as never[]}
              relationships={(relationshipsResult.data ?? []) as never[]}
              submissions={(storySubmissions ?? []) as never[]}
              visualReferences={(visualReferences ?? []) as never[]}
            />
          )}
        </details>
      </div>
    </main>
  );
}
