import type { Metadata } from "next";
import Link from "next/link";
import { OraclePanel } from "@/components/oracle/OraclePanel";
import { OracleStoryWorkspace } from "@/components/oracle/OracleStoryWorkspace";
import { OracleSettingsPanel } from "@/components/oracle/OracleSettingsPanel";
import { ArchiveVisualDrawer } from "@/components/oracle/ArchiveVisualDrawer";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { requireActiveMember } from "@/lib/workspace/member";
import { DEFAULT_ADMIN_SETTINGS, EMPTY_MEMBER_SETTINGS, resolveOracleSettings, type OracleAdminSettings, type OracleMemberSettings } from "@/lib/oracle/settings";
import {
  listEntries,
  listEntryRevisions,
  listStories,
  loadStoryFull,
  loadAdminSettings,
  loadMemberSettings,
} from "@/lib/oracle/file-storage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Oracle | Netherworld Domain" };

type OraclePageProps = { searchParams: Promise<{ message?: string; error?: string }> };

export default async function OraclePage({ searchParams }: OraclePageProps) {
  const query = await searchParams;
  const { profile, memberId } = await requireActiveMember();

  // Load entries from file storage
  const entries = await listEntries(memberId);
  const error = null;

  // Load entry revisions from file storage
  const entryRevisions = [];
  for (const entry of entries) {
    const revisions = await listEntryRevisions(memberId, entry.id);
    entryRevisions.push(...revisions);
  }
  const entryRevisionsError = null;

  // Load stories from file storage
  const storyMetas = await listStories(memberId);
  const storiesError = null;

  // Load full story data for each story
  const storiesData = [];
  for (const meta of storyMetas) {
    const fullStory = await loadStoryFull(memberId, meta.id);
    if (fullStory) {
      storiesData.push(fullStory);
    }
  }

  // Flatten story data for the workspace component
  const stories = storiesData.map(s => s.meta);
  const chapters = storiesData.flatMap(s =>
    s.chapters.map(c => ({
      id: c.id,
      story_id: s.meta.id,
      title: c.title,
      body: c.body,
      chapter_order: c.chapter_order,
      updated_at: c.updated_at,
    }))
  );
  const revisions = storiesData.flatMap(s =>
    s.chapter_revisions.map(r => ({
      id: r.id,
      chapter_id: r.chapter_id,
      title: r.title,
      saved_at: r.saved_at,
    }))
  );
  const elements = storiesData.flatMap(s =>
    s.elements.map(e => ({
      id: e.id,
      story_id: s.meta.id,
      element_type: e.element_type,
      name: e.name,
      description: e.description,
    }))
  );
  const lore = storiesData.flatMap(s =>
    s.lore.map(l => ({
      id: l.id,
      story_id: s.meta.id,
      title: l.title,
      content: l.content,
      canon_state: l.canon_state,
      source_note: l.source_note,
    }))
  );
  const timeline = storiesData.flatMap(s =>
    s.timeline.map(t => ({
      id: t.id,
      story_id: s.meta.id,
      title: t.title,
      description: t.description,
      occurred_at: t.occurred_at,
      canon_state: t.canon_state,
    }))
  );
  const relationships = storiesData.flatMap(s =>
    s.relationships.map(r => ({
      id: r.id,
      story_id: s.meta.id,
      source_element_id: r.source_element_id,
      target_element_id: r.target_element_id,
      relationship_type: r.relationship_type,
      description: r.description,
    }))
  );
  const visualReferences = storiesData.flatMap(s =>
    s.visual_references.map(v => ({
      id: v.id,
      story_id: s.meta.id,
      title: v.title,
      media_type: v.media_type,
      source_type: v.source_type,
      repository_path: v.repository_path,
      gallery_item_id: v.gallery_item_id,
    }))
  );

  // Load submissions from file storage
  const submissions = storiesData
    .filter(s => s.submission !== null)
    .map(s => s.submission!);

  // Load Oracle intelligence settings from file storage
  const adminSettingsData = await loadAdminSettings();
  const memberSettingsData = await loadMemberSettings(memberId);

  const adminSettings: OracleAdminSettings = {
    default_writing_style: (adminSettingsData.admin_defaults.writing_style as OracleAdminSettings["default_writing_style"]) ?? DEFAULT_ADMIN_SETTINGS.default_writing_style,
    default_creativity_level: (adminSettingsData.admin_defaults.creativity_level as OracleAdminSettings["default_creativity_level"]) ?? DEFAULT_ADMIN_SETTINGS.default_creativity_level,
    default_scene_length: (adminSettingsData.admin_defaults.scene_length as OracleAdminSettings["default_scene_length"]) ?? DEFAULT_ADMIN_SETTINGS.default_scene_length,
    default_detail_level: (adminSettingsData.admin_defaults.detail_level as OracleAdminSettings["default_detail_level"]) ?? DEFAULT_ADMIN_SETTINGS.default_detail_level,
    default_content_boundary: (adminSettingsData.admin_defaults.content_boundary as OracleAdminSettings["default_content_boundary"]) ?? DEFAULT_ADMIN_SETTINGS.default_content_boundary,
    continuity_enforcement: (adminSettingsData.admin_defaults.continuity_enforcement as OracleAdminSettings["continuity_enforcement"]) ?? DEFAULT_ADMIN_SETTINGS.continuity_enforcement,
    character_consistency: (adminSettingsData.admin_defaults.character_consistency as OracleAdminSettings["character_consistency"]) ?? DEFAULT_ADMIN_SETTINGS.character_consistency,
    gallery_match_priority: (adminSettingsData.admin_defaults.gallery_match_priority as OracleAdminSettings["gallery_match_priority"]) ?? DEFAULT_ADMIN_SETTINGS.gallery_match_priority,
    default_tone_profile: (adminSettingsData.admin_defaults.tone_profile as OracleAdminSettings["default_tone_profile"]) ?? DEFAULT_ADMIN_SETTINGS.default_tone_profile,
    max_scene_paragraphs: (adminSettingsData.admin_defaults.max_paragraphs as number) ?? DEFAULT_ADMIN_SETTINGS.max_scene_paragraphs,
    enable_draft_footer: (adminSettingsData.admin_defaults.enable_draft_footer as boolean) ?? DEFAULT_ADMIN_SETTINGS.enable_draft_footer,
    enable_instruction_readout: (adminSettingsData.admin_defaults.enable_instruction_readout as boolean) ?? DEFAULT_ADMIN_SETTINGS.enable_instruction_readout,
    auto_attach_gallery: (adminSettingsData.admin_defaults.auto_attach_gallery as boolean) ?? DEFAULT_ADMIN_SETTINGS.auto_attach_gallery,
  };

  const memberSettings: OracleMemberSettings = memberSettingsData
    ? {
        writing_style: (memberSettingsData.writing_style as OracleMemberSettings["writing_style"]) ?? null,
        creativity_level: (memberSettingsData.creativity_level as OracleMemberSettings["creativity_level"]) ?? null,
        scene_length: (memberSettingsData.scene_length as OracleMemberSettings["scene_length"]) ?? null,
        detail_level: (memberSettingsData.detail_level as OracleMemberSettings["detail_level"]) ?? null,
        content_boundary: (memberSettingsData.content_boundary as OracleMemberSettings["content_boundary"]) ?? null,
        continuity_enforcement: (memberSettingsData.continuity_enforcement as OracleMemberSettings["continuity_enforcement"]) ?? null,
        character_consistency: (memberSettingsData.character_consistency as OracleMemberSettings["character_consistency"]) ?? null,
        gallery_match_priority: (memberSettingsData.gallery_match_priority as OracleMemberSettings["gallery_match_priority"]) ?? null,
        preferred_tone: (memberSettingsData.preferred_tone as OracleMemberSettings["preferred_tone"]) ?? null,
        enable_draft_footer: (memberSettingsData.enable_draft_footer as boolean | null) ?? null,
        enable_instruction_readout: (memberSettingsData.enable_instruction_readout as boolean | null) ?? null,
        auto_attach_gallery: (memberSettingsData.auto_attach_gallery as boolean | null) ?? null,
      }
    : EMPTY_MEMBER_SETTINGS;

  const resolvedSettings = resolveOracleSettings(adminSettings, memberSettings);

  const storyWorkspaceError = storiesError || null;

  // Transform entries for the component
  const transformedEntries = entries.map(entry => ({
    id: entry.id,
    title: entry.title,
    content: {
      reflection: entry.content.reflection,
    },
    created_at: entry.created_at,
    updated_at: entry.updated_at,
    tags: entry.tags,
    mood_code: entry.mood_code,
    intention: entry.intention,
    scheduled_for: entry.scheduled_for,
    is_favorite: entry.is_favorite,
  }));

  const transformedRevisions = entryRevisions.map(rev => ({
    id: rev.id,
    entry_id: rev.entry_id,
    title: rev.title,
    saved_at: rev.saved_at,
  }));

  return (
    <main className="workspace-page member-area-page oracle-chat-page">
      <WorkspaceNavigation displayName={profile.display_name ?? profile.signet ?? "Member"} active="oracle" />
      {query.message ? <p className="oracle-feedback" role="status">✓ {query.message.replace(/-/g, " ")}</p> : null}
      {query.error ? <p className="oracle-feedback-error" role="alert">✗ {query.error.replace(/-/g, " ")}</p> : null}
      <div className="oracle-chat-shell">
        {error ? <p className="auth-error" role="alert">Your Oracle conversation could not be loaded. Please refresh and try again.</p> : null}
        {entryRevisionsError ? <p className="auth-error" role="alert">Oracle revision history could not be loaded.</p> : null}
        <OraclePanel
          entries={transformedEntries as never[]}
          revisions={transformedRevisions as never[]}
          resolvedSettings={resolvedSettings}
        />
        <OracleSettingsPanel resolved={resolvedSettings} member={memberSettings} />
        <details className="oracle-story-studio-drawer" id="visual-archive">
          <summary>Visual Archive <span aria-hidden="true">＋</span></summary>
          <ArchiveVisualDrawer />
        </details>
        <details className="oracle-story-studio-drawer">
          <summary>Story Studio <span aria-hidden="true">＋</span></summary>
          {storyWorkspaceError ? (
            <p className="auth-error" role="alert">Story Studio could not load all of its saved material. Your existing stories have not been changed. Please refresh and try again.</p>
          ) : (
            <OracleStoryWorkspace
              stories={stories as never[]}
              chapters={chapters as never[]}
              revisions={revisions as never[]}
              elements={elements as never[]}
              lore={lore as never[]}
              timeline={timeline as never[]}
              relationships={relationships as never[]}
              submissions={submissions as never[]}
              visualReferences={visualReferences as never[]}
            />
          )}
        </details>
      </div>
    </main>
  );
}
