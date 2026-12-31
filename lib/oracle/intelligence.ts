export type OracleIntent =
  | "GALLERY_SEARCH"
  | "WRITE"
  | "CONTINUE"
  | "EDIT"
  | "ATTACH_MEDIA"
  | "STORY_MANAGEMENT"
  | "SETTINGS"
  | "CONTEXT_QUERY"
  | "GENERAL";

export type OracleInstruction = {
  intent: OracleIntent;
  label: string;
  summary: string;
  galleryCode: string | null;
  tone: string | null;
  sceneLength: "short" | "medium" | "long" | null;
  characters: string[];
  places: string[];
  requestedActions: string[];
  wantsGallery: boolean;
  wantsWriting: boolean;
  wantsContinue: boolean;
  wantsEdit: boolean;
  wantsSettings: boolean;
  wantsContext: boolean;
  settingChanges: Record<string, string>;
  contextQueryTarget: string | null;
  confidence: "high" | "low";
};

const toneRules: Array<[RegExp, string]> = [
  [/\bdark\s+fantasy\b/i, "dark fantasy"],
  [/\b(dark|grim|bleak)\b/i, "dark"],
  [/\b(fantasy|magical|enchanted)\b/i, "fantasy"],
  [/\b(romantic|romance|tender)\b/i, "romantic"],
  [/\b(horror|terrifying|eerie)\b/i, "horror"],
  [/\b(comedic|funny|humorous)\b/i, "comedic"],
  [/\b(noir|mysterious|mystery)\b/i, "mysterious"],
  [/\b(epic|grand|mythic)\b/i, "epic"],
  [/\b(realistic|grounded)\b/i, "realistic"],
  [/\b(cinematic|filmic|movie-like)\b/i, "cinematic"],
];

// Settings change patterns: "use literary style", "set creativity to expressive", "prefer horror tone", etc.
const settingChangeRules: Array<{ pattern: RegExp; key: string; value: string }> = [
  { pattern: /\b(?:use|set|switch|change)\s+(?:writing\s+)?style\s+(?:to\s+)?(cinematic|literary|minimalist|poetic|journalistic|screenplay)\b/i, key: "writing_style", value: "" },
  { pattern: /\b(?:set\s+)?creativity\s+(?:to\s+|level\s+)?(restrained|balanced|expressive|maximal)\b/i, key: "creativity_level", value: "" },
  { pattern: /\b(?:set\s+)?(?:scene\s+)?(?:length|detail)\s+(?:to\s+)?(sparse|moderate|rich|dense|short|medium|long)\b/i, key: "", value: "" },
  { pattern: /\b(?:prefer|use|set)\s+(?:tone\s+)?(?:to\s+)?(dark\s+fantasy|dark|fantasy|mysterious|horror|romantic|comedic|epic|realistic|cinematic)\b/i, key: "preferred_tone", value: "" },
  { pattern: /\b(?:set\s+)?continuity\s+(?:to\s+)?(off|moderate|strict)\b/i, key: "continuity_enforcement", value: "" },
  { pattern: /\b(?:set\s+)?character\s+consistency\s+(?:to\s+)?(loose|moderate|strict)\b/i, key: "character_consistency", value: "" },
];

function extractSettingChange(text: string): Record<string, string> {
  const lower = text.toLocaleLowerCase("en-US");
  const changes: Record<string, string> = {};

  for (const rule of settingChangeRules) {
    const match = lower.match(rule.pattern);
    if (match) {
      const captured = match[1].toLowerCase();
      if (rule.key === "writing_style") changes.writing_style = captured;
      else if (rule.key === "creativity_level") changes.creativity_level = captured;
      else if (rule.key === "preferred_tone") changes.preferred_tone = captured.replace(/\s+/g, "_");
      else if (rule.key === "continuity_enforcement") changes.continuity_enforcement = captured;
      else if (rule.key === "character_consistency") changes.character_consistency = captured;
      else if (!rule.key) {
        // Ambiguous — try to classify the value
        if (["sparse", "moderate", "rich", "dense"].includes(captured)) changes.detail_level = captured;
        else if (["short", "medium", "long"].includes(captured)) changes.scene_length = captured;
      }
    }
  }
  return changes;
}

// Context query patterns: "what characters do I have", "show my stories", "what's in my world"
function detectContextQuery(text: string): string | null {
  const lower = text.toLocaleLowerCase("en-US");
  if (/\b(?:show|list|what|which|tell me)\b.*\b(?:characters?|people|cast)\b/.test(lower)) return "characters";
  if (/\b(?:show|list|what|which|tell me)\b.*\b(?:places?|locations?|world)\b/.test(lower)) return "places";
  if (/\b(?:show|list|what)\b.*\b(?:stories?|worlds?|works?)\b/.test(lower)) return "stories";
  if (/\b(?:show|list|what)\b.*\b(?:lore|canon|rules?)\b/.test(lower)) return "lore";
  if (/\b(?:show|list|what)\b.*\b(?:timeline|events?|chronology)\b/.test(lower)) return "timeline";
  if (/\b(?:what|show)\b.*\b(?:settings?|preferences?|profile)\b/.test(lower)) return "settings";
  if (/\b(?:continue|resume|pick up)\b.*\b(?:from|where)\b.*\b(?:left|stopped|last)\b/.test(lower)) return "resume";
  return null;
}

export function parseOracleInstruction(input: string): OracleInstruction {
  const text = input.trim().slice(0, 8000);
  const lower = text.toLocaleLowerCase("en-US");

  // Gallery code detection
  const match = text.match(/\bOTM\s*[-:#]?\s*(\d{1,4})\b/i);
  const number = match?.[1] ? Number(match[1]) : null;
  const galleryCode = number && number >= 1 && number <= 1400 ? `OTM ${number}` : null;

  // Settings changes
  const settingChanges = extractSettingChange(text);
  const wantsSettings = Object.keys(settingChanges).length > 0 || /\b(?:settings?|preferences?|profile)\b/.test(lower) && /\b(?:change|update|set|show|view)\b/.test(lower);

  // Context queries
  const contextQueryTarget = detectContextQuery(text);
  const wantsContext = contextQueryTarget !== null;

  // Action detection
  const requestedActions: string[] = [];
  const wantsGallery = Boolean(galleryCode) || (/\b(find|search|look\s*up|show|fetch|browse)\b/.test(lower) && /\b(gallery|image|picture|photo|film|video|otm)\b/.test(lower));
  const wantsContinue = /\b(continue|carry on|next scene|keep going|resume)\b/.test(lower);
  const wantsEdit = /\b(edit|rewrite|revise|polish)\b/.test(lower);
  const wantsWriting = /\b(write|create|draft|compose|generate|make|story|scene|chapter)\b/.test(lower) && !wantsEdit && !wantsContinue;

  if (wantsGallery) requestedActions.push("search Gallery");
  if (/\b(attach|add|include|use)\b/.test(lower) && /\b(image|picture|photo|film|video|gallery|otm)\b/.test(lower)) requestedActions.push("use media");
  if (wantsWriting) requestedActions.push("write");
  if (wantsContinue) requestedActions.push("continue");
  if (wantsEdit) requestedActions.push("edit");
  if (/\b(story|chapter|character|timeline|lore|canon)\b/.test(lower)) requestedActions.push("manage story");
  if (wantsSettings) requestedActions.push("change settings");
  if (wantsContext) requestedActions.push("show context");

  // Intent resolution — priority order
  let intent: OracleIntent = "GENERAL";
  if (wantsSettings) intent = "SETTINGS";
  else if (wantsContext) intent = "CONTEXT_QUERY";
  else if (wantsGallery && (wantsWriting || wantsContinue || wantsEdit)) intent = "WRITE";
  else if (wantsGallery) intent = "GALLERY_SEARCH";
  else if (wantsContinue) intent = "CONTINUE";
  else if (wantsEdit) intent = "EDIT";
  else if (requestedActions.includes("use media")) intent = "ATTACH_MEDIA";
  else if (requestedActions.includes("manage story")) intent = "STORY_MANAGEMENT";
  else if (wantsWriting) intent = "WRITE";

  const labels: Record<OracleIntent, string> = {
    GALLERY_SEARCH: "Gallery lookup",
    WRITE: wantsGallery ? "Gallery + writing" : "Create writing",
    CONTINUE: "Continue writing",
    EDIT: "Edit writing",
    ATTACH_MEDIA: "Use Gallery media",
    STORY_MANAGEMENT: "Story workspace",
    SETTINGS: "Change Oracle settings",
    CONTEXT_QUERY: "Show story context",
    GENERAL: "Open instruction",
  };

  const tone = toneRules.find(([rule]) => rule.test(text))?.[1] ?? null;
  const sceneLength = /\b(short|brief|quick)\b/i.test(text) ? "short"
    : /\b(long|detailed|extended|full chapter)\b/i.test(text) ? "long"
    : /\b(medium|moderate)\b/i.test(text) ? "medium" : null;
  const characters = [...text.matchAll(/\b(?:character|called|named)\s+([A-Z][\p{L}'-]{1,30})/gu)].map((item) => item[1]).slice(0, 8);
  const places = [...text.matchAll(/\b(?:in|at|inside|near)\s+(?:the\s+)?([A-Z][\p{L}'-]{2,35}(?:\s+[A-Z][\p{L}'-]{2,35})?)/gu)].map((item) => item[1]).slice(0, 8);

  const details = [
    galleryCode ? `Gallery: ${galleryCode}` : wantsGallery ? "Gallery search requested" : null,
    tone ? `Tone: ${tone}` : null,
    sceneLength ? `Length: ${sceneLength}` : null,
    characters.length ? `Possible characters: ${characters.join(", ")}` : null,
    places.length ? `Possible places: ${places.join(", ")}` : null,
    wantsSettings ? `Settings: ${Object.entries(settingChanges).map(([k, v]) => `${k}=${v}`).join(", ") || "view settings"}` : null,
    wantsContext ? `Context: show ${contextQueryTarget}` : null,
    requestedActions.length ? `Actions: ${requestedActions.join(", ")}` : null,
  ].filter(Boolean);

  return {
    intent,
    label: labels[intent],
    summary: details.join(" · ") || (text ? "Open instruction — saved to your private Oracle archive." : "Start typing to see Oracle's interpretation."),
    galleryCode,
    tone,
    sceneLength,
    characters,
    places,
    requestedActions,
    wantsGallery,
    wantsWriting,
    wantsContinue,
    wantsEdit,
    wantsSettings,
    wantsContext,
    settingChanges,
    contextQueryTarget,
    confidence: galleryCode || requestedActions.length ? "high" : "low",
  };
}
