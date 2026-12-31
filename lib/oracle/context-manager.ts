import { listStories, loadStoryFull } from "@/lib/oracle/file-storage";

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

export async function loadStoryContext(memberId: string): Promise<StoryContext[]> {
  const storyMetas = await listStories(memberId);
  const contexts: StoryContext[] = [];

  for (const meta of storyMetas) {
    const story = await loadStoryFull(memberId, meta.id);
    if (!story) continue;

    const characters = story.elements
      .filter(e => e.element_type === "CHARACTER")
      .map(e => ({ id: e.id, name: e.name, description: e.description }));

    const places = story.elements
      .filter(e => e.element_type === "PLACE")
      .map(e => ({ id: e.id, name: e.name, description: e.description }));

    const lore = story.lore.map(l => ({
      id: l.id,
      title: l.title,
      content: l.content,
      canonState: l.canon_state,
    }));

    const timeline = story.timeline.map(t => ({
      id: t.id,
      title: t.title,
      description: t.description,
      occurred_at: t.occurred_at,
    }));

    const recentTimelineEvents = [...story.timeline]
      .sort((a, b) => {
        if (!a.occurred_at && !b.occurred_at) return 0;
        if (!a.occurred_at) return 1;
        if (!b.occurred_at) return -1;
        return b.occurred_at.localeCompare(a.occurred_at);
      })
      .slice(0, 10)
      .map(t => ({ id: t.id, title: t.title, occurred_at: t.occurred_at }));

    // Build element name map for relationships
    const elementMap = new Map(story.elements.map(e => [e.id, e.name]));
    const relationships = story.relationships.map(r => ({
      id: r.id,
      source: elementMap.get(r.source_element_id) || "Unknown",
      target: elementMap.get(r.target_element_id) || "Unknown",
      type: r.relationship_type,
    }));

    contexts.push({
      storyId: meta.id,
      title: meta.title,
      synopsis: meta.synopsis,
      genre: meta.genre,
      status: meta.status,
      chapterCount: story.chapters.length,
      characters,
      places,
      lore,
      timeline,
      recentTimelineEvents,
      relationships,
    });
  }

  return contexts;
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
