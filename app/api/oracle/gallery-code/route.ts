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

  const matchingVideo = OTM_VIDEO_PATHS.find((path) => {
    const range = path.split("/").pop()?.match(/^(\d+)-(\d+)/);
    return range ? number >= Number(range[1]) && number <= Number(range[2]) : false;
  });

  // Every OTM clip is indexed to a four-image set. Prefer the exact range
  // encoded in the matching clip filename; otherwise use the aligned set.
  const matchedRange = matchingVideo?.split("/").pop()?.match(/^(\d+)-(\d+)/);
  const groupStart = matchedRange
    ? Number(matchedRange[1])
    : Math.floor((number - 1) / 4) * 4 + 1;
  const groupEnd = matchedRange ? Number(matchedRange[2]) : groupStart + 3;
  const imageFolder = groupStart <= 1000 ? "Otm 1-1000" : "Otm 1001-2000";

  const imageItems = Array.from({ length: groupEnd - groupStart + 1 }, (_, index) => {
    const imageNumber = groupStart + index;
    const imagePath = `gallery/Images/${imageFolder}/${imageNumber}.jpg`;
    return {
      id: `otm-image-${imageNumber}`,
      type: "IMAGE" as const,
      title: `OTM Image ${String(imageNumber).padStart(4, "0")}`,
      src: repositoryMediaUrl(imagePath),
    };
  });

  const items = [
    ...imageItems,
    ...(matchingVideo ? [{
      id: `otm-video-${groupStart}-${groupEnd}`,
      type: "VIDEO" as const,
      title: matchingVideo.split("/").pop()?.replace(/\.mp4$/i, "").replace(/[_]+/g, " ") ?? "OTM Video",
      src: repositoryMediaUrl(matchingVideo),
    }] : []),
  ];

  return NextResponse.json({ code: `OTM ${number}`, items });
}
