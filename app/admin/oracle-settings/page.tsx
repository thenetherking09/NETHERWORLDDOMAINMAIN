import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { DEFAULT_ADMIN_SETTINGS, type OracleAdminSettings, WRITING_STYLE_LABELS, CREATIVITY_LABELS, DETAIL_LABELS, TONE_LABELS } from "@/lib/oracle/settings";
import { saveAdminOracleSettingsAction } from "@/app/oracle/settings-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Oracle Settings | Admin | Netherworld Domain" };

async function loadAdminSettings(): Promise<OracleAdminSettings> {
  const supabase = await createClient();
  const { data } = await supabase.from("oracle_admin_settings")
    .select("*").eq("singleton", true).maybeSingle();
  if (!data) return DEFAULT_ADMIN_SETTINGS;
  return {
    default_writing_style: data.default_writing_style ?? DEFAULT_ADMIN_SETTINGS.default_writing_style,
    default_creativity_level: data.default_creativity_level ?? DEFAULT_ADMIN_SETTINGS.default_creativity_level,
    default_scene_length: data.default_scene_length ?? DEFAULT_ADMIN_SETTINGS.default_scene_length,
    default_detail_level: data.default_detail_level ?? DEFAULT_ADMIN_SETTINGS.default_detail_level,
    default_content_boundary: data.default_content_boundary ?? DEFAULT_ADMIN_SETTINGS.default_content_boundary,
    continuity_enforcement: data.continuity_enforcement ?? DEFAULT_ADMIN_SETTINGS.continuity_enforcement,
    character_consistency: data.character_consistency ?? DEFAULT_ADMIN_SETTINGS.character_consistency,
    gallery_match_priority: data.gallery_match_priority ?? DEFAULT_ADMIN_SETTINGS.gallery_match_priority,
    default_tone_profile: data.default_tone_profile ?? DEFAULT_ADMIN_SETTINGS.default_tone_profile,
    max_scene_paragraphs: data.max_scene_paragraphs ?? DEFAULT_ADMIN_SETTINGS.max_scene_paragraphs,
    enable_draft_footer: data.enable_draft_footer ?? DEFAULT_ADMIN_SETTINGS.enable_draft_footer,
    enable_instruction_readout: data.enable_instruction_readout ?? DEFAULT_ADMIN_SETTINGS.enable_instruction_readout,
    auto_attach_gallery: data.auto_attach_gallery ?? DEFAULT_ADMIN_SETTINGS.auto_attach_gallery,
  };
}

export default async function AdminOracleSettingsPage() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) redirect("/signet");

  const { data: member } = await supabase.from("members")
    .select("id").eq("user_id", userId).eq("status", "ACTIVE").maybeSingle();
  if (!member) redirect("/signet");

  const { data: permission } = await supabase.from("member_permissions")
    .select("id").eq("member_id", member.id).eq("permission_code", "ADMIN_BROADCAST").eq("status", "ACTIVE").maybeSingle();
  if (!permission) redirect("/oracle?error=not-authorised");

  const { data: profile } = await supabase.from("members")
    .select("display_name,signet").eq("id", member.id).single();

  const settings = await loadAdminSettings();

  return (
    <main className="workspace-page member-area-page">
      <WorkspaceNavigation displayName={profile?.display_name ?? profile?.signet ?? "Admin"} active="oracle" />
      <section className="member-page-content" style={{ paddingTop: "clamp(54px,8vh,88px)" }}>
        <p className="eyebrow">ADMINISTRATION · ORACLE INTELLIGENCE</p>
        <h1>Oracle engine settings</h1>
        <p style={{ maxWidth: 720, color: "#aaa198", fontSize: 15, lineHeight: 1.8, margin: "18px 0 34px" }}>
          Configure the default intelligence behaviour for all members. Individual members can override these in their personal Oracle settings.
        </p>

        <form action={saveAdminOracleSettingsAction} className="admin-oracle-settings-form">
          <fieldset className="admin-settings-group">
            <legend>Writing defaults</legend>
            <label>
              <span>Default writing style</span>
              <select name="default_writing_style" defaultValue={settings.default_writing_style}>
                {(Object.entries(WRITING_STYLE_LABELS) as [string, string][]).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Default creativity level</span>
              <select name="default_creativity_level" defaultValue={settings.default_creativity_level}>
                {(Object.entries(CREATIVITY_LABELS) as [string, string][]).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Default detail level</span>
              <select name="default_detail_level" defaultValue={settings.default_detail_level}>
                {(Object.entries(DETAIL_LABELS) as [string, string][]).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Default tone profile</span>
              <select name="default_tone_profile" defaultValue={settings.default_tone_profile}>
                {(Object.entries(TONE_LABELS) as [string, string][]).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
          </fieldset>

          <fieldset className="admin-settings-group">
            <legend>Scene construction</legend>
            <label>
              <span>Default scene length</span>
              <select name="default_scene_length" defaultValue={settings.default_scene_length}>
                <option value="short">Short</option>
                <option value="medium">Medium</option>
                <option value="long">Long</option>
              </select>
            </label>
            <label>
              <span>Max paragraphs per scene</span>
              <input type="number" name="max_scene_paragraphs" min={3} max={30} defaultValue={settings.max_scene_paragraphs} />
            </label>
            <label>
              <span>Default content boundary</span>
              <select name="default_content_boundary" defaultValue={settings.default_content_boundary}>
                <option value="restrained">Restrained</option>
                <option value="standard">Standard</option>
                <option value="permissive">Permissive</option>
              </select>
            </label>
          </fieldset>

          <fieldset className="admin-settings-group">
            <legend>Continuity &amp; consistency</legend>
            <label>
              <span>Continuity enforcement</span>
              <select name="continuity_enforcement" defaultValue={settings.continuity_enforcement}>
                <option value="off">Off</option>
                <option value="moderate">Moderate</option>
                <option value="strict">Strict</option>
              </select>
            </label>
            <label>
              <span>Character consistency</span>
              <select name="character_consistency" defaultValue={settings.character_consistency}>
                <option value="loose">Loose</option>
                <option value="moderate">Moderate</option>
                <option value="strict">Strict</option>
              </select>
            </label>
          </fieldset>

          <fieldset className="admin-settings-group">
            <legend>Gallery intelligence</legend>
            <label>
              <span>Gallery match priority</span>
              <select name="gallery_match_priority" defaultValue={settings.gallery_match_priority}>
                <option value="title">Title-based</option>
                <option value="code">OTM code-based</option>
                <option value="visual">Visual-based</option>
                <option value="balanced">Balanced</option>
              </select>
            </label>
          </fieldset>

          <fieldset className="admin-settings-group">
            <legend>Display &amp; behaviour</legend>
            <label className="admin-settings-checkbox">
              <input type="checkbox" name="enable_draft_footer" defaultChecked={settings.enable_draft_footer} />
              <span>Enable draft footer on compositions</span>
            </label>
            <label className="admin-settings-checkbox">
              <input type="checkbox" name="enable_instruction_readout" defaultChecked={settings.enable_instruction_readout} />
              <span>Enable instruction readout in composer</span>
            </label>
            <label className="admin-settings-checkbox">
              <input type="checkbox" name="auto_attach_gallery" defaultChecked={settings.auto_attach_gallery} />
              <span>Auto-attach Gallery results to drafts</span>
            </label>
          </fieldset>

          <div style={{ marginTop: 24 }}>
            <button type="submit" className="auth-button">Save admin defaults</button>
          </div>
        </form>
      </section>
    </main>
  );
}
