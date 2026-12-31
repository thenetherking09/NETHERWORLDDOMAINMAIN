import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loadStoryFull } from "@/lib/oracle/file-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const ownerId = claims?.claims?.sub;
  if (!ownerId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  
  const storyId = request.nextUrl.searchParams.get("storyId") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(storyId)) {
    return NextResponse.json({ error: "Choose a valid story." }, { status: 400 });
  }

  const story = await loadStoryFull(ownerId, storyId);
  if (!story) return NextResponse.json({ error: "Story not found." }, { status: 404 });

  const elementNames = new Map(story.elements.map(e => [e.id, e.name]));

  const sections = [
    "# " + story.meta.title,
    "",
    story.meta.genre ? "**Genre:** " + story.meta.genre : "",
    "**Status:** " + story.meta.status,
    "",
    story.meta.synopsis,
    "",
    "## Characters and places",
    "",
    ...story.elements.flatMap((element) => [
      "### " + element.name + " (" + element.element_type.toLowerCase() + ")",
      "",
      element.description,
      "",
    ]),
    "## Relationships",
    "",
    ...story.relationships.flatMap((relationship) => [
      "- " + (elementNames.get(relationship.source_element_id) ?? "Unknown") + " — " + relationship.relationship_type + " → " + (elementNames.get(relationship.target_element_id) ?? "Unknown"),
      relationship.description ? "  " + relationship.description : "",
    ]),
    "",
    "## Canon and lore",
    "",
    ...story.lore.flatMap((entry) => [
      "### " + entry.title + " [" + entry.canon_state + "]",
      "",
      entry.content,
      entry.source_note ? "**Source:** " + entry.source_note : "",
      "",
    ]),
    "## Timeline",
    "",
    ...story.timeline.flatMap((event) => [
      "### " + (event.occurred_at ? new Date(event.occurred_at).toISOString() + " · " : "") + event.title + " [" + event.canon_state + "]",
      "",
      event.description,
      "",
    ]),
    "## Chapters",
    "",
    ...[...story.chapters].sort((a, b) => a.chapter_order - b.chapter_order).flatMap((chapter) => ["### " + chapter.title, "", chapter.body, ""]),
  ];

  const body = sections.join("\n");
  const filename = story.meta.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "oracle-story";
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}.md"`,
      "Cache-Control": "private, no-store",
    },
  });
}
