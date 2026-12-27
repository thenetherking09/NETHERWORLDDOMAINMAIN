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
  const isImage = /^gallery\/Images\/Otm (?:1-1000|1001-2000)\/\d+\.jpg$/i.test(path);
  const isVideo = /^gallery\/Clips\/Otm Clips\/[^/]+\.mp4$/i.test(path);

  if (!isImage && !isVideo) return null;

  const encodedPath = encodeRepositoryPath(segments);
  return isVideo
    ? `https://media.githubusercontent.com/media/${REPOSITORY}/${BRANCH}/${encodedPath}`
    : `https://raw.githubusercontent.com/${REPOSITORY}/${BRANCH}/${encodedPath}`;
}

async function serveMedia(request: NextRequest, segments: string[], method: "GET" | "HEAD") {
  const sourceUrl = resolveMediaUrl(segments);
  if (!sourceUrl) {
    return new Response("Media path not found.", { status: 404 });
  }

  const headers = new Headers();
  const range = request.headers.get("range");
  if (range) headers.set("range", range);

  try {
    const upstream = await fetch(sourceUrl, {
      method,
      headers,
      redirect: "follow",
      cache: "no-store",
    });

    const responseHeaders = new Headers();
    for (const name of [
      "content-type",
      "content-length",
      "content-range",
      "accept-ranges",
      "etag",
      "last-modified",
    ]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }

    responseHeaders.set(
      "cache-control",
      range ? "private, no-store" : "public, max-age=3600, stale-while-revalidate=86400",
    );
    responseHeaders.set("x-content-type-options", "nosniff");

    if (!upstream.ok && upstream.status !== 206) {
      console.error("Repository gallery media request failed:", {
        path: segments.join("/"),
        status: upstream.status,
      });
      return new Response("The repository media object could not be loaded.", {
        status: upstream.status,
        headers: responseHeaders,
      });
    }

    return new Response(method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("Repository gallery media proxy failed:", error);
    return new Response("The repository media service is temporarily unavailable.", {
      status: 502,
    });
  }
}

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  return serveMedia(request, path, "GET");
}

export async function HEAD(request: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  return serveMedia(request, path, "HEAD");
}
