import type { Metadata } from "next";
import { OraclePanel } from "@/components/oracle/OraclePanel";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Oracle | Netherworld Domain" };

export default async function OraclePage() {
  const [{ profile, supabase, memberId }] = await Promise.all([requireActiveMember()]);
  const { data: entries, error } = await supabase.from("oracle_entries")
    .select("id,title,content,created_at").eq("owner_id", memberId)
    .order("created_at", { ascending: true }).limit(200);

  return (
    <main className="workspace-page member-area-page oracle-chat-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="oracle" />
      <div className="oracle-chat-shell">
        {error ? <p className="auth-error" role="alert">Your Oracle conversation could not be loaded. Please refresh and try again.</p> : null}
        <OraclePanel entries={(entries ?? []) as never[]} />
      </div>
    </main>
  );
}
