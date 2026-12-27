import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/env";
import { createAdminClient } from "@/lib/supabase/admin";

export async function requireDomainAdmin() {
  if (!hasSupabasePublicConfig()) redirect("/realm");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const memberId = data?.claims?.sub;
  if (!memberId) redirect("/realm");

  const allowedIds = (process.env.DOMAIN_ADMIN_USER_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const admin = createAdminClient();

  // The permanent sovereign assignment grants the founder access without
  // relying on a manually maintained user-ID allowlist.
  const { data: sovereign, error } = await admin
    .from("authority_assignments")
    .select("id")
    .eq("member_id", memberId)
    .eq("authority_code", "SOVEREIGN")
    .is("revoked_at", null)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Could not verify domain administrator authority:", error);
    redirect("/workspace?error=admin-verification-unavailable");
  }
  if (!sovereign && !allowedIds.includes(memberId)) {
    redirect("/workspace?error=admin-required");
  }

  return { admin, memberId };
}
