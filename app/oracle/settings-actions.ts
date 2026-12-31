"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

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

/**
 * Save member's personal Oracle intelligence preferences.
 * NULL values inherit from admin defaults.
 */
export async function saveMemberOracleSettingsAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");

  const writing_style = nullableValid(field(formData, "writing_style"), VALID_WRITING_STYLES);
  const creativity_level = nullableValid(field(formData, "creativity_level"), VALID_CREATIVITY);
  const scene_length = nullableValid(field(formData, "scene_length"), VALID_SCENE_LENGTH);
  const detail_level = nullableValid(field(formData, "detail_level"), VALID_DETAIL);
  const content_boundary = nullableValid(field(formData, "content_boundary"), VALID_CONTENT_BOUNDARY);
  const continuity_enforcement = nullableValid(field(formData, "continuity_enforcement"), VALID_CONTINUITY);
  const character_consistency = nullableValid(field(formData, "character_consistency"), VALID_CHARACTER_CONSISTENCY);
  const gallery_match_priority = nullableValid(field(formData, "gallery_match_priority"), VALID_GALLERY_PRIORITY);
  const preferred_tone = nullableValid(field(formData, "preferred_tone"), VALID_TONE);
  const enable_draft_footer = field(formData, "enable_draft_footer") === "on" ? true : field(formData, "enable_draft_footer") === "" ? null : false;
  const enable_instruction_readout = field(formData, "enable_instruction_readout") === "on" ? true : field(formData, "enable_instruction_readout") === "" ? null : false;
  const auto_attach_gallery = field(formData, "auto_attach_gallery") === "on" ? true : field(formData, "auto_attach_gallery") === "" ? null : false;

  const { error } = await supabase.from("oracle_member_settings").upsert({
    member_id: memberId,
    writing_style,
    creativity_level,
    scene_length,
    detail_level,
    content_boundary,
    continuity_enforcement,
    character_consistency,
    gallery_match_priority,
    preferred_tone,
    enable_draft_footer,
    enable_instruction_readout,
    auto_attach_gallery,
    updated_at: new Date().toISOString(),
  }, { onConflict: "member_id" });

  if (error) redirect("/oracle?error=settings-save-failed");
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

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString(), updated_by: userId };
  const maybeField = (formKey: string, dbKey: string, allowed: string[]) => {
    const value = field(formData, formKey);
    if (value && allowed.includes(value)) updates[dbKey] = value;
  };

  maybeField("default_writing_style", "default_writing_style", VALID_WRITING_STYLES);
  maybeField("default_creativity_level", "default_creativity_level", VALID_CREATIVITY);
  maybeField("default_scene_length", "default_scene_length", VALID_SCENE_LENGTH);
  maybeField("default_detail_level", "default_detail_level", VALID_DETAIL);
  maybeField("default_content_boundary", "default_content_boundary", VALID_CONTENT_BOUNDARY);
  maybeField("continuity_enforcement", "continuity_enforcement", VALID_CONTINUITY);
  maybeField("character_consistency", "character_consistency", VALID_CHARACTER_CONSISTENCY);
  maybeField("gallery_match_priority", "gallery_match_priority", VALID_GALLERY_PRIORITY);
  maybeField("default_tone_profile", "default_tone_profile", VALID_TONE);

  const maxParagraphs = Number(field(formData, "max_scene_paragraphs"));
  if (Number.isFinite(maxParagraphs) && maxParagraphs >= 3 && maxParagraphs <= 30) {
    updates.max_scene_paragraphs = maxParagraphs;
  }

  const enableFooter = field(formData, "enable_draft_footer");
  if (enableFooter === "on" || enableFooter === "off") updates.enable_draft_footer = enableFooter === "on";
  const enableReadout = field(formData, "enable_instruction_readout");
  if (enableReadout === "on" || enableReadout === "off") updates.enable_instruction_readout = enableReadout === "on";
  const autoAttach = field(formData, "auto_attach_gallery");
  if (autoAttach === "on" || autoAttach === "off") updates.auto_attach_gallery = autoAttach === "on";

  const { error } = await supabase.from("oracle_admin_settings")
    .update(updates).eq("singleton", true);
  if (error) redirect("/admin/oracle-settings?error=settings-save-failed");
  revalidatePath("/admin/oracle-settings");
  revalidatePath("/oracle");
  redirect("/admin/oracle-settings?message=oracle-settings-saved");
}
