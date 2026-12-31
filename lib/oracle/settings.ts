// Oracle intelligence engine: product-specific settings and configuration.
// Two layers — admin defaults (singleton) and per-member overrides.
// The resolved settings object merges both layers for use by the intelligence pipeline.

export type WritingStyle = "cinematic" | "literary" | "minimalist" | "poetic" | "journalistic" | "screenplay";
export type CreativityLevel = "restrained" | "balanced" | "expressive" | "maximal";
export type SceneLength = "short" | "medium" | "long";
export type DetailLevel = "sparse" | "moderate" | "rich" | "dense";
export type ContentBoundary = "restrained" | "standard" | "permissive";
export type ContinuityEnforcement = "off" | "moderate" | "strict";
export type CharacterConsistency = "loose" | "moderate" | "strict";
export type GalleryMatchPriority = "title" | "code" | "visual" | "balanced";
export type ToneProfile = "dark_fantasy" | "dark" | "fantasy" | "mysterious" | "horror" | "romantic" | "comedic" | "epic" | "realistic" | "cinematic";

export interface OracleAdminSettings {
  default_writing_style: WritingStyle;
  default_creativity_level: CreativityLevel;
  default_scene_length: SceneLength;
  default_detail_level: DetailLevel;
  default_content_boundary: ContentBoundary;
  continuity_enforcement: ContinuityEnforcement;
  character_consistency: CharacterConsistency;
  gallery_match_priority: GalleryMatchPriority;
  default_tone_profile: ToneProfile;
  max_scene_paragraphs: number;
  enable_draft_footer: boolean;
  enable_instruction_readout: boolean;
  auto_attach_gallery: boolean;
}

export interface OracleMemberSettings {
  writing_style: WritingStyle | null;
  creativity_level: CreativityLevel | null;
  scene_length: SceneLength | null;
  detail_level: DetailLevel | null;
  content_boundary: ContentBoundary | null;
  continuity_enforcement: ContinuityEnforcement | null;
  character_consistency: CharacterConsistency | null;
  gallery_match_priority: GalleryMatchPriority | null;
  preferred_tone: ToneProfile | null;
  enable_draft_footer: boolean | null;
  enable_instruction_readout: boolean | null;
  auto_attach_gallery: boolean | null;
}

/** Fully resolved settings — admin defaults overridden by member preferences. */
export interface OracleResolvedSettings {
  writingStyle: WritingStyle;
  creativityLevel: CreativityLevel;
  sceneLength: SceneLength;
  detailLevel: DetailLevel;
  contentBoundary: ContentBoundary;
  continuityEnforcement: ContinuityEnforcement;
  characterConsistency: CharacterConsistency;
  galleryMatchPriority: GalleryMatchPriority;
  toneProfile: ToneProfile;
  maxSceneParagraphs: number;
  enableDraftFooter: boolean;
  enableInstructionReadout: boolean;
  autoAttachGallery: boolean;
}

export const DEFAULT_ADMIN_SETTINGS: OracleAdminSettings = {
  default_writing_style: "cinematic",
  default_creativity_level: "balanced",
  default_scene_length: "medium",
  default_detail_level: "moderate",
  default_content_boundary: "standard",
  continuity_enforcement: "moderate",
  character_consistency: "moderate",
  gallery_match_priority: "balanced",
  default_tone_profile: "dark_fantasy",
  max_scene_paragraphs: 12,
  enable_draft_footer: true,
  enable_instruction_readout: true,
  auto_attach_gallery: false,
};

export const EMPTY_MEMBER_SETTINGS: OracleMemberSettings = {
  writing_style: null,
  creativity_level: null,
  scene_length: null,
  detail_level: null,
  content_boundary: null,
  continuity_enforcement: null,
  character_consistency: null,
  gallery_match_priority: null,
  preferred_tone: null,
  enable_draft_footer: null,
  enable_instruction_readout: null,
  auto_attach_gallery: null,
};

export const WRITING_STYLE_LABELS: Record<WritingStyle, string> = {
  cinematic: "Cinematic — visual, atmospheric, scene-driven",
  literary: "Literary — prose-forward, introspective",
  minimalist: "Minimalist — spare, direct, every word counts",
  poetic: "Poetic — lyrical, metaphor-rich, rhythmic",
  journalistic: "Journalistic — factual, structured, observational",
  screenplay: "Screenplay — dialogue-heavy, shot-listed, action lines",
};

export const CREATIVITY_LABELS: Record<CreativityLevel, string> = {
  restrained: "Restrained — stay close to the brief",
  balanced: "Balanced — follow the brief, add thoughtful invention",
  expressive: "Expressive — expand freely beyond the brief",
  maximal: "Maximal — maximum creative invention",
};

export const DETAIL_LABELS: Record<DetailLevel, string> = {
  sparse: "Sparse — essential details only",
  moderate: "Moderate — sensory details where they matter",
  rich: "Rich — layered sensory description",
  dense: "Dense — extensive environmental and internal detail",
};

export const TONE_LABELS: Record<ToneProfile, string> = {
  dark_fantasy: "Dark fantasy",
  dark: "Dark",
  fantasy: "Fantasy",
  mysterious: "Mysterious / noir",
  horror: "Horror",
  romantic: "Romantic",
  comedic: "Comedic",
  epic: "Epic / mythic",
  realistic: "Realistic / grounded",
  cinematic: "Cinematic",
};

/** Merge admin defaults with member overrides. Member non-null values win. */
export function resolveOracleSettings(
  admin: OracleAdminSettings,
  member: OracleMemberSettings | null,
): OracleResolvedSettings {
  if (!member) {
    return {
      writingStyle: admin.default_writing_style,
      creativityLevel: admin.default_creativity_level,
      sceneLength: admin.default_scene_length,
      detailLevel: admin.default_detail_level,
      contentBoundary: admin.default_content_boundary,
      continuityEnforcement: admin.continuity_enforcement,
      characterConsistency: admin.character_consistency,
      galleryMatchPriority: admin.gallery_match_priority,
      toneProfile: admin.default_tone_profile,
      maxSceneParagraphs: admin.max_scene_paragraphs,
      enableDraftFooter: admin.enable_draft_footer,
      enableInstructionReadout: admin.enable_instruction_readout,
      autoAttachGallery: admin.auto_attach_gallery,
    };
  }
  return {
    writingStyle: member.writing_style ?? admin.default_writing_style,
    creativityLevel: member.creativity_level ?? admin.default_creativity_level,
    sceneLength: member.scene_length ?? admin.default_scene_length,
    detailLevel: member.detail_level ?? admin.default_detail_level,
    contentBoundary: member.content_boundary ?? admin.default_content_boundary,
    continuityEnforcement: member.continuity_enforcement ?? admin.continuity_enforcement,
    characterConsistency: member.character_consistency ?? admin.character_consistency,
    galleryMatchPriority: member.gallery_match_priority ?? admin.gallery_match_priority,
    toneProfile: member.preferred_tone ?? admin.default_tone_profile,
    maxSceneParagraphs: admin.max_scene_paragraphs,
    enableDraftFooter: member.enable_draft_footer ?? admin.enable_draft_footer,
    enableInstructionReadout: member.enable_instruction_readout ?? admin.enable_instruction_readout,
    autoAttachGallery: member.auto_attach_gallery ?? admin.auto_attach_gallery,
  };
}
