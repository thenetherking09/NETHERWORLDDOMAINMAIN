import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/env";

export async function requireActiveMember() {
  if (!hasSupabasePublicConfig()) redirect("/signet");

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");

  const { data: sessions, error: sessionError } = await supabase.rpc("list_my_sessions");
  if (sessionError || !sessions?.some((session: { is_current: boolean }) => session.is_current)) {
    redirect("/signet?error=session-revoked");
  }

  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
    redirect("/signet?mfa=required");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, display_name, signet, account_status")
    .eq("id", memberId)
    .maybeSingle();

  if (error || !profile || profile.account_status !== "ACTIVE") {
    redirect("/signet?error=account-restricted");
  }

  return { supabase, memberId, profile };
}
