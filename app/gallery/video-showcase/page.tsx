import type { Metadata } from "next";
import Link from "next/link";
import { HoverPreviewVideo } from "@/components/gallery/HoverPreviewVideo";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Video Showcase | Gallery | Netherworld Domain" };

function repositoryMediaUrl(path: string) {
  return "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/");
}

function extractVideoTitle(path: string): string {
  return path.split("/").pop()?.replace(/\.mp4$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim() ?? "Untitled";
}

function extractFolder(path: string): string {
  const parts = path.split("/");
  return parts.length > 2 ? parts[parts.length - 2] : "Gallery";
}

async function loadShowcaseVideos(): Promise<string[]> {
  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("site_content_settings")
    .select("setting_value")
    .eq("setting_key", "video_showcase_curated")
    .maybeSingle();

  if (settings?.setting_value && Array.isArray(settings.setting_value)) {
    return settings.setting_value as string[];
  }

  return [];
}

export default async function GalleryVideoShowcasePage() {
  const { profile } = await requireActiveMember();
  const videos = await loadShowcaseVideos();

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="gallery" />
      <div className="member-page-backlink">
        <Link className="text-link" href="/gallery">← All collections</Link>
      </div>

      <section className="member-page-intro">
        <p className="eyebrow">CURATED VIDEO COLLECTION</p>
        <h1>Video Showcase.</h1>
        <p>A handpicked selection of video edits from the Gallery, curated from various subfolders by the admin. Hover any film to preview it automatically — unmute the player to listen.</p>
      </section>

      <div className="member-page-content">
        {videos.length === 0 ? (
          <p className="admin-empty">No videos have been added to the showcase yet. Check back soon.</p>
        ) : (
          <div className="video-showcase-grid">
            {videos.map((path) => (
              <article key={path} className="video-showcase-card">
                <div className="video-showcase-media">
                  <HoverPreviewVideo src={repositoryMediaUrl(path)} label={extractVideoTitle(path)} />
                </div>
                <div className="video-showcase-info">
                  <span className="video-showcase-category">{extractFolder(path)}</span>
                  <h2>{extractVideoTitle(path)}</h2>
                  <Link href="/gallery/otm" className="video-showcase-link">View in Gallery →</Link>
                </div>
              </article>
            ))}
          </div>
        )}

        <section className="video-showcase-about">
          <h2>About the Showcase</h2>
          <p>The Video Showcase features selected edits from the OTM collection, handpicked from various subfolders across the Gallery. Each video is chosen for its storytelling quality and emotional impact.</p>
          <p>All videos are sourced from the main Gallery repository and can be explored further in their original collections. The showcase is updated periodically by the admin.</p>
        </section>
      </div>
    </main>
  );
}
