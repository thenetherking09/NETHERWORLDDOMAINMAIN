import { NextRequest, NextResponse } from "next/server";
import { requireActiveMember } from "@/lib/workspace/member";
import { GALLERY_COLLECTIONS } from "@/lib/gallery/collections";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function mediaUrl(path: string) {
  return "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/");
}

export async function GET(request: NextRequest) {
  let member;
  try { member = await requireActiveMember(); }
  catch { return NextResponse.json({ error: "Sign in to search your Gallery." }, { status: 401 }); }

  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  const folderId = request.nextUrl.searchParams.get("folder") ?? "ALL";
  if (folderId !== "ALL" && !GALLERY_COLLECTIONS.some((item) => item.id === folderId)) {
    return NextResponse.json({ error: "Choose a valid Gallery folder." }, { status: 400 });
  }
  const results: Array<{ id: string; title: string; type: "IMAGE" | "VIDEO"; folder: string; src: string; repositoryPath?: string; galleryItemId?: string }> = [];
  const normalized = query.toLocaleLowerCase("en-US");
  const includeOtm = folderId === "ALL" || folderId === "SECOND_GALLERY_OTM";
  if (includeOtm) {
    const imageMatch = normalized.match(/(?:otm\s*)?(\d{1,4})/);
    const requestedNumber = imageMatch ? Number(imageMatch[1]) : null;
    const matchingClip = requestedNumber ? OTM_VIDEO_PATHS.find((clipPath) => {
      const range = clipPath.split("/").pop()?.match(/^(\d+)-(\d+)/);
      return range ? requestedNumber >= Number(range[1]) && requestedNumber <= Number(range[2]) : false;
    }) : null;
    const clipRange = matchingClip?.split("/").pop()?.match(/^(\d+)-(\d+)/);
    const imageNumbers = requestedNumber
      ? Array.from({ length: clipRange ? Number(clipRange[2]) - Number(clipRange[1]) + 1 : 1 }, (_, index) => (clipRange ? Number(clipRange[1]) : requestedNumber) + index)
      : Array.from({ length: 1400 }, (_, index) => index + 1).filter((number) => !normalized || ("otm image " + String(number).padStart(4,"0")).includes(normalized));
    for (const number of imageNumbers.slice(0, 60)) {
      if (number < 1 || number > 1400) continue;
      const folder = number <= 1000 ? "Otm 1-1000" : "Otm 1001-2000";
      const path = `gallery/Images/${folder}/${number}.jpg`;
      results.push({ id: "repository-" + number, title: "OTM Image " + String(number).padStart(4,"0"), type: "IMAGE", folder: "OTM", src: mediaUrl(path), repositoryPath: path });
    }
    for (const [index, path] of OTM_VIDEO_PATHS.entries()) {
      const title = path.split("/").pop()?.replace(/\.mp4$/i,"").replace(/[_]+/g," ") ?? "OTM film";
      if (!normalized || title.toLocaleLowerCase("en-US").includes(normalized) || normalized === "otm" || (matchingClip && path === matchingClip)) {
        results.push({ id: "repository-video-" + index, title, type: "VIDEO", folder: "OTM", src: mediaUrl(path), repositoryPath: path });
      }
    }
  }

  const collections = GALLERY_COLLECTIONS.filter((item) => item.id !== "SECOND_GALLERY_OTM" && (folderId === "ALL" || folderId === item.id));
  for (const collection of collections) {
    const { data: items, error } = await member.supabase.from("gallery_items")
      .select("id,title,media_asset_id")
      .eq("corridor_id", collection.id).eq("visibility_state", "PUBLIC")
      .ilike("title", normalized ? `%${normalized.replace(/[%_]/g,"")}%` : "%")
      .order("created_at", { ascending: false }).limit(60);
    if (error || !items?.length) continue;
    const ids = items.map((item) => item.media_asset_id);
    const { data: assets } = await member.supabase.from("media_assets")
      .select("id,media_type,storage_bucket,storage_path")
      .in("id", ids).eq("visibility_state", "PUBLIC").eq("processing_state", "READY");
    const assetById = new Map((assets ?? []).map((asset) => [asset.id, asset]));
    const signed = await Promise.all((assets ?? []).map(async (asset) => {
      const { data } = await member.supabase.storage.from(asset.storage_bucket).createSignedUrl(asset.storage_path, 1800);
      return [asset.id, data?.signedUrl ?? ""] as const;
    }));
    const signedById = new Map(signed);
    for (const item of items) {
      const asset = assetById.get(item.media_asset_id);
      const src = signedById.get(item.media_asset_id);
      if (!asset || !src) continue;
      results.push({ id: item.id, title: item.title, type: asset.media_type === "VIDEO" ? "VIDEO" : "IMAGE", folder: collection.name, src, galleryItemId: item.id });
    }
  }
  if (!normalized) {
    for (let index = results.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [results[index], results[swap]] = [results[swap], results[index]];
    }
  }
  return NextResponse.json({ query, results: results.slice(0, 100) }, { headers: { "Cache-Control": "private, no-store" } });
}
