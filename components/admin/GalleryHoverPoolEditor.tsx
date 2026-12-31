"use client";

import Image from "next/image";
import { useMemo, useState } from "react";

type Option = { value: string; label: string; src: string };
type Action = (formData: FormData) => void;

function isImageSrc(src: string): boolean {
  return /\.(jpg|jpeg|png|gif|webp)(\?|$)/i.test(src);
}

export function GalleryHoverPoolEditor({
  title,
  description,
  name,
  options,
  selectedValues,
  action,
  locationId,
  maxSelect,
  hideFooter,
}: {
  title: string;
  description: string;
  name: string;
  options: Option[];
  selectedValues: string[];
  action: Action;
  locationId?: string;
  maxSelect?: number;
  hideFooter?: boolean;
}) {
  const [selected, setSelected] = useState<string[]>(selectedValues);
  const [previewValue, setPreviewValue] = useState<string>(selectedValues[0] ?? options[0]?.value ?? "");
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const preview = options.find((option) => option.value === previewValue);
  const previewIsImage = preview ? isImageSrc(preview.src) : false;

  function toggle(value: string) {
    setSelected((current) => {
      if (current.includes(value)) return current.filter((item) => item !== value);
      if (maxSelect && current.length >= maxSelect) return current;
      return [...current, value];
    });
  }

  return (
    <section className="admin-hover-editor">
      <div className="admin-hover-editor-heading">
        <div><h3>{title}</h3><p>{description}</p></div>
        <span className="admin-count">{selected.length} selected</span>
      </div>
      <div className="admin-hover-editor-preview">
        <div>
          <span className="eyebrow">{previewIsImage ? "IMAGE PREVIEW" : "CLIP PREVIEW"}</span>
          <strong>{preview?.label ?? "Choose a clip to preview"}</strong>
          <p>Preview the {previewIsImage ? "image" : "video"} here before adding it to this pool.</p>
        </div>
        {preview?.src ? (
          previewIsImage
            ? <Image key={preview.value} src={preview.src} alt={preview.label} width={480} height={240} style={{ width: "100%", maxHeight: 240, objectFit: "contain", borderRadius: "0.25rem" }} unoptimized />
            : <video key={preview.value} src={preview.src} controls muted playsInline preload="metadata" />
        ) : <div className="admin-video-empty">Select Preview on a clip below</div>}
      </div>
      <form action={action} className="admin-hover-editor-form">
        {locationId ? <input type="hidden" name="locationId" value={locationId} /> : null}
        <div className="admin-hover-editor-list">
          {options.map((option) => {
            const checked = selectedSet.has(option.value);
            return (
              <article className={checked ? "admin-hover-option is-selected" : "admin-hover-option"} key={option.value}>
                <div className="admin-hover-option-copy">
                  <strong>{option.label}</strong>
                  <span>{checked ? "IN PORTAL POOL" : "AVAILABLE CLIP"}</span>
                </div>
                <button type="button" className="admin-preview-button" onClick={() => setPreviewValue(option.value)}>Preview</button>
                <label className="admin-hover-select-label">
                  <input type="checkbox" checked={checked} onChange={() => toggle(option.value)} />
                  <span>{checked ? "Selected" : "Add"}</span>
                </label>
              </article>
            );
          })}
        </div>
        {selected.map((value) => <input key={value} type="hidden" name={name} value={value} />)}
        {hideFooter ? null : (
        <div className="admin-hover-editor-footer">
          <span>{maxSelect ? `Select up to ${maxSelect}.` : "No fixed selection cap. Choose as many as you want; the portal randomly previews from the saved pool."}</span>
          <button className="auth-button" type="submit" disabled={selected.length < 1}>Save {title} pool ({selected.length}{maxSelect ? "/" + maxSelect : ""})</button>
        </div>
        )}
      </form>
    </section>
  );
}
