"use client";

import { useMemo, useState } from "react";

type Option = { value: string; label: string; src: string };
type Action = (formData: FormData) => void;

export function GalleryHoverPoolEditor({
  title,
  description,
  name,
  options,
  selectedValues,
  action,
  locationId,
}: {
  title: string;
  description: string;
  name: string;
  options: Option[];
  selectedValues: string[];
  action: Action;
  locationId?: string;
}) {
  const [selected, setSelected] = useState<string[]>(selectedValues.slice(0, 100));
  const [previewValue, setPreviewValue] = useState<string>(selectedValues[0] ?? options[0]?.value ?? "");
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const preview = options.find((option) => option.value === previewValue);

  function toggle(value: string) {
    setSelected((current) => {
      if (current.includes(value)) return current.filter((item) => item !== value);
      if (current.length >= 100) return current;
      return [...current, value];
    });
  }

  return (
    <section className="admin-hover-editor">
      <div className="admin-hover-editor-heading">
        <div><h3>{title}</h3><p>{description}</p></div>
        <span className="admin-count">{selected.length} / 100 selected</span>
      </div>
      <div className="admin-hover-editor-preview">
        <div>
          <span className="eyebrow">CLIP PREVIEW</span>
          <strong>{preview?.label ?? "Choose a clip to preview"}</strong>
          <p>Preview the video here before adding it to this portal&apos;s selection.</p>
        </div>
        {preview ? <video key={preview.value} src={preview.src} controls muted playsInline preload="metadata" /> : <div className="admin-video-empty">Select Preview on a clip below</div>}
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
                  <input type="checkbox" checked={checked} onChange={() => toggle(option.value)} disabled={!checked && selected.length >= 100} />
                  <span>{checked ? "Selected" : "Add"}</span>
                </label>
              </article>
            );
          })}
        </div>
        {selected.map((value) => <input key={value} type="hidden" name={name} value={value} />)}
        <div className="admin-hover-editor-footer">
          <span>Choose between 1 and 100 clips. The portal randomly plays one selected clip on hover.</span>
          <button className="auth-button" type="submit" disabled={selected.length < 1 || selected.length > 100}>Save {title} pool</button>
        </div>
      </form>
    </section>
  );
}
