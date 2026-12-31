import type { Metadata } from "next";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Operations | Netherworld Domain" };

export default async function OperationsPage() {
  const { profile, supabase } = await requireActiveMember();
  
  // Check if user has admin permissions
  const { data: member } = await supabase
    .from("members")
    .select("id")
    .eq("user_id", (await supabase.auth.getUser()).data.user?.id)
    .single();
  
  const { data: permissions } = await supabase
    .from("member_permissions")
    .select("permission_code")
    .eq("member_id", member?.id)
    .in("permission_code", ["ADMIN_SYSTEM", "ADMIN_BROADCAST"]);
  
  const isAdmin = (permissions ?? []).length > 0;

  // Get system health metrics
  const now = new Date();
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  
  const [
    { count: totalMembers },
    { count: activeStories },
    { count: galleryItems },
    { count: contactMessages },
    { count: telegramEvents },
  ] = await Promise.all([
    supabase.from("profiles").select("*", { count: "exact", head: true }),
    supabase.from("oracle_stories").select("*", { count: "exact", head: true }),
    supabase.from("gallery_items").select("*", { count: "exact", head: true }).eq("visibility_state", "PUBLIC"),
    supabase.from("contact_messages").select("*", { count: "exact", head: true }),
    supabase.from("telegram_operations_events").select("*", { count: "exact", head: true }).gte("created_at", last24h.toISOString()),
  ]);

  // Get recent errors/events
  const { data: recentEvents } = await supabase
    .from("telegram_operations_events")
    .select("event_type, payload, created_at")
    .gte("created_at", last24h.toISOString())
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="operations" />
      
      <section className="member-page-intro">
        <p className="eyebrow">SYSTEM MONITORING</p>
        <h1>Operations.</h1>
        <p>Monitor website health, activity metrics, and system events. Admin-only access.</p>
      </section>

      {!isAdmin ? (
        <div className="member-page-content">
          <div style={{
            padding: 32,
            border: "1px solid rgba(190, 160, 120, 0.22)",
            background: "rgba(24, 19, 20, 0.94)",
            textAlign: "center",
          }}>
            <p style={{ color: "#e6a5a5", fontSize: 14 }}>
              Access restricted. Operations monitoring requires ADMIN_SYSTEM or ADMIN_BROADCAST permissions.
            </p>
          </div>
        </div>
      ) : (
        <div className="member-page-content">
          {/* Health Metrics */}
          <section className="operations-metrics">
            <h2>System Health (Last 24h)</h2>
            <div className="operations-metrics-grid">
              <div className="operations-metric-card">
                <div className="operations-metric-value">{totalMembers ?? 0}</div>
                <div className="operations-metric-label">Total Members</div>
              </div>
              <div className="operations-metric-card">
                <div className="operations-metric-value">{activeStories ?? 0}</div>
                <div className="operations-metric-label">Active Stories</div>
              </div>
              <div className="operations-metric-card">
                <div className="operations-metric-value">{galleryItems ?? 0}</div>
                <div className="operations-metric-label">Gallery Items</div>
              </div>
              <div className="operations-metric-card">
                <div className="operations-metric-value">{contactMessages ?? 0}</div>
                <div className="operations-metric-label">Contact Messages</div>
              </div>
              <div className="operations-metric-card">
                <div className="operations-metric-value">{telegramEvents ?? 0}</div>
                <div className="operations-metric-label">Telegram Events</div>
              </div>
            </div>
          </section>

          {/* Recent Events */}
          <section className="operations-events">
            <h2>Recent Events</h2>
            {recentEvents && recentEvents.length > 0 ? (
              <div className="operations-events-list">
                {recentEvents.map((event, i) => (
                  <div key={i} className="operations-event-item">
                    <span className={`operations-event-badge operations-event-${event.event_type.toLowerCase()}`}>
                      {event.event_type}
                    </span>
                    <span className="operations-event-time">
                      {new Date(event.created_at).toLocaleString()}
                    </span>
                    <span className="operations-event-payload">
                      {JSON.stringify(event.payload).slice(0, 100)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: "#aaa198", fontSize: 14 }}>No events in the last 24 hours.</p>
            )}
          </section>

          {/* Quick Links */}
          <section className="operations-links">
            <h2>Administration</h2>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <Link href="/admin" className="operations-link">Admin Dashboard</Link>
              <Link href="/admin/story-library" className="operations-link">Story Moderation</Link>
              <Link href="/admin/archive" className="operations-link">Archive Review</Link>
              <Link href="/admin/oracle-settings" className="operations-link">Oracle Settings</Link>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
