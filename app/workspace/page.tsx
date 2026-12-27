import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { GalleryPortalCard } from "@/components/workspace/GalleryPortalCard";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Landing | Netherworld Domain" };

export default async function WorkspacePage() {
  const { supabase, profile } = await requireActiveMember();
  const displayName = profile.display_name ?? profile.signet ?? "Member";
  const { data: contentSettings } = await supabase.from("site_content_settings")
    .select("setting_key, setting_value")
    .in("setting_key", ["gallery_hover_video_asset_ids", "gallery_hover_video_asset_id"]);

  const settings = new Map((contentSettings ?? []).map((entry) => [entry.setting_key, entry.setting_value]));
  const poolSetting = settings.get("gallery_hover_video_asset_ids");
  const selectedIds = Array.isArray(poolSetting)
    ? poolSetting.filter((id): id is string => typeof id === "string")
    : typeof settings.get("gallery_hover_video_asset_id") === "string"
      ? [settings.get("gallery_hover_video_asset_id") as string]
      : [];

  const { data: selectedVideos } = selectedIds.length
    ? await supabase.from("media_assets").select("id, storage_bucket, storage_path")
      .in("id", selectedIds).eq("media_type", "VIDEO")
      .eq("visibility_state", "PUBLIC").eq("processing_state", "READY")
    : { data: [] };

  const previewUrls = await Promise.all((selectedVideos ?? []).map(async (video) => {
    const { data } = await supabase.storage.from(video.storage_bucket)
      .createSignedUrl(video.storage_path, 3600);
    return data?.signedUrl ?? null;
  }));

  const galleryPreviewUrls = previewUrls.filter((url): url is string => Boolean(url));

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={displayName} active="landing" />
      <section className="workspace-intro">
        <p className="eyebrow">YOUR PRIVATE SPACE</p>
        <h1>Welcome<br /><em>{profile.display_name ?? "back"}.</em></h1>
        <p>Your home for contacts, curated gallery collections and private Oracle reflections.</p>
      </section>

      <section className="member-landing-grid" aria-label="Main pages">
        <Link className="workspace-feature-card" href="/contacts">
          <span className="eyebrow">PEOPLE</span>
          <h2>Contacts</h2>
          <p>Find members, manage requests and maintain your connections.</p>
          <span className="workspace-card-link">Open Contacts ↗</span>
        </Link>
        <GalleryPortalCard previewSources={galleryPreviewUrls} />
        <Link className="workspace-feature-card" href="/oracle">
          <span className="eyebrow">REFLECTIONS</span>
          <h2>Oracle</h2>
          <p>Write private reflections and revisit your preserved entries.</p>
          <span className="workspace-card-link">Open Oracle ↗</span>
        </Link>
      </section>
    </main>
  );
}
