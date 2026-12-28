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
  ]);

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="oracle" />
      <section className="member-page-intro">
        <p className="eyebrow">PRIVATE REFLECTION SPACE</p>
        <h1>The Oracle.</h1>
        <p>A private journal with prompts, reminders, favorites, Gallery references, export and revision recovery.</p>
      </section>
      <div className="member-page-content">
        {entriesError || revisionsError ? <p className="auth-error" role="alert">Oracle records could not be loaded. Check that the Oracle calendar and revision migrations have been applied.</p> : null}\n        {storiesError || chaptersError || storyRevisionsError ? <p className="auth-error" role="alert">The story library needs the Oracle story migration before it can be used.</p> : null}
        <OraclePanel
          entries={(entries ?? []) as never[]}
          revisions={(revisions ?? []) as never[]}\n          stories={(stories ?? []) as never[]}\n          chapters={(chapters ?? []) as never[]}\n          storyRevisions={(storyRevisions ?? []) as never[]}
          notice={query.message ? notices[query.message] : undefined}
          error={query.error ? errors[query.error] : undefined}
        />
      </div>
    </main>
  );
}
