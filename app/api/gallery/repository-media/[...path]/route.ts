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
  const isImage = /^gallery\\/Images\\/Otm (?:1-1000|1001-2000)\\/\\d+\\.jpg$/i.test(path);
  const isVideo = /^gallery\\/Clips\\/Otm Clips\\/[^/]+\\.mp4$/i.test(path);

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
      "cache-control": "private, no-store",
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
