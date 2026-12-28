import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  const memberId = authError ? undefined : claims?.claims?.sub;
  if (!memberId) return NextResponse.json({ error: "Please sign in through Signet before sending a message." }, { status: 401 });

  const token = process.env.TELEGRAM_TOKEN?.trim();
  const ownerChatId = process.env.TELEGRAM_PERSONAL_CHAT_ID?.trim();
  if (!token || !ownerChatId || !/^-?\d+$/.test(ownerChatId)) {
    return NextResponse.json({ error: "The NetherSpirit bot relay is not configured. Set TELEGRAM_TOKEN and TELEGRAM_PERSONAL_CHAT_ID in Vercel." }, { status: 503 });
  }

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: "Invalid message form." }, { status: 400 }); }

  const text = form.get("message");
  const voice = form.get("voice");
  const base = "📨 <b>New Contacts message</b>\n" + escapeHtml("Netherworld Domain · member " + String(memberId).slice(0, 8));

  try {
    if (typeof text === "string" && text.trim()) {
      if (text.length > 4000) return NextResponse.json({ error: "Messages must be 4,000 characters or fewer." }, { status: 413 });
      const response = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: ownerChatId, text: base + "\n\n" + escapeHtml(text.trim()), parse_mode: "HTML", disable_web_page_preview: true }),
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error("Telegram rejected the text message.");
      return NextResponse.json({ ok: true });
    }

    if (voice instanceof File) {
      if (!voice.type.startsWith("audio/") || voice.size < 1 || voice.size > 20 * 1024 * 1024) {
        return NextResponse.json({ error: "Please record an audio message smaller than 20 MB." }, { status: 413 });
      }
      const telegramForm = new FormData();
      telegramForm.set("chat_id", ownerChatId);
      telegramForm.set("caption", base);
      telegramForm.set("parse_mode", "HTML");
      const extension = (voice.name.split(".").pop() || "").toLowerCase();
      const method = voice.type.includes("ogg") ? "sendVoice" : (voice.type.includes("mpeg") || voice.type.includes("mp4") || extension === "mp3" || extension === "m4a") ? "sendAudio" : "sendDocument";
      telegramForm.set(method === "sendVoice" ? "voice" : method === "sendAudio" ? "audio" : "document", voice, voice.name || "contacts-voice.webm");
      const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
        method: "POST",
        body: telegramForm,
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error("Telegram rejected the voice message.");
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Write a message or record a voice message first." }, { status: 400 });
  } catch (cause) {
    console.error("Contacts Telegram relay failed:", cause);
    return NextResponse.json({ error: "The NetherSpirit bot could not deliver your message. Please try again." }, { status: 502 });
  }
}
