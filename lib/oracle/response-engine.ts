import type { OracleInstruction } from "@/lib/oracle/intelligence";
import type { OracleResolvedSettings, WritingStyle, CreativityLevel, DetailLevel, ToneProfile } from "@/lib/oracle/settings";
import type { StoryContext } from "@/lib/oracle/context-manager";

type Reference = { title: string; type?: "IMAGE" | "VIDEO" };

function cleanPrompt(value: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, 8000);
}

// ──────────────────────────────────────────────
// Tone-specific opening lines — keyed by ToneProfile
// ──────────────────────────────────────────────
const toneOpenings: Record<ToneProfile, string[]> = {
  dark_fantasy: [
    "The last light withdrew from the old kingdom, where forgotten magic still moved beneath the ruins.",
    "Shadows gathered at the threshold of the broken citadel, where no banner had flown for a generation.",
    "The ancient compact had held for centuries. Tonight, for the first time, it trembled.",
  ],
  dark: [
    "The last light withdrew from the world, leaving every familiar shape altered.",
    "What remained after the silence was not peace but the shape of something that had once been whole.",
    "The room held its breath the way a held blade holds its edge — waiting.",
  ],
  fantasy: [
    "Beyond the edge of the mapped world, old magic stirred beneath the stone.",
    "The road diverged where the cartographers' ink ran out, and the first true choice began.",
    "The old paths remembered what the living had chosen to forget.",
  ],
  mysterious: [
    "No one could explain the sign, but everyone knew it had been left deliberately.",
    "The letter arrived without a postmark, which was the least unusual thing about it.",
    "Three facts were certain. The rest was negotiation.",
  ],
  horror: [
    "The silence arrived first; then came the sound that should not have existed.",
    "The house did not creak. Houses that old had learned stillness the way predators do.",
    "What woke her was not the noise. It was the precise moment the noise stopped.",
  ],
  romantic: [
    "For one suspended moment, the noise of the world softened around them.",
    "The meeting was accidental. The recognition was not.",
    "Neither had planned to stay. Both had reasons, carefully rehearsed, for leaving.",
  ],
  comedic: [
    "It was, by every reasonable measure, the worst possible moment for a plan.",
    "The catastrophe began, as catastrophes often do, with someone saying 'this should be simple.'",
    "Against all probability — and there was a great deal of probability to contend with — it worked.",
  ],
  epic: [
    "The age of quiet choices ended, and the first page of a greater history opened.",
    "Kingdoms had risen and fallen on less. What began here would be measured in generations.",
    "The old prophecies had been convenient until the moment they demanded to be fulfilled.",
  ],
  realistic: [
    "The room held the ordinary details of an ordinary day, which made the change harder to ignore.",
    "Nothing about the morning suggested it would become the kind of day worth remembering.",
    "The decision was practical. It was also the kind of practical that changes everything downstream.",
  ],
  cinematic: [
    "The scene opened on a world holding its breath.",
    "Wide shot. The kind of stillness that comes before the first domino falls.",
    "The light fell exactly where a director would have placed it.",
  ],
};

// ──────────────────────────────────────────────
// Writing style modifiers — how prose is shaped
// ──────────────────────────────────────────────
const styleTemplates: Record<WritingStyle, { paragraphLength: "short" | "medium" | "long"; dialogueRatio: number; descriptionWeight: number }> = {
  cinematic:    { paragraphLength: "medium", dialogueRatio: 0.2, descriptionWeight: 0.7 },
  literary:     { paragraphLength: "long",   dialogueRatio: 0.15, descriptionWeight: 0.8 },
  minimalist:   { paragraphLength: "short",  dialogueRatio: 0.1, descriptionWeight: 0.3 },
  poetic:       { paragraphLength: "medium", dialogueRatio: 0.05, descriptionWeight: 0.9 },
  journalistic: { paragraphLength: "short",  dialogueRatio: 0.3, descriptionWeight: 0.4 },
  screenplay:   { paragraphLength: "short",  dialogueRatio: 0.6, descriptionWeight: 0.3 },
};

// ──────────────────────────────────────────────
// Detail level affects sensory density
// ──────────────────────────────────────────────
const detailSensory: Record<DetailLevel, string[]> = {
  sparse: [
    "The air was cold.",
    "Light fell across the surface.",
    "A single detail broke the stillness.",
  ],
  moderate: [
    "The air carried the faint scent of stone and old rain.",
    "Light fell across the surface, catching an edge that had not been visible before.",
    "A small sound — deliberate, placed — broke the stillness.",
  ],
  rich: [
    "The air carried the faint scent of stone and old rain, undercut by something metallic that belonged to no season.",
    "Light fell across the surface at an angle that made the dust visible, each particle a small suspended decision.",
    "The silence had texture — layered, patient, the kind that collects in rooms where important things have been said and then carefully not repeated.",
  ],
  dense: [
    "The air itself seemed to hold its composition carefully: the mineral weight of stone, the green aftertaste of recent rain on iron, and beneath it all, something older — a dryness that predated weather.",
    "Light entered the space not as illumination but as information, tracing the architecture of dust, the geography of neglect, the specific way abandonment rearranges a room that once held purpose.",
    "The silence was not empty but architectural: built from the absence of the particular sounds that usually filled this hour, and in its place, a listening quality, as if the room itself were taking notes.",
  ],
};

// ──────────────────────────────────────────────
// Creativity level controls invention distance
// ──────────────────────────────────────────────
const creativityConnectors: Record<CreativityLevel, string[]> = {
  restrained: [
    "The next step was already implied by what had come before.",
    "There was no need to invent what was already present.",
    "The path forward was the one that had been there all along.",
  ],
  balanced: [
    "A small detail broke the stillness. It was easy to overlook, yet it connected the present moment to something unresolved.",
    "The coincidence was minor — the kind that only becomes significant in retrospect.",
    "What changed was not the situation but the angle from which it was seen.",
  ],
  expressive: [
    "The world shifted in a way no one had predicted, revealing a corridor that had always existed but had never been noticed.",
    "An unexpected element entered — not breaking the rules so much as revealing that the rules had always been wider than assumed.",
    "The familiar scene rearranged itself around a detail that should not have mattered but changed everything.",
  ],
  maximal: [
    "Reality folded along a seam that should not have existed, and what emerged was neither expected nor unwelcome — it was inevitable in a way that rewrote the past.",
    "The boundaries of the situation dissolved, revealing that the entire framework had been a smaller version of something far more consequential.",
    "What appeared next belonged to a category of event that the participants did not yet have language for, and the naming would take years.",
  ],
};

// ──────────────────────────────────────────────
// Ending lines by tone
// ──────────────────────────────────────────────
const toneEndings: Record<ToneProfile, string> = {
  dark_fantasy: "The decision was no longer waiting. It had become the beginning of something the old songs had warned about.",
  dark: "Then, from somewhere just beyond sight, came an answer — and it knew their name.",
  fantasy: "The road ahead was longer than expected, but for the first time, it was not unknown.",
  mysterious: "The question had been answered. The problem was that the answer raised a worse one.",
  horror: "Then, from somewhere just beyond sight, came an answer — and it knew their name.",
  romantic: "Neither moved away. The next choice would belong to both of them.",
  comedic: "It was, in the end, the only outcome that made everyone equally unhappy. Which meant it was probably fair.",
  epic: "The decision was no longer waiting. It had become the beginning.",
  realistic: "Nothing was resolved. But the next step was clearer, and that was enough for now.",
  cinematic: "The scene held its final frame. What happened next was not shown — only implied.",
};

// ──────────────────────────────────────────────
// Main draft generator
// ──────────────────────────────────────────────
export function generateOracleDraft(
  input: string,
  instruction: OracleInstruction,
  references: Reference[] = [],
  settings?: OracleResolvedSettings,
  storyContexts: StoryContext[] = [],
) {
  const premise = cleanPrompt(input);
  const tone = resolveTone(instruction.tone, settings?.toneProfile);
  const writingStyle = settings?.writingStyle ?? "cinematic";
  const creativity = settings?.creativityLevel ?? "balanced";
  const detail = settings?.detailLevel ?? "moderate";
  const maxLength = settings?.maxSceneParagraphs ?? 12;
  const styleTemplate = styleTemplates[writingStyle];

  // Reference line
  const referenceLine = references.length
    ? buildReferenceLine(references)
    : null;

  // Character and place context from instruction or story
  const subject = instruction.characters.length
    ? instruction.characters.join(" and ")
    : storyContexts[0]?.characters.length
      ? storyContexts[0].characters.slice(0, 2).map((c) => c.name).join(" and ")
      : "the central figure";

  const place = instruction.places[0]
    ?? storyContexts[0]?.places[0]?.name
    ?? "the place where the decision had to be made";

  // Context lines from story continuity
  const contextLines = buildContextLines(storyContexts, settings?.continuityEnforcement ?? "moderate");

  // Deterministic seed from the prompt to vary openings
  const seed = simpleHash(premise + tone + writingStyle);

  // Build paragraphs
  const openingOptions = toneOpenings[tone] ?? toneOpenings.cinematic;
  const opening = openingOptions[seed % openingOptions.length];

  const sensoryOptions = detailSensory[detail];
  const sensory = sensoryOptions[seed % sensoryOptions.length];

  const creativityConnector = creativityConnectors[creativity][seed % creativityConnectors[creativity].length];

  const ending = toneEndings[tone] ?? toneEndings.cinematic;

  // Build the scene
  const paragraphs: string[] = [opening];

  // Subject paragraph — adapted by writing style
  paragraphs.push(buildSubjectParagraph(subject, place, styleTemplate, creativity));

  if (referenceLine) paragraphs.push(referenceLine);

  if (contextLines) paragraphs.push(contextLines);

  paragraphs.push(sensory);

  // Apply length constraints
  const targetParagraphs = instruction.sceneLength === "short" || settings?.sceneLength === "short"
    ? Math.min(4, maxLength)
    : instruction.sceneLength === "long" || settings?.sceneLength === "long"
      ? Math.min(maxLength, 8)
      : Math.min(6, maxLength);

  // Fill to target if needed
  while (paragraphs.length < targetParagraphs) {
    paragraphs.push(creativityConnector);
  }

  // Trim to max
  const finalParagraphs = paragraphs.slice(0, targetParagraphs);
  // Always end with the tone ending
  finalParagraphs[finalParagraphs.length - 1] = ending;

  const body = finalParagraphs.join("\n\n");
  const promptSentence = premise.length > 420 ? premise.slice(0, 417) + "..." : premise;

  const footer = settings?.enableDraftFooter !== false
    ? [
        "",
        "—",
        "ORACLE DRAFT · RULE-BASED COMPOSITION",
        `Brief: ${promptSentence}`,
        `Style: ${writingStyle} · Tone: ${tone} · Creativity: ${creativity} · Detail: ${detail}`,
        storyContexts.length ? `Continuity: ${storyContexts.length} story context(s) applied` : null,
        "This draft was assembled by Netherworld Oracle's deterministic writing engine, not generated by a language model. It uses reference titles, instruction metadata, story context, and product-specific settings. Expand or revise it in your own words.",
      ].filter(Boolean).join("\n")
    : "";

  return body + (footer ? "\n" + footer : "");
}

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

function resolveTone(instructionTone: string | null, settingTone?: ToneProfile): ToneProfile {
  if (instructionTone) {
    const mapped = instructionTone.replace(/\s+/g, "_").toLowerCase() as ToneProfile;
    if (mapped in toneOpenings) return mapped;
  }
  return settingTone ?? "dark_fantasy";
}

function simpleHash(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function buildReferenceLine(references: Reference[]): string {
  const images = references.filter((r) => r.type !== "VIDEO");
  const videos = references.filter((r) => r.type === "VIDEO");
  const parts: string[] = [];
  if (images.length) parts.push(`The scene draws visual cues from ${images.map((i) => i.title).slice(0, 4).join(", ")}.`);
  if (videos.length) parts.push(`Movement and atmosphere reference ${videos.map((v) => v.title).slice(0, 3).join(", ")}.`);
  return parts.join(" ");
}

function buildSubjectParagraph(subject: string, place: string, style: typeof styleTemplates[WritingStyle], creativity: CreativityLevel): string {
  const base = `${subject} stood in ${place}, carrying the weight of the choice described in the brief.`;
  if (style.paragraphLength === "short") return base;
  if (creativity === "restrained" || creativity === "balanced") {
    return base + " Every detail pointed back to one question: what would change if the next step was taken?";
  }
  return base + " The air around them held the particular quality that precedes a shift — not dramatic, not announced, but unmistakable to anyone who had learned to read such signs.";
}

function buildContextLines(contexts: StoryContext[], enforcement: string): string {
  if (!contexts.length || enforcement === "off") return "";
  const ctx = contexts[0];
  const lines: string[] = [];

  if (ctx.characters.length) {
    const charNames = ctx.characters.slice(0, 3).map((c) => c.name).join(", ");
    lines.push(`The world already held ${charNames} — their histories and obligations did not disappear because the moment demanded it.`);
  }

  if (enforcement === "strict" && ctx.lore.length) {
    const confirmed = ctx.lore.filter((l) => l.canonState === "CONFIRMED");
    if (confirmed.length) {
      lines.push(`The established order — ${confirmed.slice(0, 3).map((l) => l.title).join(", ")} — remained in effect.`);
    }
  }

  if (ctx.relationships.length) {
    const rel = ctx.relationships[0];
    lines.push(`The bond between ${rel.source} and ${rel.target} (${rel.type}) complicated every apparent simplicity.`);
  }

  return lines.join(" ");
}
