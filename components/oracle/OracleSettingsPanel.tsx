"use client";

import { type FormEvent, useState } from "react";
import {
  WRITING_STYLE_LABELS,
  CREATIVITY_LABELS,
  DETAIL_LABELS,
  TONE_LABELS,
  type OracleResolvedSettings,
  type OracleMemberSettings,
  type WritingStyle,
  type CreativityLevel,
  type DetailLevel,
  type ToneProfile,
} from "@/lib/oracle/settings";
import { saveMemberOracleSettingsAction } from "@/app/oracle/settings-actions";

export function OracleSettingsPanel({
  resolved,
  member,
}: {
  resolved: OracleResolvedSettings;
  member: OracleMemberSettings;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    await saveMemberOracleSettingsAction(formData);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <details
      className="oracle-settings-drawer"
      open={open}
      onToggle={(event) => setOpen((event.target as HTMLDetailsElement).open)}
    >
      <summary>
        <span>Oracle intelligence settings</span>
        <span aria-hidden="true">{open ? "−" : "＋"}</span>
      </summary>
      <form className="oracle-settings-form" onSubmit={handleSubmit}>
        <p className="oracle-settings-note">
          Personalise how Oracle composes drafts and interprets instructions. Settings you leave blank inherit from the Domain defaults.
        </p>

        <fieldset className="oracle-settings-group">
          <legend>Writing style</legend>
          <label>
            <span>Style profile</span>
            <select name="writing_style" defaultValue={member.writing_style ?? ""}>
              <option value="">Inherit default ({resolved.writingStyle})</option>
              {(Object.entries(WRITING_STYLE_LABELS) as [WritingStyle, string][]).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Creativity level</span>
            <select name="creativity_level" defaultValue={member.creativity_level ?? ""}>
              <option value="">Inherit default ({resolved.creativityLevel})</option>
              {(Object.entries(CREATIVITY_LABELS) as [CreativityLevel, string][]).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Detail level</span>
            <select name="detail_level" defaultValue={member.detail_level ?? ""}>
              <option value="">Inherit default ({resolved.detailLevel})</option>
              {(Object.entries(DETAIL_LABELS) as [DetailLevel, string][]).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </label>
        </fieldset>

        <fieldset className="oracle-settings-group">
          <legend>Tone &amp; scene</legend>
          <label>
            <span>Preferred tone</span>
            <select name="preferred_tone" defaultValue={member.preferred_tone ?? ""}>
              <option value="">Inherit default ({resolved.toneProfile.replace("_", " ")})</option>
              {(Object.entries(TONE_LABELS) as [ToneProfile, string][]).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Scene length</span>
            <select name="scene_length" defaultValue={member.scene_length ?? ""}>
              <option value="">Inherit default ({resolved.sceneLength})</option>
              <option value="short">Short (3–4 paragraphs)</option>
              <option value="medium">Medium (5–6 paragraphs)</option>
              <option value="long">Long (7–8 paragraphs)</option>
            </select>
          </label>
        </fieldset>

        <fieldset className="oracle-settings-group">
          <legend>Story continuity</legend>
          <label>
            <span>Continuity enforcement</span>
            <select name="continuity_enforcement" defaultValue={member.continuity_enforcement ?? ""}>
              <option value="">Inherit default ({resolved.continuityEnforcement})</option>
              <option value="off">Off — compose freely without story constraints</option>
              <option value="moderate">Moderate — respect characters and places</option>
              <option value="strict">Strict — enforce canon, lore, and timeline</option>
            </select>
          </label>
          <label>
            <span>Character consistency</span>
            <select name="character_consistency" defaultValue={member.character_consistency ?? ""}>
              <option value="">Inherit default ({resolved.characterConsistency})</option>
              <option value="loose">Loose — characters can shift between scenes</option>
              <option value="moderate">Moderate — maintain core traits</option>
              <option value="strict">Strict — preserve voice and established behaviour</option>
            </select>
          </label>
        </fieldset>

        <fieldset className="oracle-settings-group">
          <legend>Gallery matching</legend>
          <label>
            <span>Match priority</span>
            <select name="gallery_match_priority" defaultValue={member.gallery_match_priority ?? ""}>
              <option value="">Inherit default ({resolved.galleryMatchPriority})</option>
              <option value="title">Title — prioritise filename and title match</option>
              <option value="code">Code — prioritise OTM number</option>
              <option value="visual">Visual — prioritise visual similarity</option>
              <option value="balanced">Balanced — combine all signals</option>
            </select>
          </label>
        </fieldset>

        <fieldset className="oracle-settings-group">
          <legend>Display &amp; behaviour</legend>
          <label className="oracle-settings-checkbox">
            <input type="checkbox" name="enable_draft_footer" defaultChecked={member.enable_draft_footer ?? true} />
            <span>Show draft footer on Oracle compositions</span>
          </label>
          <label className="oracle-settings-checkbox">
            <input type="checkbox" name="enable_instruction_readout" defaultChecked={member.enable_instruction_readout ?? true} />
            <span>Show instruction readout in the composer</span>
          </label>
          <label className="oracle-settings-checkbox">
            <input type="checkbox" name="auto_attach_gallery" defaultChecked={member.auto_attach_gallery ?? false} />
            <span>Auto-attach Gallery search results to drafts</span>
          </label>
        </fieldset>

        <div className="oracle-settings-footer">
          <button type="submit" className="auth-button">Save preferences</button>
          {saved ? <span className="oracle-settings-saved">✓ Settings saved</span> : null}
        </div>
      </form>
    </details>
  );
}
