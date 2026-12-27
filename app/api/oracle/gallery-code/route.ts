import { NextRequest, NextResponse } from "next/server";
import { requireActiveMember } from "@/lib/workspace/member";
import { OTM_VIDEO_PATHS } from "@/lib/gallery/repository-media";

export const dynamic = "force-dynamic";

function repositoryMediaUrl(path: string) {
  return "/api/gallery/repository-media/" + path.split("/").map(encodeURIComponent).join("/");
}

export async function GET(request: NextRequest) {
  try {
    await requireActiveMember();
  } catch {
    return NextResponse.json({ error: "Sign in with an active Signet to use Oracle Gallery lookup." }, { status: 401 });
  }

  const rawCode = request.nextUrl.searchParams.get("code") ?? "";
  const match = rawCode.trim().match(/^OTM\s*[-:#]?\s*(\d{1,4})$/i);
  if (!match) {
    return NextResponse.json({ error: "Enter an OTM gallery code such as OTM 1289." }, { status: 400 });
  }

  const number = Number(match[1]);
  if (!Number.isInteger(number) || number < 1 || number > 1400) {
    return NextResponse.json({ error: "OTM image numbers run from 1 to 1400." }, { status: 404 });
  }

  const imageFolder = number <= 1000 ? "Otm 1-1000" : "Otm 1001-2000";
  const imagePath = `gallery/Images/${imageFolder}/${number}.jpg`;
  const matchingVideos = OTM_VIDEO_PATHS.filter((path) => {
    const range = path.split("/").pop()?.match(/^(\d+)-(\d+)/);
    return range ? number >= Number(range[1]) && number <= Number(range[2]) : false;
  });

  const items = [
    { id: `otm-image-${number}`, type: "IMAGE", title: `OTM Image ${String(number).padStart(4, "0")}`, src: repositoryMediaUrl(imagePath) },
    ...matchingVideos.map((path, index) => ({
      id: `otm-video-${number}-${index}`,
      type: "VIDEO",
      title: path.split("/").pop()?.replace(/\.mp4$/i, "").replace(/[_]+/g, " ") ?? "OTM Video",
      src: repositoryMediaUrl(path),
    })),
  ];

  return NextResponse.json({ code: `OTM ${number}`, items });
}
