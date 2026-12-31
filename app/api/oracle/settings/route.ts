import { NextResponse } from "next/server";
import { requireActiveMember } from "@/lib/workspace/member";
import { DEFAULT_ADMIN_SETTINGS, resolveOracleSettings, EMPTY_MEMBER_SETTINGS, type OracleAdminSettings, type OracleMemberSettings } from "@/lib/oracle/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  let member;
  try {
    member = await requireActiveMember();
  } catch {
    return NextResponse.json({ error: "Sign in to view Oracle settings." }, { status: 401 });
  }

  const [{ data: adminRow }, { data: memberRow }] = await Promise.all([
    member.supabase.from("oracle_admin_settings").select("*").eq("singleton", true).maybeSingle(),
    member.supabase.from("oracle_member_settings").select("*").eq("member_id", member.memberId).maybeSingle(),
  ]);

  const admin: OracleAdminSettings = {
    default_writing_style: (adminRow as Record<string, unknown>)?.default_writing_style as OracleAdminSettings["default_writing_style"] ?? DEFAULT_ADMIN_SETTINGS.default_writing_style,
    default_creativity_level: (adminRow as Record<string, unknown>)?.default_creativity_level as OracleAdminSettings["default_creativity_level"] ?? DEFAULT_ADMIN_SETTINGS.default_creativity_level,
    default_scene_length: (adminRow as Record<string, unknown>)?.default_scene_length as OracleAdminSettings["default_scene_length"] ?? DEFAULT_ADMIN_SETTINGS.default_scene_length,
    default_detail_level: (adminRow as Record<string, unknown>)?.default_detail_level as OracleAdminSettings["default_detail_level"] ?? DEFAULT_ADMIN_SETTINGS.default_detail_level,
    default_content_boundary: (adminRow as Record<string, unknown>)?.default_content_boundary as OracleAdminSettings["default_content_boundary"] ?? DEFAULT_ADMIN_SETTINGS.default_content_boundary,
    continuity_enforcement: (adminRow as Record<string, unknown>)?.continuity_enforcement as OracleAdminSettings["continuity_enforcement"] ?? DEFAULT_ADMIN_SETTINGS.continuity_enforcement,
    character_consistency: (adminRow as Record<string, unknown>)?.character_consistency as OracleAdminSettings["character_consistency"] ?? DEFAULT_ADMIN_SETTINGS.character_consistency,
    gallery_match_priority: (adminRow as Record<string, unknown>)?.gallery_match_priority as OracleAdminSettings["gallery_match_priority"] ?? DEFAULT_ADMIN_SETTINGS.gallery_match_priority,
    default_tone_profile: (adminRow as Record<string, unknown>)?.default_tone_profile as OracleAdminSettings["default_tone_profile"] ?? DEFAULT_ADMIN_SETTINGS.default_tone_profile,
    max_scene_paragraphs: (adminRow as Record<string, unknown>)?.max_scene_paragraphs as number ?? DEFAULT_ADMIN_SETTINGS.max_scene_paragraphs,
    enable_draft_footer: (adminRow as Record<string, unknown>)?.enable_draft_footer as boolean ?? DEFAULT_ADMIN_SETTINGS.enable_draft_footer,
    enable_instruction_readout: (adminRow as Record<string, unknown>)?.enable_instruction_readout as boolean ?? DEFAULT_ADMIN_SETTINGS.enable_instruction_readout,
    auto_attach_gallery: (adminRow as Record<string, unknown>)?.auto_attach_gallery as boolean ?? DEFAULT_ADMIN_SETTINGS.auto_attach_gallery,
  };

  const memberSettings: OracleMemberSettings = memberRow
    ? {
        writing_style: ((memberRow as Record<string, unknown>).writing_style as OracleMemberSettings["writing_style"]) ?? null,
        creativity_level: ((memberRow as Record<string, unknown>).creativity_level as OracleMemberSettings["creativity_level"]) ?? null,
        scene_length: ((memberRow as Record<string, unknown>).scene_length as OracleMemberSettings["scene_length"]) ?? null,
        detail_level: ((memberRow as Record<string, unknown>).detail_level as OracleMemberSettings["detail_level"]) ?? null,
        content_boundary: ((memberRow as Record<string, unknown>).content_boundary as OracleMemberSettings["content_boundary"]) ?? null,
        continuity_enforcement: ((memberRow as Record<string, unknown>).continuity_enforcement as OracleMemberSettings["continuity_enforcement"]) ?? null,
        character_consistency: ((memberRow as Record<string, unknown>).character_consistency as OracleMemberSettings["character_consistency"]) ?? null,
        gallery_match_priority: ((memberRow as Record<string, unknown>).gallery_match_priority as OracleMemberSettings["gallery_match_priority"]) ?? null,
        preferred_tone: ((memberRow as Record<string, unknown>).preferred_tone as OracleMemberSettings["preferred_tone"]) ?? null,
        enable_draft_footer: ((memberRow as Record<string, unknown>).enable_draft_footer as boolean | null) ?? null,
        enable_instruction_readout: ((memberRow as Record<string, unknown>).enable_instruction_readout as boolean | null) ?? null,
        auto_attach_gallery: ((memberRow as Record<string, unknown>).auto_attach_gallery as boolean | null) ?? null,
      }
    : EMPTY_MEMBER_SETTINGS;

  const resolved = resolveOracleSettings(admin, memberSettings);

  return NextResponse.json({ admin, member: memberSettings, resolved }, { headers: { "Cache-Control": "private, no-store" } });
}
