import type { Metadata } from "next";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { Zee5Tool } from "@/components/tools/Zee5Tool";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ZEE5 Tool | Netherworld Domain" };

export default async function Zee5Page() {
  const { profile } = await requireActiveMember();
  return (
    <main className="workspace-page member-area-page zee5-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="tools" />
      <section className="member-page-intro">
        <p className="eyebrow">MEDIA UTILITIES</p>
        <h1>ZEE5 Tool.</h1>
        <p>Paste a ZEE5 movie, show or episode link to inspect it and open the matching page.</p>
      </section>
      <Zee5Tool />
    </main>
  );
}
