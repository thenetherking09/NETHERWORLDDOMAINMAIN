import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/env";
import { createAdminClient } from "@/lib/supabase/admin";

const ADMIN_PERMISSION_CODES = [
  "ADMIN_USERS",
  "ADMIN_GALLERY",
  "ADMIN_ORACLE",
  "ADMIN_COMMUNITY",
  "ADMIN_CHAMBERS",
  "ADMIN_BROADCAST",
  "ADMIN_STATISTICS",
  "ADMIN_MODERATION",
  "ADMIN_SYSTEM",
] as const;

export async function requireDomainAdmin() {
  if (!hasSupabasePublicConfig()) redirect("/signet");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const memberId = data?.claims?.sub;
  if (!memberId) redirect("/signet");

  const allowedIds = (process.env.DOMAIN_ADMIN_USER_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const admin = createAdminClient();

  const { data: permission, error } = await admin
    .from("member_permissions")
    .select("id")
    .eq("member_id", memberId)
    .eq("granted", true)
    .is("revoked_at", null)
    .in("permission_code", [...ADMIN_PERMISSION_CODES])
    .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Could not verify administrator permissions:", error);
    redirect("/workspace?error=admin-verification-unavailable");
  }
  if (!permission && !allowedIds.includes(memberId)) {
    redirect("/workspace?error=admin-required");
  }

  return { admin, memberId };
}
