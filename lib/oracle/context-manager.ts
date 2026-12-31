import { listStories, loadStoryFull } from "@/lib/oracle/file-storage";
import type { StoryContext } from "@/lib/oracle/context-utils";

export type { StoryContext } from "@/lib/oracle/context-utils";
export { findRelevantStories, buildContextSummary, extractMentionedNames, extractMentionedPlaces } from "@/lib/oracle/context-utils";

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
