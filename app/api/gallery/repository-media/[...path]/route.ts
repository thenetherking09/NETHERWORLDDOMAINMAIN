import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REPOSITORY = "thenetherking09/NETHERWORLDDOMAINMAIN";
const BRANCH = "main";

function encodeRepositoryPath(segments: string[]) {
  return segments.map((segment) => encodeURIComponent(segment)).join("/");
}

function resolveMediaUrl(segments: string[]) {
  const path = segments.join("/");
  const fileName = segments.at(-1) ?? "";
  const imageFolder =
    path.startsWith("gallery/Images/Otm 1-1000/") ||
    path.startsWith("gallery/Images/Otm 1001-2000/");
  const isImage =
    imageFolder &&
    /^\d+$/.test(fileName.slice(0, -4)) &&
    fileName.toLowerCase().endsWith(".jpg");
  const isVideo =
    path.startsWith("gallery/Clips/Otm Clips/") &&
    path.slice("gallery/Clips/Otm Clips/".length).length > 0 &&
    !path.slice("gallery/Clips/Otm Clips/".length).includes("/") &&
    fileName.toLowerCase().endsWith(".mp4");

  if (!isImage && !isVideo) return null;

  const encodedPath = encodeRepositoryPath(segments);
  return isVideo
    ? `https://media.githubusercontent.com/media/${REPOSITORY}/${BRANCH}/${encodedPath}`
    : `https://raw.githubusercontent.com/${REPOSITORY}/${BRANCH}/${encodedPath}`;
}

async function redirectToRepositoryMedia(segments: string[]) {
  const sourceUrl = resolveMediaUrl(segments);
  if (!sourceUrl) {
    return new Response("Media path not found.", { status: 404 });
  }

  // Let the browser/CDN handle byte ranges and large Git LFS objects directly.
  // Proxying these bodies through a Vercel Function can truncate large streams
  // and produce content-length mismatches.
  return new Response(null, {
    status: 307,
    headers: {
      location: sourceUrl,
      "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      "x-content-type-options": "nosniff",
    },
  });
}

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  return redirectToRepositoryMedia(path);
}

export async function HEAD(_request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  return redirectToRepositoryMedia(path);
}
