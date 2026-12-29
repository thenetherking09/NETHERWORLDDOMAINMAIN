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
  let collectionCode = "OTM";
  const assetMatch = /^asset:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(path);
  if (assetMatch && ["IMAGE", "VIDEO"].includes(String(kind))) {
    const [{ data: exhibit }, { data: asset }] = await Promise.all([
      supabase.from("gallery_items").select("corridor_id").eq("media_asset_id", assetMatch[1]).eq("visibility_state", "PUBLIC").limit(1).maybeSingle(),
      supabase.from("media_assets").select("id,media_type,visibility_state,processing_state").eq("id", assetMatch[1]).maybeSingle(),
    ]);
    if (!exhibit || !asset || asset.media_type !== kind || asset.visibility_state !== "PUBLIC" || asset.processing_state !== "READY") {
      return NextResponse.json({ error: "Invalid Gallery media reference." }, { status: 400 });
    }
    collectionCode = exhibit.corridor_id;
  } else if ((!imageValid && !videoValid) || !["IMAGE", "VIDEO"].includes(String(kind))) {
    return NextResponse.json({ error: "Invalid repository media reference." }, { status: 400 });
  }
  const { error } = await supabase.from("gallery_view_history").insert({
    member_id: memberId, repository_path: path, collection_code: collectionCode, media_kind: kind,
  });
  if (error) return NextResponse.json({ error: "View history could not be saved." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
