import Link from "next/link";
import { signOutAction } from "@/app/realm/actions";
import { AdminTitleTrigger } from "@/components/workspace/AdminTitleTrigger";

const LINKS = [
  { href: "/workspace", label: "Landing", key: "landing" },
  { href: "/contacts", label: "Contacts", key: "contacts" },
  { href: "/gallery", label: "Gallery", key: "gallery" },
  { href: "/video-showcase", label: "Video Showcase", key: "video-showcase" },
  { href: "/archive", label: "Visual Archive", key: "archive" },
  { href: "/oracle", label: "Oracle", key: "oracle" },
  { href: "/operations", label: "Operations", key: "operations" },
  { href: "/workspace/security", label: "Security", key: "security" },
] as const;

export function WorkspaceNavigation({
  displayName,
  active,
}: {
  displayName: string;
  active: (typeof LINKS)[number]["key"];
}) {
  return (
    <header className="workspace-header member-area-header">
      <AdminTitleTrigger />
      <nav className="member-main-nav" aria-label="Main navigation">
        {LINKS.map((link) => (
          <Link
            key={link.key}
            href={link.href}
            aria-current={active === link.key ? "page" : undefined}
            className={active === link.key ? "is-active" : ""}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="workspace-account">
        <span>{displayName}</span>
        <form action={signOutAction}>
          <button className="workspace-signout" type="submit">Sign out</button>
        </form>
      </div>
    </header>
  );
}
