import type { Metadata } from "next";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { AccountSecurityPanel } from "@/components/security/AccountSecurityPanel";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account Security | Netherworld Domain" };

export default async function AccountSecurityPage() {
  const { profile } = await requireActiveMember();
  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="security" />
      <section className="member-page-intro">
        <p className="eyebrow">ACCOUNT SETTINGS</p>
        <h1>Security.</h1>
        <p>Manage two-factor authentication and review the devices currently signed in to your account.</p>
      </section>
      <div className="member-page-content">
        <AccountSecurityPanel />
      </div>
    </main>
  );
}
