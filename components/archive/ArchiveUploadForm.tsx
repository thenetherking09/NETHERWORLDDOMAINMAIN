"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { submitArchiveAssetAction } from "@/app/archive/actions";

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm"]);

type Folder = { id: string; title: string };

export function ArchiveUploadForm({ memberId, folders }: { memberId: string; folders: Folder[] }) {
  const [busy, setBusy] = useState(false);
  const [folderId, setFolderId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const supabase = createClient();

  async function uploadAndSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("archiveFile");
    const file = fileInput instanceof HTMLInputElement ? fileInput.files?.[0] : undefined;
    if (!file || !folderId) {
      setError("Choose a media file and an archive folder.");
      return;
    }
    if (!ALLOWED.has(file.type) || file.size > MAX_BYTES) {
      setError("Use a JPG, PNG, WebP, GIF, MP4 or WebM file up to 20 MB.");
      return;
    }
    setBusy(true); setError(""); setStatus("Uploading your original file…");
    const extension = file.name.includes(".") ? file.name.split(".").pop()?.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) : "bin";
    const path = memberId + "/" + crypto.randomUUID() + "." + (extension || "bin");
    const { error: uploadError } = await supabase.storage.from("contact-media").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) {
      setBusy(false); setStatus(""); setError("Upload failed. Check your connection and try again.");
      return;
    }
    const mediaType = file.type.startsWith("image/") ? "IMAGE" : "VIDEO";
    const { data: asset, error: assetError } = await supabase.from("media_assets").insert({
      owner_id: memberId, storage_bucket: "contact-media", storage_path: path,
      media_type: mediaType, title: file.name.slice(0, 180),
      visibility_state: "PRIVATE", processing_state: "READY",
      metadata: { source: "visual-archive-member-upload", mime_type: file.type, size_bytes: file.size },
    }).select("id").single();
    if (assetError || !asset) {
      await supabase.storage.from("contact-media").remove([path]);
      setBusy(false); setStatus(""); setError("The file uploaded but its media record could not be saved.");
      return;
    }
    setStatus("Submitting for admin review…");
    const submission = new FormData();
    submission.set("assetId", asset.id);
    submission.set("folderId", folderId);
    submission.set("note", note);
    await submitArchiveAssetAction(submission);
    setBusy(false); setStatus("Submitted for review.");
  }

  return (
    <form className="archive-upload-form" onSubmit={uploadAndSubmit}>
      <div><p className="eyebrow">UPLOAD A CONTRIBUTION</p><h3>Add your own image or video</h3><p>Files are stored in your private media area and remain unpublished until an administrator approves them.</p></div>
      <label>Image or video<input name="archiveFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" required disabled={busy} /></label>
      <label>Archive folder<select value={folderId} onChange={event => setFolderId(event.target.value)} required disabled={busy}><option value="">Choose a folder</option>{folders.map(folder => <option key={folder.id} value={folder.id}>{folder.title}</option>)}</select></label>
      <label>Note for admin<textarea value={note} onChange={event => setNote(event.target.value)} rows={2} maxLength={2000} disabled={busy} placeholder="Optional context for your contribution." /></label>
      <button type="submit" disabled={busy || folders.length === 0}>{busy ? "Uploading…" : "Upload and submit"}</button>
      {status ? <p role="status">{status}</p> : null}
      {error ? <p role="alert" className="archive-upload-error">{error}</p> : null}
      {!folders.length ? <p>Create a folder above before uploading.</p> : null}
      <small>Supported: JPG, PNG, WebP, GIF, MP4 and WebM · Maximum 20 MB per file.</small>
    </form>
  );
}
