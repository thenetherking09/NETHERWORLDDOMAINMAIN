export type OracleIntent = "GALLERY_SEARCH" | "WRITE" | "CONTINUE" | "EDIT" | "ATTACH_MEDIA" | "STORY_MANAGEMENT" | "GENERAL";
export type OracleInstruction = {
  intent: OracleIntent; label: string; summary: string; galleryCode: string | null;
  tone: string | null; sceneLength: "short" | "medium" | "long" | null;
  characters: string[]; places: string[]; requestedActions: string[];
  confidence: "high" | "low";
};
const toneRules: Array<[RegExp, string]> = [
  [/\b(dark|grim|bleak)\b/i, "dark"], [/\b(fantasy|magical|enchanted)\b/i, "fantasy"],
  [/\b(romantic|romance|tender)\b/i, "romantic"], [/\b(horror|terrifying|eerie)\b/i, "horror"],
  [/\b(comedic|funny|humorous)\b/i, "comedic"], [/\b(noir|mysterious|mystery)\b/i, "mysterious"],
  [/\b(epic|grand|mythic)\b/i, "epic"], [/\b(realistic|grounded)\b/i, "realistic"],
];
export function parseOracleInstruction(input: string): OracleInstruction {
  const text = input.trim().slice(0, 8000);
  const lower = text.toLocaleLowerCase("en-US");
  const match = text.match(/\bOTM\s*[-:#]?\s*(\d{1,4})\b/i);
  const n = match?.[1] ? Number(match[1]) : null;
  const galleryCode = n && n >= 1 && n <= 1400 ? `OTM ${n}` : null;
  const actions: string[] = [];
  if (/\b(find|search|look\s*up|show|fetch)\b/.test(lower)) actions.push("search");
  if (/\b(attach|add|include|use)\b/.test(lower) && /\b(image|picture|photo|film|video|gallery|otm)\b/.test(lower)) actions.push("attach media");
  if (/\b(write|create|draft|compose|generate|make)\b/.test(lower)) actions.push("write");
  if (/\b(continue|carry on|next scene|keep going)\b/.test(lower)) actions.push("continue");
  if (/\b(edit|rewrite|revise|polish|change)\b/.test(lower)) actions.push("edit");
  if (/\b(story|chapter|character|timeline|lore|canon)\b/.test(lower)) actions.push("manage story");
  let intent: OracleIntent = "GENERAL";
  if (galleryCode || (actions.includes("search") && /\b(gallery|image|picture|photo|film|video|otm)\b/.test(lower))) intent = "GALLERY_SEARCH";
  else if (actions.includes("continue")) intent = "CONTINUE";
  else if (actions.includes("edit")) intent = "EDIT";
  else if (actions.includes("attach media")) intent = "ATTACH_MEDIA";
  else if (actions.includes("manage story")) intent = "STORY_MANAGEMENT";
  else if (actions.includes("write")) intent = "WRITE";
  const labels: Record<OracleIntent,string> = { GALLERY_SEARCH:"Gallery lookup", WRITE:"Create writing", CONTINUE:"Continue writing", EDIT:"Edit writing", ATTACH_MEDIA:"Attach Gallery media", STORY_MANAGEMENT:"Story workspace", GENERAL:"Open instruction" };
  const tone = toneRules.find(([rule]) => rule.test(text))?.[1] ?? null;
  const sceneLength = /\b(short|brief|quick)\b/i.test(text) ? "short" : /\b(long|detailed|extended|full chapter)\b/i.test(text) ? "long" : /\b(medium|moderate)\b/i.test(text) ? "medium" : null;
  const characters = [...text.matchAll(/\b(?:character|called|named)\s+([A-Z][\p{L}'-]{1,30})/gu)].map(x=>x[1]).slice(0,8);
  const places = [...text.matchAll(/\b(?:in|at|inside|near)\s+(?:the\s+)?([A-Z][\p{L}'-]{2,35}(?:\s+[A-Z][\p{L}'-]{2,35})?)/gu)].map(x=>x[1]).slice(0,8);
  const details = [galleryCode ? `Gallery: ${galleryCode}` : null, tone ? `Tone: ${tone}` : null, sceneLength ? `Length: ${sceneLength}` : null, characters.length ? `Possible characters: ${characters.join(", ")}` : null, places.length ? `Possible places: ${places.join(", ")}` : null, actions.length ? `Actions: ${actions.join(", ")}` : null].filter(Boolean);
  return { intent, label: labels[intent], summary: details.join(" · ") || (text ? "No supported command detected; this will be saved as a private writing note." : "Start typing to see Oracle's interpretation."), galleryCode, tone, sceneLength, characters, places, requestedActions: actions, confidence: galleryCode || actions.length ? "high" : "low" };
}
