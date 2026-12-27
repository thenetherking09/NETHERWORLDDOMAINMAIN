import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GalleryCorridorPanel } from "@/components/world/GalleryCorridorPanel";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { GALLERY_CORRIDORS } from "@/lib/world/galleries";
import { loadMemberContext, canEnterLocation } from "@/lib/world/server-access";
import { RoomSceneCanvas } from "@/components/world/RoomSceneCanvas";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ category: string }>; searchParams: Promise<{ page?: string }> };

function slugify(value: string) {
  return value.toLowerCase().replace(/\s+/g, "-");
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category } = await params;
  const gallery = GALLERY_CORRIDORS.find((item) => slugify(item.name) === category);
  return { title: gallery ? `${gallery.name} | Gallery | Netherworld Domain` : "Gallery | Netherworld Domain" };
}

export default async function GalleryCollectionPage({ params, searchParams }: PageProps) {
  const { category } = await params;
  const gallery = GALLERY_CORRIDORS.find((item) => slugify(item.name) === category);
  if (!gallery) notFound();

  const [{ supabase, memberId, profile }, query] = await Promise.all([requireActiveMember(), searchParams]);
  const member = await loadMemberContext(supabase, memberId);
  if (!member || !member.accountActive || !(await canEnterLocation(supabase, member, gallery.id))) notFound();

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="gallery" />
      <RoomSceneCanvas roomName={gallery.name} floor="SECOND" description={gallery.prestige === "HIGHEST" ? "The highest distinction in the Gallery Wing." : "A permanent exhibition corridor in the upper castle."} navigationMode={member.navigationMode} reducedMotion={member.reducedMotion} lightingProfile={member.lightingProfile} galleryPrimaryAccent={gallery.primaryAccent} gallerySecondaryAccent={gallery.secondaryAccent} isHallOfFame={gallery.prestige === "HIGHEST"} weatherProfile={member.weatherProfile} timeOfDay={member.timeOfDay} fogDensity={member.fogDensity} />
      <div className="member-page-backlink">
        <Link className="text-link" href="/gallery">← All collections</Link>
      </div>
      <div className="member-page-content">
        <GalleryCorridorPanel supabase={supabase} locationId={gallery.id} page={Number(query.page ?? "1")} />
      </div>
    </main>
  );
}
