// Pure utility functions for story context - safe for client components
// These don't use Node.js fs and can be imported by client components

export interface StoryContext {
  storyId: string;
  title: string;
  synopsis: string;
  genre: string;
  status: string;
  chapterCount: number;
  characters: Array<{ id: string; name: string; description: string }>;
  places: Array<{ id: string; name: string; description: string }>;
  lore: Array<{ id: string; title: string; content: string; canonState: string }>;
  timeline: Array<{ id: string; title: string; description: string; occurred_at: string | null }>;
  recentTimelineEvents: Array<{ id: string; title: string; occurred_at: string | null }>;
  relationships: Array<{ id: string; source: string; target: string; type: string }>;
}

/**
 * Find stories relevant to the given names and places.
 */
export function findRelevantStories(
  contexts: StoryContext[],
  names: string[],
  places: string[],
): StoryContext[] {
  if (!names.length && !places.length) return contexts.slice(0, 3);
  const lowerNames = names.map(n => n.toLowerCase());
  const lowerPlaces = places.map(p => p.toLowerCase());

  return contexts.filter(ctx => {
    const charNames = ctx.characters.map(c => c.name.toLowerCase());
    const placeNames = ctx.places.map(p => p.name.toLowerCase());
    return (
      lowerNames.some(n => charNames.includes(n)) ||
      lowerPlaces.some(p => placeNames.includes(p))
    );
  }).slice(0, 5);
}

/**
 * Build a text summary of the relevant stories for display.
 */
export function buildContextSummary(contexts: StoryContext[]): string {
  if (!contexts.length) return "No story context loaded.";
  return contexts.map(ctx => {
    const parts = [`${ctx.title} (${ctx.genre || "untitled"})`];
    if (ctx.characters.length) parts.push(`${ctx.characters.length} characters`);
    if (ctx.lore.length) parts.push(`${ctx.lore.length} lore entries`);
    if (ctx.relationships.length) parts.push(`${ctx.relationships.length} relationships`);
    return parts.join(", ");
  }).join(" | ");
}

/**
 * Extract character names mentioned in text.
 */
export function extractMentionedNames(text: string): string[] {
  // Match capitalized words (likely names)
  const matches = text.match(/\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)*\b/g);
  return matches ? Array.from(new Set(matches)) : [];
}

/**
 * Extract place names mentioned in text.
 */
export function extractMentionedPlaces(text: string): string[] {
  // Match capitalized words after prepositions like "in", "at", "from"
  const placePattern = /\b(?:in|at|from|near|around)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)*)\b/g;
  const places: string[] = [];
  let match;
  while ((match = placePattern.exec(text)) !== null) {
    places.push(match[1]);
  }
  return Array.from(new Set(places));
}
