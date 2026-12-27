"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_SECTIONS = ["contacts", "gallery", "oracle"] as const;
const ALLOWED_THEMES = ["obsidian", "ember", "midnight", "ivory"] as const;

export async function saveWorkspacePreferences(input: { sections: string[]; theme: string }) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const memberId = claims?.claims?.sub;
  if (!memberId) return { ok: false, error: "Please sign in again." };

  const sections = [...new Set(input.sections)].filter(
    (section): section is (typeof ALLOWED_SECTIONS)[number] =>
      ALLOWED_SECTIONS.includes(section as (typeof ALLOWED_SECTIONS)[number]),
  );
  if (sections.length !== ALLOWED_SECTIONS.length) {
    return { ok: false, error: "Keep all three sections enabled; you can change their order." };
  }
  const theme = ALLOWED_THEMES.includes(input.theme as (typeof ALLOWED_THEMES)[number])
    ? input.theme
    : "obsidian";

  const { error } = await supabase.from("member_preferences").upsert({
    member_id: memberId,
    home_sections: sections,
    theme_code: theme,
    updated_at: new Date().toISOString(),
  }, { onConflict: "member_id" });
  if (error) return { ok: false, error: "Your preferences could not be saved." };
  revalidatePath("/workspace");
  return { ok: true };
}
