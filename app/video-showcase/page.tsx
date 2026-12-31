import type { Metadata } from "next";
import Link from "next/link";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Video Showcase | Netherworld Domain" };

function repositoryMediaUrl(path: string) {
  return "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/");
}

interface ShowcaseVideo {
  path: string;
  title: string;
  description: string;
  category: string;
}

// Load curated videos from admin settings or fallback to defaults
async function loadShowcaseVideos(): Promise<ShowcaseVideo[]> {
  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("site_content_settings")
    .select("setting_value")
    .eq("setting_key", "video_showcase_curated")
    .maybeSingle();
  
  if (settings?.setting_value && Array.isArray(settings.setting_value)) {
    return settings.setting_value as ShowcaseVideo[];
  }
  
  // Fallback: curated selection
  return [
    {
      path: OTM_VIDEO_PATHS[0],
      title: "Featured Drama Collection",
      description: "A curated selection of dramatic scenes showcasing emotional storytelling and character development.",
      category: "Drama",
    },
    {
      path: OTM_VIDEO_PATHS[100],
      title: "Crime & Mystery",
      description: "Tense narratives exploring crime, investigation, and the darker aspects of human nature.",
      category: "Thriller",
    },
    {
      path: OTM_VIDEO_PATHS[50],
      title: "Romantic Moments",
      description: "Heartfelt scenes capturing love, relationships, and emotional connections.",
      category: "Romance",
    },
    {
      path: OTM_VIDEO_PATHS[200],
      title: "Family Stories",
      description: "Stories about family bonds, generational conflicts, and the ties that bind us.",
      category: "Family",
    },
    {
      path: OTM_VIDEO_PATHS[300],
      title: "Social Commentary",
      description: "Narratives that explore societal issues, cultural dynamics, and human behavior.",
      category: "Drama",
    },
    {
      path: OTM_VIDEO_PATHS[150],
      title: "Historical Tales",
      description: "Stories set in the past, exploring tradition, heritage, and timeless values.",
      category: "Historical",
    },
  ];
}

export default async function VideoShowcasePage() {
  const { profile } = await requireActiveMember();
  const videos = await loadShowcaseVideos();

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="video-showcase" />
      
      <section className="member-page-intro">
        <p className="eyebrow">CURATED VIDEO COLLECTION</p>
        <h1>Video Showcase.</h1>
        <p>A handpicked selection of video edits from the Gallery. Each piece represents a unique narrative style and emotional journey.</p>
      </section>

      <div className="member-page-content">
        <div className="video-showcase-grid">
          {videos.map((video) => (
            <article key={video.path} className="video-showcase-card">
              <div className="video-showcase-media">
                <video
                  src={repositoryMediaUrl(video.path)}
                  controls
                  preload="metadata"
                  playsInline
                />
              </div>
              <div className="video-showcase-info">
                <span className="video-showcase-category">{video.category}</span>
                <h2>{video.title}</h2>
                <p>{video.description}</p>
                <Link href={`/gallery/otm`} className="video-showcase-link">
                  View in Gallery →
                </Link>
              </div>
            </article>
          ))}
        </div>

        <section className="video-showcase-about">
          <h2>About the Showcase</h2>
          <p>
            The Video Showcase features selected edits from the extensive OTM collection.
            Each video is chosen for its storytelling quality, technical execution, and emotional impact.
            These pieces demonstrate the range and depth of the video editing work preserved in the Gallery.
          </p>
          <p>
            All videos are sourced from the main Gallery repository and can be explored further in their
            original collections. The showcase rotates periodically to highlight different styles and narratives.
          </p>
        </section>
      </div>
    </main>
  );
}
