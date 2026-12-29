import Link from "next/link";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/admin/access";
import { reviewArchiveSubmissionAction } from "@/app/admin/archive/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Archive moderation | Netherworld Domain" };

type Props = { searchParams: Promise<{ saved?: string; error?: string }> };

export default async function AdminArchivePage({ searchParams }: Props) {
  const [{ admin, memberId }, query] = await Promise.all([requireAdminPermission("ADMIN_MODERATION"), searchParams]);
  const { data: submissions, error } = await admin.from("archive_submissions")
    .select("id,media_asset_id,submitted_by,status,submitter_note,moderator_note,created_at")
    .order("created_at", { ascending: true }).limit(200);
  const assetIds = [...new Set((submissions ?? []).map(item => item.media_asset_id))];
  const memberIds = [...new Set((submissions ?? []).map(item => item.submitted_by))];
  const [{ data: assets }, { data: profiles }] = await Promise.all([
    assetIds.length ? admin.from("media_assets").select("id,title,media_type,storage_bucket,storage_path,visibility_state,processing_state").in("id", assetIds) : Promise.resolve({ data: [] }),
    memberIds.length ? admin.from("profiles").select("id,display_name,signet").in("id", memberIds) : Promise.resolve({ data: [] }),
  ]);
  const assetMap = new Map((assets ?? []).map(item => [item.id, item]));
  const profileMap = new Map((profiles ?? []).map(item => [item.id, item]));
  return (
    <main className="workspace-page member-area-page admin-page">
      <header className="workspace-header member-area-header"><Link className="workspace-brand" href="/workspace">NETHERWORLD DOMAIN</Link><nav className="member-main-nav"><Link href="/admin">Admin home</Link><Link href="/archive">Member Archive</Link></nav><div className="workspace-account"><span>MODERATION</span><Link className="workspace-signout" href="/admin">Back to admin</Link></div></header>
      <section className="member-page-intro admin-intro"><p className="eyebrow">ADMIN · MODERATION</p><h1>Visual Archive review.</h1><p>Review member-submitted media. Approval records the moderation decision; it does not move or duplicate the original media file.</p></section>
      {query.saved ? <p className="admin-notice" role="status">Submission {query.saved}.</p> : null}
      {query.error ? <p className="admin-error" role="alert">The requested moderation action could not be completed ({query.error}).</p> : null}
      <section className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">SUBMISSION QUEUE</p><h2>Member contributions</h2><p>{(submissions ?? []).filter(item => item.status === "PENDING").length} awaiting review · {submissions?.length ?? 0} total shown</p></div></div>
        {error ? <p className="admin-error">The moderation queue could not be loaded. Check the Phase 1 archive migration.</p> : submissions?.length ? <div className="archive-admin-queue">{submissions.map(item => {
          const asset = assetMap.get(item.media_asset_id);
          const profile = profileMap.get(item.submitted_by);
          return <article key={item.id}>
            <div className="archive-admin-item-heading"><div><span className="eyebrow">{asset?.media_type ?? "MEDIA"} · {item.status}</span><h3>{asset?.title || item.media_asset_id}</h3><p>Submitted by {profile?.display_name || profile?.signet || item.submitted_by} · {new Date(item.created_at).toLocaleString("en-IN")}</p></div><code>{item.id}</code></div>
            <p>{item.submitter_note || "No submitter note."}</p>
            {asset ? <small>{asset.visibility_state} · {asset.processing_state} · {asset.storage_bucket}/{asset.storage_path}</small> : <small>Media record unavailable.</small>}
            {item.status === "PENDING" ? <form action={reviewArchiveSubmissionAction} className="archive-review-form"><input type="hidden" name="submissionId" value={item.id} /><label>Moderator note<textarea name="moderatorNote" rows={2} maxLength={2000} defaultValue={item.moderator_note} /></label><div><button type="submit" name="decision" value="APPROVED">Approve</button><button type="submit" name="decision" value="REJECTED">Reject</button></div></form> : item.moderator_note ? <p><strong>Moderator note:</strong> {item.moderator_note}</p> : null}
          </article>;
        })}</div> : <p>No member submissions yet.</p>}
      </section>
      <p className="admin-footnote">Authorized moderator session: {memberId}</p>
    </main>
  );
}
