import { NextResponse } from "next/server";
import { requireActiveMember } from "@/lib/workspace/member";
import { DEFAULT_ADMIN_SETTINGS, resolveOracleSettings, EMPTY_MEMBER_SETTINGS, type OracleAdminSettings, type OracleMemberSettings } from "@/lib/oracle/settings";
import { loadAdminSettings, loadMemberSettings } from "@/lib/oracle/file-storage";

export const dynamic = "force-dynamic";

export async function GET() {
  let member;
  try {
    member = await requireActiveMember();
  } catch {
    return NextResponse.json({ error: "Sign in to view Oracle settings." }, { status: 401 });
  }

  const adminData = await loadAdminSettings();
  const memberData = await loadMemberSettings(member.memberId);
  const defaults = adminData.admin_defaults;

  // File storage uses short keys (writing_style), map to OracleAdminSettings (default_writing_style)
  const admin: OracleAdminSettings = {
    default_writing_style: (defaults.writing_style as OracleAdminSettings["default_writing_style"]) ?? DEFAULT_ADMIN_SETTINGS.default_writing_style,
    default_creativity_level: (defaults.creativity_level as OracleAdminSettings["default_creativity_level"]) ?? DEFAULT_ADMIN_SETTINGS.default_creativity_level,
    default_scene_length: (defaults.scene_length as OracleAdminSettings["default_scene_length"]) ?? DEFAULT_ADMIN_SETTINGS.default_scene_length,
    default_detail_level: (defaults.detail_level as OracleAdminSettings["default_detail_level"]) ?? DEFAULT_ADMIN_SETTINGS.default_detail_level,
    default_content_boundary: (defaults.content_boundary as OracleAdminSettings["default_content_boundary"]) ?? DEFAULT_ADMIN_SETTINGS.default_content_boundary,
    continuity_enforcement: (defaults.continuity_enforcement as OracleAdminSettings["continuity_enforcement"]) ?? DEFAULT_ADMIN_SETTINGS.continuity_enforcement,
    character_consistency: (defaults.character_consistency as OracleAdminSettings["character_consistency"]) ?? DEFAULT_ADMIN_SETTINGS.character_consistency,
    gallery_match_priority: (defaults.gallery_match_priority as OracleAdminSettings["gallery_match_priority"]) ?? DEFAULT_ADMIN_SETTINGS.gallery_match_priority,
    default_tone_profile: (defaults.tone_profile as OracleAdminSettings["default_tone_profile"]) ?? DEFAULT_ADMIN_SETTINGS.default_tone_profile,
    max_scene_paragraphs: (defaults.max_paragraphs as number) ?? DEFAULT_ADMIN_SETTINGS.max_scene_paragraphs,
    enable_draft_footer: (defaults.enable_draft_footer as boolean) ?? DEFAULT_ADMIN_SETTINGS.enable_draft_footer,
    enable_instruction_readout: (defaults.enable_instruction_readout as boolean) ?? DEFAULT_ADMIN_SETTINGS.enable_instruction_readout,
    auto_attach_gallery: (defaults.auto_attach_gallery as boolean) ?? DEFAULT_ADMIN_SETTINGS.auto_attach_gallery,
  };

  const memberSettings: OracleMemberSettings = memberData
    ? {
        writing_style: (memberData.writing_style as OracleMemberSettings["writing_style"]) ?? null,
        creativity_level: (memberData.creativity_level as OracleMemberSettings["creativity_level"]) ?? null,
        scene_length: (memberData.scene_length as OracleMemberSettings["scene_length"]) ?? null,
        detail_level: (memberData.detail_level as OracleMemberSettings["detail_level"]) ?? null,
        content_boundary: (memberData.content_boundary as OracleMemberSettings["content_boundary"]) ?? null,
        continuity_enforcement: (memberData.continuity_enforcement as OracleMemberSettings["continuity_enforcement"]) ?? null,
        character_consistency: (memberData.character_consistency as OracleMemberSettings["character_consistency"]) ?? null,
        gallery_match_priority: (memberData.gallery_match_priority as OracleMemberSettings["gallery_match_priority"]) ?? null,
        preferred_tone: (memberData.preferred_tone as OracleMemberSettings["preferred_tone"]) ?? null,
        enable_draft_footer: (memberData.enable_draft_footer as boolean | null) ?? null,
        enable_instruction_readout: (memberData.enable_instruction_readout as boolean | null) ?? null,
        auto_attach_gallery: (memberData.auto_attach_gallery as boolean | null) ?? null,
      }
    : EMPTY_MEMBER_SETTINGS;

  const resolved = resolveOracleSettings(admin, memberSettings);

  return NextResponse.json({ admin, member: memberSettings, resolved }, { headers: { "Cache-Control": "private, no-store" } });
}
