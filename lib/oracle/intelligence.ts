export type OracleIntent = "GALLERY_SEARCH" | "WRITE" | "CONTINUE" | "EDIT" | "ATTACH_MEDIA" | "STORY_MANAGEMENT" | "GENERAL";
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
];

export function parseOracleInstruction(input: string): OracleInstruction {
  const text = input.trim().slice(0, 8000);
  const lower = text.toLocaleLowerCase("en-US");
  const match = text.match(/\bOTM\s*[-:#]?\s*(\d{1,4})\b/i);
  const number = match?.[1] ? Number(match[1]) : null;
  const galleryCode = number && number >= 1 && number <= 1400 ? `OTM ${number}` : null;
  const requestedActions: string[] = [];
  const wantsGallery = Boolean(galleryCode) || (/\b(find|search|look\s*up|show|fetch|browse)\b/.test(lower) && /\b(gallery|image|picture|photo|film|video|otm)\b/.test(lower));
  const wantsContinue = /\b(continue|carry on|next scene|keep going)\b/.test(lower);
  const wantsEdit = /\b(edit|rewrite|revise|polish)\b/.test(lower);
  const wantsWriting = /\b(write|create|draft|compose|generate|make|story|scene|chapter)\b/.test(lower) && !wantsEdit && !wantsContinue;
  if (wantsGallery) requestedActions.push("search Gallery");
  if (/\b(attach|add|include|use)\b/.test(lower) && /\b(image|picture|photo|film|video|gallery|otm)\b/.test(lower)) requestedActions.push("use media");
  if (wantsWriting) requestedActions.push("write");
  if (wantsContinue) requestedActions.push("continue");
  if (wantsEdit) requestedActions.push("edit");
  if (/\b(story|chapter|character|timeline|lore|canon)\b/.test(lower)) requestedActions.push("manage story");

  let intent: OracleIntent = "GENERAL";
  if (wantsGallery && (wantsWriting || wantsContinue || wantsEdit)) intent = "WRITE";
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
    requestedActions.length ? `Actions: ${requestedActions.join(", ")}` : null,
  ].filter(Boolean);
  return {
    intent, label: labels[intent],
    summary: details.join(" · ") || (text ? "Open instruction — saved to your private Oracle archive." : "Start typing to see Oracle's interpretation."),
    galleryCode, tone, sceneLength, characters, places, requestedActions,
    wantsGallery, wantsWriting, wantsContinue, wantsEdit,
    confidence: galleryCode || requestedActions.length ? "high" : "low",
  };
}
