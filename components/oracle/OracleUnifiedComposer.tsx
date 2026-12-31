"use client";

import { useMemo, useState, type FormEvent } from "react";
import { parseOracleInstruction } from "@/lib/oracle/intelligence";
import { generateOracleDraft } from "@/lib/oracle/response-engine";
import { saveOracleReflectionAction } from "@/app/oracle/actions";

type GalleryItem = {
  id: string;
  title: string;
  type: "IMAGE" | "VIDEO";
  folder: string;
  src: string;
  repositoryPath?: string;
  galleryItemId?: string;
};

export function OracleUnifiedComposer() {
  const [draft, setDraft] = useState("");
  const [results, setResults] = useState<GalleryItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const instruction = useMemo(() => parseOracleInstruction(draft), [draft]);
  const chosen = results.filter((item) => selected.includes(item.id));

  async function searchGallery(query: string) {
    const response = await fetch("/api/oracle/gallery-search?q=" + encodeURIComponent(query), { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "Gallery search failed.");
    return Array.isArray(payload.results) ? payload.results as GalleryItem[] : [];
  }

  async function saveWithResponse(references: GalleryItem[]) {
    const formData = new FormData();
    formData.set("title", "Oracle Draft");
    formData.set("reflection", generateOracleDraft(draft, instruction, references));
    formData.set("promptCode", "");
    for (const item of references.slice(0, 8)) {
      if (item.galleryItemId) formData.append("galleryMediaId", item.galleryItemId);
      else if (item.repositoryPath) formData.append("galleryRepositoryPath", item.repositoryPath);
    }
    await saveOracleReflectionAction(formData);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    if (!instruction.wantsGallery && !instruction.wantsWriting && !instruction.wantsContinue && !instruction.wantsEdit && !selected.length) return;
    event.preventDefault();
    setError("");
    setNotice("");
    if (instruction.wantsGallery) {
      setLoading(true);
      try {
        const searchTerms = draft.replace(/\b(?:find|search|look up|show me|show|fetch|browse|from|in|the|gallery|image|picture|photo|film|video|otm)\b/gi, " ").replace(/\s+/g, " ").trim();
        const found = await searchGallery((instruction.galleryCode ?? searchTerms) || draft);
        setResults(found);
        const autoSelected = found.slice(0, 8).map((item) => item.id);
        setSelected((current) => [...new Set([...current, ...autoSelected])].slice(0, 8));
        if (!found.length) setNotice("No Gallery matches found. Try another OTM code, title or filename.");
        else if (instruction.wantsWriting || instruction.wantsContinue || instruction.wantsEdit) {
          setNotice("Gallery matches are ready. Review the references, then create your draft below.");
        } else {
          setNotice(`${found.length} Gallery result(s) found. Select any references to keep with your next Oracle draft.`);
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Oracle could not search the Gallery.");
      } finally {
        setLoading(false);
      }
      return;
    }
    setLoading(true);
    try {
      await saveWithResponse(chosen);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Oracle could not save this draft.");
      setLoading(false);
    }
  }

  async function createFromResults() {
    setLoading(true);
    setError("");
    try {
      await saveWithResponse(chosen);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Oracle could not create this draft.");
      setLoading(false);
    }
  }

  return (
    <div className="oracle-composer-wrap">
      <form className="oracle-single-composer" action={saveOracleReflectionAction} onSubmit={submit}>
        <label className="sr-only" htmlFor="oracle-message">Write in Oracle</label>
        <textarea id="oracle-message" name="reflection" value={draft} onChange={(event) => setDraft(event.target.value)} rows={4} minLength={1} maxLength={8000} required placeholder="Ask Oracle to find Gallery media, create a scene, continue a story, or combine those instructions in one message." />
        <div className="oracle-instruction-readout" aria-live="polite"><span>ORACLE UNDERSTANDS</span><strong>{instruction.label}</strong><small>{instruction.summary}</small></div>
        <input type="hidden" name="title" value="Reflection" />
        <input type="hidden" name="promptCode" value="" />
        <div className="oracle-composer-bottom"><span>Private · Saved when you create a draft</span><button type="submit" aria-label="Send to Oracle" disabled={loading}>{loading ? "…" : "↑"}</button></div>
      </form>
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      {notice ? <p className="oracle-chat-privacy" role="status">{notice}</p> : null}
      {results.length ? (
        <section className="oracle-inline-gallery" aria-label="Gallery results from Oracle">
          <div className="oracle-inline-gallery-heading"><strong>ORACLE · GALLERY RESULTS</strong><span>{results.length} matches</span></div>
          <div className="oracle-gallery-results">{results.map((item) => {
            const isSelected = selected.includes(item.id);
            return <article key={item.id} className={"oracle-gallery-result-card" + (isSelected ? " is-selected" : "")}>
              <div className="oracle-gallery-result-preview">
                {item.type === "VIDEO" ? <video src={item.src} muted playsInline controls preload="metadata" /> : <img src={item.src} alt={item.title} loading="lazy" />}
                <span>{item.type === "VIDEO" ? "FILM" : "IMAGE"}</span>
              </div>
              <div><small>{item.folder} · {item.type}</small><strong>{item.title}</strong></div>
              <button type="button" className="oracle-gallery-attach" onClick={() => setSelected((current) => isSelected ? current.filter((id) => id !== item.id) : [...current, item.id].slice(0, 8))}>{isSelected ? "Selected ✓" : "＋ Use reference"}</button>
            </article>;
          })}</div>
          {(instruction.wantsWriting || instruction.wantsContinue || instruction.wantsEdit) ? (
            <button className="auth-button" type="button" disabled={loading || !chosen.length} onClick={createFromResults}>{loading ? "Creating…" : "Create draft using selected references"}</button>
          ) : null}
        </section>
      ) : null}
      {selected.length ? <p className="oracle-chat-privacy">{selected.length} Gallery reference(s) selected for your next draft.</p> : null}
    </div>
  );
}
