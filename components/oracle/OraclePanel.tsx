export function OraclePanel() {
  return (
    <section className="oracle-chat-shell" aria-labelledby="oracle-chat-title">
      <header className="oracle-chat-header">
        <div className="oracle-avatar" aria-hidden="true">✧</div>
        <div>
          <p className="eyebrow">PRIVATE CONVERSATION SPACE</p>
          <h2 id="oracle-chat-title">Oracle</h2>
          <p>A quiet place for your future conversations.</p>
        </div>
        <span className="oracle-status"><span /> Not connected</span>
      </header>

      <div className="oracle-chat-transcript" aria-live="polite">
        <div className="oracle-welcome-mark" aria-hidden="true">✧</div>
        <h3>Your Oracle conversation starts here.</h3>
        <p>The chat experience is being prepared. Conversational AI is not enabled yet, so no messages will be generated or sent from this page.</p>
        <span className="oracle-coming-soon">CONVERSATIONAL AI · COMING LATER</span>
      </div>

      <form className="oracle-chat-composer" onSubmit={(event) => event.preventDefault()}>
        <textarea
          rows={1}
          aria-label="Message to Oracle"
          placeholder="Oracle chat will be available in a future update…"
          disabled
        />
        <button type="button" disabled aria-label="Send message">↑</button>
      </form>
      <p className="oracle-chat-footnote">No AI service or API credentials are connected at this stage.</p>
    </section>
  );
}
