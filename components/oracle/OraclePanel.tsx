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
  const latestEntry = entries.at(-1);

  return (
    <section className="oracle-single-chat" aria-label="Oracle conversation">
      <header className="oracle-chat-topline">
        <div className="oracle-chat-identity"><span className="oracle-chat-mark" aria-hidden="true">✧</span><div><strong>ORACLE</strong><small>Your private creative space</small></div></div>
        <span className="oracle-chat-state">PRIVATE SESSION</span>
      </header>

      <div className="oracle-chat-history" aria-live="polite">
        <article className="oracle-welcome-message">
          <div className="oracle-chat-avatar" aria-hidden="true">✧</div>
          <div><span className="oracle-chat-author">THE ORACLE</span><p>Welcome. What are we creating today?</p><small>Begin with a thought, a question, or the first line of a story.</small></div>
        </article>

        {entries.map((entry) => (
          <article className="oracle-saved-message" key={entry.id}>
            <div className="oracle-chat-avatar oracle-user-avatar" aria-hidden="true">Y</div>
            <div className="oracle-message-body">
              <div className="oracle-saved-message-meta"><span>YOU</span><time>{dateLabel(entry.created_at)}</time></div>
              {entry.title && entry.title !== "Reflection" ? <h2>{entry.title}</h2> : null}
              <p>{entry.content?.reflection || "Reflection saved."}</p>
            </div>
          </article>
        ))}

        {latestEntry ? (
          <article className="oracle-output-message" role="status" aria-live="polite">
            <div className="oracle-chat-avatar" aria-hidden="true">✧</div>
            <div className="oracle-output-copy">
              <span className="oracle-chat-author">ORACLE · OUTPUT</span>
              <h2>Your reflection has been received.</h2>
              <p>Your message is saved in your private Oracle history. You can continue writing below and return to this conversation later.</p>
              <span className="oracle-output-state"><span aria-hidden="true">✓</span> SAVED TO YOUR ORACLE</span>
            </div>
          </article>
        ) : (
          <div className="oracle-output-empty">
            <span aria-hidden="true">✧</span>
            <p>Your Oracle output will appear here after your first message.</p>
          </div>
        )}
      </div>

      <form className="oracle-single-composer" action={saveOracleReflectionAction}>
        <label className="sr-only" htmlFor="oracle-message">Message the Oracle</label>
        <textarea id="oracle-message" name="reflection" rows={3} minLength={1} maxLength={8000} required placeholder="Message the Oracle… Share an idea, begin a story, or ask for help shaping a chapter." />
        <input type="hidden" name="title" value="Reflection" />
        <input type="hidden" name="promptCode" value="" />
        <div className="oracle-composer-bottom"><span>Private · Saved to your Oracle history</span><button type="submit" aria-label="Send message">↑</button></div>
      </form>
      <p className="oracle-chat-privacy">This version saves and displays your reflections. AI-generated replies are not enabled on the main site yet.</p>
    </section>
  );
}
