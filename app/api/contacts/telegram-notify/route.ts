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
    .select("id,sender_id,recipient_id,message_type,body,attachment_name")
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
  const messagePreview = message.message_type === "TEXT"
    ? (message.body ?? "").slice(0, 1800)
    : `Sent a ${String(message.message_type).toLowerCase()} message${message.attachment_name ? ": " + message.attachment_name : ""}.`;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin;
  const text = [
    "<b>New Netherworld Contacts message</b>",
    `From: ${escapeHtml(String(senderId))}`,
    escapeHtml(messagePreview),
    `<a href="${siteUrl}/contacts/${message.sender_id}">Open conversation</a>`,
  ].join("\n");
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: telegramLink.telegram_user_id, text, parse_mode: "HTML", disable_web_page_preview: true }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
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
