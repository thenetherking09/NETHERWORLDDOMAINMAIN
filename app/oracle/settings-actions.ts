"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { loadAdminSettings, saveAdminSettings, loadMemberSettings, saveMemberSettings } from "@/lib/oracle/file-storage";

const VALID_WRITING_STYLES = ["cinematic", "literary", "minimalist", "poetic", "journalistic", "screenplay"];
const VALID_CREATIVITY = ["restrained", "balanced", "expressive", "maximal"];
const VALID_SCENE_LENGTH = ["short", "medium", "long"];
const VALID_DETAIL = ["sparse", "moderate", "rich", "dense"];
const VALID_CONTENT_BOUNDARY = ["restrained", "standard", "permissive"];
const VALID_CONTINUITY = ["off", "moderate", "strict"];
const VALID_CHARACTER_CONSISTENCY = ["loose", "moderate", "strict"];
const VALID_GALLERY_PRIORITY = ["title", "code", "visual", "balanced"];
const VALID_TONE = ["dark_fantasy", "dark", "fantasy", "mysterious", "horror", "romantic", "comedic", "epic", "realistic", "cinematic"];

function nullableValid(value: string, allowed: string[]): string | null {
  if (!value) return null;
  return allowed.includes(value) ? value : null;
}

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Save member's personal Oracle intelligence preferences.
 * NULL values inherit from admin defaults.
 */
export async function saveMemberOracleSettingsAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");

  const settings = {
    writing_style: nullableValid(field(formData, "writing_style"), VALID_WRITING_STYLES),
    creativity_level: nullableValid(field(formData, "creativity_level"), VALID_CREATIVITY),
    scene_length: nullableValid(field(formData, "scene_length"), VALID_SCENE_LENGTH),
    detail_level: nullableValid(field(formData, "detail_level"), VALID_DETAIL),
    content_boundary: nullableValid(field(formData, "content_boundary"), VALID_CONTENT_BOUNDARY),
    continuity_enforcement: nullableValid(field(formData, "continuity_enforcement"), VALID_CONTINUITY),
    character_consistency: nullableValid(field(formData, "character_consistency"), VALID_CHARACTER_CONSISTENCY),
    gallery_match_priority: nullableValid(field(formData, "gallery_match_priority"), VALID_GALLERY_PRIORITY),
    preferred_tone: nullableValid(field(formData, "preferred_tone"), VALID_TONE),
    enable_draft_footer: field(formData, "enable_draft_footer") === "on" ? true : field(formData, "enable_draft_footer") === "" ? null : false,
    enable_instruction_readout: field(formData, "enable_instruction_readout") === "on" ? true : field(formData, "enable_instruction_readout") === "" ? null : false,
    auto_attach_gallery: field(formData, "auto_attach_gallery") === "on" ? true : field(formData, "auto_attach_gallery") === "" ? null : false,
  };

  await saveMemberSettings(memberId, settings);

  revalidatePath("/oracle");
  redirect("/oracle?message=oracle-settings-saved");
}

/**
 * Save admin-managed Oracle intelligence defaults.
 * Requires ADMIN_BROADCAST permission.
 */
export async function saveAdminOracleSettingsAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) redirect("/signet");

  // Check admin permission
  const { data: member } = await supabase.from("members")
    .select("id").eq("user_id", userId).eq("status", "ACTIVE").maybeSingle();
  if (!member) redirect("/signet");

  const { data: permission } = await supabase.from("member_permissions")
    .select("id").eq("member_id", member.id).eq("permission_code", "ADMIN_BROADCAST").eq("status", "ACTIVE").maybeSingle();
  if (!permission) redirect("/oracle?error=not-authorised");

  // Load current settings
  const current = await loadAdminSettings();

  // Update fields
  const maybeField = (formKey: string, dbKey: string, allowed: string[]) => {
    const value = field(formData, formKey);
    if (value && allowed.includes(value)) {
      (current.admin_defaults as Record<string, unknown>)[dbKey] = value;
    }
  };

  maybeField("default_writing_style", "writing_style", VALID_WRITING_STYLES);
  maybeField("default_creativity_level", "creativity_level", VALID_CREATIVITY);
  maybeField("default_scene_length", "scene_length", VALID_SCENE_LENGTH);
  maybeField("default_detail_level", "detail_level", VALID_DETAIL);
  maybeField("default_content_boundary", "content_boundary", VALID_CONTENT_BOUNDARY);
  maybeField("continuity_enforcement", "continuity_enforcement", VALID_CONTINUITY);
  maybeField("character_consistency", "character_consistency", VALID_CHARACTER_CONSISTENCY);
  maybeField("gallery_match_priority", "gallery_match_priority", VALID_GALLERY_PRIORITY);
  maybeField("default_tone_profile", "tone_profile", VALID_TONE);

  const maxParagraphs = Number(field(formData, "max_scene_paragraphs"));
  if (Number.isFinite(maxParagraphs) && maxParagraphs >= 3 && maxParagraphs <= 30) {
    (current.admin_defaults as Record<string, unknown>).max_paragraphs = maxParagraphs;
  }

  const enableFooter = field(formData, "enable_draft_footer");
  if (enableFooter === "on" || enableFooter === "off") {
    (current.admin_defaults as Record<string, unknown>).enable_draft_footer = enableFooter === "on";
  }
  const enableReadout = field(formData, "enable_instruction_readout");
  if (enableReadout === "on" || enableReadout === "off") {
    (current.admin_defaults as Record<string, unknown>).enable_instruction_readout = enableReadout === "on";
  }
  const autoAttach = field(formData, "auto_attach_gallery");
  if (autoAttach === "on" || autoAttach === "off") {
    (current.admin_defaults as Record<string, unknown>).auto_attach_gallery = autoAttach === "on";
  }

  await saveAdminSettings(current);

  revalidatePath("/admin/oracle-settings");
  revalidatePath("/oracle");
  redirect("/admin/oracle-settings?message=oracle-settings-saved");
}
