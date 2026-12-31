import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { listEntries } from "@/lib/oracle/file-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(value: unknown) {
  const text = typeof value === "string" ? value : value == null ? "" : JSON.stringify(value);
  return '"' + text.replace(/"/g, '""') + '"';
}

function icsEscape(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function icsDate(value: string) {
  return new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const memberId = claims?.claims?.sub;
  if (!memberId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const format = request.nextUrl.searchParams.get("format") === "ics" ? "ics" : "csv";
  const entries = await listEntries(memberId);

  if (format === "ics") {
    const events = entries.filter((entry) => entry.scheduled_for).map((entry) => {
      const reflection = entry.content.reflection ?? "";
      return [
        "BEGIN:VEVENT",
        "UID:" + entry.id + "@netherworld-domain",
        "DTSTAMP:" + icsDate(entry.created_at),
        "DTSTART:" + icsDate(entry.scheduled_for as string),
        "SUMMARY:" + icsEscape(entry.title || "Oracle reflection"),
        "DESCRIPTION:" + icsEscape(reflection.slice(0, 2000)),
        "END:VEVENT",
      ].join("\r\n");
    });
    const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Netherworld Domain//Oracle//EN", ...events, "END:VCALENDAR"].join("\r\n") + "\r\n";
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'attachment; filename="netherworld-oracle-calendar.ics"',
        "Cache-Control": "private, no-store",
      },
    });
  }

  const rows = [
    ["id", "title", "reflection", "tags", "mood", "intention", "scheduled_for", "created_at", "updated_at"],
    ...entries.map((entry) => [
      entry.id,
      entry.title,
      entry.content.reflection,
      entry.tags,
      entry.mood_code,
      entry.intention,
      entry.scheduled_for,
      entry.created_at,
      entry.updated_at,
    ]),
  ];
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="netherworld-oracle-export.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
