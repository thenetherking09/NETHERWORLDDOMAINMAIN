import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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
  const [{ data: story }, { data: chapters }, { data: elements }, { data: lore }, { data: timeline }, { data: relationships }] = await Promise.all([
    supabase.from("oracle_stories").select("title,synopsis,genre,status,created_at,updated_at").eq("id", storyId).eq("owner_id", ownerId).maybeSingle(),
    supabase.from("oracle_story_chapters").select("id,title,body,chapter_order").eq("story_id", storyId).eq("owner_id", ownerId).order("chapter_order", { ascending: true }),
    supabase.from("oracle_story_elements").select("id,element_type,name,description,notes").eq("story_id", storyId).eq("owner_id", ownerId).order("element_type").order("name"),
    supabase.from("oracle_story_lore").select("title,content,canon_state,source_note").eq("story_id", storyId).eq("owner_id", ownerId).order("updated_at", { ascending: true }),
    supabase.from("oracle_story_timeline_events").select("title,description,occurred_at,canon_state").eq("story_id", storyId).eq("owner_id", ownerId).order("occurred_at", { ascending: true }),
    supabase.from("oracle_story_relationships").select("source_element_id,target_element_id,relationship_type,description").eq("story_id", storyId).eq("owner_id", ownerId).order("created_at", { ascending: true }),
  ]);
  if (!story) return NextResponse.json({ error: "Story not found." }, { status: 404 });
  const elementNames = new Map((elements ?? []).map((element) => [element.id, element.name]));
  const sections = [
    "# " + story.title,
    "",
    story.genre ? "**Genre:** " + story.genre : "",
    "**Status:** " + story.status,
    "",
    story.synopsis,
    "",
    "## Characters and places",
    "",
    ...(elements ?? []).flatMap((element) => [
      "### " + element.name + " (" + element.element_type.toLowerCase() + ")",
      "",
      element.description,
      element.notes ? "\n**Notes:** " + element.notes : "",
      "",
    ]),
    "## Relationships",
    "",
    ...(relationships ?? []).flatMap((relationship) => [
      "- " + (elementNames.get(relationship.source_element_id) ?? "Unknown") + " — " + relationship.relationship_type + " → " + (elementNames.get(relationship.target_element_id) ?? "Unknown"),
      relationship.description ? "  " + relationship.description : "",
    ]),
    "",
    "## Canon and lore",
    "",
    ...(lore ?? []).flatMap((entry) => [
      "### " + entry.title + " [" + entry.canon_state + "]",
      "",
      entry.content,
      entry.source_note ? "**Source:** " + entry.source_note : "",
      "",
    ]),
    "## Timeline",
    "",
    ...(timeline ?? []).flatMap((event) => [
      "### " + (event.occurred_at ? new Date(event.occurred_at).toISOString() + " · " : "") + event.title + " [" + event.canon_state + "]",
      "",
      event.description,
      "",
    ]),
    "## Chapters",
    "",
    ...(chapters ?? []).flatMap((chapter) => ["### " + chapter.title, "", chapter.body, ""]),
  ];
  const body = sections.join("\n");
  const filename = story.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "oracle-story";
  return new NextResponse(body, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}.md"`, "Cache-Control": "private, no-store" } });
}
