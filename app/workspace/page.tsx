import type { Metadata } from "next";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { WorkspaceHomeCustomizer } from "@/components/workspace/WorkspaceHomeCustomizer";
import { AccountSecurityPanel } from "@/components/security/AccountSecurityPanel";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Landing | Netherworld Domain" };

export default async function WorkspacePage() {
  const { supabase, profile } = await requireActiveMember();
  const displayName = profile.display_name ?? profile.signet ?? "Member";
  const { data: authData } = await supabase.auth.getUser();
  const memberId = authData.user?.id ?? "";
  const [{ data: contentSettings }, { data: preferences }, unreadResult, requestResult, { data: recentEntries }] = await Promise.all([
    supabase.from("site_content_settings").select("setting_key, setting_value")
      .in("setting_key", ["gallery_hover_video_asset_ids", "gallery_hover_video_asset_id"]),
    supabase.from("member_preferences").select("home_sections, theme_code").eq("member_id", memberId).maybeSingle(),
    supabase.from("contact_messages").select("id", { count: "exact", head: true })
      .eq("recipient_id", memberId).is("read_at", null),
    supabase.from("family_connections").select("id", { count: "exact", head: true })
      .eq("target_member_id", memberId).eq("status", "PENDING"),
    supabase.from("oracle_entries").select("id, title, updated_at")
      .eq("owner_id", memberId).order("updated_at", { ascending: false }).limit(3),
  ]);
  const settings = new Map((contentSettings ?? []).map((entry) => [entry.setting_key, entry.setting_value]));
  const poolSetting = settings.get("gallery_hover_video_asset_ids");
  const selectedPaths = Array.isArray(poolSetting)
    ? poolSetting.filter((path): path is string => typeof path === "string")
    : [];
  const galleryPreviewUrls = selectedPaths.map((path) =>
    "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/"),
  );
  const legacyVideoId = settings.get("gallery_hover_video_asset_id");
  if (galleryPreviewUrls.length === 0 && typeof legacyVideoId === "string") {
    const { data: legacyVideo } = await supabase.from("media_assets")
      .select("storage_bucket, storage_path").eq("id", legacyVideoId)
      .eq("media_type", "VIDEO").eq("visibility_state", "PUBLIC")
      .eq("processing_state", "READY").maybeSingle();
    if (legacyVideo) {
      const { data } = await supabase.storage.from(legacyVideo.storage_bucket)
        .createSignedUrl(legacyVideo.storage_path, 3600);
      if (data?.signedUrl) galleryPreviewUrls.push(data.signedUrl);
    }
  }
  const sections = Array.isArray(preferences?.home_sections)
    ? preferences.home_sections.filter((value): value is "contacts" | "gallery" | "oracle" =>
        ["contacts", "gallery", "oracle"].includes(String(value)))
    : ["contacts", "gallery", "oracle"] as const;
  const theme = ["obsidian", "ember", "midnight", "ivory"].includes(preferences?.theme_code ?? "")
    ? preferences?.theme_code as "obsidian" | "ember" | "midnight" | "ivory"
    : "obsidian";
  const featuredSeed = recentEntries?.[0]?.updated_at ?? profile.id;
  const featuredIndex = [...featuredSeed].reduce((total, character) => total + character.charCodeAt(0), 0) % GALLERY_COLLECTIONS.length;
  const featured = GALLERY_COLLECTIONS[featuredIndex];
  const featuredHref = "/gallery/" + featured.name.toLowerCase().replace(/\s+/g, "-");

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={displayName} active="landing" />
      <section className="workspace-intro">
        <p className="eyebrow">YOUR PRIVATE SPACE</p>
        <h1>Welcome<br /><em>{profile.signet ?? displayName}.</em></h1>
        <p>Your home for contacts, curated gallery collections and private Oracle reflections.</p>
      </section>

      <WorkspaceHomeCustomizer
        initialSections={[...sections]}
        initialTheme={theme}
        previewSources={galleryPreviewUrls}
        unreadMessages={unreadResult.count ?? 0}
        pendingRequests={requestResult.count ?? 0}
        featuredName={featured.name}
        featuredHref={featuredHref}
        recentEntries={(recentEntries ?? []).map((entry) => ({
          id: entry.id, title: entry.title ?? "", updatedAt: entry.updated_at,
        }))}
      />
      <AccountSecurityPanel />
    </main>
  );
}
