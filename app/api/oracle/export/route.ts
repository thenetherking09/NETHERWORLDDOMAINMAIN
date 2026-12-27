import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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
  return new Date(value).toISOString().replace(/[-:]/g, "").replace(/\\.\\d{3}/, "");
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const memberId = claims?.claims?.sub;
  if (!memberId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const format = request.nextUrl.searchParams.get("format") === "ics" ? "ics" : "csv";
  const { data, error } = await supabase.from("oracle_entries")
    .select("id,entry_type,title,content,tags,mood_code,intention,scheduled_for,created_at,updated_at")
    .eq("owner_id", memberId)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) return NextResponse.json({ error: "Oracle export is temporarily unavailable." }, { status: 503 });

  if (format === "ics") {
    const events = (data ?? []).filter((entry) => entry.scheduled_for).map((entry) => {
      const content = entry.content && typeof entry.content === "object" && !Array.isArray(entry.content)
        ? entry.content as Record<string, unknown> : {};
      const reflection = typeof content.reflection === "string" ? content.reflection : "";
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
    return new NextResponse(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="netherworld-oracle-calendar.ics"', "Cache-Control": "private, no-store" } });
  }

  const rows = [
    ["id", "entry_type", "title", "reflection", "tags", "mood", "intention", "scheduled_for", "created_at", "updated_at"],
    ...(data ?? []).map((entry) => {
      const content = entry.content && typeof entry.content === "object" && !Array.isArray(entry.content)
        ? entry.content as Record<string, unknown> : {};
      return [entry.id, entry.entry_type, entry.title, content.reflection, entry.tags, entry.mood_code, entry.intention, entry.scheduled_for, entry.created_at, entry.updated_at];
    }),
  ];
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="netherworld-oracle-export.csv"', "Cache-Control": "private, no-store" } });
}
