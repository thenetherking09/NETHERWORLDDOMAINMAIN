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
  if (!/^[0-9a-f-]{36}$/i.test(storyId)) return NextResponse.json({ error: "Choose a valid story." }, { status: 400 });
  const [{ data: story }, { data: chapters }] = await Promise.all([
    supabase.from("oracle_stories").select("title,synopsis,genre,status,created_at,updated_at").eq("id", storyId).eq("owner_id", ownerId).maybeSingle(),
    supabase.from("oracle_story_chapters").select("title,body,chapter_order").eq("story_id", storyId).eq("owner_id", ownerId).order("chapter_order", { ascending: true }),
  ]);
  if (!story) return NextResponse.json({ error: "Story not found." }, { status: 404 });
  const body = [
    "# " + story.title,
    "",
    story.genre ? "**Genre:** " + story.genre : "",
    "**Status:** " + story.status,
    "",
    story.synopsis,
    "",
    ...(chapters ?? []).flatMap((chapter) => ["## " + chapter.title, "", chapter.body, ""]),
  ].join("\n");
  const filename = story.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "oracle-story";
  return new NextResponse(body, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}.md"`, "Cache-Control": "private, no-store" } });
}
