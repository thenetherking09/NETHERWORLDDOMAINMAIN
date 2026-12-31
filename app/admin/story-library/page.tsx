import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPermission } from "@/lib/admin/access";
import { reviewStoryLibrarySubmissionAction } from "@/app/admin/actions";
import { loadStoryFull } from "@/lib/oracle/file-storage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Story Library Moderation | Netherworld Domain" };

export default async function StoryLibraryModerationPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const [{ admin, memberId }, query] = await Promise.all([
    requireAdminPermission("ADMIN_MODERATION"),
    searchParams,
  ]);
  const { data: submissions, error } = await admin.from("story_library_submissions")
    .select("id,story_id,submitted_by,status,created_at,moderator_note")
    .eq("status", "PENDING").order("created_at", { ascending: true }).limit(100);
  const memberIds = [...new Set((submissions ?? []).map((item) => item.submitted_by))];
  const { data: profiles } = await (memberIds.length
    ? admin.from("profiles").select("id,display_name,signet").in("id", memberIds)
    : Promise.resolve({ data: [] }));

  // Load story metadata from file storage
  const stories = await Promise.all(
    (submissions ?? []).map(async (submission) => {
      const story = await loadStoryFull(submission.submitted_by, submission.story_id);
      return story ? {
        id: story.meta.id,
        title: story.meta.title,
        synopsis: story.meta.synopsis,
        genre: story.meta.genre,
        updated_at: story.meta.updated_at,
      } : null;
    })
  );
  const storyById = new Map(stories.filter(Boolean).map((story) => [story!.id, story!]));
  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const notice = query.saved === "approved" ? "Story approved and published to the member library." :
    query.saved === "rejected" ? "Story submission rejected." : "";
  const errorText = query.error === "invalid-review" ? "The review request was invalid." :
    query.error === "review-failed" ? "The review could not be completed. Check the server log and try again." : "";

  return (
    <main className="workspace-page member-area-page admin-page">
      <header className="workspace-header member-area-header">
        <Link className="workspace-brand" href="/admin">NETHERWORLD DOMAIN</Link>
        <nav className="member-main-nav" aria-label="Admin navigation">
          <Link href="/admin">Control panel</Link>
          <Link href="/admin/archive">Archive moderation</Link>
          <Link href="/archive/stories">Published Story Library</Link>
        </nav>
        <div className="workspace-account"><span>ADMIN MODERATION</span><Link className="workspace-signout" href="/admin">Exit</Link></div>
      </header>
      <section className="member-page-intro admin-intro">
        <p className="eyebrow">MEMBER CONTRIBUTIONS · MODERATION</p>
        <h1>Story Library.</h1>
        <p>Review member-submitted stories. Approval publishes a snapshot; later private draft edits do not silently change the published work.</p>
      </section>
      {notice ? <p className="admin-notice" role="status">{notice}</p> : null}
      {errorText ? <p className="admin-error" role="alert">{errorText}</p> : null}
      <section className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">PENDING REVIEW</p><h2>Submissions</h2></div><span className="admin-count">{submissions?.length ?? 0} pending</span></div>
        {error ? <p className="admin-error">The story moderation queue could not be loaded.</p> : submissions?.length ? (
          <div className="admin-story-review-list">
            {submissions.map((submission) => {
              const story = storyById.get(submission.story_id);
              const author = profileById.get(submission.submitted_by);
              return <article className="admin-story-review-card" key={submission.id}>
                <div className="admin-story-review-meta"><span>SUBMITTED {new Date(submission.created_at).toLocaleString("en-IN")}</span><span>BY {author?.display_name || author?.signet || "Member"}</span></div>
                <h3>{story?.title || "Story unavailable"}</h3>
                {story?.genre ? <span className="oracle-story-genre">{story.genre}</span> : null}
                <p>{story?.synopsis || "No synopsis provided."}</p>
                <small>Story updated {story?.updated_at ? new Date(story.updated_at).toLocaleString("en-IN") : "—"}</small>
                <form action={reviewStoryLibrarySubmissionAction} className="admin-story-review-form">
                  <input type="hidden" name="submissionId" value={submission.id} />
                  <label>Moderator note<textarea name="moderatorNote" rows={3} maxLength={2000} placeholder="Optional feedback for the member" /></label>
                  <div><button type="submit" name="decision" value="APPROVED">Approve &amp; publish</button><button type="submit" name="decision" value="REJECTED">Reject submission</button></div>
                </form>
              </article>;
            })}
          </div>
        ) : <p>No story submissions are waiting for review.</p>}
      </section>
      <p className="admin-footnote">Authorized moderator: {memberId}</p>
    </main>
  );
}
