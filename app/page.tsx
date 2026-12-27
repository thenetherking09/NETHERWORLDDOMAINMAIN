import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/env";
import { AdminTitleTrigger } from "@/components/workspace/AdminTitleTrigger";
import { HoverVideoPortal } from "@/components/portal/HoverVideoPortal";

const portals = [
  { href: "/gallery", title: "GALLERY", subtitle: "Images and video collections", mark: "✧" },
  { href: "/oracle", title: "ORACLE", subtitle: "Private notes and reflections", mark: "◈" },
  { href: "/contacts", title: "CONTACTS", subtitle: "People and conversations", mark: "⌘" },
  { href: "/signet#telegram", title: "TELEGRAM", subtitle: "Connect your Telegram account", mark: "➤" },
];

export default async function HomePage() {
  if (!hasSupabasePublicConfig()) redirect("/signet");
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");

  const { data: profile } = await supabase.from("profiles")
    .select("account_status").eq("id", memberId).maybeSingle();
  if (profile?.account_status !== "ACTIVE") redirect("/signet");

  const { data: hoverSetting } = await supabase.from("site_content_settings")
    .select("setting_value").eq("setting_key", "gallery_hover_video_asset_ids").maybeSingle();
  const hoverPaths = Array.isArray(hoverSetting?.setting_value)
    ? hoverSetting.setting_value.filter((path): path is string => typeof path === "string").slice(0, 100)
    : [];
  const galleryPreviewSources = hoverPaths.map((path) =>
    "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/"),
  );

  return (
    <main className="og-home">
      <div className="og-home-glow" aria-hidden="true" />
      <header className="og-header">
        <AdminTitleTrigger label="NETHERWORLD" />
        <Link href="/signet" className="og-account-link">ACCOUNT / SIGN OUT</Link>
      </header>
      <section className="og-center">
        <p className="og-kicker">WELCOME TO THE NETHERWORLD</p>
        <h1>THE NETHERWORLD<br /><span>DOMAIN</span></h1>
        <p className="og-intro">Choose where you want to go.</p>
        <nav className="og-portals" aria-label="Main sections">
          {portals.map((portal) => portal.title === "GALLERY" ? (
            <HoverVideoPortal key={portal.title} href={portal.href} title={portal.title} subtitle={portal.subtitle} mark={portal.mark} previewSources={galleryPreviewSources} />
          ) : (
            <Link className="og-portal" href={portal.href} key={portal.title}>
              <span className="og-portal-mark" aria-hidden="true">{portal.mark}</span>
              <span className="og-portal-title">{portal.title}</span>
              <span className="og-portal-subtitle">{portal.subtitle}</span>
              <span className="og-portal-arrow" aria-hidden="true">↗</span>
            </Link>
          ))}
        </nav>
      </section>
      <footer className="og-footer">
        <span>NETHERWORLD DOMAIN</span>
        <span>2D EXPERIENCE</span>
      </footer>
    </main>
  );
}
