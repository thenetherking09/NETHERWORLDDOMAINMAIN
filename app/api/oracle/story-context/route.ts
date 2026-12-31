import { NextResponse } from "next/server";
import { requireActiveMember } from "@/lib/workspace/member";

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

  const { data: stories } = await member.supabase.from("oracle_stories")
    .select("id,title,synopsis,genre,status,updated_at")
    .eq("owner_id", member.memberId)
    .order("updated_at", { ascending: false })
    .limit(20);

  if (!stories?.length) return NextResponse.json({ stories: [] }, { headers: { "Cache-Control": "private, no-store" } });

  const storyIds = stories.map((s) => s.id);
  const [elementsResult, loreResult, timelineResult, relationshipsResult, chaptersResult] = await Promise.all([
    member.supabase.from("oracle_story_elements")
      .select("story_id,element_type,name,description")
      .eq("owner_id", member.memberId).in("story_id", storyIds)
      .order("created_at", { ascending: true }).limit(300),
    member.supabase.from("oracle_story_lore")
      .select("story_id,title,content,canon_state")
      .eq("owner_id", member.memberId).in("story_id", storyIds)
      .order("created_at", { ascending: true }).limit(200),
    member.supabase.from("oracle_story_timeline_events")
      .select("story_id,title,description,occurred_at")
      .eq("owner_id", member.memberId).in("story_id", storyIds)
      .order("sort_order", { ascending: true }).limit(200),
    member.supabase.from("oracle_story_relationships")
      .select("story_id,source_element_id,target_element_id,relationship_type,description")
      .eq("owner_id", member.memberId).in("story_id", storyIds)
      .order("created_at", { ascending: true }).limit(200),
    member.supabase.from("oracle_story_chapters")
      .select("story_id,title,body,chapter_order")
      .eq("owner_id", member.memberId).in("story_id", storyIds)
      .order("chapter_order", { ascending: true }).limit(200),
  ]);

  const elements = elementsResult.data ?? [];
  const lore = loreResult.data ?? [];
  const timeline = timelineResult.data ?? [];
  const relationships = relationshipsResult.data ?? [];
  const chapters = chaptersResult.data ?? [];

  const result = stories.map((story) => {
    const storyElements = elements.filter((e) => e.story_id === story.id);
    const characters = storyElements.filter((e) => e.element_type === "CHARACTER").map((e) => ({ name: e.name, description: e.description }));
    const places = storyElements.filter((e) => e.element_type === "PLACE").map((e) => ({ name: e.name, description: e.description }));

    const elementById = new Map(storyElements.map((e) => [e.name, e.name]));
    const storyRelationships = relationships
      .filter((r) => r.story_id === story.id)
      .map((r) => ({
        source: elementById.get(r.source_element_id) ?? r.source_element_id,
        target: elementById.get(r.target_element_id) ?? r.target_element_id,
        type: r.relationship_type,
        description: r.description,
      }));

    const storyLore = lore
      .filter((l) => l.story_id === story.id)
      .map((l) => ({ title: l.title, content: l.content.slice(0, 200), canonState: l.canon_state }));

    const storyTimeline = timeline
      .filter((t) => t.story_id === story.id)
      .slice(-5)
      .map((t) => ({ title: t.title, description: t.description.slice(0, 120), occurredAt: t.occurred_at }));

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
      lastChapterExcerpt: lastChapter?.body ? lastChapter.body.slice(-200).trim() : null,
      chapterCount: storyChapters.length,
    };
  });

  return NextResponse.json({ stories: result }, { headers: { "Cache-Control": "private, no-store" } });
}
