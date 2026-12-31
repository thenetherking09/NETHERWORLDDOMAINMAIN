import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { ArchiveUploadForm } from "@/components/archive/ArchiveUploadForm";
import { requireActiveMember } from "@/lib/workspace/member";
import { createArchiveFolderAction, submitArchiveAssetAction } from "@/app/archive/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Visual Archive | Netherworld Domain" };

type Props = { searchParams: Promise<{ message?: string; error?: string }> };

const notices: Record<string, string> = {
  "folder-created": "Your archive folder has been created.",
  submitted: "Your media has been submitted for admin review.",
};
const errors: Record<string, string> = {
  "invalid-folder": "Check the folder details and try again.",
  "invalid-submission": "Choose a valid media asset and folder.",
  "asset-not-ready": "Only media that has finished processing can be submitted.",
  "archive-save-failed": "The Archive could not save that change. Please try again.",
};

export default async function ArchivePage({ searchParams }: Props) {
  const [{ profile, supabase, memberId }, query] = await Promise.all([requireActiveMember(), searchParams]);
  const [{ data: folders, error: foldersError }, { data: submissions, error: submissionsError }, { data: assets, error: assetsError }, { data: links, error: linksError }] = await Promise.all([
    supabase.from("archive_folders").select("id,title,description,folder_kind,visibility_state,created_at").eq("owner_id", memberId).order("sort_order").order("title"),
    supabase.from("archive_submissions").select("id,media_asset_id,status,submitter_note,moderator_note,created_at,reviewed_at").eq("submitted_by", memberId).order("created_at", { ascending: false }).limit(100),
    supabase.from("media_assets").select("id,title,media_type,processing_state,created_at").eq("owner_id", memberId).eq("processing_state", "READY").order("created_at", { ascending: false }).limit(100),
    supabase.from("archive_asset_links").select("id,media_asset_id,folder_id,caption,created_at").eq("owner_id", memberId).order("created_at", { ascending: false }).limit(200),
  ]);
  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="gallery" />
      <section className="member-page-intro">
        <p className="eyebrow">SEPARATE MEMBER ARCHIVE</p><h1>Visual Archive.</h1><p><Link href="/archive/community">Explore the shared Community Archive →</Link> · <Link href="/archive/stories">Read the Story Library →</Link></p>
        <p>Organize your own media and submit work for publication. Admins review submissions before anything is approved for the shared archive.</p>
      </section>
      <div className="member-page-content archive-page-content">
        {query.message && notices[query.message] ? <p className="oracle-feedback" role="status">{notices[query.message]}</p> : null}
        {query.error && errors[query.error] ? <p className="oracle-feedback oracle-feedback-error" role="alert">{errors[query.error]}</p> : null}
        <section className="archive-section">
          <header><p className="eyebrow">ORGANIZATION</p><h2>Your folders</h2><p>Folders are private to your account unless separately approved and published by an administrator.</p></header>
          <form action={createArchiveFolderAction} className="archive-create-folder">
            <label>Folder name<input name="title" maxLength={120} required placeholder="A new collection" /></label>
            <label>Folder type<select name="folderKind" defaultValue="GENERAL"><option value="GENERAL">General</option><option value="STORY">Story</option><option value="CHARACTER">Character</option><option value="CHAPTER">Chapter</option><option value="LOCATION">Location</option><option value="COMMUNITY">Community</option></select></label>
            <label>Description<textarea name="description" rows={2} maxLength={1000} /></label>
            <button type="submit">Create folder</button>
          </form>
          {foldersError ? <p role="alert">Folders could not be loaded. Apply the Phase 1 domain foundation migration.</p> : folders?.length ? <div className="archive-folder-grid">{folders.map(folder => <article key={folder.id}><span>{folder.folder_kind}</span><h3>{folder.title}</h3><p>{folder.description || "No description."}</p><small>{folder.visibility_state}</small></article>)}</div> : <p>No folders yet. Create one to organize your archive.</p>}
        </section>
        <section className="archive-section">
          <header><p className="eyebrow">MEMBER CONTRIBUTIONS</p><h2>Submit media for review</h2><p>Select a media asset already uploaded to your account. Original files remain in their existing storage or repository location.</p></header>
          <ArchiveUploadForm memberId={memberId} folders={(folders ?? []).map(folder => ({ id: folder.id, title: folder.title }))} />
          {assetsError ? <p role="alert">Your media library could not be loaded.</p> : assets?.length ? <form action={submitArchiveAssetAction} className="archive-submit-form">
            <label>Media asset<select name="assetId" required defaultValue=""><option value="" disabled>Select your media</option>{assets.map(asset => <option key={asset.id} value={asset.id}>{asset.title || asset.id} · {asset.media_type}</option>)}</select></label>
            <label>Organize in folder<select name="folderId" required defaultValue=""><option value="" disabled>Select a folder</option>{(folders ?? []).map(folder => <option key={folder.id} value={folder.id}>{folder.title}</option>)}</select></label>
            <label>Note for the admin<textarea name="note" rows={3} maxLength={2000} placeholder="Add context or a description (optional)." /></label>
            <button type="submit">Submit for review</button>
          </form> : <p>No other ready media assets were found. Use the uploader above to add your own images or videos; repository media is not copied or moved.</p>}
          {linksError ? <p role="alert">Archive organization links could not be loaded.</p> : links?.length ? <div className="archive-link-list"><h3>Organized items</h3>{links.map(link => <article key={link.id}><strong>{assets?.find(asset => asset.id === link.media_asset_id)?.title || link.media_asset_id}</strong><span>{folders?.find(folder => folder.id === link.folder_id)?.title || "Unfiled"}</span><small>{link.caption}</small></article>)}</div> : null}
        </section>
        <section className="archive-section">
          <header><p className="eyebrow">REVIEW HISTORY</p><h2>Your submissions</h2></header>
          {submissionsError ? <p role="alert">Submission history could not be loaded.</p> : submissions?.length ? <div className="archive-submission-list">{submissions.map(item => <article key={item.id}><div><strong>{assets?.find(asset => asset.id === item.media_asset_id)?.title || item.media_asset_id}</strong><p>{item.submitter_note || "No note supplied."}</p>{item.moderator_note ? <small>Admin note: {item.moderator_note}</small> : null}</div><span className={"archive-status archive-status-" + item.status.toLowerCase()}>{item.status}</span></article>)}</div> : <p>You have not submitted any media yet.</p>}
        </section>
      </div>
    </main>
  );
}
