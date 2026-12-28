import type { Metadata } from "next";
import { ContactsDirectoryPanel } from "@/components/contacts/ContactsDirectoryPanel";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contacts | Netherworld Domain" };

type PageProps = { searchParams: Promise<{ message?: string; error?: string }> };

export default async function ContactsPage({ searchParams }: PageProps) {
  const [{ supabase, memberId, profile }, query] = await Promise.all([
    requireActiveMember(),
    searchParams,
  ]);

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="contacts" />
      <section className="member-page-intro">
        <p className="eyebrow">YOUR NETWORK</p>
        <h1>Contacts.</h1>
        <p>Send a private text or voice message directly to the Netherworld Domain owner through Telegram.</p>
      </section>
      <div className="member-page-content">
        <ContactsDirectoryPanel message={query.message} error={query.error} />
      </div>
    </main>
  );
}
