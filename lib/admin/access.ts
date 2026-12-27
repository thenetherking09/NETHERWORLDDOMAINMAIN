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
  if (!allowedIds.includes(memberId)) redirect("/workspace?error=admin-required");

  return { admin: createAdminClient(), memberId };
}
