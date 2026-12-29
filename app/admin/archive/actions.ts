"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/admin/access";

export async function reviewArchiveSubmissionAction(form: FormData) {
  const { admin, memberId } = await requireAdminPermission("ADMIN_MODERATION");
  const submissionId = String(form.get("submissionId") ?? "").trim();
  const decision = String(form.get("decision") ?? "").trim();
  const moderatorNote = String(form.get("moderatorNote") ?? "").trim().slice(0, 2000);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId) || !["APPROVED", "REJECTED"].includes(decision)) redirect("/admin/archive?error=invalid-review");
  const { data: submission, error: lookupError } = await admin.from("archive_submissions").select("id,submitted_by,media_asset_id,status").eq("id", submissionId).maybeSingle();
  if (lookupError || !submission || submission.status !== "PENDING") redirect("/admin/archive?error=submission-unavailable");
  const now = new Date().toISOString();
  const { error } = await admin.from("archive_submissions").update({ status: decision, reviewed_by: memberId, reviewed_at: now, moderator_note: moderatorNote, updated_at: now }).eq("id", submissionId).eq("status", "PENDING");
  if (error) redirect("/admin/archive?error=review-failed");
  await admin.from("admin_action_audit").insert({ actor_id: memberId, action_code: "ARCHIVE_SUBMISSION_" + decision, target_type: "ARCHIVE_SUBMISSION", target_id: submissionId, target_member_id: submission.submitted_by, details: { mediaAssetId: submission.media_asset_id, moderatorNote } });
  revalidatePath("/admin/archive"); revalidatePath("/archive");
  redirect("/admin/archive?saved=" + decision.toLowerCase());
}
