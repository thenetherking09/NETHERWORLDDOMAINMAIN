import type { Metadata } from "next";
import { OraclePanel } from "@/components/oracle/OraclePanel";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Oracle | Netherworld Domain" };

export default async function OraclePage() {
  const { profile } = await requireActiveMember();

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="oracle" />
      <section className="member-page-intro">
        <p className="eyebrow">PRIVATE CHAT SPACE</p>
        <h1>The Oracle.</h1>
        <p>A simple, private chat experience. Conversational AI will be added in a later phase.</p>
      </section>
      <div className="member-page-content">
        <OraclePanel />
      </div>
    </main>
  );
}
