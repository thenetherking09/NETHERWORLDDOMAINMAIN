import { NextResponse } from "next/server";
import { requireActiveMember } from "@/lib/workspace/member";
import { listStories, loadStoryFull } from "@/lib/oracle/file-storage";

export const dynamic = "force-dynamic";

/**
 * Returns lightweight story context for the Oracle composer client.
 * Used to maintain continuity when composing drafts — characters, places,
 * lore summaries, timeline events, and last chapter excerpts.
 */
export async function GET() {
  let member;
  try {
    member = await requireActiveMember();
  } catch {
    return NextResponse.json({ error: "Sign in to load story context." }, { status: 401 });
  }

  const storyMetas = await listStories(member.memberId);
  if (!storyMetas.length) {
    return NextResponse.json({ stories: [] }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const result = [];
  for (const meta of storyMetas.slice(0, 20)) {
    const story = await loadStoryFull(member.memberId, meta.id);
    if (!story) continue;

    const characters = story.elements
      .filter(e => e.element_type === "CHARACTER")
      .map(e => ({ name: e.name, description: e.description }));

    const places = story.elements
      .filter(e => e.element_type === "PLACE")
      .map(e => ({ name: e.name, description: e.description }));

    const elementMap = new Map(story.elements.map(e => [e.id, e.name]));
    const relationships = story.relationships
      .map(r => ({
        source: elementMap.get(r.source_element_id) ?? r.source_element_id,
        target: elementMap.get(r.target_element_id) ?? r.target_element_id,
        type: r.relationship_type,
        description: r.description,
      }));

    const lore = story.lore
      .map(l => ({ title: l.title, content: l.content.slice(0, 200), canonState: l.canon_state }));

    const sortedTimeline = [...story.timeline]
      .sort((a, b) => {
        if (!a.occurred_at && !b.occurred_at) return 0;
        if (!a.occurred_at) return 1;
        if (!b.occurred_at) return -1;
        return b.occurred_at.localeCompare(a.occurred_at);
      })
      .slice(0, 5)
      .map(t => ({ title: t.title, description: t.description.slice(0, 120), occurredAt: t.occurred_at }));

    const sortedChapters = [...story.chapters].sort((a, b) => a.chapter_order - b.chapter_order);
    const lastChapter = sortedChapters.length ? sortedChapters[sortedChapters.length - 1] : null;

    result.push({
      storyId: meta.id,
      title: meta.title,
      synopsis: meta.synopsis,
      genre: meta.genre,
      status: meta.status,
      characters,
      places,
      relationships,
      lore,
      recentTimelineEvents: sortedTimeline,
      lastChapterTitle: lastChapter?.title ?? null,
      lastChapterExcerpt: lastChapter?.body ? lastChapter.body.slice(-200).trim() : null,
      chapterCount: story.chapters.length,
    });
  }

  return NextResponse.json({ stories: result }, { headers: { "Cache-Control": "private, no-store" } });
}
