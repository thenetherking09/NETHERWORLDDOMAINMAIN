import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ADMIN_PERMISSION_CODES, requireDomainAdmin } from "@/lib/admin/access";
import { saveFeaturedHallOfFameAction, saveLandingFeaturedCollectionAction, saveLandingFeaturedMediaAction, saveGalleryHoverVideoAction, saveGalleryCollectionHoverVideoAction, saveHallOfFameRelatedVideoAction, updateMemberAction, setMemberPermissionAction, saveLandingEditorialAction, saveAnnouncementAction, archiveAnnouncementAction, saveVideoShowcaseAction } from "./actions";
import { addImageToHallOfFameAction, removeFromHallOfFameAction } from "./hall-of-fame-actions";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";
import { GalleryHoverPoolEditor } from "@/components/admin/GalleryHoverPoolEditor";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin | Netherworld Domain" };

function isScheduledAnnouncement(publishAt: string): boolean {
  return new Date(publishAt).getTime() > Date.now();
}

type Search = { saved?: string; error?: string };
const notices: Record<string, string> = {
  "hall-of-fame": "Hall of Fame feature updated.",
  "hof-image-added": "Image added to Hall of Fame collection.",
  "hof-image-removed": "Image removed from Hall of Fame collection.",
  "landing-featured": "Landing Featured collection updated.",
  "landing-featured-media": "Landing featured media updated.",
  "landing-editorial": "Landing editorial content updated.",
  announcement: "Landing announcement saved.",
  "gallery-video": "Gallery hover video pool updated.",
  "gallery-portal": "Collection portal hover video updated.",
  "video-showcase": "Video Showcase selection updated.",
  member: "Member record updated.",
  permission: "Administrative permission updated and audited.",
};
const errors: Record<string, string> = {
  "invalid-hof-image": "Choose a valid repository image for Hall of Fame.",
  "invalid-hof-item": "Invalid Hall of Fame item.",
  "hof-image-exists": "This image is already in the Hall of Fame collection.",
  "hof-add-failed": "Failed to add image to Hall of Fame. Please try again.",
  "hof-remove-failed": "Failed to remove image from Hall of Fame. Please try again.",
  "invalid-featured-image": "Choose an image already in the Hall of Fame collection.",
  "invalid-featured-collection": "Choose a valid Gallery collection for Landing.",
  "invalid-featured-media": "Choose a valid OTM image or clip for the Landing feature.",
  "invalid-editorial": "Provide all Landing editorial fields within the character limits.",
  "invalid-announcement": "Check the announcement text, CTA, and publication/expiry dates.",
  "announcement-save-failed": "The announcement could not be saved. Apply the Phase 5 migration first.",
  "invalid-hover-video": "Choose valid public Gallery clips.",
  "invalid-hover-pool": "Choose at least one clip for this portal.",
  "invalid-gallery-portal": "Choose a valid Gallery collection.",
  "save-failed": "The change could not be saved. Check the admin settings migration.",
  "invalid-member": "That member action is not allowed.",
  "member-not-found": "Member not found.",
  "invalid-name": "Display names must be 1–60 characters.",
  "member-update-failed": "The member change could not be saved.",
  "invalid-action": "Unknown member action.",
  "invalid-permission": "Choose a valid administrative permission and a future UTC expiry.",
  "permission-update-failed": "Permission delegation was rejected. Only the sovereign founder can grant or revoke administrative roles.",
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [{ admin, memberId, permissions }, query] = await Promise.all([requireDomainAdmin(), searchParams]);
  const canUsers = permissions.has("ADMIN_USERS");
  const canGallery = permissions.has("ADMIN_GALLERY");
  const canBroadcast = permissions.has("ADMIN_BROADCAST");
  const canStatistics = permissions.has("ADMIN_STATISTICS");
  const canSystem = permissions.has("ADMIN_SYSTEM");
  const [{ data: profiles, error: profilesError }, { data: hofItems, error: hofError }, { data: videos, error: videosError }, { data: settings }, { data: announcements }] = await Promise.all([
    canUsers || canSystem
      ? admin.from("profiles").select("id, display_name, signet, account_status, joined_at").order("joined_at", { ascending: false }).limit(250)
      : Promise.resolve({ data: [], error: null }),
    canGallery
      ? admin.from("gallery_items").select("id, title, media_asset_id").eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME").eq("visibility_state", "PUBLIC").order("display_order", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    canGallery
      ? admin.from("media_assets").select("id, title, storage_bucket, storage_path").eq("media_type", "VIDEO").eq("visibility_state", "PUBLIC").eq("processing_state", "READY").order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    canGallery
      ? admin.from("site_content_settings").select("setting_key, setting_value").in("setting_key", ["landing_eyebrow", "landing_headline", "landing_intro", "hall_of_fame_featured_item_id", "hall_of_fame_featured_repository_path", "landing_featured_collection_id", "landing_featured_media_path", "gallery_hover_video_asset_ids", "gallery_hover_video_asset_id", "hall_of_fame_related_videos", ...GALLERY_COLLECTIONS.flatMap((gallery) => [`gallery_hover_video_${gallery.name.toLowerCase().replace(/\s+/g, "_")}_asset_ids`, `gallery_hover_video_${gallery.name.toLowerCase().replace(/\s+/g, "_")}_asset_id`])])
      : Promise.resolve({ data: [] }),
    canBroadcast
      ? admin.from("site_announcements").select("id,title,body,cta_label,cta_href,status,publish_at,expires_at").order("created_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] }),
  ]);
  const memberIds = (profiles ?? []).map((profile) => profile.id);
  const [{ data: permissionRows }, { data: permissionCatalog }] = await Promise.all([
    canSystem && memberIds.length
      ? admin.from("member_permissions").select("member_id,permission_code,granted,expires_at,revoked_at")
        .in("member_id", memberIds).eq("granted", true).is("revoked_at", null)
        .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
      : Promise.resolve({ data: [] }),
    canSystem
      ? admin.from("permission_catalog").select("permission_code,description").eq("is_admin_permission", true).order("permission_code")
      : Promise.resolve({ data: [] }),
  ]);
  const activePermissions = new Map<string, string[]>();
  for (const row of permissionRows ?? []) activePermissions.set(row.member_id, [...(activePermissions.get(row.member_id) ?? []), row.permission_code]);
  const permissionOptions = (permissionCatalog ?? []).length ? permissionCatalog ?? [] : ADMIN_PERMISSION_CODES.map((permission_code) => ({ permission_code, description: "" }));
  const { data: sovereignAssignment } = canSystem
    ? await admin.from("authority_assignments").select("member_id").eq("member_id", memberId).eq("authority_code", "SOVEREIGN").is("revoked_at", null).maybeSingle()
    : { data: null };
  const isSovereignFounder = Boolean(sovereignAssignment);

  const settingsMap = new Map((settings ?? []).map((setting) => [setting.setting_key, setting.setting_value as string | null]));
  const landingEyebrow = settingsMap.get("landing_eyebrow") ?? "YOUR PRIVATE SPACE";
  const landingHeadline = settingsMap.get("landing_headline") ?? "Welcome";
  const landingIntro = settingsMap.get("landing_intro") ?? "Gallery is the visual centre. Oracle is your writing room; Contacts is your private line.";
  const featuredItemId = settingsMap.get("hall_of_fame_featured_item_id") ?? "";
  const featuredRepositoryPath = settingsMap.get("hall_of_fame_featured_repository_path") ?? "";
  const landingFeaturedId = settingsMap.get("landing_featured_collection_id") ?? GALLERY_COLLECTIONS[0]?.id ?? "";
  const landingFeaturedMediaPath = settingsMap.get("landing_featured_media_path") ?? "";
  const hoverVideoSetting = (settings ?? []).find((setting) => setting.setting_key === "gallery_hover_video_asset_ids")?.setting_value;
  const hoverVideoIds = Array.isArray(hoverVideoSetting) ? hoverVideoSetting.filter((id): id is string => typeof id === "string") : [];
  const collectionHoverPools = new Map(GALLERY_COLLECTIONS.map((gallery) => {
    const slug = gallery.name.toLowerCase().replace(/\s+/g, "_");
    const poolSetting = (settings ?? []).find((setting) => setting.setting_key === `gallery_hover_video_${slug}_asset_ids`)?.setting_value;
    const legacy = settingsMap.get(`gallery_hover_video_${slug}_asset_id`);
    const pool = Array.isArray(poolSetting)
      ? poolSetting.filter((value): value is string => typeof value === "string")
      : gallery.id !== "SECOND_GALLERY_OTM" && typeof legacy === "string" && legacy ? [legacy] : [];
    return [gallery.id, pool] as const;
  }));
  const relatedVideoSetting = (settings ?? []).find((setting) => setting.setting_key === "hall_of_fame_related_videos")?.setting_value;
  const relatedVideos = relatedVideoSetting && typeof relatedVideoSetting === "object" && !Array.isArray(relatedVideoSetting) ? relatedVideoSetting as Record<string, string> : {};

  const imageAssetIds = (hofItems ?? []).map((item) => item.media_asset_id);
  const { data: imageAssets } = imageAssetIds.length
    ? await admin.from("media_assets").select("id, title, storage_bucket, storage_path").in("id", imageAssetIds).eq("media_type", "IMAGE").eq("processing_state", "READY")
    : { data: [] };
  const imageById = new Map((imageAssets ?? []).map((asset) => [asset.id, asset]));
  const [imagePreviews, videoPreviews] = await Promise.all([
    Promise.all((imageAssets ?? []).map(async (asset) => {
      if (asset.storage_bucket === "repository") {
        const encodedPath = asset.storage_path.split("/").map((part: string) => encodeURIComponent(part)).join("/");
        return [asset.id, `/api/gallery/repository-media/${encodedPath}`] as const;
      }
      const { data } = await admin.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 1800);
      return [asset.id, data?.signedUrl ?? ""] as const;
    })),
    Promise.all((videos ?? []).map(async (asset) => {
      if (asset.storage_bucket === "repository") {
        const encodedPath = asset.storage_path.split("/").map((part: string) => encodeURIComponent(part)).join("/");
        return [asset.id, `/api/gallery/repository-media/${encodedPath}`] as const;
      }
      const { data } = await admin.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 1800);
      return [asset.id, data?.signedUrl ?? ""] as const;
    })),
  ]);
  const imageUrlById = new Map(imagePreviews);
  const videoUrlById = new Map(videoPreviews);

  const [{ count: activeMembers }, { count: openReports }, { data: auditRows }] = await Promise.all([
    canStatistics ? admin.from("profiles").select("id", { count: "exact", head: true }).eq("account_status", "ACTIVE") : Promise.resolve({ count: null }),
    canStatistics ? admin.from("gallery_media_reports").select("id", { count: "exact", head: true }).in("status", ["OPEN", "REVIEWING"]) : Promise.resolve({ count: null }),
    canSystem ? admin.from("admin_action_audit").select("id, action_code, target_type, target_id, created_at").order("created_at", { ascending: false }).limit(12) : Promise.resolve({ data: [] }),
  ]);

  return (
    <main className="workspace-page member-area-page admin-page">
      <header className="workspace-header member-area-header">
        <Link className="workspace-brand" href="/workspace">NETHERWORLD DOMAIN</Link>
        <nav className="member-main-nav" aria-label="Admin navigation">{canGallery ? <><a href="#landing-editorial">Landing</a><a href="#featured">Featured</a><a href="#gallery">Gallery</a><a href="#collection-portals">Portals</a></> : null}{canBroadcast ? <a href="#announcements">Announcements</a> : null}{canUsers ? <a href="#members">Members</a> : null}{permissions.has("ADMIN_MODERATION") ? <><Link href="/admin/archive">Archive moderation</Link><Link href="/admin/story-library">Story moderation</Link></> : null}{canBroadcast ? <Link href="/admin/oracle-settings">Oracle settings</Link> : null}</nav>
        <div className="workspace-account"><span>ADMIN CONTROL</span><Link className="workspace-signout" href="/workspace">Exit admin</Link></div>
      </header>
      <section className="member-page-intro admin-intro">
        <p className="eyebrow">RESTRICTED · ADMINISTRATION</p>
        <h1>Control panel.</h1>
        <p>Manage featured gallery media and member accounts. Changes are recorded against your authorized admin session.</p>
      </section>
      {query.saved && notices[query.saved] ? <p className="admin-notice" role="status">{notices[query.saved]}</p> : null}
      {query.error && errors[query.error] ? <p className="admin-error" role="alert">{errors[query.error]}</p> : null}

      {canStatistics ? (<section className="admin-section admin-live-overview" aria-label="Live site dashboard">
        <div className="admin-section-heading"><div><p className="eyebrow">LIVE SITE STATUS</p><h2>Overview</h2></div></div>
        <div className="admin-overview-grid">
          <article><span>Active members</span><strong>{activeMembers ?? 0}</strong></article>
          <article><span>Open media reports</span><strong>{openReports ?? 0}</strong></article>
          <article><span>Repository media index</span><strong>{OTM_VIDEO_PATHS.length} OTM clips</strong></article>
        </div>
      </section>
      ) : null}
      {canSystem ? <section id="audit" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">ACCOUNTABILITY</p><h2>Recent admin actions</h2></div></div>
        {auditRows?.length ? <div className="admin-audit-list">{auditRows.map((row) => <article key={row.id}><strong>{row.action_code}</strong><span>{row.target_type ?? "SITE"} {row.target_id ?? ""}</span><time>{new Date(row.created_at).toLocaleString()}</time></article>)}</div> : <p>No administrative actions have been recorded yet.</p>}
      </section> : null}
      {canGallery ? <section id="landing-editorial" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">LANDING PAGE · EDITORIAL</p><h2>Homepage introduction</h2><p>Set the heading and introduction members see immediately after signing in.</p></div></div>
        <form action={saveLandingEditorialAction} className="admin-form admin-editorial-form">
          <label htmlFor="landing-eyebrow">Eyebrow</label><input id="landing-eyebrow" name="eyebrow" maxLength={80} required defaultValue={landingEyebrow} />
          <label htmlFor="landing-headline">Headline</label><input id="landing-headline" name="headline" maxLength={100} required defaultValue={landingHeadline} />
          <label htmlFor="landing-intro">Introduction</label><textarea id="landing-intro" name="intro" maxLength={300} rows={3} required defaultValue={landingIntro} />
          <button className="auth-button" type="submit">Save Landing copy</button>
        </form>
      </section> : null}
      {canBroadcast ? <section id="announcements" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">LANDING PAGE · BROADCAST</p><h2>Announcements</h2><p>Publish immediately or schedule a message for a future UTC time. Expiry is optional.</p></div></div>
        <form action={saveAnnouncementAction} className="admin-form admin-announcement-form">
          <label htmlFor="announcement-title">Title</label><input id="announcement-title" name="title" maxLength={120} required />
          <label htmlFor="announcement-body">Message</label><textarea id="announcement-body" name="body" maxLength={2000} rows={4} required />
          <label htmlFor="announcement-cta-label">Optional link label</label><input id="announcement-cta-label" name="ctaLabel" maxLength={40} placeholder="Open Gallery" />
          <label htmlFor="announcement-cta-href">Optional internal link</label><input id="announcement-cta-href" name="ctaHref" maxLength={300} placeholder="/gallery" pattern="/(?!/).*" />
          <label htmlFor="announcement-publish-at">Publish at (UTC; blank means now)</label><input id="announcement-publish-at" name="publishAt" type="datetime-local" />
          <label htmlFor="announcement-expires-at">Expires at (UTC; optional)</label><input id="announcement-expires-at" name="expiresAt" type="datetime-local" />
          <button className="auth-button" type="submit">Save announcement</button>
        </form>
        <div className="admin-announcement-list">
          {(announcements ?? []).map((item) => <article key={item.id}><div><span className="admin-announcement-status">{(item.status === "PUBLISHED" && isScheduledAnnouncement(item.publish_at) ? "SCHEDULED" : item.status)} · {new Date(item.publish_at).toLocaleString("en-IN", { timeZone: "UTC" })} UTC</span><h3>{item.title}</h3><p>{item.body}</p>{item.expires_at ? <small>Expires {new Date(item.expires_at).toLocaleString("en-IN", { timeZone: "UTC" })} UTC</small> : null}</div>{item.status !== "ARCHIVED" ? <form action={archiveAnnouncementAction}><input type="hidden" name="announcementId" value={item.id} /><button type="submit">Archive</button></form> : null}</article>)}
          {!announcements?.length ? <p>No announcements created yet.</p> : null}
        </div>
      </section> : null}
      {canGallery ? <section id="featured" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">LANDING PAGE · FEATURED</p><h2>Featured collection</h2><p>Choose which Gallery collection appears in the Featured section on every member&apos;s Landing page.</p></div></div>
        <form action={saveLandingFeaturedCollectionAction} className="admin-form">
          <label htmlFor="landing-featured-collection">Landing Featured collection</label>
          <select id="landing-featured-collection" name="collectionId" defaultValue={landingFeaturedId}>
            {GALLERY_COLLECTIONS.map((gallery) => <option key={gallery.id} value={gallery.id}>{gallery.name}</option>)}
          </select>
          <button className="auth-button" type="submit">Save Landing Featured</button>
        </form>
        <div className="admin-section-heading"><div><p className="eyebrow">LANDING PAGE · FEATURED ARTWORK</p><h2>Featured image or film</h2><p>Choose the image or clip displayed beside the featured collection on the Landing page. Leave blank to show the collection without artwork.</p></div></div>
        <form action={saveLandingFeaturedMediaAction} className="admin-form">
          <label htmlFor="landing-featured-media">Featured OTM media</label>
          <select id="landing-featured-media" name="mediaPath" defaultValue={landingFeaturedMediaPath}>
            <option value="">No featured artwork</option>
            <optgroup label="OTM repository images">
              {Array.from({ length: 1400 }, (_, index) => {
                const number = index + 1;
                const folder = number <= 1000 ? "Otm 1-1000" : "Otm 1001-2000";
                const path = `gallery/Images/${folder}/${number}.jpg`;
                return <option key={path} value={path}>OTM Image {String(number).padStart(4, "0")}</option>;
              })}
            </optgroup>
            <optgroup label="OTM repository clips">
              {OTM_VIDEO_PATHS.map((path) => <option key={path} value={path}>{path.split("/").pop()?.replace(/\.mp4$/i, "").replace(/[_]+/g, " ")}</option>)}
            </optgroup>
          </select>
          {landingFeaturedMediaPath ? <p className="admin-current">Current feature: {landingFeaturedMediaPath.split("/").pop()}</p> : null}
          <button className="auth-button" type="submit">Save Featured Artwork</button>
        </form>
        <div className="admin-section-heading"><div><p className="eyebrow">ADD TO COLLECTION</p><h2>Add images to Hall of Fame</h2><p>Add repository OTM images to the Hall of Fame collection.</p></div></div>
        <form action={addImageToHallOfFameAction} className="admin-form">
          <label htmlFor="hof-add-image">Select repository image</label>
          <select id="hof-add-image" name="repositoryPath" required>
            <option value="">Choose an image...</option>
            {Array.from({ length: 1400 }, (_, index) => {
              const number = index + 1;
              const folder = number <= 1000 ? "Otm 1-1000" : "Otm 1001-2000";
              const path = `gallery/Images/${folder}/${number}.jpg`;
              return <option key={path} value={path}>OTM Image {String(number).padStart(4, "0")}</option>;
            })}
          </select>
          <label htmlFor="hof-add-title">Title (optional)</label>
          <input id="hof-add-title" name="title" type="text" placeholder="Auto-generated if empty" />
          <label htmlFor="hof-add-description">Description (optional)</label>
          <input id="hof-add-description" name="description" type="text" placeholder="Optional description" />
          <button className="auth-button" type="submit">Add to Hall of Fame</button>
        </form>
        
        <div className="admin-section-heading"><div><p className="eyebrow">CURATED DISPLAY</p><h2>Hall of Fame featured image</h2><p>Choose any repository OTM image as the featured Hall of Fame work.</p></div></div>
        <form action={saveFeaturedHallOfFameAction} className="admin-form">
          <label htmlFor="hof-repository-image">Featured image from the repository Gallery</label>
          <select id="hof-repository-image" name="repositoryPath" defaultValue={featuredRepositoryPath}>
            <option value="">No repository image selected</option>
            {Array.from({ length: 1400 }, (_, index) => {
              const number = index + 1;
              const folder = number <= 1000 ? "Otm 1-1000" : "Otm 1001-2000";
              const path = `gallery/Images/${folder}/${number}.jpg`;
              return <option key={path} value={path}>OTM Image {String(number).padStart(4, "0")}</option>;
            })}
          </select>
          {featuredRepositoryPath ? <div className="admin-hof-repository-preview"><Image src={"/api/gallery/repository-media/" + featuredRepositoryPath.split("/").map(encodeURIComponent).join("/")} alt="Current Hall of Fame selection" width={480} height={320} unoptimized /><span>Current repository selection</span></div> : null}
          <button className="auth-button" type="submit">Save Hall of Fame image</button>
        </form>
        {hofError ? <p className="admin-error">Database Hall of Fame entries could not be loaded.</p> : (
          <form action={saveFeaturedHallOfFameAction} className="admin-form">
            <label htmlFor="hof-item">Featured image</label>
            <select id="hof-item" name="itemId" defaultValue={featuredItemId}>
              <option value="">No featured image</option>
              {(hofItems ?? []).filter((item) => imageById.has(item.media_asset_id)).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
            {featuredItemId && (hofItems ?? []).some((item) => item.id === featuredItemId) ? <p className="admin-current">Current selection: {(hofItems ?? []).find((item) => item.id === featuredItemId)?.title}</p> : null}
            <button className="auth-button" type="submit">Save Hall of Fame image</button>
          </form>
        )}
        <div className="admin-media-grid">
          {(hofItems ?? []).filter((item) => imageById.has(item.media_asset_id)).map((item) => {
            const asset = imageById.get(item.media_asset_id)!;
            const src = imageUrlById.get(asset.id);
            return <article className={item.id === featuredItemId ? "admin-media-card is-selected" : "admin-media-card"} key={item.id}>
              {src ? <Image src={src} alt="" width={480} height={320} unoptimized /> : <div className="admin-media-placeholder">Preview unavailable</div>}
              <strong>{item.title}</strong>
              {item.id === featuredItemId ? <span className="admin-selected-label">CURRENT FEATURE</span> : null}
              <form action={saveHallOfFameRelatedVideoAction} className="admin-related-video-form">
                <input type="hidden" name="itemId" value={item.id} />
                <label htmlFor={"related-video-" + item.id}>Related video</label>
                <select id={"related-video-" + item.id} name="assetId" defaultValue={relatedVideos[item.id] ?? ""}>
                  <option value="">No linked video</option>
                  {(videos ?? []).map((video) => <option key={video.id} value={video.id}>{video.title || video.id}</option>)}
                </select>
                <button type="submit">Save pairing</button>
              </form>
              <form action={removeFromHallOfFameAction} className="admin-related-video-form" style={{ marginTop: "0.5rem" }}>
                <input type="hidden" name="itemId" value={item.id} />
                <button type="submit" style={{ color: "#c44", background: "none", border: "1px solid #c44", padding: "0.25rem 0.5rem", cursor: "pointer" }}>Remove from Hall of Fame</button>
              </form>
            </article>;
          })}
        </div>
        {(hofItems ?? []).length === 0 ? <p className="admin-empty">No Hall of Fame images have been added to the collection yet.</p> : null}
      </section> : null}
      {canGallery ? <section id="video-showcase" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">VIDEO SHOWCASE · CURATION</p><h2>Video Showcase management</h2><p>Select videos from the OTM collection to feature in the Video Showcase page. Admin can curate which videos appear and their metadata.</p></div></div>
        <form action={saveVideoShowcaseAction} className="admin-form">
          <label htmlFor="video-showcase-paths">Selected videos (OTM clips)</label>
          <select id="video-showcase-paths" name="videoPaths" multiple defaultValue={[]}>
            {OTM_VIDEO_PATHS.map((path) => (
              <option key={path} value={path}>{path.split("/").pop()?.replace(/\.mp4$/i, "").replace(/[_]+/g, " ")}</option>
            ))}
          </select>
          <p className="admin-footnote">Hold Ctrl/Cmd to select multiple videos. Order will be preserved.</p>
          <button className="auth-button" type="submit">Save showcase selection</button>
        </form>
      </section> : null}
      {canGallery ? <section id="gallery" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">MAIN GALLERY PORTAL</p><h2>Gallery hover video pool</h2><p>Choose any number of OTM repository clips for the main Gallery portal. Preview each clip before adding it to the pool.</p></div></div>
        <GalleryHoverPoolEditor
          title="Main Gallery"
          description="Randomly plays one selected clip whenever a member hovers or focuses the Gallery portal on their landing page."
          name="assetIds"
          options={OTM_VIDEO_PATHS.map((videoPath) => {
            const filename = videoPath.split("/").pop() ?? videoPath;
            const title = filename.replace(/\.mp4$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
            return { value: videoPath, label: title, src: "/api/gallery/repository-media/" + videoPath.split("/").map(encodeURIComponent).join("/") };
          })}
          selectedValues={hoverVideoIds}
          action={saveGalleryHoverVideoAction}
        />
      </section> : null}
      {canGallery ? <section id="collection-portals" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">COLLECTION PORTAL INTERACTIONS</p><h2>Subfolder hover previews</h2><p>Configure each collection independently. OTM uses its repository clips; the other collections use ready, public video assets. Preview first, then add as many clips as you want to each portal.</p></div></div>
        <div className="admin-portal-video-grid">
          {GALLERY_COLLECTIONS.map((gallery) => {
            const selectedValues = collectionHoverPools.get(gallery.id) ?? [];
            const isOtm = gallery.id === "SECOND_GALLERY_OTM";
            const options = isOtm
              ? OTM_VIDEO_PATHS.map((videoPath) => {
                  const filename = videoPath.split("/").pop() ?? videoPath;
                  const title = filename.replace(/\.mp4$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
                  return { value: videoPath, label: title, src: "/api/gallery/repository-media/" + videoPath.split("/").map(encodeURIComponent).join("/") };
                })
              : (videos ?? []).map((video) => ({
                  value: video.id,
                  label: video.title || video.id,
                  src: videoUrlById.get(video.id) ?? "",
                })).filter((video) => video.src);
            return (
              <article className="admin-portal-video-card" key={gallery.id}>
                <div><span className="eyebrow">{gallery.prestige === "HIGHEST" ? "PRESTIGE COLLECTION" : "COLLECTION PORTAL"}</span><h3>{gallery.name}</h3></div>
                {videosError && !isOtm ? <p className="admin-error">Video assets could not be loaded.</p> : (
                  <GalleryHoverPoolEditor
                    title={gallery.name}
                    description={"Random hover preview pool for the " + gallery.name + " collection portal."}
                    name="assetIds"
                    locationId={gallery.id}
                    options={options}
                    selectedValues={selectedValues}
                    action={saveGalleryCollectionHoverVideoAction}
                  />
                )}
              </article>
            );
          })}
        </div>
      </section> : null}
      {canUsers ? <section id="members" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">ACCOUNT DIRECTORY</p><h2>Members</h2><p>Showing up to 250 accounts. Sensitive authentication credentials are never displayed.</p></div><span className="admin-count">{profiles?.length ?? 0} members</span></div>
        {profilesError ? <p className="admin-error">Member directory could not be loaded.</p> : (
          <div className="admin-member-list">
            {(profiles ?? []).map((profile) => {
              return <article className="admin-member-row" key={profile.id}>
                <div className="admin-member-identity">
                  <strong>{profile.display_name || profile.signet || "Unnamed member"}</strong>
                  <span>{profile.signet || "No Signet"} · {profile.account_status}</span>
                  <small>Joined {new Date(profile.joined_at).toLocaleDateString("en-IN")} · {profile.id === memberId ? "You" : "Member"}</small>
                </div>
                <div className="admin-member-permissions">
                  <span>Active admin roles: {(activePermissions.get(profile.id) ?? []).join(", ") || "None"}</span>
                  {canSystem && isSovereignFounder && profile.id !== memberId ? <form action={setMemberPermissionAction} className="admin-member-permission-form">
                    <input type="hidden" name="memberId" value={profile.id} />
                    <label>Permission<select name="permissionCode" required>{permissionOptions.map((permission) => <option key={permission.permission_code} value={permission.permission_code}>{permission.permission_code}</option>)}</select></label>
                    <label>Action<select name="granted" defaultValue="true"><option value="true">Grant</option><option value="false">Revoke</option></select></label>
                    <label>Expiry (UTC; optional)<input type="datetime-local" name="expiresAt" /></label>
                    <label>Reason<input name="reason" maxLength={500} placeholder="Why this role is needed" /></label>
                    <button type="submit">Apply role change</button>
                  </form> : null}
                </div>
                {profile.id !== memberId ? <div className="admin-member-actions">
                  <form action={updateMemberAction}>
                    <input type="hidden" name="memberId" value={profile.id} />
                    <input type="hidden" name="action" value="profile" />
                    <label className="sr-only" htmlFor={`name-${profile.id}`}>Display name</label>
                    <input id={`name-${profile.id}`} name="displayName" defaultValue={profile.display_name} maxLength={60} required />
                    <button type="submit">Save name</button>
                  </form>
                  <form action={updateMemberAction}>
                    <input type="hidden" name="memberId" value={profile.id} />
                    <select name="action" defaultValue={profile.account_status} aria-label="Member account status">
                      <option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="BANNED">Banned</option>
                    </select>
                    <button type="submit">Update status</button>
                  </form>
                </div> : <span className="admin-self-label">Protected admin account</span>}
              </article>;
            })}
          </div>
        )}
      </section> : null}
      {canSystem ? <section className="admin-section admin-coming-soon">
        <p className="eyebrow">NEXT CONTROL MODULES</p><h2>More administration</h2>
        <p>Announcement publishing, gallery item ordering, moderation queues, and account audit history can be added here without changing the member-facing navigation.</p>
      </section> : null}
      <p className="admin-footnote">Authorized admin user: {memberId}</p>
    </main>
  );
}
