import type { Metadata } from "next";
import "./landing-layout.css";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { WorkspaceHomeCustomizer } from "@/components/workspace/WorkspaceHomeCustomizer";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Landing | Netherworld Domain" };

export default async function WorkspacePage() {
  const { supabase, profile } = await requireActiveMember();
  const displayName = profile.display_name ?? profile.signet ?? "Member";
  const { data: authData } = await supabase.auth.getUser();
  const memberId = authData.user?.id ?? "";
  const [{ data: contentSettings }, { data: preferences }, { data: announcements }, unreadResult, requestResult] = await Promise.all([
    supabase.from("site_content_settings").select("setting_key, setting_value")
      .in("setting_key", ["gallery_hover_video_asset_ids", "gallery_hover_video_asset_id", "landing_featured_collection_id", "landing_featured_media_path", "landing_eyebrow", "landing_headline", "landing_intro"]),
    supabase.from("member_preferences").select("home_sections, theme_code").eq("member_id", memberId).maybeSingle(),
    supabase.from("site_announcements").select("id,title,body,cta_label,cta_href,publish_at").eq("status", "PUBLISHED").lte("publish_at", new Date().toISOString()).or("expires_at.is.null,expires_at.gt." + new Date().toISOString()).order("publish_at", { ascending: false }).limit(3),
    supabase.from("contact_messages").select("id", { count: "exact", head: true })
      .eq("recipient_id", memberId).is("read_at", null),
    supabase.from("family_connections").select("id", { count: "exact", head: true })
      .eq("target_member_id", memberId).eq("status", "PENDING"),
  ]);
  const settings = new Map((contentSettings ?? []).map((entry) => [entry.setting_key, entry.setting_value]));
  const poolSetting = settings.get("gallery_hover_video_asset_ids");
  const selectedPaths = Array.isArray(poolSetting) ? poolSetting.filter((path): path is string => typeof path === "string") : [];
  const galleryPreviewUrls = selectedPaths.map((path) => "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/"));
  const legacyVideoId = settings.get("gallery_hover_video_asset_id");
  if (galleryPreviewUrls.length === 0 && typeof legacyVideoId === "string") {
    const { data: legacyVideo } = await supabase.from("media_assets").select("storage_bucket, storage_path")
      .eq("id", legacyVideoId).eq("media_type", "VIDEO").eq("visibility_state", "PUBLIC").eq("processing_state", "READY").maybeSingle();
    if (legacyVideo) {
      const { data } = await supabase.storage.from(legacyVideo.storage_bucket).createSignedUrl(legacyVideo.storage_path, 3600);
      if (data?.signedUrl) galleryPreviewUrls.push(data.signedUrl);
    }
  }
  const sections = Array.isArray(preferences?.home_sections)
    ? preferences.home_sections.filter((value): value is "contacts" | "gallery" | "oracle" => ["contacts", "gallery", "oracle"].includes(String(value)))
    : ["contacts", "gallery", "oracle"] as const;
  const theme = ["obsidian", "ember", "midnight", "ivory"].includes(preferences?.theme_code ?? "")
    ? preferences?.theme_code as "obsidian" | "ember" | "midnight" | "ivory" : "obsidian";
  const featuredCollectionId = settings.get("landing_featured_collection_id");
  const featured = GALLERY_COLLECTIONS.find((item) => item.id === featuredCollectionId) ?? GALLERY_COLLECTIONS[0];
  const featuredHref = "/gallery/" + featured.name.toLowerCase().replace(/\s+/g, "-");
  const featuredMediaPath = settings.get("landing_featured_media_path");
  const featuredMediaSrc = typeof featuredMediaPath === "string" && featuredMediaPath
    ? "/api/gallery/repository-media/" + featuredMediaPath.split("/").map(encodeURIComponent).join("/") : undefined;
  const featuredMediaType = typeof featuredMediaPath === "string" && /\.mp4$/i.test(featuredMediaPath) ? "VIDEO" as const : "IMAGE" as const;
  const landingEyebrow = typeof settings.get("landing_eyebrow") === "string" && settings.get("landing_eyebrow") ? settings.get("landing_eyebrow") as string : "YOUR PRIVATE SPACE";
  const landingHeadline = typeof settings.get("landing_headline") === "string" && settings.get("landing_headline") ? settings.get("landing_headline") as string : "Welcome";
  const landingIntro = typeof settings.get("landing_intro") === "string" && settings.get("landing_intro") ? settings.get("landing_intro") as string : "Gallery is the visual centre. Oracle is your writing room; Contacts is your private line.";
  const featuredMediaTitle = typeof featuredMediaPath === "string"
    ? featuredMediaPath.split("/").pop()?.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") : undefined;

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={displayName} active="landing" />
      <section className="workspace-intro">
        <p className="eyebrow">{landingEyebrow}</p>
        <h1>{landingHeadline}<br /><em>{profile.signet ?? displayName}.</em></h1>
        <p>{landingIntro}</p>
      </section>
      {announcements?.length ? <section className="landing-announcements" aria-label="Site announcements"><div className="landing-announcements-heading"><p className="eyebrow">FROM THE DOMAIN</p><h2>Announcements</h2></div><div className="landing-announcement-list">{announcements.map((announcement) => <article key={announcement.id}><div><h3>{announcement.title}</h3><p>{announcement.body}</p></div>{announcement.cta_label && announcement.cta_href ? <a href={announcement.cta_href}>{announcement.cta_label}</a> : null}</article>)}</div></section> : null}
      <WorkspaceHomeCustomizer
        initialSections={[...sections]}
        initialTheme={theme}
        previewSources={galleryPreviewUrls}
        unreadMessages={unreadResult.count ?? 0}
        pendingRequests={requestResult.count ?? 0}
        featuredName={featured.name}
        featuredHref={featuredHref}
        featuredMediaSrc={featuredMediaSrc}
        featuredMediaType={featuredMediaType}
        featuredMediaTitle={featuredMediaTitle}
      />
    </main>
  );
}
