import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();
  const senderId = claimsError ? undefined : claims?.claims?.sub;
  if (!senderId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  let messageId = "";
  try {
    const body = await request.json() as { messageId?: string };
    messageId = typeof body.messageId === "string" ? body.messageId : "";
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!/^[0-9a-f-]{36}$/i.test(messageId)) return NextResponse.json({ error: "Invalid message." }, { status: 400 });

  const admin = createAdminClient();
  const { data: message, error: messageError } = await admin.from("contact_messages")
    .select("id,sender_id,recipient_id,message_type,body,attachment_path,attachment_name,attachment_mime_type")
    .eq("id", messageId).eq("sender_id", senderId).maybeSingle();
  if (messageError || !message) return NextResponse.json({ error: "Message not found." }, { status: 404 });

  const { data: connection } = await admin.from("family_connections").select("id")
    .eq("status", "ACCEPTED")
    .or(`and(requester_id.eq.${senderId},target_member_id.eq.${message.recipient_id}),and(requester_id.eq.${message.recipient_id},target_member_id.eq.${senderId})`)
    .limit(1).maybeSingle();
  if (!connection) return NextResponse.json({ error: "Connection required." }, { status: 403 });

  const { data: telegramLink, error: linkError } = await admin.from("telegram_identity_links")
    .select("telegram_user_id").eq("member_id", message.recipient_id).maybeSingle();
  if (linkError) return NextResponse.json({ error: "Telegram link lookup failed." }, { status: 503 });
  if (!telegramLink) return NextResponse.json({ ok: true, notified: false, reason: "recipient-not-linked" });

  const token = process.env.TELEGRAM_TOKEN;
  if (!token) return NextResponse.json({ error: "Telegram bot is not configured." }, { status: 503 });
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin;
  const caption = [
    "<b>New Netherworld Contacts message</b>",
    `From: ${escapeHtml(String(senderId))}`,
    `<a href="${escapeHtml(siteUrl)}/contacts/${message.sender_id}">Open conversation</a>`,
  ].join("\n");

  try {
    let response: Response;
    if (message.message_type === "TEXT") {
      const text = (message.body ?? "").slice(0, 1800);
      response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: telegramLink.telegram_user_id,
          text: caption + "\n\n" + escapeHtml(text),
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
    } else {
      if (!message.attachment_path) {
        return NextResponse.json({ error: "The attachment is missing from this message." }, { status: 422 });
      }
      const { data: attachment, error: downloadError } = await admin.storage
        .from("contact-media")
        .download(message.attachment_path);
      if (downloadError || !attachment) {
        console.error("Contacts Telegram attachment download failed:", downloadError);
        return NextResponse.json({ error: "The attachment could not be prepared for Telegram delivery." }, { status: 502 });
      }

      const mime = (message.attachment_mime_type ?? attachment.type ?? "application/octet-stream").toLowerCase();
      const method = message.message_type === "IMAGE" && mime.startsWith("image/") ? "sendPhoto"
        : message.message_type === "VIDEO" && mime.startsWith("video/") ? "sendVideo"
        : message.message_type === "VOICE" && mime === "audio/ogg" ? "sendVoice"
        : message.message_type === "VOICE" && (mime === "audio/mpeg" || mime === "audio/mp4") ? "sendAudio"
        : "sendDocument";
      const field = method === "sendPhoto" ? "photo"
        : method === "sendVideo" ? "video"
        : method === "sendVoice" ? "voice"
        : method === "sendAudio" ? "audio"
        : "document";
      const filename = (message.attachment_name || "contacts-attachment").replace(/[\\/\r\n]/g, "_").slice(0, 180);
      const telegramForm = new FormData();
      telegramForm.set("chat_id", telegramLink.telegram_user_id);
      telegramForm.set("caption", caption);
      telegramForm.set("parse_mode", "HTML");
      telegramForm.set(field, new File([attachment], filename, { type: mime }));
      response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: "POST",
        body: telegramForm,
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
    }

    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) {
      console.error("Contacts Telegram notification rejected:", result?.description ?? response.status);
      return NextResponse.json({ error: "Telegram could not deliver the notification. Start the bot and check its configuration." }, { status: 502 });
    }
    return NextResponse.json({ ok: true, notified: true });
  } catch (error) {
    console.error("Contacts Telegram notification failed:", error);
    return NextResponse.json({ error: "Telegram could not deliver the notification. Please try again." }, { status: 502 });
  }
}
