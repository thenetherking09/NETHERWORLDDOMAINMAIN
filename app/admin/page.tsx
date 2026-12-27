import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { requireDomainAdmin } from "@/lib/admin/access";
import { saveFeaturedHallOfFameAction, saveGalleryHoverVideoAction, saveGalleryCollectionHoverVideoAction, saveHallOfFameRelatedVideoAction, updateMemberAction } from "./actions";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin | Netherworld Domain" };

type Search = { saved?: string; error?: string };
const notices: Record<string, string> = {
  "hall-of-fame": "Hall of Fame feature updated.",
  "gallery-video": "Gallery hover video pool updated.",
  "gallery-portal": "Collection portal hover video updated.",
  member: "Member record updated.",
};
const errors: Record<string, string> = {
  "invalid-featured-image": "Choose an image already in the Hall of Fame collection.",
  "invalid-hover-video": "Choose at least 20 ready, public videos.",
  "need-20-hover-videos": "Select at least 20 videos for random Gallery hover previews.",
  "invalid-gallery-portal": "Choose a valid Gallery collection.",
  "save-failed": "The change could not be saved. Check the admin settings migration.",
  "invalid-member": "That member action is not allowed.",
  "member-not-found": "Member not found.",
  "invalid-name": "Display names must be 1–60 characters.",
  "member-update-failed": "The member change could not be saved.",
  "invalid-action": "Unknown member action.",
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [{ admin, memberId }, query] = await Promise.all([requireDomainAdmin(), searchParams]);
  const [{ data: profiles, error: profilesError }, { data: hofItems, error: hofError }, { data: videos, error: videosError }, { data: settings }] = await Promise.all([
    admin.from("profiles").select("id, display_name, signet, account_status, joined_at").order("joined_at", { ascending: false }).limit(250),
    admin.from("gallery_items").select("id, title, media_asset_id").eq("corridor_id", "SECOND_GALLERY_HALL_OF_FAME").eq("visibility_state", "PUBLIC").order("display_order", { ascending: true }),
    admin.from("media_assets").select("id, title, storage_bucket, storage_path").eq("media_type", "VIDEO").eq("visibility_state", "PUBLIC").eq("processing_state", "READY").order("created_at", { ascending: false }).limit(500),
    admin.from("site_content_settings").select("setting_key, setting_value").in("setting_key", ["hall_of_fame_featured_item_id", "gallery_hover_video_asset_ids", "gallery_hover_video_asset_id", "hall_of_fame_related_videos", ...GALLERY_COLLECTIONS.map((gallery) => `gallery_hover_video_${gallery.name.toLowerCase().replace(/\s+/g, "_")}_asset_id`)]),
  ]);
  const settingsMap = new Map((settings ?? []).map((setting) => [setting.setting_key, setting.setting_value as string | null]));
  const featuredItemId = settingsMap.get("hall_of_fame_featured_item_id") ?? "";
  const hoverVideoSetting = (settings ?? []).find((setting) => setting.setting_key === "gallery_hover_video_asset_ids")?.setting_value;
  const hoverVideoIds = Array.isArray(hoverVideoSetting) ? hoverVideoSetting.filter((id): id is string => typeof id === "string") : [];
  const legacyHoverVideoId = settingsMap.get("gallery_hover_video_asset_id") ?? "";
  const collectionHoverIds = new Map(GALLERY_COLLECTIONS.map((gallery) => [gallery.id, settingsMap.get(`gallery_hover_video_${gallery.name.toLowerCase().replace(/\s+/g, "_")}_asset_id`) ?? ""]));
  const relatedVideoSetting = (settings ?? []).find((setting) => setting.setting_key === "hall_of_fame_related_videos")?.setting_value;
  const relatedVideos = relatedVideoSetting && typeof relatedVideoSetting === "object" && !Array.isArray(relatedVideoSetting) ? relatedVideoSetting as Record<string, string> : {};

  const imageAssetIds = (hofItems ?? []).map((item) => item.media_asset_id);
  const { data: imageAssets } = imageAssetIds.length
    ? await admin.from("media_assets").select("id, title, storage_bucket, storage_path").in("id", imageAssetIds).eq("media_type", "IMAGE").eq("processing_state", "READY")
    : { data: [] };
  const imageById = new Map((imageAssets ?? []).map((asset) => [asset.id, asset]));
  const [imagePreviews, videoPreviews] = await Promise.all([
    Promise.all((imageAssets ?? []).map(async (asset) => {
      const { data } = await admin.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 1800);
      return [asset.id, data?.signedUrl ?? ""] as const;
    })),
    Promise.all((videos ?? []).map(async (asset) => {
      const { data } = await admin.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 1800);
      return [asset.id, data?.signedUrl ?? ""] as const;
    })),
  ]);
  const imageUrlById = new Map(imagePreviews);
  const videoUrlById = new Map(videoPreviews);

  return (
    <main className="workspace-page member-area-page admin-page">
      <header className="workspace-header member-area-header">
        <Link className="workspace-brand" href="/workspace">NETHERWORLD DOMAIN</Link>
        <nav className="member-main-nav" aria-label="Admin navigation"><a href="#featured">Featured</a><a href="#gallery">Gallery</a><a href="#collection-portals">Portals</a><a href="#members">Members</a></nav>
        <div className="workspace-account"><span>ADMIN CONTROL</span><Link className="workspace-signout" href="/workspace">Exit admin</Link></div>
      </header>
      <section className="member-page-intro admin-intro">
        <p className="eyebrow">RESTRICTED · ADMINISTRATION</p>
        <h1>Control panel.</h1>
        <p>Manage featured gallery media and member accounts. Changes are recorded against your authorized admin session.</p>
      </section>
      {query.saved && notices[query.saved] ? <p className="admin-notice" role="status">{notices[query.saved]}</p> : null}
      {query.error && errors[query.error] ? <p className="admin-error" role="alert">{errors[query.error]}</p> : null}

      <section id="featured" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">CURATED DISPLAY</p><h2>Hall of Fame image</h2><p>Choose one existing image from the Hall of Fame collection.</p></div></div>
        {hofError ? <p className="admin-error">Hall of Fame collection could not be loaded.</p> : (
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
            </article>;
          })}
        </div>
        {(hofItems ?? []).length === 0 ? <p className="admin-empty">No Hall of Fame images have been added to the collection yet.</p> : null}
      </section>

      <section id="gallery" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">RANDOMIZED INTERACTION PREVIEW</p><h2>Gallery hover video pool</h2><p>Select at least 20 clips from the repository Gallery. Every time someone hovers or focuses the main Gallery portal, one selected clip is chosen randomly.</p></div><span className="admin-count">{hoverVideoIds.length} selected</span></div>
        <form action={saveGalleryHoverVideoAction} className="admin-form admin-hover-video-pool-form">
          <label htmlFor="hover-videos">Choose 20 or more clips (use Ctrl/Cmd to select multiple)</label>
          <select id="hover-videos" name="assetIds" multiple size={14} defaultValue={hoverVideoIds} required>
            {OTM_VIDEO_PATHS.map((videoPath) => {
              const filename = videoPath.split("/").pop() ?? videoPath;
              const title = filename.replace(/\\.mp4$/i, "").replace(/[_]+/g, " ").replace(/\\s+/g, " ").trim();
              return <option key={videoPath} value={videoPath}>{title}</option>;
            })}
          </select>
          <p className="admin-current">Selected: {hoverVideoIds.length} · Minimum required: 20 · Available repository clips: {OTM_VIDEO_PATHS.length}</p>
          <button className="auth-button" type="submit">Save random hover video pool</button>
        </form>
        {hoverVideoIds.length ? (
          <div className="admin-hover-pool-preview">
            <p className="admin-current">Preview of one selected clip. The member-facing portal will randomly choose from the full selected pool on each hover.</p>
            <video className="admin-video-preview" src={"/api/gallery/repository-media/" + hoverVideoIds[0].split("/").map(encodeURIComponent).join("/")} controls muted playsInline preload="metadata" />
          </div>
        ) : <p className="admin-empty">No hover clips selected yet. Select at least 20 repository clips and save the pool.</p>}
      </section>

      <section id="collection-portals" className="admin-section">
        <div className="admin-section-heading"><div><p className="eyebrow">COLLECTION PORTAL INTERACTIONS</p><h2>Collection hover videos</h2><p>Choose a separate public video for each collection portal. The selected video plays silently while a member hovers or focuses that portal.</p></div></div>
        <div className="admin-portal-video-grid">
          {GALLERY_COLLECTIONS.map((gallery) => {
            const selectedId = collectionHoverIds.get(gallery.id) ?? "";
            const selectedVideo = (videos ?? []).find((video) => video.id === selectedId);
            const preview = selectedId ? videoUrlById.get(selectedId) : "";
            return <article className="admin-portal-video-card" key={gallery.id}>
              <div><span className="eyebrow">{gallery.prestige === "HIGHEST" ? "PRESTIGE COLLECTION" : "COLLECTION PORTAL"}</span><h3>{gallery.name}</h3></div>
              {preview ? <video src={preview} controls muted playsInline preload="metadata" /> : <div className="admin-video-empty">No hover video selected</div>}
              <form action={saveGalleryCollectionHoverVideoAction} className="admin-form">
                <input type="hidden" name="locationId" value={gallery.id} />
                <label htmlFor={"portal-video-" + gallery.id}>Hover preview video</label>
                <select id={"portal-video-" + gallery.id} name="assetId" defaultValue={selectedId}>
                  <option value="">No video preview</option>
                  {(videos ?? []).map((video) => <option key={video.id} value={video.id}>{video.title || video.id}</option>)}
                </select>
                <button type="submit">Save {gallery.name} video</button>
              </form>
              {selectedVideo ? <p className="admin-current">Selected: {selectedVideo.title || selectedVideo.id}</p> : null}
            </article>;
          })}
        </div>
      </section>

      <section id="members" className="admin-section">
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
      </section>
      <section className="admin-section admin-coming-soon">
        <p className="eyebrow">NEXT CONTROL MODULES</p><h2>More administration</h2>
        <p>Announcement publishing, gallery item ordering, moderation queues, and account audit history can be added here without changing the member-facing navigation.</p>
      </section>
      <p className="admin-footnote">Authorized admin user: {memberId}</p>
    </main>
  );
}
