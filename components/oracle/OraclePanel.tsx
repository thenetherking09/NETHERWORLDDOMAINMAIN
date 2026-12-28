"use client";

import { useState, type FormEvent } from "react";

type LocalMessage = { id: number; text: string; createdAt: string };

export function OraclePanel() {
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<LocalMessage[]>([]);

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setMessages((current) => [...current, { id: Date.now(), text, createdAt: new Date().toISOString() }]);
    setDraft("");
  }

  return (
    <section className="oracle-chat-shell" aria-labelledby="oracle-chat-title">
      <header className="oracle-chat-header">
        <div className="oracle-avatar" aria-hidden="true">✧</div>
        <div>
          <p className="eyebrow">PRIVATE CONVERSATION SPACE</p>
          <h2 id="oracle-chat-title">Oracle</h2>
          <p>Your private space for thoughts and prompts.</p>
        </div>
        <span className="oracle-status"><span /> AI not connected</span>
      </header>

      <div className="oracle-chat-transcript" aria-live="polite">
        {messages.length === 0 ? (
          <>
            <div className="oracle-welcome-mark" aria-hidden="true">✧</div>
            <h3>Your Oracle conversation starts here.</h3>
            <p>You can write messages in this space now. AI replies and cross-device message history are not enabled yet.</p>
            <span className="oracle-coming-soon">AI CONVERSATION · COMING LATER</span>
          </>
        ) : messages.map((message) => (
          <article className="oracle-local-message" key={message.id}>
            <p>{message.text}</p>
            <time dateTime={message.createdAt}>{new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(message.createdAt))}</time>
          </article>
        ))}
      </div>

      <form className="oracle-chat-composer" onSubmit={sendMessage}>
        <textarea
          rows={2}
          aria-label="Message to Oracle"
          placeholder="Write a message…"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={4000}
        />
        <button type="submit" disabled={!draft.trim()} aria-label="Add message">↑</button>
      </form>
      <p className="oracle-chat-footnote">Messages are kept only in this page session for now. No AI service or API credentials are connected.</p>
    </section>
  );
}
