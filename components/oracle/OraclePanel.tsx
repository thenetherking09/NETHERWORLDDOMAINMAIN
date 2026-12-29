"use client";

import { saveOracleReflectionAction } from "@/app/oracle/actions";

type OracleEntry = {
  id: string;
  title: string;
  content: { reflection?: string } | null;
  created_at: string;
};

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function OraclePanel({ entries }: { entries: OracleEntry[] }) {
  return (
    <section className="oracle-single-chat" aria-label="Oracle conversation">
      <div className="oracle-chat-history" aria-live="polite">
        <article className="oracle-welcome-message">
          <div className="oracle-chat-mark" aria-hidden="true">✧</div>
          <div>
            <span className="oracle-chat-author">THE ORACLE</span>
            <p>Welcome. What would you like to explore?</p>
            <small>This is your private writing space. Messages are saved to your account.</small>
          </div>
        </article>
        {entries.slice().reverse().map((entry) => (
          <article className="oracle-saved-message" key={entry.id}>
            <div className="oracle-saved-message-meta"><span>YOU</span><time>{dateLabel(entry.created_at)}</time></div>
            {entry.title && entry.title !== "Reflection" ? <h2>{entry.title}</h2> : null}
            <p>{entry.content?.reflection}</p>
          </article>
        ))}
      </div>
      <form className="oracle-single-composer" action={saveOracleReflectionAction}>
        <label className="sr-only" htmlFor="oracle-message">Message the Oracle</label>
        <textarea id="oracle-message" name="reflection" rows={2} minLength={1} maxLength={8000} required placeholder="Message the Oracle…" />
        <input type="hidden" name="title" value="Reflection" />
        <input type="hidden" name="promptCode" value="" />
        <button type="submit" aria-label="Send message">↑</button>
      </form>
      <p className="oracle-chat-privacy">Private conversation · Your messages are saved to your Oracle</p>
    </section>
  );
}
