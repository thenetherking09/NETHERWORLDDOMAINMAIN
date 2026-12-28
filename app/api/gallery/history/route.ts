import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const memberId = claims?.claims?.sub;
  if (!memberId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const payload = await request.json().catch(() => null) as { repositoryPath?: unknown; mediaKind?: unknown } | null;
  const path = typeof payload?.repositoryPath === "string" ? payload.repositoryPath : "";
  const kind = payload?.mediaKind;
  const imageValid = /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/(?:[1-9]|[1-9][0-9]{1,3}|1[0-3][0-9]{2}|1400)\.jpg$/.test(path);
  const videoValid = OTM_VIDEO_PATHS.includes(path as (typeof OTM_VIDEO_PATHS)[number]);
  if ((!imageValid && !videoValid) || !["IMAGE", "VIDEO"].includes(String(kind))) {
    return NextResponse.json({ error: "Invalid repository media reference." }, { status: 400 });
  }
  const { error } = await supabase.from("gallery_view_history").insert({
    member_id: memberId, repository_path: path, collection_code: "OTM", media_kind: kind,
  });
  if (error) return NextResponse.json({ error: "View history could not be saved." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
