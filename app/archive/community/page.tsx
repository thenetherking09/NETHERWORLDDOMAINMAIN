import type { Metadata } from "next";\nimport Image from "next/image";
import Link from "next/link";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Community Visual Archive | Netherworld Domain" };

export default async function CommunityArchivePage() {
  const { profile, supabase } = await requireActiveMember();
  const { data: links, error } = await supabase.from("archive_asset_links")
    .select("id,media_asset_id,folder_id,owner_id,caption,created_at")
    .eq("publication_state", "PUBLISHED").order("created_at", { ascending: false }).limit(200);
  const ids = [...new Set((links ?? []).map(item => item.media_asset_id))];
  const { data: assets } = ids.length ? await supabase.from("media_assets")
    .select("id,title,media_type,storage_bucket,storage_path,owner_id")
    .in("id", ids).eq("visibility_state", "PUBLIC").eq("processing_state", "READY") : { data: [] };
  const assetMap = new Map((assets ?? []).map(asset => [asset.id, asset]));
  const urls = await Promise.all((assets ?? []).map(async asset => {
    const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 1800);
    return [asset.id, data?.signedUrl ?? ""] as const;
  }));
  const urlMap = new Map(urls);
  const visible = (links ?? []).filter(link => assetMap.has(link.media_asset_id) && urlMap.get(link.media_asset_id));
  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="archive" />
      <section className="member-page-intro"><p className="eyebrow">SHARED MEMBER CONTRIBUTIONS</p><h1>Community Archive.</h1><p>Approved images, videos and other media contributed by members and published by administrators.</p><p><Link href="/archive">Back to your Visual Archive</Link></p></section>
      <div className="member-page-content">
        {error ? <p className="auth-error" role="alert">The shared archive could not be loaded.</p> : visible.length ? <div className="archive-community-grid">{visible.map(link => {
          const asset = assetMap.get(link.media_asset_id)!;
          const src = urlMap.get(link.media_asset_id)!;
          return <article key={link.id}>
            {asset.media_type === "VIDEO" ? <video src={src} controls preload="metadata" /> : asset.media_type === "IMAGE" ? <a href={src} target="_blank" rel="noreferrer"><Image src={src} alt={asset.title || "Community archive contribution"} width={960} height={720} unoptimized /></a> : <a href={src} target="_blank" rel="noreferrer">Open {asset.media_type.toLowerCase()}</a>}
            <div><strong>{asset.title || "Untitled contribution"}</strong><p>{link.caption || "Shared by a Netherworld Domain member."}</p><small>{new Date(link.created_at).toLocaleDateString("en-IN")}</small></div>
          </article>;
        })}</div> : <p className="archive-empty">No approved contributions have been published yet.</p>}
      </div>
    </main>
  );
}
