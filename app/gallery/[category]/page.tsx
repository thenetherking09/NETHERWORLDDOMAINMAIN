import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GalleryCollection } from "@/components/gallery/GalleryCollection";
import { RepositoryGalleryCollection } from "@/components/gallery/RepositoryGalleryCollection";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ view?: string; page?: string }>;
};

function slugify(value: string) {
  return value.toLowerCase().replace(/\s+/g, "-");
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category } = await params;
  const gallery = GALLERY_COLLECTIONS.find((item) => slugify(item.name) === category);
  return { title: gallery ? `${gallery.name} | Gallery | Netherworld Domain` : "Gallery | Netherworld Domain" };
}

export default async function GalleryCollectionPage({ params, searchParams }: PageProps) {
  const [{ category }, query] = await Promise.all([params, searchParams]);
  const gallery = GALLERY_COLLECTIONS.find((item) => slugify(item.name) === category);
  if (!gallery) notFound();

  const { supabase, profile } = await requireActiveMember();
  const parsedPage = Number(query.page);
  const page = Number.isFinite(parsedPage) ? Math.max(1, Math.floor(parsedPage)) : 1;

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="gallery" />
      <div className="member-page-backlink">
        <Link className="text-link" href="/gallery">← All collections</Link>
      </div>
      <div className="member-page-content">
        {gallery.id === "SECOND_GALLERY_OTM" ? (
          <RepositoryGalleryCollection
            view={query.view === "videos" ? "videos" : "images"}
            page={page}
          />
        ) : (
          <GalleryCollection supabase={supabase} locationId={gallery.id} />
        )}
      </div>
    </main>
  );
}
