// Oracle context manager: retrieves relevant story context from the database
// to inform the response engine. Pulls characters, places, lore, timeline,
// relationships, and recent chapters for continuity.

import type { SupabaseClient } from "@supabase/supabase-js";

export interface StoryContext {
  storyId: string;
  title: string;
  synopsis: string;
  genre: string;
  status: string;
  characters: Array<{ id: string; name: string; description: string }>;
  places: Array<{ id: string; name: string; description: string }>;
  relationships: Array<{ source: string; target: string; type: string; description: string }>;
  lore: Array<{ title: string; content: string; canonState: string }>;
  recentTimelineEvents: Array<{ title: string; description: string; occurredAt: string | null }>;
  lastChapterTitle: string | null;
  lastChapterExcerpt: string | null;
  chapterCount: number;
}

export interface OracleContext {
  stories: StoryContext[];
  recentEntries: Array<{
    id: string;
    title: string;
    reflection: string;
    tags: string[];
    moodCode: string | null;
    createdAt: string;
  }>;
}

const CHARACTER_NAME_PATTERNS = [
  /\b(?:character|called|named|protagonist|antagonist)\s+([A-Z][\p{L}'-]{1,30})/gu,
  /\b([A-Z][\p{L}'-]{2,25})\s+(?:said|whispered|shouted|walked|ran|stood|sat)\b/gu,
];

const PLACE_NAME_PATTERNS = [
  /\b(?:in|at|inside|near|within|through)\s+(?:the\s+)?([A-Z][\p{L}'-]{2,35}(?:\s+[A-Z][\p{L}'-]{2,35})?)/gu,
];

/**
 * Extract potential character names from free text.
 */
export function extractMentionedNames(text: string): string[] {
  const names = new Set<string>();
  for (const pattern of CHARACTER_NAME_PATTERNS) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      if (match[1]) names.add(match[1]);
    }
  }
  return [...names].slice(0, 12);
}

/**
 * Extract potential place names from free text.
 */
export function extractMentionedPlaces(text: string): string[] {
  const places = new Set<string>();
  for (const pattern of PLACE_NAME_PATTERNS) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      if (match[1]) places.add(match[1]);
    }
  }
  return [...places].slice(0, 12);
}

/**
 * Find stories relevant to the current instruction by matching
 * mentioned character names, place names, and tone keywords against
 * the member's story elements, genres, and synopses.
 */
export function findRelevantStories(
  stories: StoryContext[],
  mentionedNames: string[],
  mentionedPlaces: string[],
  maxResults: number = 3,
): StoryContext[] {
  if (!stories.length) return [];
  const nameSet = new Set(mentionedNames.map((n) => n.toLowerCase()));
  const placeSet = new Set(mentionedPlaces.map((p) => p.toLowerCase()));

  const scored = stories.map((story) => {
    let score = 0;
    for (const character of story.characters) {
      if (nameSet.has(character.name.toLowerCase())) score += 10;
      else if (character.description.toLowerCase().split(/\s+/).some((word) => nameSet.has(word))) score += 3;
    }
    for (const place of story.places) {
      if (placeSet.has(place.name.toLowerCase())) score += 8;
    }
    if (story.synopsis && [...nameSet].some((name) => story.synopsis.toLowerCase().includes(name))) score += 4;
    return { story, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.filter((item) => item.score > 0).slice(0, maxResults).map((item) => item.story);
}

/**
 * Build a compact context summary string for the response engine.
 * This is what the deterministic writing engine uses to maintain continuity.
 */
export function buildContextSummary(contexts: StoryContext[]): string {
  if (!contexts.length) return "";
  const parts: string[] = [];
  for (const ctx of contexts) {
    const lines: string[] = [];
    lines.push(`"${ctx.title}" (${ctx.genre || "untitled genre"}, ${ctx.status.replace("_", " ").toLowerCase()})`);
    if (ctx.synopsis) lines.push(`Synopsis: ${ctx.synopsis.slice(0, 200)}`);
    if (ctx.characters.length) {
      lines.push(`Characters: ${ctx.characters.map((c) => `${c.name}${c.description ? " — " + c.description.slice(0, 80) : ""}`).join("; ")}`);
    }
    if (ctx.places.length) {
      lines.push(`Places: ${ctx.places.map((p) => `${p.name}${p.description ? " — " + p.description.slice(0, 60) : ""}`).join("; ")}`);
    }
    if (ctx.relationships.length) {
      lines.push(`Relationships: ${ctx.relationships.slice(0, 6).map((r) => `${r.source} → ${r.target} (${r.type})`).join("; ")}`);
    }
    const confirmedLore = ctx.lore.filter((l) => l.canonState === "CONFIRMED");
    if (confirmedLore.length) {
      lines.push(`Established lore: ${confirmedLore.slice(0, 4).map((l) => l.title).join(", ")}`);
    }
    if (ctx.recentTimelineEvents.length) {
      lines.push(`Recent events: ${ctx.recentTimelineEvents.slice(0, 3).map((e) => e.title).join("; ")}`);
    }
    if (ctx.lastChapterTitle) {
      lines.push(`Last chapter: "${ctx.lastChapterTitle}"`);
      if (ctx.lastChapterExcerpt) lines.push(`Excerpt: …${ctx.lastChapterExcerpt}`);
    }
    parts.push(lines.join("\n"));
  }
  return parts.join("\n\n---\n\n");
}

/**
 * Load full story context for a member from Supabase.
 * Returns story contexts with characters, places, lore, timeline, relationships,
 * and the most recent chapter excerpt for each story.
 */
export async function loadStoryContext(
  supabase: SupabaseClient,
  memberId: string,
  storyIds?: string[],
): Promise<StoryContext[]> {
  // Fetch stories
  let storyQuery = supabase.from("oracle_stories")
    .select("id,title,synopsis,genre,status,updated_at")
    .eq("owner_id", memberId)
    .order("updated_at", { ascending: false });
  if (storyIds?.length) storyQuery = storyQuery.in("id", storyIds);
  const { data: stories } = await storyQuery.limit(20);
  if (!stories?.length) return [];

  const ids = stories.map((s) => s.id);

  // Fetch all related data in parallel
  const [elementsResult, loreResult, timelineResult, relationshipsResult, chaptersResult] = await Promise.all([
    supabase.from("oracle_story_elements")
      .select("id,story_id,element_type,name,description")
      .eq("owner_id", memberId).in("story_id", ids)
      .order("created_at", { ascending: true }).limit(200),
    supabase.from("oracle_story_lore")
      .select("story_id,title,content,canon_state")
      .eq("owner_id", memberId).in("story_id", ids)
      .order("created_at", { ascending: true }).limit(200),
    supabase.from("oracle_story_timeline_events")
      .select("story_id,title,description,occurred_at")
      .eq("owner_id", memberId).in("story_id", ids)
      .order("sort_order", { ascending: true }).limit(200),
    supabase.from("oracle_story_relationships")
      .select("story_id,source_element_id,target_element_id,relationship_type,description")
      .eq("owner_id", memberId).in("story_id", ids)
      .order("created_at", { ascending: true }).limit(200),
    supabase.from("oracle_story_chapters")
      .select("id,story_id,title,body,chapter_order")
      .eq("owner_id", memberId).in("story_id", ids)
      .order("chapter_order", { ascending: true }).limit(200),
  ]);

  const elements = elementsResult.data ?? [];
  const lore = loreResult.data ?? [];
  const timeline = timelineResult.data ?? [];
  const relationships = relationshipsResult.data ?? [];
  const chapters = chaptersResult.data ?? [];

  return stories.map((story) => {
    const storyElements = elements.filter((e) => e.story_id === story.id);
    const characters = storyElements.filter((e) => e.element_type === "CHARACTER").map((e) => ({ id: e.id, name: e.name, description: e.description }));
    const places = storyElements.filter((e) => e.element_type === "PLACE").map((e) => ({ id: e.id, name: e.name, description: e.description }));

    const elementById = new Map(storyElements.map((e) => [e.id, e.name]));
    const storyRelationships = relationships
      .filter((r) => r.story_id === story.id)
      .map((r) => ({
        source: elementById.get(r.source_element_id) ?? "Unknown",
        target: elementById.get(r.target_element_id) ?? "Unknown",
        type: r.relationship_type,
        description: r.description,
      }));

    const storyLore = lore.filter((l) => l.story_id === story.id).map((l) => ({
      title: l.title, content: l.content, canonState: l.canon_state,
    }));

    const storyTimeline = timeline.filter((t) => t.story_id === story.id)
      .slice(-8)
      .map((t) => ({ title: t.title, description: t.description, occurredAt: t.occurred_at }));

    const storyChapters = chapters.filter((c) => c.story_id === story.id).sort((a, b) => a.chapter_order - b.chapter_order);
    const lastChapter = storyChapters.length ? storyChapters[storyChapters.length - 1] : null;

    return {
      storyId: story.id,
      title: story.title,
      synopsis: story.synopsis,
      genre: story.genre,
      status: story.status,
      characters,
      places,
      relationships: storyRelationships,
      lore: storyLore,
      recentTimelineEvents: storyTimeline,
      lastChapterTitle: lastChapter?.title ?? null,
      lastChapterExcerpt: lastChapter?.body ? lastChapter.body.slice(-300).trim() : null,
      chapterCount: storyChapters.length,
    };
  });
}

/**
 * Load recent Oracle entries for context continuity.
 */
export async function loadRecentEntries(
  supabase: SupabaseClient,
  memberId: string,
  limit: number = 10,
): Promise<OracleContext["recentEntries"]> {
  const { data: entries } = await supabase.from("oracle_entries")
    .select("id,title,content,tags,mood_code,created_at")
    .eq("owner_id", memberId)
    .order("created_at", { ascending: false })
    .limit(limit);

  return (entries ?? []).map((entry) => ({
    id: entry.id,
    title: entry.title,
    reflection: typeof entry.content === "object" && entry.content?.reflection
      ? String(entry.content.reflection).slice(0, 400)
      : "",
    tags: Array.isArray(entry.tags) ? entry.tags.map(String) : [],
    moodCode: entry.mood_code ?? null,
    createdAt: entry.created_at,
  }));
}
