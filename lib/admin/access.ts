import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/env";
import { createAdminClient } from "@/lib/supabase/admin";

export const ADMIN_PERMISSION_CODES = [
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

export type AdminPermissionCode = (typeof ADMIN_PERMISSION_CODES)[number];

async function getAdminContext() {
  if (!hasSupabasePublicConfig()) redirect("/signet");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const memberId = data?.claims?.sub;
  if (!memberId) redirect("/signet");

  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") redirect("/signet?mfa=required");
  const { data: sessions, error: sessionError } = await supabase.rpc("list_my_sessions");
  if (sessionError || !sessions?.some((session: { is_current: boolean }) => session.is_current)) redirect("/signet?error=session-revoked");
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("account_status").eq("id", memberId).maybeSingle();
  if (profileError || profile?.account_status !== "ACTIVE") redirect("/signet?error=account-restricted");

  const allowedIds = (process.env.DOMAIN_ADMIN_USER_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const admin = createAdminClient();

  const { data: rows, error } = await admin
    .from("member_permissions")
    .select("permission_code")
    .eq("member_id", memberId)
    .eq("granted", true)
    .is("revoked_at", null)
    .in("permission_code", [...ADMIN_PERMISSION_CODES])
    .or("expires_at.is.null,expires_at.gt." + new Date().toISOString());

  if (error) {
    console.error("Could not verify administrator permissions:", error);
    redirect("/workspace?error=admin-verification-unavailable");
  }

  const permissions = new Set<AdminPermissionCode>(
    (rows ?? [])
      .map((row) => row.permission_code)
      .filter((code): code is AdminPermissionCode =>
        ADMIN_PERMISSION_CODES.includes(code as AdminPermissionCode),
      ),
  );

  if (allowedIds.includes(memberId)) {
    for (const code of ADMIN_PERMISSION_CODES) permissions.add(code);
  }

  return { admin, memberId, permissions };
}

/** The current admin page includes both account and gallery controls. */
export async function requireDomainAdmin() {
  const context = await getAdminContext();
  if (!context.permissions.has("ADMIN_USERS") || !context.permissions.has("ADMIN_GALLERY")) {
    redirect("/workspace?error=admin-required");
  }
  return context;
}

/** Server actions must request the exact permission needed for their operation. */
export async function requireAdminPermission(permission: AdminPermissionCode) {
  const context = await getAdminContext();
  if (!context.permissions.has(permission)) {
    redirect("/workspace?error=admin-permission-required");
  }
  return context;
}
