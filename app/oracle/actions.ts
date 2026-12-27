"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const PROMPTS: Record<string, string> = {
  CONSIDER_A_CHOICE: "What decision deserves patience rather than urgency?",
  REMEMBER_AIM: "What matters most in the long view?",
  RELEASE_NOISE: "What can be set aside without losing what is important?",
  DEFINE_BOUNDARY: "Which boundary would make your next step clearer?",
  PRESERVE_LESSON: "What lesson from recent events should be preserved?",
};

function read(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveOracleReflectionAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const memberId = claimsData?.claims?.sub;
  if (!memberId) redirect("/signet");

  const promptCode = read(formData, "promptCode");
  const reflection = read(formData, "reflection");
  const tags = [...new Set(read(formData, "tags").split(",").map((tag) => tag.trim().toLowerCase()).filter((tag) => /^[\\p{L}\\p{N} _-]{1,32}$/u.test(tag)))].slice(0, 12);
  const moodCode = read(formData, "moodCode");
  const intention = read(formData, "intention");
  const allowedMoods = ["CALM", "HOPEFUL", "FOCUSED", "UNCERTAIN", "GRATEFUL", "LOW"];
  const prompt = PROMPTS[promptCode];
  const selectedIds = [...new Set(formData.getAll("galleryMediaId")
    .filter((value): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value)))].slice(0, 8);

  if (!prompt || reflection.length < 1 || reflection.length > 8000 || (moodCode && !allowedMoods.includes(moodCode)) || intention.length > 300) {
    redirect("/oracle?error=invalid-reflection");
  }

  let galleryMedia: Array<{ item_id: string; asset_id: string; title: string; media_type: string }> = [];
  if (selectedIds.length) {
    const { data: items } = await supabase.from("gallery_items")
      .select("id, media_asset_id, title, visibility_state")
      .in("id", selectedIds).eq("visibility_state", "PUBLIC");
    const assetIds = [...new Set((items ?? []).map((item) => item.media_asset_id))];
    const { data: assets } = assetIds.length
      ? await supabase.from("media_assets")
          .select("id, media_type, visibility_state, processing_state")
          .in("id", assetIds).eq("visibility_state", "PUBLIC").eq("processing_state", "READY")
      : { data: [] };
    const readyAssets = new Map((assets ?? []).map((asset) => [asset.id, asset]));
    galleryMedia = (items ?? []).flatMap((item) => {
      const asset = readyAssets.get(item.media_asset_id);
      return asset ? [{
        item_id: item.id,
        asset_id: item.media_asset_id,
        title: item.title,
        media_type: asset.media_type,
      }] : [];
    });
  }

  const { error } = await supabase.from("oracle_entries").insert({
    owner_id: memberId,
    entry_type: "NOTE",
    title: prompt,
    content: { prompt_code: promptCode, prompt, reflection, gallery_media: galleryMedia },
    tags,
    mood_code: moodCode || null,
    intention: intention || null,
  });

  if (error) redirect("/oracle?error=oracle-save-failed");
  redirect("/oracle?message=reflection-saved");
}
