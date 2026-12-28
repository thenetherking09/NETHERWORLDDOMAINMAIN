import { ContactBotComposer } from "@/components/contacts/ContactBotComposer";

export function ContactsDirectoryPanel({ message, error }: { message?: string; error?: string }) {
  return (
    <section className="connections-panel contacts-direct-page" aria-labelledby="contacts-title">
      <header className="contacts-direct-heading">
        <p className="eyebrow">PRIVATE LINE · NETHERSPIRIT BOT</p>
        <h2 id="contacts-title">Your message reaches the owner.</h2>
        <p>No member search, connection request or Telegram linking is needed. Send a text or voice message directly from here.</p>
      </header>
      {message ? <p className="auth-message" role="status">{message}</p> : null}
      {error ? <p className="auth-error" role="alert">{error}</p> : null}
      <ContactBotComposer />
    </section>
  );
}
