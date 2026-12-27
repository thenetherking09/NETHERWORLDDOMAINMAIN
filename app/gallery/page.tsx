import type { Metadata } from "next";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { GalleryCollectionPortal } from "@/components/gallery/GalleryCollectionPortal";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gallery | Netherworld Domain" };

function slugify(value: string) {
  return value.toLowerCase().replace(/\\s+/g, "-");
}

export default async function GalleryPage() {
  const { profile, supabase } = await requireActiveMember();
  const settingKeys = GALLERY_COLLECTIONS.map((gallery) =>
    `gallery_hover_video_${slugify(gallery.name).replace(/-/g, "_")}_asset_id`
  );
  const { data: settings } = await supabase.from("site_content_settings")
    .select("setting_key, setting_value").in("setting_key", settingKeys);
  const selectedIds = (settings ?? []).map((setting) => setting.setting_value)
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  const { data: assets } = selectedIds.length
    ? await supabase.from("media_assets").select("id, storage_bucket, storage_path")
        .in("id", selectedIds).eq("media_type", "VIDEO")
        .eq("visibility_state", "PUBLIC").eq("processing_state", "READY")
    : { data: [] };
  const assetById = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  const previewByKey = new Map<string, string>();
  await Promise.all((settings ?? []).map(async (setting) => {
    if (typeof setting.setting_value !== "string") return;
    const asset = assetById.get(setting.setting_value);
    if (!asset) return;
    const { data } = await supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 3600);
    if (data?.signedUrl) previewByKey.set(setting.setting_key, data.signedUrl);
  }));

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="gallery" />
      <section className="member-page-intro">
        <p className="eyebrow">THE COLLECTIONS</p>
        <h1>Gallery.</h1>
        <p>Explore the ten permanent collections. Choose a collection to enter its exhibition.</p>
      </section>
      <section className="member-gallery-grid" aria-label="Gallery collections">
        {GALLERY_COLLECTIONS.map((gallery) => {
          const slug = slugify(gallery.name);
          const settingKey = `gallery_hover_video_${slug.replace(/-/g, "_")}_asset_id`;
          return (
            <GalleryCollectionPortal
              key={gallery.id}
              href={`/gallery/${slug}`}
              name={gallery.name}
              prestige={gallery.prestige === "HIGHEST"}
              accent={gallery.primaryAccent}
              highlight={gallery.secondaryAccent}
              previewSrc={previewByKey.get(settingKey) ?? null}
            />
          );
        })}
      </section>
    </main>
  );
}
