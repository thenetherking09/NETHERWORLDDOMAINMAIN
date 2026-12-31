import type { Metadata } from "next";
import { OraclePanel } from "@/components/oracle/OraclePanel";
import { OracleStoryWorkspace } from "@/components/oracle/OracleStoryWorkspace";
import { OracleSettingsPanel } from "@/components/oracle/OracleSettingsPanel";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { DEFAULT_ADMIN_SETTINGS, EMPTY_MEMBER_SETTINGS, resolveOracleSettings, type OracleAdminSettings, type OracleMemberSettings } from "@/lib/oracle/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Oracle | Netherworld Domain" };

type OraclePageProps = { searchParams: Promise<{ message?: string; error?: string }> };

export default async function OraclePage({ searchParams }: OraclePageProps) {
  const query = await searchParams;
  const { profile, supabase, memberId } = await requireActiveMember();
  const [{ data: entries, error }, { data: stories, error: storiesError }] = await Promise.all([
    supabase.from("oracle_entries")
      .select("id,title,content,created_at,updated_at,tags,mood_code,intention,scheduled_for,is_favorite").eq("owner_id", memberId)
      .order("created_at", { ascending: true }).limit(200),
    supabase.from("oracle_stories")
      .select("id,title,synopsis,genre,status,updated_at").eq("owner_id", memberId)
      .order("updated_at", { ascending: false }).limit(100),
  ]);

  const entryIds = (entries ?? []).map((entry) => entry.id);
  const { data: entryRevisions, error: entryRevisionsError } = entryIds.length
    ? await supabase.from("oracle_entry_revisions").select("id,entry_id,title,saved_at")
        .eq("owner_id", memberId).in("entry_id", entryIds)
        .order("saved_at", { ascending: false }).limit(500)
    : { data: [], error: null };

  const storyIds = (stories ?? []).map((story) => story.id);
  const { data: storySubmissions, error: storySubmissionsError } = await supabase.from("story_library_submissions")
    .select("id,story_id,status,created_at,moderator_note")
    .eq("submitted_by", memberId).order("created_at", { ascending: false }).limit(100);
  const { data: visualReferences, error: visualReferencesError } = storyIds.length
    ? await supabase.from("oracle_story_visual_references")
        .select("id,story_id,title,media_type,source_type,repository_path,gallery_item_id")
        .eq("owner_id", memberId).in("story_id", storyIds).order("created_at", { ascending: false }).limit(500)
    : { data: [], error: null };
  const [chaptersResult, revisionsResult, elementsResult, loreResult, timelineResult, relationshipsResult] = storyIds.length
    ? await Promise.all([
        supabase.from("oracle_story_chapters")
          .select("id,story_id,title,body,chapter_order,updated_at")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("chapter_order", { ascending: true }).limit(500),
        supabase.from("oracle_story_revisions")
          .select("id,chapter_id,title,saved_at")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("saved_at", { ascending: false }).limit(500),
        supabase.from("oracle_story_elements")
          .select("id,story_id,element_type,name,description")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("created_at", { ascending: true }).limit(500),
        supabase.from("oracle_story_lore")
          .select("id,story_id,title,content,canon_state,source_note")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("created_at", { ascending: true }).limit(500),
        supabase.from("oracle_story_timeline_events")
          .select("id,story_id,title,description,occurred_at,canon_state")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("sort_order", { ascending: true }).limit(500),
        supabase.from("oracle_story_relationships")
          .select("id,story_id,source_element_id,target_element_id,relationship_type,description")
          .eq("owner_id", memberId).in("story_id", storyIds)
          .order("created_at", { ascending: true }).limit(500),
      ])
    : [
        { data: [], error: null }, { data: [], error: null }, { data: [], error: null },
        { data: [], error: null }, { data: [], error: null }, { data: [], error: null },
      ];

  // Load Oracle intelligence settings
  const [{ data: adminRow }, { data: memberRow }] = await Promise.all([
    supabase.from("oracle_admin_settings").select("*").eq("singleton", true).maybeSingle(),
    supabase.from("oracle_member_settings").select("*").eq("member_id", memberId).maybeSingle(),
  ]);

  const adminRaw = adminRow as Record<string, unknown> | null;
  const memberRaw = memberRow as Record<string, unknown> | null;

  const adminSettings: OracleAdminSettings = {
    default_writing_style: (adminRaw?.default_writing_style as OracleAdminSettings["default_writing_style"]) ?? DEFAULT_ADMIN_SETTINGS.default_writing_style,
    default_creativity_level: (adminRaw?.default_creativity_level as OracleAdminSettings["default_creativity_level"]) ?? DEFAULT_ADMIN_SETTINGS.default_creativity_level,
    default_scene_length: (adminRaw?.default_scene_length as OracleAdminSettings["default_scene_length"]) ?? DEFAULT_ADMIN_SETTINGS.default_scene_length,
    default_detail_level: (adminRaw?.default_detail_level as OracleAdminSettings["default_detail_level"]) ?? DEFAULT_ADMIN_SETTINGS.default_detail_level,
    default_content_boundary: (adminRaw?.default_content_boundary as OracleAdminSettings["default_content_boundary"]) ?? DEFAULT_ADMIN_SETTINGS.default_content_boundary,
    continuity_enforcement: (adminRaw?.continuity_enforcement as OracleAdminSettings["continuity_enforcement"]) ?? DEFAULT_ADMIN_SETTINGS.continuity_enforcement,
    character_consistency: (adminRaw?.character_consistency as OracleAdminSettings["character_consistency"]) ?? DEFAULT_ADMIN_SETTINGS.character_consistency,
    gallery_match_priority: (adminRaw?.gallery_match_priority as OracleAdminSettings["gallery_match_priority"]) ?? DEFAULT_ADMIN_SETTINGS.gallery_match_priority,
    default_tone_profile: (adminRaw?.default_tone_profile as OracleAdminSettings["default_tone_profile"]) ?? DEFAULT_ADMIN_SETTINGS.default_tone_profile,
    max_scene_paragraphs: (adminRaw?.max_scene_paragraphs as number) ?? DEFAULT_ADMIN_SETTINGS.max_scene_paragraphs,
    enable_draft_footer: (adminRaw?.enable_draft_footer as boolean) ?? DEFAULT_ADMIN_SETTINGS.enable_draft_footer,
    enable_instruction_readout: (adminRaw?.enable_instruction_readout as boolean) ?? DEFAULT_ADMIN_SETTINGS.enable_instruction_readout,
    auto_attach_gallery: (adminRaw?.auto_attach_gallery as boolean) ?? DEFAULT_ADMIN_SETTINGS.auto_attach_gallery,
  };

  const memberSettings: OracleMemberSettings = memberRaw
    ? {
        writing_style: (memberRaw.writing_style as OracleMemberSettings["writing_style"]) ?? null,
        creativity_level: (memberRaw.creativity_level as OracleMemberSettings["creativity_level"]) ?? null,
        scene_length: (memberRaw.scene_length as OracleMemberSettings["scene_length"]) ?? null,
        detail_level: (memberRaw.detail_level as OracleMemberSettings["detail_level"]) ?? null,
        content_boundary: (memberRaw.content_boundary as OracleMemberSettings["content_boundary"]) ?? null,
        continuity_enforcement: (memberRaw.continuity_enforcement as OracleMemberSettings["continuity_enforcement"]) ?? null,
        character_consistency: (memberRaw.character_consistency as OracleMemberSettings["character_consistency"]) ?? null,
        gallery_match_priority: (memberRaw.gallery_match_priority as OracleMemberSettings["gallery_match_priority"]) ?? null,
        preferred_tone: (memberRaw.preferred_tone as OracleMemberSettings["preferred_tone"]) ?? null,
        enable_draft_footer: (memberRaw.enable_draft_footer as boolean | null) ?? null,
        enable_instruction_readout: (memberRaw.enable_instruction_readout as boolean | null) ?? null,
        auto_attach_gallery: (memberRaw.auto_attach_gallery as boolean | null) ?? null,
      }
    : EMPTY_MEMBER_SETTINGS;

  const resolvedSettings = resolveOracleSettings(adminSettings, memberSettings);

  const storyWorkspaceError = storiesError || storySubmissionsError || visualReferencesError || chaptersResult.error || revisionsResult.error ||
    elementsResult.error || loreResult.error || timelineResult.error || relationshipsResult.error;

  return (
    <main className="workspace-page member-area-page oracle-chat-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="oracle" />
      {query.message ? <p className="oracle-feedback" role="status">✓ {query.message.replace(/-/g, " ")}</p> : null}
      {query.error ? <p className="oracle-feedback-error" role="alert">✗ {query.error.replace(/-/g, " ")}</p> : null}
      <div className="oracle-chat-shell">
        {error ? <p className="auth-error" role="alert">Your Oracle conversation could not be loaded. Please refresh and try again.</p> : null}
        {entryRevisionsError ? <p className="auth-error" role="alert">Oracle revision history could not be loaded.</p> : null}
        <OraclePanel
          entries={(entries ?? []) as never[]}
          revisions={(entryRevisions ?? []) as never[]}
          resolvedSettings={resolvedSettings}
        />
        <OracleSettingsPanel resolved={resolvedSettings} member={memberSettings} />
        <details className="oracle-story-studio-drawer">
          <summary>Story Studio <span aria-hidden="true">＋</span></summary>
          {storyWorkspaceError ? (
            <p className="auth-error" role="alert">Story Studio could not load all of its saved material. Your existing stories have not been changed. Please refresh and try again.</p>
          ) : (
            <OracleStoryWorkspace
              stories={(stories ?? []) as never[]}
              chapters={(chaptersResult.data ?? []) as never[]}
              revisions={(revisionsResult.data ?? []) as never[]}
              elements={(elementsResult.data ?? []) as never[]}
              lore={(loreResult.data ?? []) as never[]}
              timeline={(timelineResult.data ?? []) as never[]}
              relationships={(relationshipsResult.data ?? []) as never[]}
              submissions={(storySubmissions ?? []) as never[]}
              visualReferences={(visualReferences ?? []) as never[]}
            />
          )}
        </details>
      </div>
    </main>
  );
}
